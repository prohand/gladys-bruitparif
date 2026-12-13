// -----------------------------------------------------------------------------
// Scene triggers (SDK v0.14+, Gladys 5.1+).
//
// A trigger says "this happened". Each key is declared in the manifest
// `scene_triggers` field and fired with `gladys.publishSceneEvent(key, data)`
// by the station monitor (src/devices/index.js) on a poll — never as a
// consequence of a scene action, or a scene bound to the event would loop.
//
// This module only decides WHICH events a new measurement fires, from the
// previous state of the station: one event per transition, never one per poll.
// -----------------------------------------------------------------------------

export const TRIGGERS = {
  NOISE_THRESHOLD_EXCEEDED: 'noise_threshold_exceeded',
  NOISE_BACK_TO_NORMAL: 'noise_back_to_normal',
  NEW_MEASUREMENT: 'new_measurement',
  STATION_OFFLINE: 'station_offline',
};

// Every scene trigger key the integration fires: each one must be declared in
// the manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

// A station whose last measurement is older than this is considered offline.
export const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

/** The state of a station before its first evaluated measurement. */
export function initialTriggerState() {
  return { lastMeasuredAt: null, aboveThreshold: null, offline: false };
}

/**
 * Compare a fresh read with the previous state of a station.
 *
 * @param {{ lastMeasuredAt: string|null, aboveThreshold: boolean|null, offline: boolean }} previous
 * @param {{ measuredAt: string, laeq: number, lamax: number|null, lamin: number|null } | null} measurement
 *   the latest measurement, or null when the station published nothing lately
 * @param {{ threshold: number, now: number }} options
 * @returns {{ state: object, events: Array<{ key: string, data: object }> }}
 *   the next state, and the events to fire (data without the station keys,
 *   added by the caller)
 */
export function evaluateMeasurement(previous, measurement, { threshold, now }) {
  const stale = !measurement || now - Date.parse(measurement.measuredAt) > STALE_AFTER_MS;
  if (stale) {
    const events = previous.offline
      ? []
      : [
          {
            key: TRIGGERS.STATION_OFFLINE,
            data: { last_measured_at: measurement?.measuredAt ?? previous.lastMeasuredAt },
          },
        ];
    return { state: { ...previous, offline: true }, events };
  }

  if (measurement.measuredAt === previous.lastMeasuredAt) {
    // Same period as the previous poll: nothing new happened.
    return { state: { ...previous, offline: false }, events: [] };
  }

  const above = measurement.laeq >= threshold;
  const events = [
    {
      key: TRIGGERS.NEW_MEASUREMENT,
      data: {
        level: measurement.laeq,
        max: measurement.lamax,
        min: measurement.lamin,
        measured_at: measurement.measuredAt,
      },
    },
  ];
  // A transition needs a known previous side: after a restart, the first
  // measurement only sets the reference, it does not fire.
  if (previous.aboveThreshold === false && above) {
    events.push({
      key: TRIGGERS.NOISE_THRESHOLD_EXCEEDED,
      data: { level: measurement.laeq, threshold },
    });
  } else if (previous.aboveThreshold === true && !above) {
    events.push({
      key: TRIGGERS.NOISE_BACK_TO_NORMAL,
      data: { level: measurement.laeq, threshold },
    });
  }
  return {
    state: { lastMeasuredAt: measurement.measuredAt, aboveThreshold: above, offline: false },
    events,
  };
}
