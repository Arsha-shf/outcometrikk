import type { Options } from 'k6/options';
import {
  buildSummaryHandler,
  buildTargetThresholds,
  loadConfig,
} from '../config';
import { installK6Transport } from '../transport';
import {
  runCoordinatorAnalyticsAndExportFlow,
  runInstructorGradebookFlow,
  runStudentEvidenceFlow,
} from '../workflows';

const config = loadConfig();
installK6Transport(config.baseUrl);

export const options: Options = {
  vus: Number.parseInt(__ENV.SMOKE_VUS ?? '1', 10) || 1,
  iterations: Number.parseInt(__ENV.SMOKE_ITERATIONS ?? '2', 10) || 2,
  thresholds: buildTargetThresholds({ maxErrorRate: 0.01 }),
  tags: {
    scenario: 'smoke',
  },
};

export default async function smokeScenario(): Promise<void> {
  await runInstructorGradebookFlow(config, { signOutAfter: true });
  await runStudentEvidenceFlow(config, __VU, { signOutAfter: true });
  await runCoordinatorAnalyticsAndExportFlow(config, {
    includeCsv: true,
    includePdf: config.includePdfExports,
    signOutAfter: true,
  });
}

export const handleSummary = buildSummaryHandler('smoke');
