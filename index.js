// -----------------------------------------------------------------------------
// Entry point of the Bruitparif integration for Gladys.
//
// Role of this file: wire the SDK to the station monitor (src/devices/). It
// holds NO measurement logic. It only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects, loads the stations and publishes their devices.
//
// Environment variables provided by the Gladys supervisor to the container
// (GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR)
// are read by the SDK: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { StationMonitor, createPoller } from './src/devices/index.js';
import { ACTIONS } from './src/actions.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const monitor = new StationMonitor(gladys);

// Load the stations, publish their devices, then nudge the dashboards.
async function syncStations() {
  await monitor.sync();
  refreshWidgets(gladys);
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the followed stations');
  await syncStations();
});

// --- Polling: Gladys asks to refresh a station --------------------------------
// Gladys polls the station devices once a minute; the poller reads them at
// the interval the user chose in the config, and fires the scene triggers.
const pollDevice = createPoller(monitor);
gladys.onPoll(async (device) => {
  if (await pollDevice(device)) {
    // The status rows of the widget follow the last measurements.
    refreshWidgets(gladys);
  }
});

// Gladys drops the states sent before a device exists: send them again.
gladys.onDeviceCreated((device) => monitor.forget(device.external_id));

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const [actionKey, handler] of Object.entries(ACTIONS)) {
  gladys.onAction(actionKey, (fields) => handler({ monitor, fields }));
}

// --- Scene actions: operations a scene author placed in a scene -------------
// Scene TRIGGERS need no handler: the monitor fires them on a poll.
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler({ monitor, fields }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get({ monitor, ...request }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action({ monitor, actionKey, params, settings }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  monitor.setConfig(normalizeConfig(newConfig));
  await syncStations();
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    // Gladys may have restarted: report the connection status again.
    monitor.connected = null;
    monitor.setConfig(normalizeConfig(await gladys.getConfig()));
    await syncStations();
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Logs der Integration.',
        es: 'La inicialización falló, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Bruitparif integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
