// -----------------------------------------------------------------------------
// Client of the Bruitparif "Rumeur" measurement platform (cloud API).
//
// Bruitparif runs the noise measurement network of the Île-de-France region:
// its stations report the A-weighted equivalent sound level (LAeq) every
// second, and the Rumeur platform aggregates them. This module only talks
// HTTP; the device logic lives in src/devices/.
//
// Endpoints used (the ones the public Rumeur web client calls):
//   GET sites                          → the stations: site_name, description,
//                                         latitude, longitude, status...
//   GET leq/<site>/<from>/<to>         → { leqs: [{ ts, leq, min, max }] }
//   GET harmonica/<site>/<from>/<to>   → [{ ts, harmonica, background, event }]
// Every request carries the access token as a `token` query parameter: it is
// never logged.
//
// Node 22 provides `fetch` natively: no dependency needed.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'bruitparif' });

export const API_BASE_URL = 'https://rumeurengine.bruitparif.fr/';

// Aggregation step of the levels: 15 minutes, the usual Bruitparif period.
export const LEQ_SAMPLING_SECONDS = 900;
// The Harmonica index is computed per hour.
export const HARMONICA_SAMPLING_SECONDS = 3600;
// How far back a read looks: the platform publishes with a delay, and a
// station may miss a few periods.
const LOOKBACK_MS = 3 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;

/** An error of the Rumeur API, with the HTTP status when there is one. */
export class BruitparifError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'BruitparifError';
    this.status = status;
  }
}

/**
 * Format a date the way the Rumeur API expects it in a path segment:
 * ISO 8601 with microseconds and an explicit offset (UTC here).
 * @param {Date} date
 */
export function formatApiDate(date) {
  return date.toISOString().replace(/\.(\d{3})Z$/, '.$1000+00:00');
}

/**
 * Parse a timestamp of the API (ISO string, or epoch in seconds or
 * milliseconds) into an ISO string, or null when it is not a date.
 */
export function parseTimestamp(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  let date;
  if (typeof value === 'number') {
    date = new Date(value < 1e12 ? value * 1000 : value);
  } else {
    date = new Date(String(value));
  }
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function request(path, token, params = {}) {
  if (!token) {
    throw new BruitparifError('Missing Rumeur access token', 401);
  }
  const url = new URL(path, API_BASE_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }
  // Logged before the token is added: it must never reach the logs.
  logger.debug(`GET ${url.pathname}${url.search}`);
  url.searchParams.set('token', token);

  let response;
  try {
    response = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new BruitparifError(`Rumeur API unreachable: ${err.message}`);
  }
  if (!response.ok) {
    throw new BruitparifError(`Rumeur API HTTP ${response.status}`, response.status);
  }
  return response.json();
}

function stationPath(endpoint, siteName, from, to) {
  return [endpoint, siteName, formatApiDate(from), formatApiDate(to)]
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Normalize one station of the `sites` list. Returns null for an entry
 * without an identifier.
 */
export function normalizeSite(raw) {
  const siteName = typeof raw?.site_name === 'string' ? raw.site_name.trim() : '';
  if (!siteName) {
    return null;
  }
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  return {
    siteName,
    name: description || siteName,
    address: typeof raw.address === 'string' ? raw.address.trim() : '',
    latitude: toNumber(raw.latitude),
    longitude: toNumber(raw.longitude),
    // status 1: an instrument is installed, the station reports live data.
    active: Number(raw.status) === 1,
  };
}

/**
 * List the stations of the network.
 * @returns {Promise<Array<{ siteName, name, address, latitude, longitude, active }>>}
 */
export async function fetchSites(token) {
  const body = await request('sites', token);
  const list = Array.isArray(body) ? body : (body?.sites ?? []);
  return list.map(normalizeSite).filter(Boolean);
}

/**
 * Pick the last complete period of a `leq` answer.
 * @returns {{ measuredAt: string, laeq: number, lamax: number|null, lamin: number|null } | null}
 */
export function latestLevels(body) {
  const rows = Array.isArray(body) ? body : (body?.leqs ?? []);
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i];
    const laeq = toNumber(row?.leq);
    const measuredAt = parseTimestamp(row?.ts);
    if (laeq !== null && measuredAt !== null) {
      return { measuredAt, laeq, lamax: toNumber(row.max), lamin: toNumber(row.min) };
    }
  }
  return null;
}

/**
 * Pick the last Harmonica index of a `harmonica` answer.
 * @returns {number|null}
 */
export function latestHarmonica(body) {
  const rows = Array.isArray(body) ? body : (body?.hour ?? body?.data ?? []);
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const value = toNumber(rows[i]?.harmonica);
    if (value !== null) {
      return value;
    }
  }
  return null;
}

/**
 * Read the latest measurement of a station: the 15-minute LAeq with its
 * 1-second maximum and minimum, and the hourly Harmonica index.
 *
 * Resolves null when the station published nothing in the last hours. The
 * Harmonica index is a bonus: when it cannot be read, the levels are still
 * returned, with `harmonica: null`.
 */
export async function fetchLatestMeasurement(token, siteName, now = new Date()) {
  const from = new Date(now.getTime() - LOOKBACK_MS);
  const [levelsBody, harmonicaResult] = await Promise.all([
    request(stationPath('leq', siteName, from, now), token, {
      sampling: LEQ_SAMPLING_SECONDS,
      decimals: 1,
      weighting: 'A',
    }),
    request(stationPath('harmonica', siteName, from, now), token, {
      sampling: HARMONICA_SAMPLING_SECONDS,
    }).then(
      (body) => latestHarmonica(body),
      (err) => {
        logger.debug(`Harmonica index unavailable for ${siteName}: ${err.message}`);
        return null;
      },
    ),
  ]);
  const levels = latestLevels(levelsBody);
  if (!levels) {
    return null;
  }
  return { siteName, ...levels, harmonica: harmonicaResult };
}

/** Great-circle distance in kilometers. */
export function distanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/**
 * The active station nearest to a position, or null when none is located.
 */
export function nearestSite(sites, latitude, longitude) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of sites) {
    if (!site.active || site.latitude === null || site.longitude === null) {
      continue;
    }
    const distance = distanceKm(latitude, longitude, site.latitude, site.longitude);
    if (distance < bestDistance) {
      best = site;
      bestDistance = distance;
    }
  }
  return best;
}
