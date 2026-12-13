import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WIDGET_COLORS, validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { StationMonitor } from '../src/devices/index.js';
import { stationExternalId } from '../src/devices/station.js';
import {
  NOISE_OVERVIEW_WIDGET,
  WIDGETS,
  WIDGET_ACTIONS,
  levelColor,
  refreshWidgets,
} from '../src/widgets.js';
import { NOW, SITES, TOKEN, leqBody, mockRumeur } from './helpers.js';

const widget = WIDGETS[NOISE_OVERVIEW_WIDGET];
const STATIONS = SITES.map((site) => site.site_name).join(',');

async function readyMonitor(t, stations = STATIONS) {
  mockRumeur(t, { sites: SITES, leq: leqBody([66.2]), harmonica: [{ harmonica: 5 }] });
  const gladys = createFakeGladys();
  const monitor = new StationMonitor(gladys, { now: () => NOW });
  monitor.setConfig({ api_token: TOKEN, stations, noise_threshold: 65 });
  await monitor.sync();
  return { gladys, monitor };
}

const featureIds = (monitor) =>
  new Set(
    monitor
      .buildDiscoveredDevices()
      .flatMap((device) => device.features.map((feature) => feature.external_id)),
  );

test('the overview of all stations is rendered exactly as sent', async (t) => {
  const { monitor } = await readyMonitor(t);
  await monitor.refreshAll();
  const content = await widget.get({ monitor, settings: {}, language: 'fr' });
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((component) => component.type === 'status');
  assert.equal(status.items.length, 3);
  assert.equal(status.items[0].value, '66.2 dB(A)');
  assert.equal(status.items[0].color, WIDGET_COLORS.DANGER);
});

test('the overview of one station is rendered exactly as sent', async (t) => {
  const { gladys, monitor } = await readyMonitor(t);
  await monitor.refreshAll();
  const content = await widget.get({
    monitor,
    settings: { device: stationExternalId(gladys, '75013-PERIPH-A') },
    language: 'en',
  });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].text, 'Paris 13e - Périphérique');
});

test('many stations stay within the content budget', async (t) => {
  const many = Array.from({ length: 12 }, (_, i) => `STATION-${i}`).join(',');
  const { monitor } = await readyMonitor(t, many);
  const content = await widget.get({ monitor, settings: {}, language: 'en' });
  assert.deepEqual(validateWidgetContent(content), []);
});

test('without a station, the widget explains what to do', async (t) => {
  mockRumeur(t, { sites: SITES });
  const monitor = new StationMonitor(createFakeGladys());
  const content = await widget.get({ monitor, settings: {}, language: 'en' });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.length, 1);
  assert.equal(content.components[0].type, 'text');
});

test('the live tiles and charts reference features the integration publishes', async (t) => {
  const { gladys, monitor } = await readyMonitor(t);
  const ids = featureIds(monitor);
  for (const settings of [{}, { device: stationExternalId(gladys, '77440-MARY-TANCROU') }]) {
    const content = await widget.get({ monitor, settings, language: 'en' });
    const bound = content.components.flatMap((c) => [
      c.device_feature,
      ...(c.device_features ?? []),
    ]);
    for (const id of bound.filter(Boolean)) {
      assert.ok(ids.has(id), `unknown feature ${id}`);
    }
  }
});

test('the refresh button reads the stations and answers a short toast', async (t) => {
  const { gladys, monitor } = await readyMonitor(t);
  const content = await widget.get({ monitor, settings: {}, language: 'en' });
  const button = content.components.find((c) => c.type === 'button');
  const message = await widget.action({
    monitor,
    actionKey: button.action.key,
    params: button.action.params,
  });
  assert.equal(message.en, '3 station(s) refreshed.');
  assert.ok(Object.values(message).every((text) => text.length <= 200));
  assert.ok(gladys.fake.states.length > 0, 'the states are published');
  assert.equal(gladys.fake.sceneEvents.length, 0, 'a widget action fires no trigger');

  const single = await widget.action({
    monitor,
    actionKey: WIDGET_ACTIONS.REFRESH,
    params: { device: stationExternalId(gladys, '75013-PERIPH-A') },
  });
  assert.equal(single.en, '1 station(s) refreshed.');
});

test('an unknown widget action fails with a readable message', async () => {
  const monitor = new StationMonitor(createFakeGladys());
  await assert.rejects(
    widget.action({ monitor, actionKey: 'nope', params: {} }),
    /Unknown widget action: nope/,
  );
});

test('levelColor compares a level with the threshold', () => {
  assert.equal(levelColor(70, 65), WIDGET_COLORS.DANGER);
  assert.equal(levelColor(62, 65), WIDGET_COLORS.WARNING);
  assert.equal(levelColor(50, 65), WIDGET_COLORS.SUCCESS);
  assert.equal(levelColor(undefined, 65), WIDGET_COLORS.NEUTRAL);
});

test('refreshWidgets nudges every declared widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, [NOISE_OVERVIEW_WIDGET]);
});
