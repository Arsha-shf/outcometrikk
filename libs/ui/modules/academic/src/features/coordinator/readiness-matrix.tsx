import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  RecordStateBadge,
} from '@outcometrik/ui';
import type { CoordinatorDashboardData } from './api';
import { scopedHref } from './helpers';
import { ReleaseProgress, SyllabusCell } from './offering-cells';

export function ReadinessMatrix({ data }: { data: CoordinatorDashboardData }) {
  const scope = { program: data.selected_program, term: data.selected_term };
  return (
    <section aria-labelledby="matrix-h" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="matrix-h" className="text-section-title">
          Offering readiness
        </h2>
        <Link
          href={scopedHref('/coordinator/courses', scope)}
          className="text-sm underline"
        >
          All program courses
        </Link>
      </div>
      {data.offerings.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No offerings for this program in the selected term.
        </p>
      ) : (
        <Table>
          <TableCaption className="sr-only">
            Readiness of each offering in the selected program and term
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Offering</TableHead>
              <TableHead>Instructor</TableHead>
              <TableHead>Syllabus</TableHead>
              <TableHead>Grades released</TableHead>
              <TableHead>Blocking absents</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.offerings.map((o) => (
              <TableRow key={o.id}>
                <TableCell className="font-medium">{o.label}</TableCell>
                <TableCell>
                  {o.instructors.join(', ') || 'Unassigned'}
                </TableCell>
                <TableCell>
                  <SyllabusCell offering={o} />
                </TableCell>
                <TableCell>
                  <ReleaseProgress grades={o.grades} label={o.label} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {o.grades.absent > 0 ? (
                    <RecordStateBadge
                      state="absent"
                      label={`${o.grades.absent} absent`}
                    />
                  ) : (
                    '0'
                  )}
                </TableCell>
                <TableCell>
                  <Link
                    className="underline"
                    href={scopedHref('/coordinator/courses', {
                      ...scope,
                      q: o.label,
                    })}
                  >
                    Inspect<span className="sr-only"> {o.label}</span>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
