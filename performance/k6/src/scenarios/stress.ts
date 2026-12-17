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

const stepDuration = __ENV.STRESS_STEP_DURATION ?? '45s';

export const options: Options = {
  stages: [
    { duration: stepDuration, target: 5 },
    { duration: stepDuration, target: 15 },
    { duration: stepDuration, target: 30 },
    { duration: stepDuration, target: 50 },
    { duration: '30s', target: 0 },
  ],
  // Stress tests probe saturation / knee-of-curve, so allow a wider latency
  // envelope while still flagging error-rate collapse.
  thresholds: buildTargetThresholds({
    maxErrorRate: 0.05,
    latencyMultiplier: 2,
  }),
  tags: {
    scenario: 'stress',
  },
};

export default async function stressScenario(): Promise<void> {
  await runMixedPersonaIteration(config, __VU, __ITER);
}

export const handleSummary = buildSummaryHandler('stress');
