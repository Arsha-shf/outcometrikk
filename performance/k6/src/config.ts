import targets from '../../thresholds/targets.json';

export interface LoadConfig {
  baseUrl: string;
  coordinatorUser: string;
  instructorUser: string;
  studentUserPrefix: string;
  studentPoolSize: number;
  userPassword: string;
  includePdfExports: boolean;
}

export function loadConfig(): LoadConfig {
  const userPassword = __ENV.PERF_USER_PASSWORD ?? '';
  if (!userPassword) {
    throw new Error(
      'PERF_USER_PASSWORD must be set in the environment before running k6 scenarios.',
    );
  }
  return {
    baseUrl: (__ENV.BASE_URL ?? 'http://localhost:8000').replace(/\/+$/, ''),
    coordinatorUser: __ENV.PERF_COORDINATOR_USER ?? 'perf.coordinator',
    instructorUser: __ENV.PERF_INSTRUCTOR_USER ?? 'perf.instructor',
    studentUserPrefix: __ENV.PERF_STUDENT_USER_PREFIX ?? 'perf.student.',
    studentPoolSize: Math.max(
      1,
      Number.parseInt(__ENV.PERF_STUDENT_POOL_SIZE ?? '50', 10) || 50,
    ),
    userPassword,
    includePdfExports:
      (__ENV.PERF_INCLUDE_PDF ?? 'true').toLowerCase() !== 'false',
  };
}

export function studentUsernameForVu(config: LoadConfig, vuId: number): string {
  const index = ((Math.max(1, vuId) - 1) % config.studentPoolSize) + 1;
  return `${config.studentUserPrefix}${String(index).padStart(5, '0')}`;
}

export interface ThresholdOptions {
  maxErrorRate?: number;
  latencyMultiplier?: number;
  enforceLatencyTargets?: boolean;
}

/**
 * Builds k6 thresholds directly from performance/thresholds/targets.json so
 * endpoint latency budgets stay single-sourced across pytest and k6 suites.
 * Reliability thresholds (http_req_failed, checks) are always enforced;
 * provisional latency budgets can be switched to advisory mode via
 * PERF_ENFORCE_LATENCY_TARGETS=false (matching CI fail_on_target_miss=false).
 */
export function buildTargetThresholds(
  opts: ThresholdOptions = {},
): Record<string, string[]> {
  const maxErrorRate = opts.maxErrorRate ?? 0.01;
  const mult = opts.latencyMultiplier ?? 1;
  const enforceLatency =
    opts.enforceLatencyTargets ??
    (__ENV.PERF_ENFORCE_LATENCY_TARGETS ?? 'true').toLowerCase() !== 'false';
  const budget = (ms: number) => Math.round(ms * mult);

  const thresholds: Record<string, string[]> = {
    http_req_failed: [`rate<${maxErrorRate}`],
    checks: ['rate>0.99'],
  };

  if (!enforceLatency) {
    return thresholds;
  }

  return {
    ...thresholds,
    sdk_gradebook_full_ms: [`p(95)<${budget(targets.gradebook_full.p95_ms)}`],
    sdk_evidence_student_drilldown_ms: [
      `p(95)<${budget(targets.evidence_student_drilldown.p95_ms)}`,
    ],
    sdk_publication_list_staff_ms: [
      `p(95)<${budget(targets.publication_list_staff.p95_ms)}`,
    ],
    sdk_publication_list_student_ms: [
      `p(95)<${budget(targets.publication_list_student.p95_ms)}`,
    ],
    sdk_analytics_cohort_program_ms: [
      `p(95)<${budget(targets.analytics_cohort_program.p95_ms)}`,
    ],
    sdk_export_cohort_csv_ms: [
      `p(95)<${budget(targets.export_cohort_csv.p95_ms)}`,
    ],
    sdk_export_cohort_pdf_ms: [
      `p(95)<${budget(targets.export_cohort_pdf.p95_ms)}`,
    ],
  };
}

export function buildSummaryHandler(scenarioName: string) {
  return function handleSummary(data: unknown): Record<string, string> {
    const outPath =
      __ENV.K6_SUMMARY_PATH ||
      `performance/results/k6-${scenarioName}-summary.json`;
    return {
      [outPath]: JSON.stringify(data, null, 2),
    };
  };
}
