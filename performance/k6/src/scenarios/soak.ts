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

const soakVus = Number.parseInt(__ENV.SOAK_VUS ?? '8', 10) || 8;
const soakDuration = __ENV.SOAK_DURATION ?? '5m';

export const options: Options = {
  stages: [
    { duration: '30s', target: soakVus },
    { duration: soakDuration, target: soakVus },
    { duration: '30s', target: 0 },
  ],
  thresholds: buildTargetThresholds({ maxErrorRate: 0.01 }),
  tags: {
    scenario: 'soak',
  },
};

export default async function soakScenario(): Promise<void> {
  await runMixedPersonaIteration(config, __VU, __ITER);
}

export const handleSummary = buildSummaryHandler('soak');
