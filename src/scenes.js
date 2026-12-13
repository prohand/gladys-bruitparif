// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// A scene action is an OPERATION a scene author places in a scene, declared in
// the manifest `scene_actions` field and handled here, keyed by that same
// `key`; index.js registers every entry with `gladys.onSceneAction(key, ...)`.
//
// Scene TRIGGERS are the other direction ("this happened"): they are fired by
// the station monitor on a poll, see src/triggers.js.
//
// The rules that matter:
//   - `fields` arrive RESOLVED; a `"source": "devices"` field is the chosen
//     device external_id;
//   - resolve an object of the declared `outputs` (scalars only);
//   - throwing fails THIS action only: the scene logs it and continues;
//   - never fire a scene event as a consequence of a received action: the
//     refresh below publishes states but no trigger.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { siteNameOf } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // The ack is awaited under the action's `timeout_seconds` (30 s in the
  // manifest), counted from the moment the scene reaches the action.
  async refresh_station({ monitor, fields }) {
    const siteName = siteNameOf(monitor.gladys, fields.device);
    if (!siteName) {
      throw new Error(`Not a Bruitparif station: ${fields.device}`);
    }
    logger.info(`Scene action refresh_station <- ${siteName}`);
    const measurement = await monitor.refresh(siteName);
    if (!measurement) {
      // Not a failure: the scene author gates on `available`.
      return { available: false, above_threshold: false };
    }
    return {
      available: true,
      level: measurement.laeq,
      max: measurement.lamax ?? undefined,
      min: measurement.lamin ?? undefined,
      harmonica: measurement.harmonica ?? undefined,
      measured_at: measurement.measuredAt,
      above_threshold: measurement.laeq >= monitor.config.noise_threshold,
    };
  },
};
