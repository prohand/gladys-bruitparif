import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BruitparifError,
  fetchLatestMeasurement,
  fetchSites,
  formatApiDate,
  latestHarmonica,
  latestLevels,
  nearestSite,
  normalizeSite,
  parseTimestamp,
} from '../src/bruitparif.js';
import { NOW, SITES, TOKEN, leqBody, mockRumeur } from './helpers.js';

test('formatApiDate writes ISO 8601 with microseconds and an offset', () => {
  assert.equal(
    formatApiDate(new Date('2026-12-13T20:00:00.123Z')),
    '2026-12-13T20:00:00.123000+00:00',
  );
});

test('parseTimestamp reads ISO strings and epochs in seconds or milliseconds', () => {
  const iso = '2026-12-13T19:45:00.000Z';
  assert.equal(parseTimestamp('2026-12-13T19:45:00+00:00'), iso);
  assert.equal(parseTimestamp(Date.parse(iso) / 1000), iso);
  assert.equal(parseTimestamp(Date.parse(iso)), iso);
  assert.equal(parseTimestamp('not a date'), null);
  assert.equal(parseTimestamp(null), null);
});

test('normalizeSite keeps the identifier, the label and the position', () => {
  assert.deepEqual(normalizeSite(SITES[0]), {
    siteName: '75013-PERIPH-A',
    name: 'Paris 13e - Périphérique',
    address: 'Boulevard périphérique, Paris',
    latitude: 48.8205,
    longitude: 2.3631,
    active: true,
  });
  assert.equal(normalizeSite({ site_name: 'X' }).name, 'X', 'falls back to the identifier');
  assert.equal(normalizeSite({ description: 'no id' }), null);
});

test('fetchSites lists the stations and sends the token', async (t) => {
  const calls = mockRumeur(t, { sites: SITES });
  const sites = await fetchSites(TOKEN);
  assert.equal(sites.length, 3);
  assert.equal(calls[0].searchParams.get('token'), TOKEN);
});

test('a request without a token fails without calling the network', async (t) => {
  const calls = mockRumeur(t, { sites: SITES });
  await assert.rejects(
    fetchSites(''),
    (err) => err instanceof BruitparifError && err.status === 401,
  );
  assert.equal(calls.length, 0);
});

test('an HTTP error carries its status', async (t) => {
  mockRumeur(t, { sites: 403 });
  await assert.rejects(fetchSites(TOKEN), (err) => err.status === 403);
});

test('a network failure is reported as a BruitparifError', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('getaddrinfo ENOTFOUND');
  });
  await assert.rejects(
    fetchSites(TOKEN),
    (err) => err instanceof BruitparifError && /unreachable/.test(err.message),
  );
});

test('latestLevels picks the last complete period', () => {
  const body = leqBody([60.1, 62.4, null]);
  assert.deepEqual(latestLevels(body), {
    measuredAt: '2026-12-13T19:30:00.000Z',
    laeq: 62.4,
    lamax: 74.4,
    lamin: 54.4,
  });
  assert.equal(latestLevels({ leqs: [] }), null);
  assert.equal(latestLevels(undefined), null);
});

test('latestHarmonica picks the last index', () => {
  assert.equal(
    latestHarmonica([
      { ts: 1, harmonica: 4.2 },
      { ts: 2, harmonica: null },
    ]),
    4.2,
  );
  assert.equal(latestHarmonica([]), null);
});

test('fetchLatestMeasurement reads the levels and the Harmonica index of a station', async (t) => {
  const calls = mockRumeur(t, {
    leq: leqBody([58, 61.5]),
    harmonica: [{ ts: '2026-12-13T19:00:00Z', harmonica: 5.5, background: 3, event: 2 }],
  });
  const measurement = await fetchLatestMeasurement(TOKEN, '75013-PERIPH-A', new Date(NOW));
  assert.deepEqual(measurement, {
    siteName: '75013-PERIPH-A',
    measuredAt: '2026-12-13T19:45:00.000Z',
    laeq: 61.5,
    lamax: 73.5,
    lamin: 53.5,
    harmonica: 5.5,
  });
  const leqCall = calls.find((url) => url.pathname.startsWith('/leq/'));
  assert.equal(leqCall.searchParams.get('sampling'), '900');
  assert.equal(leqCall.searchParams.get('weighting'), 'A');
  assert.match(
    decodeURIComponent(leqCall.pathname),
    /\/leq\/75013-PERIPH-A\/2026-12-13T17:00:00\.000000\+00:00\/2026-12-13T20:00:00\.000000\+00:00$/,
  );
});

test('fetchLatestMeasurement still returns the levels without the Harmonica index', async (t) => {
  mockRumeur(t, { leq: leqBody([58]), harmonica: 500 });
  const measurement = await fetchLatestMeasurement(TOKEN, '75013-PERIPH-A', new Date(NOW));
  assert.equal(measurement.laeq, 58);
  assert.equal(measurement.harmonica, null);
});

test('fetchLatestMeasurement resolves null for a silent station', async (t) => {
  mockRumeur(t, { leq: { leqs: [] }, harmonica: [] });
  assert.equal(await fetchLatestMeasurement(TOKEN, '75013-PERIPH-A', new Date(NOW)), null);
});

test('nearestSite picks the nearest ACTIVE station', () => {
  const sites = SITES.map(normalizeSite);
  // Near the inactive station of Hauts-de-Seine: the Paris one wins.
  assert.equal(nearestSite(sites, 48.89, 2.2).siteName, '75013-PERIPH-A');
  assert.equal(nearestSite(sites, 49.0, 3.0).siteName, '77440-MARY-TANCROU');
  assert.equal(nearestSite([], 48.8, 2.3), null);
});
