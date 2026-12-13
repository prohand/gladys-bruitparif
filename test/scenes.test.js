import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { StationMonitor } from '../src/devices/index.js';
import { stationExternalId } from '../src/devices/station.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import {
  STALE_AFTER_MS,
  TRIGGERS,
  evaluateMeasurement,
  initialTriggerState,
} from '../src/triggers.js';
import { NOW, SITES, TOKEN, leqBody, mockRumeur } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

const STATION = '75013-PERIPH-A';
const minutes = (n) => n * 60_000;

function measurement(laeq, measuredAt) {
  return { siteName: STATION, measuredAt, laeq, lamax: laeq + 10, lamin: laeq - 10 };
}

// --- Pure evaluation ---------------------------------------------------------

test('the first measurement sets the reference without a threshold event', () => {
  const { state, events } = evaluateMeasurement(
    initialTriggerState(),
    measurement(80, new Date(NOW - minutes(15)).toISOString()),
    { threshold: 65, now: NOW },
  );
  assert.deepEqual(
    events.map((event) => event.key),
    [TRIGGERS.NEW_MEASUREMENT],
  );
  assert.equal(state.aboveThreshold, true);
});

test('crossing the threshold fires one event each way', () => {
  const options = { threshold: 65, now: NOW };
  let state = initialTriggerState();
  const keys = [];
  [60, 70, 72, 64, 63].forEach((level, i) => {
    const result = evaluateMeasurement(
      state,
      measurement(level, new Date(NOW - minutes(75 - i * 15)).toISOString()),
      options,
    );
    state = result.state;
    keys.push(
      ...result.events.map((event) => event.key).filter((key) => key !== TRIGGERS.NEW_MEASUREMENT),
    );
  });
  assert.deepEqual(keys, [TRIGGERS.NOISE_THRESHOLD_EXCEEDED, TRIGGERS.NOISE_BACK_TO_NORMAL]);
});

test('the same period read twice fires nothing', () => {
  const m = measurement(70, new Date(NOW - minutes(15)).toISOString());
  const first = evaluateMeasurement(initialTriggerState(), m, { threshold: 65, now: NOW });
  const second = evaluateMeasurement(first.state, m, { threshold: 65, now: NOW });
  assert.deepEqual(second.events, []);
});

test('a silent station fires station_offline once, then again after it came back', () => {
  const options = { threshold: 65, now: NOW };
  const old = measurement(60, new Date(NOW - STALE_AFTER_MS - minutes(1)).toISOString());
  const first = evaluateMeasurement(initialTriggerState(), old, options);
  assert.deepEqual(
    first.events.map((event) => event.key),
    [TRIGGERS.STATION_OFFLINE],
  );
  assert.equal(first.events[0].data.last_measured_at, old.measuredAt);
  assert.deepEqual(evaluateMeasurement(first.state, null, options).events, [], 'only once');

  const back = evaluateMeasurement(
    first.state,
    measurement(60, new Date(NOW - minutes(15)).toISOString()),
    options,
  );
  assert.equal(back.state.offline, false);
  const again = evaluateMeasurement(back.state, null, options);
  assert.deepEqual(
    again.events.map((event) => event.key),
    [TRIGGERS.STATION_OFFLINE],
  );
});

// --- Through the monitor and the fake Gladys ---------------------------------

async function pollingMonitor(t, levelsByPoll) {
  const gladys = createFakeGladys();
  let now = NOW;
  let poll = 0;
  mockRumeur(t, {
    sites: SITES,
    leq: () => leqBody([levelsByPoll[poll]], new Date(now - minutes(15)).toISOString()),
    harmonica: [],
  });
  const monitor = new StationMonitor(gladys, { now: () => now });
  monitor.setConfig({ api_token: TOKEN, stations: STATION, noise_threshold: 65 });
  await monitor.sync();
  return {
    gladys,
    monitor,
    async pollNext() {
      await monitor.poll(STATION);
      poll += 1;
      now += minutes(15);
    },
  };
}

test('polls fire the declared triggers with the station keys', async (t) => {
  const { gladys, pollNext } = await pollingMonitor(t, [60, 70, 62]);
  await pollNext();
  await pollNext();
  await pollNext();
  const keys = gladys.fake.sceneEvents.map((event) => event.key);
  assert.deepEqual(keys, [
    TRIGGERS.NEW_MEASUREMENT,
    TRIGGERS.NEW_MEASUREMENT,
    TRIGGERS.NOISE_THRESHOLD_EXCEEDED,
    TRIGGERS.NEW_MEASUREMENT,
    TRIGGERS.NOISE_BACK_TO_NORMAL,
  ]);
  const exceeded = gladys.fake.sceneEvents.find(
    (event) => event.key === TRIGGERS.NOISE_THRESHOLD_EXCEEDED,
  );
  assert.deepEqual(exceeded.data, {
    device: stationExternalId(gladys, STATION),
    station: 'Paris 13e - Périphérique',
    level: 70,
    threshold: 65,
  });
});

test('every event data only carries keys its trigger declares', async (t) => {
  const { gladys, pollNext } = await pollingMonitor(t, [60, 70, 62]);
  await pollNext();
  await pollNext();
  await pollNext();
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declarationOf('scene_triggers', key);
    assert.ok(trigger, `trigger "${key}" is not declared`);
    // The core keeps the `fields` keys (filters) and the `variables` keys:
    // any other key would be silently dropped.
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [dataKey, value] of Object.entries(data)) {
      assert.ok(declared.includes(dataKey), `${key}: data.${dataKey} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `${key}: data.${dataKey} primitive`);
    }
  }
});

test('refresh_station returns the declared outputs and fires no trigger', async (t) => {
  const { gladys, monitor } = await pollingMonitor(t, [70]);
  const outputs = await SCENE_ACTIONS.refresh_station({
    monitor,
    fields: { device: stationExternalId(gladys, STATION) },
  });
  assert.equal(outputs.available, true);
  assert.equal(outputs.level, 70);
  assert.equal(outputs.above_threshold, true);
  const declared = keysOf(declarationOf('scene_actions', 'refresh_station').outputs);
  for (const key of Object.keys(outputs)) {
    assert.ok(declared.includes(key), `output "${key}" is not declared, the core would drop it`);
  }
  assert.equal(gladys.fake.sceneEvents.length, 0, 'an action never fires a trigger (no loop)');
  assert.equal(gladys.fake.lastState(`${stationExternalId(gladys, STATION)}:laeq`), 70);
});

test('refresh_station reports a silent station through its output', async (t) => {
  const gladys = createFakeGladys();
  mockRumeur(t, { sites: SITES, leq: { leqs: [] }, harmonica: [] });
  const monitor = new StationMonitor(gladys, { now: () => NOW });
  monitor.setConfig({ api_token: TOKEN, stations: STATION });
  const outputs = await SCENE_ACTIONS.refresh_station({
    monitor,
    fields: { device: stationExternalId(gladys, STATION) },
  });
  assert.deepEqual(outputs, { available: false, above_threshold: false });
});

test('refresh_station refuses a device that is not a station', async () => {
  const monitor = new StationMonitor(createFakeGladys());
  await assert.rejects(
    SCENE_ACTIONS.refresh_station({ monitor, fields: { device: 'ext:other:x' } }),
    /Not a Bruitparif station/,
  );
});
