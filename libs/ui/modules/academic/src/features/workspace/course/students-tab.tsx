'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Button,
  StatusDot,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableClearFilters,
  DataTableContainer,
  DataTableContent,
  DataTableEmpty,
  DataTableFilter,
  DataTableHead,
  DataTableHeader,
  DataTablePagination,
  DataTableRow,
  DataTableRowActions,
  DataTableSearch,
  DataTableToolbar,
  useDataTableRows,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@outcometrik/ui';
import type { ApprovedAssessment, GradeRecord } from '../../gradebook/api';
import type { InstructorOffering } from '../api';
import { RosterCsvImportDialog } from '../roster-import';
import { CourseScores } from './scores';
import { StudentPreviewCard } from './student-preview-card';
import {
  formatGradeCell,
  formatStudentCompleteness,
  groupGradesByEnrollment,
  recentGradeActivity,
  summarizeGrades,
} from './course-data';

const ELIGIBILITY_OPTIONS = [
  { value: 'enrolled', label: 'Enrolled' },
  { value: 'exempt', label: 'Exempt' },
  { value: 'withdrawn', label: 'Withdrawn' },
] as const;

export function StudentsTab({
  offering,
  assessments,
  grades,
}: {
  offering: InstructorOffering;
  assessments: ApprovedAssessment[];
  grades: GradeRecord[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get('student');

  function setSelectedStudent(enrollmentId: string | null) {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', 'students');
    if (enrollmentId) next.set('student', enrollmentId);
    else next.delete('student');
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const rows = useMemo(() => {
    const gradesByEnrollment = groupGradesByEnrollment(grades);
    return offering.roster.map((student) => {
      const own = gradesByEnrollment.get(student.enrollment_id) ?? [];
      const summary = summarizeGrades(own);
      const eligibility =
        student.status === 'withdrawn'
          ? 'withdrawn'
          : summary.exempt > 0
            ? 'exempt'
            : student.status;
      return { ...student, own, summary, eligibility };
    });
  }, [offering.roster, grades]);

  const selected = useMemo(
    () => rows.find((row) => row.enrollment_id === selectedId),
    [rows, selectedId],
  );
  const selectedGradesByAssessment = useMemo(
    () =>
      new Map((selected?.own ?? []).map((grade) => [grade.assessment, grade])),
    [selected],
  );
  const latestResults = useMemo(
    () => recentGradeActivity(selected?.own ?? []),
    [selected],
  );

  return (
    <DataTable
      density="compact"
      pageSize={10}
      totalCount={rows.length}
      className="space-y-3"
    >
      <StudentTableRows
        rows={rows}
        assessmentCount={assessments.length}
        offeringId={offering.id}
        offeringLabel={offering.label}
        onSelectStudent={setSelectedStudent}
      />

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedStudent(null);
        }}
      >
        <DialogContent
          variant="drawer-right"
          size="lg"
          className="max-h-dvh w-full max-w-full gap-0 overflow-y-auto p-0 sm:max-w-xl"
        >
          {selected && (
            <div className="flex min-h-full flex-col">
              <div className="border-b px-6 py-5">
                <DialogHeader>
                  <DialogTitle>{selected.name}</DialogTitle>
                  <DialogDescription>
                    Student details and grade activity · {offering.label}
                  </DialogDescription>
                </DialogHeader>
              </div>
              <div className="flex-1 space-y-6 px-6 py-6">
                <StudentPreviewCard
                  name={selected.name}
                  email={selected.email}
                  studentNumber={selected.student_number}
                  eligibility={selected.eligibility}
                  summary={selected.summary}
                  assessmentCount={assessments.length}
                  latestResults={latestResults}
                />
                <section
                  aria-labelledby="student-all-grades"
                  className="flex flex-col gap-2"
                >
                  <h3 id="student-all-grades" className="text-sm font-semibold">
                    Assessment results
                  </h3>
                  <ul className="overflow-hidden rounded-lg border bg-muted/20 text-sm">
                    {assessments.map((assessment) => {
                      const grade = selectedGradesByAssessment.get(
                        assessment.id,
                      );
                      return (
                        <li
                          key={assessment.id}
                          className="flex items-center justify-between gap-3 border-b px-3 py-2.5 last:border-b-0"
                        >
                          <span className="min-w-0 truncate">
                            {assessment.title}
                          </span>
                          <span className="shrink-0 font-mono tabular-nums">
                            {formatGradeCell(grade, assessment.points_possible)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
                {selected.student_id !== undefined && (
                  <CourseScores
                    offeringId={offering.id}
                    studentId={selected.student_id}
                  />
                )}
              </div>
              <div className="border-t bg-muted/20 px-6 py-4">
                <Button asChild className="w-full">
                  <Link
                    href={`/instructor/gradebook?offering=${encodeURIComponent(offering.id)}`}
                  >
                    Open full gradebook
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DataTable>
  );
}

type StudentRow = InstructorOffering['roster'][number] & {
  own: GradeRecord[];
  summary: ReturnType<typeof summarizeGrades>;
  eligibility: string;
};

function StudentTableRows({
  rows,
  assessmentCount,
  offeringId,
  offeringLabel,
  onSelectStudent,
}: {
  rows: StudentRow[];
  assessmentCount: number;
  offeringId: string;
  offeringLabel: string;
  onSelectStudent: (enrollmentId: string) => void;
}) {
  const model = useDataTableRows({
    rows,
    getSearchText: (student) =>
      `${student.name} ${student.email ?? ''} ${student.student_number ?? ''}`,
    filterAccessors: { eligibility: (student) => student.eligibility },
    sortAccessors: {
      name: (student) => student.name,
      eligibility: (student) => student.eligibility,
      scored: (student) => student.summary.scored,
      completeness: (student) =>
        formatStudentCompleteness(
          student.eligibility,
          assessmentCount,
          student.summary,
        ),
    },
  });

  return (
    <>
      <DataTableToolbar className="items-start">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <DataTableSearch
            label="Search students"
            placeholder="Search name, email, or ID"
          />
          <DataTableFilter
            filterKey="eligibility"
            label="Eligibility"
            options={ELIGIBILITY_OPTIONS}
          />
          <DataTableClearFilters />
        </div>
        <RosterCsvImportDialog
          offeringId={offeringId}
          offeringLabel={offeringLabel}
        />
      </DataTableToolbar>
      <DataTableContainer>
        <DataTableContent>
          <DataTableHeader sticky>
            <DataTableRow>
              <DataTableHead sortKey="name">Student</DataTableHead>
              <DataTableHead sortKey="eligibility">Eligibility</DataTableHead>
              <DataTableHead sortKey="scored">Graded</DataTableHead>
              <DataTableHead sortKey="completeness">Completeness</DataTableHead>
              <DataTableHead className="w-12 text-right">Actions</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {model.totalCount === 0 ? (
              <DataTableEmpty colSpan={5}>
                {rows.length
                  ? 'No students match this search and filter.'
                  : 'No students are enrolled in this course.'}
              </DataTableEmpty>
            ) : (
              model.rows.map((student) => (
                <DataTableRow key={student.enrollment_id}>
                  <DataTableCell>
                    <button
                      type="button"
                      className="block max-w-full text-left focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={() => onSelectStudent(student.enrollment_id)}
                    >
                      <span className="block truncate font-medium">
                        {student.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {student.email}
                      </span>
                      {student.student_number && (
                        <span className="block font-mono text-[11px] text-muted-foreground tabular-nums">
                          {student.student_number}
                        </span>
                      )}
                    </button>
                  </DataTableCell>
                  <DataTableCell>
                    <StatusDot
                      className="capitalize"
                      label={student.eligibility}
                      variant={
                        student.eligibility === 'enrolled'
                          ? 'success'
                          : 'neutral'
                      }
                    />
                  </DataTableCell>
                  <DataTableCell numeric>
                    {student.summary.scored} of {assessmentCount}
                  </DataTableCell>
                  <DataTableCell numeric>
                    {formatStudentCompleteness(
                      student.eligibility,
                      assessmentCount,
                      student.summary,
                    )}
                  </DataTableCell>
                  <DataTableCell className="text-right">
                    <DataTableRowActions
                      label={`Actions for ${student.name}`}
                      actions={[
                        {
                          label: 'Preview student',
                          onSelect: () =>
                            onSelectStudent(student.enrollment_id),
                        },
                      ]}
                    />
                  </DataTableCell>
                </DataTableRow>
              ))
            )}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
      <DataTablePagination
        itemLabel="students"
        totalCount={model.totalCount}
        page={model.page}
      />
    </>
  );
}
