import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { STATUS_MESSAGES, StationMonitor, createPoller } from '../src/devices/index.js';
import {
  FEATURE,
  buildStationDevice,
  measurementStates,
  siteNameOf,
  stationExternalId,
} from '../src/devices/station.js';
import { NOW, SITES, TOKEN, leqBody, mockRumeur } from './helpers.js';

const STATION = '75013-PERIPH-A';

function createMonitor(config = {}, fakeOptions = {}) {
  const gladys = createFakeGladys(fakeOptions);
  let now = NOW;
  const monitor = new StationMonitor(gladys, { now: () => now });
  monitor.setConfig({ api_token: TOKEN, stations: STATION, ...config });
  return {
    gladys,
    monitor,
    advance: (ms) => {
      now += ms;
    },
  };
}

test('a station device carries noise sensors with every column Gladys needs', () => {
  // Gladys stores name, min, max, read_only and has_feedback NOT NULL: a
  // missing one fails when the user clicks "Add" (HTTP 422).
  const gladys = createFakeGladys();
  const device = buildStationDevice(gladys, { siteName: STATION, name: 'Paris 13e' });
  assert.equal(device.name, 'Bruitparif Paris 13e');
  assert.equal(device.external_id, stationExternalId(gladys, STATION));
  assert.equal(device.should_poll, true);
  assert.ok(Object.values(DEVICE_POLL_FREQUENCIES).includes(device.poll_frequency));
  assert.deepEqual(
    device.features.map((feature) => feature.external_id),
    Object.values(FEATURE).map((key) => `${device.external_id}:${key}`),
  );
  for (const feature of device.features) {
    const where = `${device.name} / ${feature.name}`;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), `${where}: range`);
    assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
    assert.equal(feature.read_only, true, `${where}: a sensor is read-only`);
    assert.equal(feature.has_feedback, false, `${where}: has_feedback`);
    assert.equal(feature.category, DEVICE_FEATURE_CATEGORIES.NOISE_SENSOR);
    assert.equal(feature.type, DEVICE_FEATURE_TYPES.SENSOR.DECIMAL);
  }
  const laeq = device.features.find((feature) => feature.external_id.endsWith(':laeq'));
  assert.equal(laeq.unit, DEVICE_FEATURE_UNITS.DECIBEL);
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does.
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices([
    buildStationDevice(gladys, { siteName: STATION, name: 'Paris 13e' }),
  ]);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('siteNameOf routes an external_id back to its station', () => {
  const gladys = createFakeGladys();
  assert.equal(siteNameOf(gladys, stationExternalId(gladys, STATION)), STATION);
  assert.equal(siteNameOf(gladys, 'ext:other:thing'), null);
  assert.equal(siteNameOf(gladys, undefined), null);
});

test('measurementStates skips the values the station did not report', () => {
  const gladys = createFakeGladys();
  const states = measurementStates(gladys, {
    siteName: STATION,
    measuredAt: '2026-12-13T19:45:00.000Z',
    laeq: 61,
    lamax: null,
    lamin: 50,
    harmonica: null,
  });
  assert.deepEqual(
    states.map((state) => state.device_feature_external_id.split(':').at(-1)),
    ['laeq', 'lamin'],
  );
  assert.ok(states.every((state) => state.created_at === '2026-12-13T19:45:00.000Z'));
});

test('sync publishes the configured stations with their labels', async (t) => {
  mockRumeur(t, { sites: SITES });
  const { gladys, monitor } = createMonitor({ stations: `${STATION}, 77440-MARY-TANCROU` });
  await monitor.sync();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['Bruitparif Paris 13e - Périphérique', 'Bruitparif Mary-sur-Marne'],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('without stations, sync follows the station nearest to each located house', async (t) => {
  mockRumeur(t, { sites: SITES });
  const { gladys, monitor } = createMonitor(
    { stations: '' },
    {
      houses: [
        { id: '1', name: 'Home', selector: 'home', latitude: 48.83, longitude: 2.35 },
        { id: '2', name: 'Flat', selector: 'flat', latitude: 48.84, longitude: 2.36 },
        { id: '3', name: 'Barn', selector: 'barn', latitude: null, longitude: null },
      ],
    },
  );
  await monitor.sync();
  assert.deepEqual(
    monitor.stations.map((station) => station.siteName),
    [STATION],
    'one station for two houses next to it, none for the unlocated one',
  );
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('without a station nor a located house, sync says what to do', async (t) => {
  mockRumeur(t, { sites: SITES });
  const { gladys, monitor } = createMonitor({ stations: '' });
  await monitor.sync();
  assert.equal(gladys.fake.discoveredDevices.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.deepEqual(gladys.fake.connectionStatus.message, STATUS_MESSAGES.NO_STATION);
});

test('without a token, sync publishes nothing and asks for it', async (t) => {
  const calls = mockRumeur(t, { sites: SITES });
  const { gladys, monitor } = createMonitor({ api_token: '' });
  await monitor.sync();
  assert.equal(calls.length, 0);
  assert.equal(gladys.fake.discoveredDevices.length, 0);
  assert.deepEqual(gladys.fake.connectionStatus.message, STATUS_MESSAGES.MISSING_TOKEN);
});

test('a refused token is reported, the configured stations are still published', async (t) => {
  mockRumeur(t, { sites: 401 });
  const { gladys, monitor } = createMonitor();
  await monitor.sync();
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.deepEqual(gladys.fake.connectionStatus.message, STATUS_MESSAGES.TOKEN_REJECTED);
});

test('a read publishes the states of a new period once', async (t) => {
  mockRumeur(t, { sites: SITES, leq: leqBody([60, 62.5]), harmonica: [{ harmonica: 6 }] });
  const { gladys, monitor } = createMonitor();
  await monitor.sync();
  const id = stationExternalId(gladys, STATION);

  await monitor.refresh(STATION);
  assert.equal(gladys.fake.lastState(`${id}:laeq`), 62.5);
  assert.equal(gladys.fake.lastState(`${id}:lamax`), 74.5);
  assert.equal(gladys.fake.lastState(`${id}:harmonica`), 6);
  const count = gladys.fake.states.length;

  await monitor.refresh(STATION);
  assert.equal(gladys.fake.states.length, count, 'the same period is not sent again');

  monitor.forget(id);
  await monitor.refresh(STATION);
  assert.equal(gladys.fake.states.length, count * 2, 're-sent once the device is created');
});

test('the poller reads a station at the refresh interval of the config', async (t) => {
  mockRumeur(t, { sites: SITES, leq: leqBody([60]), harmonica: [] });
  const { gladys, monitor, advance } = createMonitor({ poll_frequency: 900 });
  await monitor.sync();
  const pollDevice = createPoller(monitor);
  const device = { external_id: stationExternalId(gladys, STATION) };

  assert.equal(await pollDevice(device), true, 'the first poll reads');
  for (let minute = 1; minute < 15; minute += 1) {
    advance(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await pollDevice(device), false, `skipped at ${minute} min`);
  }
  // Gladys' tick may land a little early: the read is still due.
  advance(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50);
  assert.equal(await pollDevice(device), true, 'read again at 15 min');
});

test('the poller retries a failed read at the next poll', async (t) => {
  mockRumeur(t, { sites: SITES, leq: 503, harmonica: [] });
  const { gladys, monitor, advance } = createMonitor();
  await monitor.sync();
  const pollDevice = createPoller(monitor);
  const device = { external_id: stationExternalId(gladys, STATION) };

  await assert.rejects(pollDevice(device), /HTTP 503/);
  assert.deepEqual(gladys.fake.connectionStatus.message, STATUS_MESSAGES.UNREACHABLE);

  mockRumeur(t, { sites: SITES, leq: leqBody([60]), harmonica: [] });
  advance(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(await pollDevice(device), true, 'not delayed by the failure');
  assert.equal(gladys.fake.connectionStatus.connected, true, 'the connection is back');
});

test('the poller ignores a device that is not a station', async () => {
  const { monitor } = createMonitor();
  const pollDevice = createPoller(monitor);
  assert.equal(await pollDevice({ external_id: 'does-not-exist' }), false);
});
