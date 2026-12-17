import type { Options } from 'k6/options';
import {
  buildSummaryHandler,
  buildTargetThresholds,
  loadConfig,
} from '../config';
import { installK6Transport } from '../transport';
import { runMixedPersonaIteration } from '../workflows';

const config = loadConfig();
installK6Transport(config.baseUrl);

const targetVus = Number.parseInt(__ENV.LOAD_VUS ?? '10', 10) || 10;

export const options: Options = {
  stages: [
    { duration: __ENV.LOAD_RAMP_UP ?? '30s', target: targetVus },
    { duration: __ENV.LOAD_STEADY ?? '2m', target: targetVus },
    { duration: __ENV.LOAD_RAMP_DOWN ?? '30s', target: 0 },
  ],
  thresholds: buildTargetThresholds({ maxErrorRate: 0.01 }),
  tags: {
    scenario: 'load',
  },
};

export default async function loadScenario(): Promise<void> {
  await runMixedPersonaIteration(config, __VU, __ITER);
}

export const handleSummary = buildSummaryHandler('load');
