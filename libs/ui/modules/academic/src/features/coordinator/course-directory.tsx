'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  RecordDataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DataTableRowActions,
  Button,
} from '@outcometrik/ui';
import { NotAssessedText, StaleTag } from '../status-tags';
import { SyllabusWorkspace } from '../syllabus/components';
import { RosterCsvImportDialog } from '../workspace/roster-import';
import {
  COORDINATOR_DASHBOARD_QUERY_KEY,
  type CoordinatorDashboardData,
  type ReadinessOffering,
} from './api';
import {
  CoordinatorDashboardShell,
  type CoordinatorViewProps,
} from './dashboard-shell';
import { scopedHref } from './helpers';
import { SyllabusCell } from './offering-cells';

function Directory({
  data,
  initialSearch,
}: {
  data: CoordinatorDashboardData;
  initialSearch: string;
}) {
  const queryClient = useQueryClient();
  const [active, setActive] = useState<ReadinessOffering | null>(null);
  return (
    <>
      <DirectoryRecords
        offerings={data.offerings}
        onOpenSyllabus={setActive}
        initialSearch={initialSearch}
      />
      <p className="text-xs text-muted-foreground">
        Provisional means come from each offering’s latest calculation run and
        may be unpublished.
      </p>
      {data.unoffered_courses.length > 0 && (
        <section aria-labelledby="unoffered-h" className="space-y-2">
          <h2 id="unoffered-h" className="text-section-title">
            Linked courses not offered this term
          </h2>
          <ul className="text-sm">
            {data.unoffered_courses.map((c) => (
              <li key={c.id}>
                {c.code}: {c.title}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Dialog
        open={active !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActive(null);
            void queryClient.invalidateQueries({
              queryKey: COORDINATOR_DASHBOARD_QUERY_KEY,
            });
          }
        }}
      >
        <DialogContent
          variant="drawer-right"
          className="w-full max-w-3xl overflow-y-auto sm:max-w-3xl"
        >
          {active && (
            <>
              <DialogHeader>
                <DialogTitle>{active.label} syllabus and mapping</DialogTitle>
                <DialogDescription>{active.course_title}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={scopedHref(
                      '/coordinator/approvals',
                      { program: data.selected_program },
                      '#course-po-weights',
                    )}
                  >
                    Weights
                    <span className="sr-only"> for {active.label}</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link
                    href={scopedHref('/coordinator/analytics', {
                      program: data.selected_program,
                      course: active.course_id,
                      term: data.selected_term,
                    })}
                  >
                    Analytics
                    <span className="sr-only"> for {active.label}</span>
                  </Link>
                </Button>
                <RosterCsvImportDialog
                  offeringId={active.id}
                  offeringLabel={active.label}
                />
              </div>
              <div className="mt-4">
                <SyllabusWorkspace
                  offering={active.id}
                  programId={data.selected_program}
                  canDraft
                  canApprove
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DirectoryRecords({
  offerings,
  onOpenSyllabus,
  initialSearch,
}: {
  offerings: ReadinessOffering[];
  onOpenSyllabus: (offer: ReadinessOffering) => void;
  initialSearch: string;
}) {
  return (
    <RecordDataTable
      rows={offerings}
      getRowId={(o) => o.id}
      getSearchText={(o) =>
        [
          o.label,
          o.course_title,
          ...o.instructors,
          ...o.programs.map((p) => p.code),
        ].join(' ')
      }
      defaultSort={{ key: 'course', direction: 'asc' }}
      defaultSearch={initialSearch}
      itemLabel="offerings"
      caption="Offerings in the selected program and term"
      searchLabel="Search program courses"
      emptyMessage={
        offerings.length
          ? 'No offerings match these filters.'
          : 'No offerings for this program in the selected term.'
      }
      filters={[
        {
          key: 'syllabus',
          label: 'Syllabus',
          value: (o) =>
            o.pending_syllabus_id
              ? [o.syllabus_status, 'draft']
              : o.syllabus_status,
          options: [
            { value: 'approved', label: 'Approved' },
            { value: 'draft', label: 'Pending approval' },
            { value: 'none', label: 'No syllabus' },
          ],
        },
      ]}
      columns={[
        {
          key: 'course',
          header: 'Course',
          value: (o) => o.label,
          cell: (o) => (
            <>
              <div className="font-medium">{o.label}</div>
              <div className="text-xs text-muted-foreground">
                {o.course_title}
              </div>
              <div className="text-xs text-muted-foreground">
                {o.instructors.join(', ') || 'Unassigned'}
              </div>
            </>
          ),
        },
        {
          key: 'program',
          header: 'Programs',
          value: (o) => o.programs.map((p) => p.code).join(', '),
          cell: (o) => (
            <>
              <ul className="flex flex-wrap gap-1">
                {o.programs.map((p) => (
                  <li key={p.id} title={p.title}>
                    <Badge variant="outline">{p.code}</Badge>
                  </li>
                ))}
              </ul>
            </>
          ),
        },
        {
          key: 'syllabus',
          header: 'Syllabus',
          value: (o) => o.syllabus_status,
          cell: (o) => (
            <>
              <SyllabusCell offering={o} />
              {o.stale_publication && (
                <div className="mt-1">
                  <StaleTag label="Stale publication" />
                </div>
              )}
            </>
          ),
        },
        {
          key: 'mapped',
          header: 'Mapped POs',
          value: (o) => o.mapped_pos.length,
          cell: (o) => (
            <span className="block max-w-64 whitespace-normal">
              {o.mapped_pos.length > 0
                ? o.mapped_pos
                    .map(
                      (po) =>
                        `${po.code}${po.weight ? ` (weight ${po.weight})` : ''}`,
                    )
                    .join(', ')
                : 'None mapped'}
            </span>
          ),
        },
        {
          key: 'means',
          header: 'Provisional PO means',
          value: (o) => o.po_means.length,
          cell: (o) => (
            <span className="block max-w-64 whitespace-normal tabular-nums">
              {o.po_means.length > 0 ? (
                o.po_means
                  .map((m) => `${m.code} ${m.mean} (n=${m.n})`)
                  .join(', ')
              ) : (
                <NotAssessedText />
              )}
            </span>
          ),
        },
        {
          key: 'actions',
          header: 'Actions',
          cell: (o) => (
            <>
              <DataTableRowActions
                label={`Actions for ${o.label}`}
                actions={[
                  {
                    label: 'Preview course',
                    onSelect: () => onOpenSyllabus(o),
                  },
                ]}
              />
            </>
          ),
        },
      ]}
    />
  );
}

export function CoordinatorCourseDirectory({
  initialSearch = '',
  ...props
}: CoordinatorViewProps & { initialSearch?: string }) {
  return (
    <CoordinatorDashboardShell title="Program courses" {...props}>
      {(data) => <Directory data={data} initialSearch={initialSearch} />}
    </CoordinatorDashboardShell>
  );
}
