import type { Options } from 'k6/options';
import {
  buildSummaryHandler,
  buildTargetThresholds,
  loadConfig,
} from '../config';
import { installK6Transport } from '../transport';
import {
  runCoordinatorAnalyticsAndExportFlow,
  runStudentEvidenceFlow,
} from '../workflows';

const config = loadConfig();
installK6Transport(config.baseUrl);

const peakVus = Number.parseInt(__ENV.SPIKE_PEAK_VUS ?? '40', 10) || 40;

export const options: Options = {
  stages: [
    // Baseline before grade/publication release
    { duration: '20s', target: 2 },
    // Sudden publication-release rush
    { duration: '15s', target: peakVus },
    { duration: __ENV.SPIKE_HOLD ?? '45s', target: peakVus },
    // Rapid drop back to baseline to verify recovery
    { duration: '15s', target: 2 },
    { duration: '30s', target: 2 },
    { duration: '10s', target: 0 },
  ],
  thresholds: buildTargetThresholds({
    maxErrorRate: 0.05,
    latencyMultiplier: 2,
  }),
  tags: {
    scenario: 'spike',
  },
};

/**
 * Simulates a grade-release / publication rush where mostly students flood
 * publication lists & evidence drill-downs while coordinators check cohort analytics.
 */
export default async function spikeScenario(): Promise<void> {
  if ((__VU + __ITER) % 10 === 0) {
    await runCoordinatorAnalyticsAndExportFlow(config, {
      includeCsv: true,
      includePdf: false,
    });
  } else {
    await runStudentEvidenceFlow(config, __VU);
  }
}

export const handleSummary = buildSummaryHandler('spike');
