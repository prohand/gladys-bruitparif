// -----------------------------------------------------------------------------
// Station registry and monitor.
//
// The integration publishes one device per followed Bruitparif station (see
// ./station.js). The StationMonitor keeps what the integration knows at run
// time:
//   - the stations of the network (the `sites` list of the Rumeur platform);
//   - the followed stations: the ones the user typed in the configuration,
//     or else the station nearest to each located house of Gladys;
//   - the last measurement of each station, for the widget and the actions;
//   - the trigger state of each station, to fire one event per transition.
//
// Two read paths, on purpose:
//   - poll(): the periodic read Gladys drives. Publishes the new states AND
//     fires the scene triggers;
//   - refresh(): an on-demand read (scene action, widget button, manifest
//     action). Publishes the new states but NEVER fires a trigger: a scene
//     bound to the event would loop through the integration. The next poll
//     still evaluates the measurement, so no transition is lost.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { fetchLatestMeasurement, fetchSites, nearestSite } from '../bruitparif.js';
import { normalizeConfig, parseStationList } from '../config.js';
import { evaluateMeasurement, initialTriggerState } from '../triggers.js';
import { buildStationDevice, measurementStates, siteNameOf, stationExternalId } from './station.js';

export { siteNameOf, stationExternalId } from './station.js';

const logger = createLogger({ name: 'stations' });

// Status messages shown in the Configuration screen.
export const STATUS_MESSAGES = {
  MISSING_TOKEN: {
    en: 'Enter your Rumeur access token to start the measurements.',
    fr: "Saisissez votre jeton d'accès Rumeur pour démarrer les mesures.",
    de: 'Geben Sie Ihr Rumeur-Zugangstoken ein, um die Messungen zu starten.',
    es: 'Introduzca su token de acceso Rumeur para iniciar las mediciones.',
  },
  TOKEN_REJECTED: {
    en: 'Bruitparif refused the access token: check it in the configuration.',
    fr: "Bruitparif a refusé le jeton d'accès : vérifiez-le dans la configuration.",
    de: 'Bruitparif hat das Zugangstoken abgelehnt: Prüfen Sie es in der Konfiguration.',
    es: 'Bruitparif rechazó el token de acceso: compruébelo en la configuración.',
  },
  UNREACHABLE: {
    en: 'The Bruitparif platform cannot be reached for now, retrying later.',
    fr: 'La plateforme Bruitparif est injoignable pour le moment, nouvel essai plus tard.',
    de: 'Die Bruitparif-Plattform ist derzeit nicht erreichbar, neuer Versuch später.',
    es: 'La plataforma Bruitparif no está disponible por ahora, se reintentará más tarde.',
  },
  NO_STATION: {
    en: 'No station to follow: list station identifiers, or locate your house in Gladys.',
    fr: 'Aucune station à suivre : indiquez des identifiants de station, ou localisez votre maison dans Gladys.',
    de: 'Keine Station zu verfolgen: Geben Sie Stationskennungen an oder verorten Sie Ihr Haus in Gladys.',
    es: 'Ninguna estación que seguir: indique identificadores de estación o ubique su casa en Gladys.',
  },
};

const isAuthError = (err) => err?.status === 401 || err?.status === 403;

export class StationMonitor {
  /**
   * @param {object} gladys the SDK client (or the fake Gladys in the tests)
   * @param {{ now?: () => number }} [options]
   */
  constructor(gladys, { now = () => Date.now() } = {}) {
    this.gladys = gladys;
    this.now = now;
    this.config = normalizeConfig();
    /** @type {Map<string, object>} every station of the network */
    this.sites = new Map();
    /** @type {Array<{ siteName: string, name: string }>} followed stations */
    this.stations = [];
    /** @type {Map<string, object>} last measurement per station */
    this.measurements = new Map();
    /** @type {Map<string, string>} measuredAt of the last published states */
    this.publishedAt = new Map();
    /** @type {Map<string, object>} trigger state per station */
    this.triggerStates = new Map();
    this.connected = null;
  }

  setConfig(config) {
    this.config = normalizeConfig(config);
  }

  /** The label of a station: its description, or its identifier. */
  stationName(siteName) {
    return (
      this.stations.find((station) => station.siteName === siteName)?.name ??
      this.sites.get(siteName)?.name ??
      siteName
    );
  }

  /** Report the connection to the Bruitparif platform, only when it changes. */
  async setConnected(connected, message) {
    const key = connected ? 'ok' : JSON.stringify(message ?? null);
    if (this.connected === key) {
      return;
    }
    this.connected = key;
    await this.gladys.setConnectionStatus(connected, message).catch((err) => {
      logger.warn(`Could not report the connection status: ${err.message}`);
    });
  }

  async reportError(err) {
    logger.warn(`Rumeur API error: ${err.message}`);
    await this.setConnected(
      false,
      isAuthError(err) ? STATUS_MESSAGES.TOKEN_REJECTED : STATUS_MESSAGES.UNREACHABLE,
    );
  }

  /** Fetch the list of the stations of the network. */
  async loadSites() {
    const sites = await fetchSites(this.config.api_token);
    this.sites = new Map(sites.map((site) => [site.siteName, site]));
    return sites;
  }

  /**
   * The stations to follow: the identifiers of the configuration, or else the
   * active station nearest to each located house.
   */
  async resolveStations() {
    const configured = parseStationList(this.config.stations);
    if (configured.length > 0) {
      return configured.map((siteName) => {
        const site = this.sites.get(siteName);
        if (!site && this.sites.size > 0) {
          logger.warn(`Unknown station "${siteName}": check its identifier`);
        }
        return { siteName, name: site?.name ?? siteName };
      });
    }
    let houses = [];
    try {
      houses = await this.gladys.getHouses();
    } catch (err) {
      logger.warn(`Could not read the houses: ${err.message}`);
    }
    const sites = [...this.sites.values()];
    const nearest = new Map();
    for (const house of houses) {
      if (house.latitude === null || house.longitude === null) {
        continue;
      }
      const site = nearestSite(sites, house.latitude, house.longitude);
      if (site) {
        nearest.set(site.siteName, { siteName: site.siteName, name: site.name });
      }
    }
    return [...nearest.values()];
  }

  /** The discovery payload: one device per followed station. */
  buildDiscoveredDevices() {
    return this.stations.map((station) => buildStationDevice(this.gladys, station));
  }

  /**
   * (Re)load the stations and publish the devices. Called on connection, on a
   * configuration change and on a scan request.
   */
  async sync() {
    if (!this.config.api_token) {
      this.stations = [];
      await this.gladys.publishDiscoveredDevices([]);
      await this.setConnected(false, STATUS_MESSAGES.MISSING_TOKEN);
      return;
    }
    let sitesLoaded = true;
    try {
      await this.loadSites();
    } catch (err) {
      sitesLoaded = false;
      await this.reportError(err);
    }
    this.stations = await this.resolveStations();
    await this.gladys.publishDiscoveredDevices(this.buildDiscoveredDevices());
    if (!sitesLoaded) {
      return;
    }
    if (this.stations.length === 0) {
      await this.setConnected(false, STATUS_MESSAGES.NO_STATION);
      return;
    }
    await this.setConnected(true);
    logger.info(`Following ${this.stations.length} station(s)`);
  }

  /**
   * Read the latest measurement of a station and publish its new states.
   * Resolves the measurement, or null when the station published nothing
   * lately. Throws when the platform cannot be read.
   */
  async read(siteName) {
    let measurement;
    try {
      measurement = await fetchLatestMeasurement(
        this.config.api_token,
        siteName,
        new Date(this.now()),
      );
    } catch (err) {
      await this.reportError(err);
      throw err;
    }
    if (this.stations.length > 0) {
      await this.setConnected(true);
    }
    if (!measurement) {
      return null;
    }
    this.measurements.set(siteName, measurement);
    if (this.publishedAt.get(siteName) !== measurement.measuredAt) {
      await this.gladys.publishStates(measurementStates(this.gladys, measurement));
      this.publishedAt.set(siteName, measurement.measuredAt);
    }
    return measurement;
  }

  /** On-demand read: publishes the states, never fires a trigger. */
  async refresh(siteName) {
    return this.read(siteName);
  }

  /** Read every followed station on demand; resolves the number read. */
  async refreshAll() {
    const results = await Promise.allSettled(
      this.stations.map((station) => this.refresh(station.siteName)),
    );
    return results.filter((result) => result.status === 'fulfilled' && result.value).length;
  }

  /** Periodic read: publishes the states and fires the scene triggers. */
  async poll(siteName) {
    const measurement = await this.read(siteName);
    const previous = this.triggerStates.get(siteName) ?? initialTriggerState();
    const { state, events } = evaluateMeasurement(previous, measurement, {
      threshold: this.config.noise_threshold,
      now: this.now(),
    });
    this.triggerStates.set(siteName, state);
    for (const event of events) {
      await this.gladys.publishSceneEvent(event.key, {
        device: stationExternalId(this.gladys, siteName),
        station: this.stationName(siteName),
        ...event.data,
      });
    }
    return measurement;
  }

  /**
   * Gladys created (or updated) a device: it dropped the states sent before,
   * so the next read publishes the current measurement again.
   */
  forget(externalId) {
    const siteName = siteNameOf(this.gladys, externalId);
    if (siteName) {
      this.publishedAt.delete(siteName);
    }
  }
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 900 s interval does not slip to 960 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher: route the poll of a station device to the
 * monitor, at the refresh interval the user chose (`poll_frequency` config,
 * in seconds).
 *
 * Gladys polls a device at a fixed pace, read once when the device is created
 * and at most once a minute (DEVICE_POLL_FREQUENCIES). The devices declare
 * that minute, and the slower interval of the config is applied here by
 * skipping the polls in between: the user can change it at any time, without
 * re-creating the devices.
 *
 * Resolves `true` when the station was read, `false` when the poll was
 * skipped. A read that throws is retried at the next poll.
 */
export function createPoller(monitor) {
  const lastReads = new Map();
  return async function pollDevice(device) {
    const siteName = siteNameOf(monitor.gladys, device.external_id);
    if (!siteName) {
      return false;
    }
    const now = monitor.now();
    const lastRead = lastReads.get(siteName);
    if (
      lastRead !== undefined &&
      now - lastRead < monitor.config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await monitor.poll(siteName);
    lastReads.set(siteName, now);
    return true;
  };
}
