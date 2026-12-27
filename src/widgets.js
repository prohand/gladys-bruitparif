// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// The manifest `widgets` field declares the identity of the widget (key,
// label, icon, per-instance `settings`); at runtime the integration returns a
// DECLARATIVE content the core renders with its own theme. No HTML, no CSS.
//
// `noise_overview` shows the ambient noise of the followed stations: live
// tiles and a history chart bound to the device features (they follow the
// published states with no refresh), a status list comparing the last
// levels with the threshold, and a refresh button.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get({ monitor, settings, language }): the content, registered by
//     index.js with `gladys.onWidgetGet(key, ...)`;
//   - action({ monitor, actionKey, params }): a tapped `button`, registered
//     with `gladys.onWidgetAction`.
// The contents are checked in the tests with `validateWidgetContent`.
// -----------------------------------------------------------------------------

import {
  createLogger,
  WIDGET_BUTTON_STYLES,
  WIDGET_CHART_INTERVALS,
  WIDGET_CHART_TYPES,
  WIDGET_COLORS,
} from '@gladysassistant/integration-sdk';
import { siteNameOf } from './devices/index.js';
import { FEATURE, stationIds } from './devices/station.js';
import { dateFormatter } from './dateFormatter.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const NOISE_OVERVIEW_WIDGET = 'noise_overview';

// Keys of the `button` actions the content declares.
export const WIDGET_ACTIONS = { REFRESH: 'refresh' };

// Content budget of the core.
// At most 8 components: 5 tiles + chart + status + button.
const MAX_TILES = 5;
const MAX_CHART_SERIES = 4;
const MAX_STATUS_ITEMS = 10;

// Below the threshold by less than this, the level shows as a warning.
const WARNING_MARGIN_DB = 5;

const UNIT = 'dB(A)';

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The color of a level compared with the threshold. */
export function levelColor(level, threshold) {
  if (!Number.isFinite(level)) {
    return WIDGET_COLORS.NEUTRAL;
  }
  if (level >= threshold) {
    return WIDGET_COLORS.DANGER;
  }
  if (level >= threshold - WARNING_MARGIN_DB) {
    return WIDGET_COLORS.WARNING;
  }
  return WIDGET_COLORS.SUCCESS;
}

/** The time of a measurement, in the Paris time zone, in the viewer's language. */
export function formatTime(iso, language) {
  const options = { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' };
  try {
    return dateFormatter(language || 'en', options).format(new Date(iso));
  } catch {
    return dateFormatter('en', options).format(new Date(iso));
  }
}

const TEXTS = {
  noStation: {
    en: 'No station followed yet: complete the Bruitparif configuration.',
    fr: "Aucune station suivie pour l'instant : complétez la configuration Bruitparif.",
    de: 'Noch keine Station verfolgt: Vervollständigen Sie die Bruitparif-Konfiguration.',
    es: 'Aún no se sigue ninguna estación: complete la configuración de Bruitparif.',
  },
  chartTitle: {
    en: 'Noise level (LAeq)',
    fr: 'Niveau sonore (LAeq)',
    de: 'Lärmpegel (LAeq)',
    es: 'Nivel sonoro (LAeq)',
  },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  lastMeasurement: {
    en: 'Last measurement',
    fr: 'Dernière mesure',
    de: 'Letzte Messung',
    es: 'Última medición',
  },
  threshold: { en: 'Threshold', fr: 'Seuil', de: 'Schwelle', es: 'Umbral' },
  noData: { en: 'No data', fr: 'Pas de donnée', de: 'Keine Daten', es: 'Sin datos' },
  harmonica: {
    en: 'Harmonica index',
    fr: 'Indice Harmonica',
    de: 'Harmonica-Index',
    es: 'Índice Harmonica',
  },
};

/** Status rows of a single station: last time, level against the threshold. */
function singleStationStatus(monitor, siteName, language) {
  const measurement = monitor.measurements.get(siteName);
  const threshold = monitor.config.noise_threshold;
  return [
    {
      label: TEXTS.lastMeasurement,
      icon: 'clock',
      value: measurement ? formatTime(measurement.measuredAt, language) : TEXTS.noData,
      color: measurement ? WIDGET_COLORS.NEUTRAL : WIDGET_COLORS.WARNING,
    },
    {
      label: TEXTS.threshold,
      icon: 'volume-2',
      value: `${threshold} ${UNIT}`,
      color: levelColor(measurement?.laeq, threshold),
    },
  ];
}

/** One status row per station: its last level, colored against the threshold. */
function stationsStatus(monitor, stations) {
  const threshold = monitor.config.noise_threshold;
  return stations.slice(0, MAX_STATUS_ITEMS).map((station) => {
    const measurement = monitor.measurements.get(station.siteName);
    return {
      label: truncate(station.name, 40),
      icon: 'volume-2',
      value: measurement ? `${measurement.laeq.toFixed(1)} ${UNIT}` : TEXTS.noData,
      color: levelColor(measurement?.laeq, threshold),
    };
  });
}

function refreshButton(params) {
  return {
    type: 'button',
    label: TEXTS.refresh,
    icon: 'refresh-cw',
    style: WIDGET_BUTTON_STYLES.SECONDARY,
    action: { key: WIDGET_ACTIONS.REFRESH, params },
  };
}

function singleStationContent(monitor, station, language) {
  const ids = stationIds(monitor.gladys, station.siteName);
  return [
    { type: 'text', variant: 'heading', text: truncate(station.name, 40) },
    {
      type: 'value',
      label: 'LAeq 15 min',
      icon: 'volume-2',
      device_feature: ids.feature(FEATURE.LAEQ),
    },
    {
      type: 'value',
      label: 'LAmax 15 min',
      icon: 'trending-up',
      device_feature: ids.feature(FEATURE.LAMAX),
    },
    {
      type: 'value',
      label: TEXTS.harmonica,
      icon: 'activity',
      device_feature: ids.feature(FEATURE.HARMONICA),
    },
    {
      type: 'chart',
      title: TEXTS.chartTitle,
      unit: UNIT,
      chart_type: WIDGET_CHART_TYPES.AREA,
      interval: WIDGET_CHART_INTERVALS.LAST_DAY,
      device_features: [ids.feature(FEATURE.LAEQ)],
    },
    { type: 'status', items: singleStationStatus(monitor, station.siteName, language) },
    refreshButton({ device: ids.device }),
  ];
}

function allStationsContent(monitor) {
  const { stations } = monitor;
  const laeqOf = (station) => stationIds(monitor.gladys, station.siteName).feature(FEATURE.LAEQ);
  return [
    ...stations.slice(0, MAX_TILES).map((station) => ({
      type: 'value',
      label: truncate(station.name, 24),
      icon: 'volume-2',
      device_feature: laeqOf(station),
    })),
    {
      type: 'chart',
      title: TEXTS.chartTitle,
      unit: UNIT,
      chart_type: WIDGET_CHART_TYPES.LINE,
      interval: WIDGET_CHART_INTERVALS.LAST_DAY,
      device_features: stations.slice(0, MAX_CHART_SERIES).map(laeqOf),
    },
    { type: 'status', items: stationsStatus(monitor, stations) },
    refreshButton({}),
  ];
}

export const WIDGETS = {
  [NOISE_OVERVIEW_WIDGET]: {
    // `settings.device` is the station picked for this widget instance (a
    // `"source": "devices"` select), empty for all the followed stations.
    async get({ monitor, settings, language }) {
      logger.debug(`onWidgetGet <- ${NOISE_OVERVIEW_WIDGET}`);
      const siteName = siteNameOf(monitor.gladys, settings?.device);
      const station = siteName ? { siteName, name: monitor.stationName(siteName) } : null;
      if (!station && monitor.stations.length === 0) {
        return {
          ttl_seconds: 300,
          components: [{ type: 'text', variant: 'body', text: TEXTS.noStation }],
        };
      }
      return {
        // The tiles and the chart are live; the status rows follow the polls,
        // which nudge the widget (see refreshWidgets): the TTL is a safety net.
        ttl_seconds: 900,
        components: station
          ? singleStationContent(monitor, station, language)
          : allStationsContent(monitor),
      };
    },

    // Resolve an optional toast. After a successful action the core drops the
    // cached content and every open dashboard refetches it.
    async action({ monitor, actionKey, params }) {
      logger.info(`onWidgetAction <- ${NOISE_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey !== WIDGET_ACTIONS.REFRESH) {
        // Throwing acks the action as failed: the message reaches the user.
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const siteName = siteNameOf(monitor.gladys, params?.device);
      const read = siteName
        ? (await monitor.refresh(siteName))
          ? 1
          : 0
        : await monitor.refreshAll();
      return {
        en: `${read} station(s) refreshed.`,
        fr: `${read} station(s) actualisée(s).`,
        de: `${read} Station(en) aktualisiert.`,
        es: `${read} estación(es) actualizada(s).`,
      };
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW instead of
 * waiting for the content TTL (fire-and-forget, rate-limited core-side to 1
 * per 10 s per widget, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
