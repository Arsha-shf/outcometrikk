import { check, sleep } from 'k6';
import http from 'k6/http';
import { Trend } from 'k6/metrics';
import { signIn, signOut } from '@outcometrik/access';
import {
  getApprovedAssessments,
  getCoordinatorWorkspace,
  getGradeBatches,
  getGrades,
  getInstructorWorkspace,
  getStudentWorkspace,
} from '@outcometrik/academic';
import {
  downloadExport,
  getCohortAnalytics,
  getCoordinatorPublications,
  getStudentPublicationScores,
  getStudentPublications,
} from '@outcometrik/reports';
import { studentUsernameForVu, type LoadConfig } from './config';

export const gradebookFullTrend = new Trend('sdk_gradebook_full_ms', true);
export const evidenceDrilldownTrend = new Trend(
  'sdk_evidence_student_drilldown_ms',
  true,
);
export const publicationListStaffTrend = new Trend(
  'sdk_publication_list_staff_ms',
  true,
);
export const publicationListStudentTrend = new Trend(
  'sdk_publication_list_student_ms',
  true,
);
export const analyticsCohortProgramTrend = new Trend(
  'sdk_analytics_cohort_program_ms',
  true,
);
export const exportCohortCsvTrend = new Trend('sdk_export_cohort_csv_ms', true);
export const exportCohortPdfTrend = new Trend('sdk_export_cohort_pdf_ms', true);

async function timed<T>(trend: Trend, fn: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await fn();
  } finally {
    trend.add(Date.now() - start);
  }
}

let activeUsername: string | null = null;
let cachedCookies: Record<string, string> = {};

function captureCookies(baseUrl: string): void {
  const jar = http.cookieJar();
  const cookies = jar.cookiesForURL(baseUrl);
  const next: Record<string, string> = {};
  for (const name of ['sessionid', 'csrftoken']) {
    const vals = cookies[name];
    if (Array.isArray(vals) && vals.length > 0 && vals[0]) {
      next[name] = vals[0];
    }
  }
  cachedCookies = next;
}

function restoreCookies(baseUrl: string): void {
  const jar = http.cookieJar();
  for (const [name, value] of Object.entries(cachedCookies)) {
    jar.set(baseUrl, name, value);
  }
}

async function ensureSignedIn(
  baseUrl: string,
  username: string,
  password: string,
  checkLabel: string,
): Promise<void> {
  if (activeUsername === username && cachedCookies.sessionid) {
    restoreCookies(baseUrl);
    return;
  }
  const session = await signIn(username, password);
  const ok = check(session, {
    [checkLabel]: (s) => s.user?.username === username,
  });
  if (ok) {
    activeUsername = username;
    captureCookies(baseUrl);
  }
}

export async function clearVuSession(): Promise<void> {
  if (activeUsername !== null) {
    await signOut();
    activeUsername = null;
    cachedCookies = {};
  }
}

export async function runInstructorGradebookFlow(
  config: LoadConfig,
  opts: { signOutAfter?: boolean } = {},
): Promise<void> {
  await ensureSignedIn(
    config.baseUrl,
    config.instructorUser,
    config.userPassword,
    'instructor login succeeded',
  );

  const workspace = await getInstructorWorkspace();
  const targetOffering = workspace.offerings[0];
  check(workspace, {
    'instructor has offerings': () => Boolean(targetOffering),
  });

  if (targetOffering) {
    const assessments = await getApprovedAssessments(targetOffering.id);
    const batches = await getGradeBatches(targetOffering.id);
    const grades = await timed(gradebookFullTrend, () =>
      getGrades(targetOffering.id),
    );
    check(
      { assessments, batches, grades },
      {
        'gradebook assessments loaded': (r) => r.assessments.length > 0,
        'gradebook batches loaded': (r) => r.batches.length > 0,
        'gradebook grades paginated': (r) => r.grades.length > 0,
      },
    );
  }

  if (opts.signOutAfter) {
    await clearVuSession();
  }
}

export async function runStudentEvidenceFlow(
  config: LoadConfig,
  vuId: number,
  opts: { signOutAfter?: boolean } = {},
): Promise<void> {
  const username = studentUsernameForVu(config, vuId);
  await ensureSignedIn(
    config.baseUrl,
    username,
    config.userPassword,
    'student login succeeded',
  );

  const workspace = await getStudentWorkspace();
  check(workspace, {
    'student courses loaded': (w) => w.courses.length > 0,
  });

  const publications = await timed(publicationListStudentTrend, () =>
    getStudentPublications(),
  );
  const targetPub =
    publications.find((pub) => pub.scope_kind === 'program') ?? publications[0];
  check(publications, {
    'student publications listed': () => Boolean(targetPub),
  });

  if (targetPub) {
    const scores = await timed(evidenceDrilldownTrend, () =>
      getStudentPublicationScores(targetPub.id),
    );
    check(scores, {
      'student outcome scores returned': (rows) => rows.length > 0,
    });
  }

  if (opts.signOutAfter) {
    await clearVuSession();
  }
}

export async function runCoordinatorAnalyticsAndExportFlow(
  config: LoadConfig,
  opts: { includeCsv?: boolean; includePdf?: boolean; signOutAfter?: boolean } = {},
): Promise<void> {
  const includeCsv = opts.includeCsv ?? true;
  const includePdf = opts.includePdf ?? config.includePdfExports;

  await ensureSignedIn(
    config.baseUrl,
    config.coordinatorUser,
    config.userPassword,
    'coordinator login succeeded',
  );

  const workspace = await getCoordinatorWorkspace();
  const program = workspace.programs[0];
  check(workspace, {
    'coordinator has program': () => Boolean(program),
  });

  if (program) {
    const publications = await timed(publicationListStaffTrend, () =>
      getCoordinatorPublications(program.id),
    );
    const programPub =
      publications.find((pub) => pub.offering === null) ?? publications[0];
    check(publications, {
      'staff publications listed': () => Boolean(programPub),
    });

    if (programPub) {
      const analytics = await timed(analyticsCohortProgramTrend, () =>
        getCohortAnalytics({
          programId: program.id,
          publicationId: programPub.id,
        }),
      );
      check(analytics, {
        'cohort analytics outcomes populated': (a) => a.outcomes.length > 0,
      });

      if (includeCsv) {
        const csvFile = await timed(exportCohortCsvTrend, () =>
          downloadExport({
            scope: 'cohort',
            format: 'csv',
            programId: program.id,
            publicationId: programPub.id,
          }),
        );
        check(csvFile, {
          'cohort CSV export non-empty': (f) =>
            f.format === 'csv' && f.blob.size > 0,
        });
      }

      if (includePdf) {
        const pdfFile = await timed(exportCohortPdfTrend, () =>
          downloadExport({
            scope: 'cohort',
            format: 'pdf',
            programId: program.id,
            publicationId: programPub.id,
          }),
        );
        check(pdfFile, {
          'cohort PDF export non-empty': (f) =>
            f.format === 'pdf' && f.blob.size > 0,
        });
      }
    }
  }

  if (opts.signOutAfter) {
    await clearVuSession();
  }
}

export async function runMixedPersonaIteration(
  config: LoadConfig,
  vuId: number,
  iter: number,
): Promise<void> {
  const bucket = (Math.max(1, vuId) - 1) % 10;
  if (bucket < 5) {
    // 50% student evidence & publication drill-down
    await runStudentEvidenceFlow(config, vuId);
  } else if (bucket < 8) {
    // 30% instructor gradebook pagination
    await runInstructorGradebookFlow(config);
  } else {
    // 20% coordinator analytics + CSV/PDF export (PDF on half of coordinator runs)
    await runCoordinatorAnalyticsAndExportFlow(config, {
      includeCsv: true,
      includePdf: config.includePdfExports && iter % 2 === 1,
    });
  }
  sleep(0.5);
}
