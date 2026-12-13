// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Access token of the Rumeur platform (secret, never logged).
  api_token: '',
  // Station identifiers (site names), separated by commas or new lines. Empty:
  // the station nearest to each located house of Gladys.
  stations: '',
  // LAeq level, in dB(A), above which the noise is considered high (scene
  // triggers and dashboard colors). 65 dB(A) is a busy street in daytime.
  noise_threshold: 65,
  // Seconds between two reads of a station. The platform aggregates the
  // levels per 15 minutes: polling faster brings nothing new. Gladys polls at
  // most once a minute: slower intervals are applied by skipping polls (see
  // createPoller in src/devices/index.js).
  poll_frequency: 900,
};

const MIN_POLL_FREQUENCY = 300;
const MAX_POLL_FREQUENCY = 3600;

/**
 * Split the `stations` field into unique, trimmed station identifiers.
 * @param {unknown} text
 * @returns {string[]}
 */
export function parseStationList(text) {
  if (typeof text !== 'string') {
    return [];
  }
  const names = text
    .split(/[,;\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

function numberOr(value, fallback) {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const pollFrequency = numberOr(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    api_token: typeof raw.api_token === 'string' ? raw.api_token.trim() : DEFAULT_CONFIG.api_token,
    stations: typeof raw.stations === 'string' ? raw.stations : DEFAULT_CONFIG.stations,
    // Force the types: config may arrive as strings from a form.
    noise_threshold: numberOr(raw.noise_threshold, DEFAULT_CONFIG.noise_threshold),
    poll_frequency: Math.min(MAX_POLL_FREQUENCY, Math.max(MIN_POLL_FREQUENCY, pollFrequency)),
  };
}
