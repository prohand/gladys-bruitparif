import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS, MAX_LISTED_STATIONS, searchSites } from '../src/actions.js';
import { normalizeSite } from '../src/bruitparif.js';
import { StationMonitor } from '../src/devices/index.js';
import { SITES, TOKEN, mockRumeur } from './helpers.js';

const LANGUAGES = ['en', 'fr', 'de', 'es'];

function monitorWith(stations) {
  const monitor = new StationMonitor(createFakeGladys());
  monitor.setConfig({ api_token: TOKEN, stations });
  return monitor;
}

test('searchSites ignores case and accents', () => {
  const sites = SITES.map(normalizeSite);
  assert.deepEqual(
    searchSites(sites, 'PERIPHERIQUE paris').map((site) => site.siteName),
    ['75013-PERIPH-A'],
  );
  assert.equal(searchSites(sites, '').length, 3, 'an empty search lists every station');
});

test('test_connection counts the stations, in every language', async (t) => {
  mockRumeur(t, { sites: SITES });
  const monitor = monitorWith('75013-PERIPH-A');
  await monitor.sync();
  const message = await ACTIONS.test_connection({ monitor, fields: {} });
  assert.deepEqual(Object.keys(message), LANGUAGES);
  assert.match(message.en, /3 stations in the network, 1 followed/);
});

test('test_connection points at unknown identifiers', async (t) => {
  mockRumeur(t, { sites: SITES });
  const message = await ACTIONS.test_connection({ monitor: monitorWith('TYPO-1'), fields: {} });
  assert.match(message.fr, /identifiants inconnus : TYPO-1/);
});

test('test_connection fails visibly on a refused token', async (t) => {
  mockRumeur(t, { sites: 401 });
  await assert.rejects(
    ACTIONS.test_connection({ monitor: monitorWith(''), fields: {} }),
    /HTTP 401/,
  );
});

test('find_stations lists the matching identifiers', async (t) => {
  mockRumeur(t, { sites: SITES });
  const message = await ACTIONS.find_stations({
    monitor: monitorWith(''),
    fields: { search: 'mary' },
  });
  assert.deepEqual(Object.keys(message), LANGUAGES);
  assert.equal(message.en, '77440-MARY-TANCROU — Mary-sur-Marne');
});

test('find_stations caps a long list', async (t) => {
  const many = Array.from({ length: 20 }, (_, i) => ({
    site_name: `S-${i}`,
    description: `Station ${i}`,
    status: 1,
  }));
  mockRumeur(t, { sites: many });
  const message = await ACTIONS.find_stations({ monitor: monitorWith(''), fields: {} });
  assert.equal(message.en.split('\n').length, MAX_LISTED_STATIONS + 1);
  assert.match(message.en, /and 5 more/);
});

test('find_stations says when nothing matches', async (t) => {
  mockRumeur(t, { sites: SITES });
  const message = await ACTIONS.find_stations({
    monitor: monitorWith(''),
    fields: { search: 'zzz' },
  });
  assert.equal(message.en, 'No station matches this search.');
});
