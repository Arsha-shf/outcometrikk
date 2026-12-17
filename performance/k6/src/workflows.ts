import { check, sleep } from 'k6';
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

export async function runInstructorGradebookFlow(
  config: LoadConfig,
): Promise<void> {
  const session = await signIn(config.instructorUser, config.userPassword);
  check(session, {
    'instructor login succeeded': (s) =>
      s.user?.username === config.instructorUser,
  });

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

  await signOut();
}

export async function runStudentEvidenceFlow(
  config: LoadConfig,
  vuId: number,
): Promise<void> {
  const username = studentUsernameForVu(config, vuId);
  const session = await signIn(username, config.userPassword);
  check(session, {
    'student login succeeded': (s) => s.user?.username === username,
  });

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

  await signOut();
}

export async function runCoordinatorAnalyticsAndExportFlow(
  config: LoadConfig,
  opts: { includeCsv?: boolean; includePdf?: boolean } = {},
): Promise<void> {
  const includeCsv = opts.includeCsv ?? true;
  const includePdf = opts.includePdf ?? config.includePdfExports;

  const session = await signIn(config.coordinatorUser, config.userPassword);
  check(session, {
    'coordinator login succeeded': (s) =>
      s.user?.username === config.coordinatorUser,
  });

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

  await signOut();
}

export async function runMixedPersonaIteration(
  config: LoadConfig,
  vuId: number,
  iter: number,
): Promise<void> {
  const bucket = (vuId + iter) % 10;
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
      includePdf: config.includePdfExports && bucket === 9,
    });
  }
  sleep(0.5);
}
