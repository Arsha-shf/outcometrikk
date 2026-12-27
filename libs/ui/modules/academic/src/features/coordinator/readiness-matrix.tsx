import { useState } from 'react';
import Link from 'next/link';
import {
  RecordDataTable,
  DataTableRowActions,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  RecordStateBadge,
} from '@outcometrik/ui';
import type { CoordinatorDashboardData } from './api';
import { scopedHref } from './helpers';
import { ReleaseProgress, SyllabusCell } from './offering-cells';

export function ReadinessMatrix({ data }: { data: CoordinatorDashboardData }) {
  const [active, setActive] = useState<
    CoordinatorDashboardData['offerings'][number] | null
  >(null);
  const scope = { program: data.selected_program, term: data.selected_term };
  return (
    <section aria-labelledby="matrix-h" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="matrix-h" className="text-section-title">
          Offering readiness
        </h2>
        <div className="flex items-center gap-4 text-sm">
          <Link
            href={scopedHref('/coordinator/outcome-map', scope)}
            className="underline"
          >
            Outcome map
          </Link>
          <Link
            href={scopedHref('/coordinator/courses', scope)}
            className="underline"
          >
            All program courses
          </Link>
        </div>
      </div>
      {data.offerings.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No offerings for this program in the selected term.
        </p>
      ) : (
        <RecordDataTable
          rows={data.offerings}
          caption="Readiness of each offering in the selected program and term"
          itemLabel="offerings"
          getRowId={(o) => o.id}
          getSearchText={(o) =>
            [o.label, o.course_title, ...o.instructors].join(' ')
          }
          filters={[
            {
              key: 'syllabus',
              label: 'Syllabus',
              value: (o) => o.syllabus_status,
            },
          ]}
          columns={[
            {
              key: 'offering',
              header: 'Offering',
              value: (o) => o.label,
              cell: (o) => o.label,
              rowHeader: true,
            },
            {
              key: 'instructor',
              header: 'Instructor',
              value: (o) => o.instructors.join(', '),
              cell: (o) => o.instructors.join(', ') || 'Unassigned',
            },
            {
              key: 'syllabus',
              header: 'Syllabus',
              value: (o) => o.syllabus_status,
              cell: (o) => <SyllabusCell offering={o} />,
            },
            {
              key: 'grades',
              header: 'Grades released',
              value: (o) =>
                o.grades.total ? o.grades.released / o.grades.total : null,
              cell: (o) => (
                <ReleaseProgress grades={o.grades} label={o.label} />
              ),
            },
            {
              key: 'absent',
              header: 'Blocking absents',
              numeric: true,
              value: (o) => o.grades.absent,
              cell: (o) =>
                o.grades.absent > 0 ? (
                  <RecordStateBadge
                    state="absent"
                    label={`${o.grades.absent} absent`}
                  />
                ) : (
                  '0'
                ),
            },
            {
              key: 'actions',
              header: 'Actions',
              cell: (o) => (
                <DataTableRowActions
                  label={`Actions for ${o.label}`}
                  actions={[
                    { label: 'Preview offering', onSelect: () => setActive(o) },
                  ]}
                />
              ),
            },
          ]}
        />
      )}
      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent variant="drawer-right">
          {active && (
            <>
              <DialogHeader>
                <DialogTitle>{active.label}</DialogTitle>
                <DialogDescription>{active.course_title}</DialogDescription>
              </DialogHeader>
              <p>{active.instructors.join(', ') || 'Unassigned'}</p>
              <SyllabusCell offering={active} />
              <ReleaseProgress grades={active.grades} label={active.label} />
              <Button asChild>
                <Link
                  href={scopedHref('/coordinator/courses', {
                    ...scope,
                    q: active.label,
                  })}
                >
                  Open program course
                </Link>
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
