// -----------------------------------------------------------------------------
// Device type: Bruitparif measurement STATION.
//
// One Gladys device per station of the Rumeur network, keyed by the station
// identifier the platform gives it (`site_name`, e.g. "75013-PERIPH-..."):
// it never changes, unlike the label. Every feature is a read-only sensor.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'station';

// Feature keys: they are part of the external ids, so they are forever.
export const FEATURE = {
  LAEQ: 'laeq',
  LAMAX: 'lamax',
  LAMIN: 'lamin',
  HARMONICA: 'harmonica',
};

// Sound levels a station can report, in dB(A).
const LEVEL_MIN = 0;
const LEVEL_MAX = 140;

function noiseFeature(ids, key, name) {
  return {
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.NOISE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.DECIBEL,
    min: LEVEL_MIN,
    max: LEVEL_MAX,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
}

/** The ids of the device of a station. */
export function stationIds(gladys, siteName) {
  return gladys.externalIds(DEVICE_TYPE, siteName);
}

/** The device external_id of a station. */
export function stationExternalId(gladys, siteName) {
  return stationIds(gladys, siteName).device;
}

/**
 * The station identifier of a device external_id, or null when the device is
 * not a station of this integration.
 */
export function siteNameOf(gladys, externalId) {
  const prefix = stationExternalId(gladys, '');
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  const siteName = externalId.slice(prefix.length);
  return siteName || null;
}

/**
 * The discovery payload of a station.
 * @param {object} gladys
 * @param {{ siteName: string, name?: string }} station
 */
export function buildStationDevice(gladys, station) {
  const ids = stationIds(gladys, station.siteName);
  return {
    name: `Bruitparif ${station.name ?? station.siteName}`.slice(0, 255),
    external_id: ids.device,
    // Gladys calls onPoll for a device published with a `poll_frequency`
    // (milliseconds, one of DEVICE_POLL_FREQUENCIES). The user's own refresh
    // interval is applied by the poll dispatcher (createPoller in ./index.js).
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      noiseFeature(ids, FEATURE.LAEQ, 'LAeq 15 min'),
      noiseFeature(ids, FEATURE.LAMAX, 'LAmax 15 min'),
      noiseFeature(ids, FEATURE.LAMIN, 'LAmin 15 min'),
      {
        // Bruitparif's Harmonica index, from 0 (calm) to 10 (very noisy).
        name: 'Harmonica index',
        external_id: ids.feature(FEATURE.HARMONICA),
        category: DEVICE_FEATURE_CATEGORIES.NOISE_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
        min: 0,
        max: 10,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

/**
 * The states of a measurement, dated at the end of the measured period.
 * Values the station did not report are left out.
 */
export function measurementStates(gladys, measurement) {
  const ids = stationIds(gladys, measurement.siteName);
  const values = {
    [FEATURE.LAEQ]: measurement.laeq,
    [FEATURE.LAMAX]: measurement.lamax,
    [FEATURE.LAMIN]: measurement.lamin,
    [FEATURE.HARMONICA]: measurement.harmonica,
  };
  return Object.entries(values)
    .filter(([, value]) => Number.isFinite(value))
    .map(([key, value]) => ({
      device_feature_external_id: ids.feature(key),
      state: value,
      created_at: measurement.measuredAt,
    }));
}
