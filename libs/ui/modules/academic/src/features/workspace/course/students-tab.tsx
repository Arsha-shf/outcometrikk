'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  NativeSelect,
  NativeSelectOption,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  RecordStateBadge,
  FilterSummary,
} from '@outcometrik/ui';
import type { ApprovedAssessment, GradeRecord } from '../../gradebook/api';
import type { InstructorOffering } from '../api';
import { RosterCsvImportDialog } from '../roster-import';
import { CourseScores } from './scores';
import {
  formatGradeCell,
  formatStudentCompleteness,
  groupGradesByEnrollment,
  summarizeGrades,
} from './course-data';

const FILTERS = ['all', 'enrolled', 'exempt', 'withdrawn'] as const;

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
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const selectedId = searchParams.get('student');

  function setSelectedStudent(enrollmentId: string | null) {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', 'students');
    if (enrollmentId) {
      next.set('student', enrollmentId);
    } else {
      next.delete('student');
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const rows = useMemo(() => {
    const gradesByEnrollment = groupGradesByEnrollment(grades);
    return offering.roster.map((s) => {
      const own = gradesByEnrollment.get(s.enrollment_id) ?? [];
      const summary = summarizeGrades(own);
      const eligibility =
        s.status === 'withdrawn'
          ? 'withdrawn'
          : summary.exempt > 0
            ? 'exempt'
            : s.status;
      const searchText =
        `${s.name} ${s.student_number ?? ''}`.toLocaleLowerCase('tr');
      return { ...s, own, summary, eligibility, searchText };
    });
  }, [offering.roster, grades]);

  const visible = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('tr');
    return rows.filter(
      (r) =>
        (filter === 'all' || r.eligibility === filter) &&
        r.searchText.includes(needle),
    );
  }, [rows, filter, search]);

  const selected = useMemo(
    () => rows.find((r) => r.enrollment_id === selectedId),
    [rows, selectedId],
  );
  const selectedGradesByAssessment = useMemo(
    () => new Map((selected?.own ?? []).map((g) => [g.assessment, g])),
    [selected],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search by name or ID"
          placeholder="Search by name or ID"
          className="w-full sm:w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <NativeSelect
          aria-label="Eligibility"
          className="capitalize"
          value={filter}
          onChange={(e) =>
            setFilter(e.target.value as (typeof FILTERS)[number])
          }
        >
          {FILTERS.map((f) => (
            <NativeSelectOption key={f} value={f}>
              {f}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FilterSummary
          shown={visible.length}
          total={rows.length}
          itemLabel="students"
          onClear={() => {
            setSearch('');
            setFilter('all');
          }}
        />
        <RosterCsvImportDialog
          offeringId={offering.id}
          offeringLabel={offering.label}
        />
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Eligibility</TableHead>
              <TableHead>Graded</TableHead>
              <TableHead>Completeness</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((r) => (
              <TableRow key={r.enrollment_id}>
                <TableCell>
                  <div>{r.name}</div>
                  <div className="text-xs text-muted-foreground">{r.email}</div>
                  {r.student_number && (
                    <div className="font-mono text-xs text-muted-foreground tabular-nums">
                      {r.student_number}
                    </div>
                  )}
                </TableCell>
                <TableCell className="capitalize">
                  {r.eligibility === 'exempt' ||
                  r.eligibility === 'withdrawn' ? (
                    <RecordStateBadge state={r.eligibility} />
                  ) : (
                    r.eligibility
                  )}
                </TableCell>
                <TableCell className="tabular-nums">
                  {r.summary.scored} of {assessments.length}
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatStudentCompleteness(
                    r.eligibility,
                    assessments.length,
                    r.summary,
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={`Details for ${r.name}`}
                    onClick={() => setSelectedStudent(r.enrollment_id)}
                  >
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {visible.length === 0 && (
          <div className="flex flex-wrap items-center gap-3 p-3 text-sm text-muted-foreground">
            {rows.length === 0 ? (
              <p>
                No students are on this roster yet. Import a CSV to add them.
              </p>
            ) : (
              <>
                <p>No students match this search and filter.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                >
                  Clear filters
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedStudent(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
            <DialogDescription className="capitalize">
              Eligibility: {selected?.eligibility}
              {selected?.student_number ? ` · ${selected.student_number}` : ''}
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-y text-sm">
            {assessments.map((a) => {
              const grade = selectedGradesByAssessment.get(a.id);
              return (
                <li key={a.id} className="flex justify-between gap-2 py-2">
                  <span>{a.title}</span>
                  <span className="tabular-nums">
                    {formatGradeCell(grade, a.points_possible)}
                  </span>
                </li>
              );
            })}
          </ul>
          {selected?.student_id !== undefined && (
            <CourseScores
              offeringId={offering.id}
              studentId={selected.student_id}
            />
          )}
          <Link className="text-sm underline" href="?tab=gradebook">
            Edit in Gradebook
          </Link>
        </DialogContent>
      </Dialog>
    </div>
  );
}
