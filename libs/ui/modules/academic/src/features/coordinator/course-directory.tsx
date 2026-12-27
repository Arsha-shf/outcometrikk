'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  DataTable,
  DataTableBody,
  DataTableCaption,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableSearch,
  DataTableToolbar,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  NativeSelect,
  NativeSelectOption,
  sortDataRows,
  type DataTableSort,
  Button,
  FilterSummary,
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

type SyllabusFilter = 'all' | ReadinessOffering['syllabus_status'];

function DirectoryRow({
  offering: o,
  programId,
  termId,
  onOpenSyllabus,
}: {
  offering: ReadinessOffering;
  programId: string;
  termId: string | null;
  onOpenSyllabus: (offering: ReadinessOffering) => void;
}) {
  return (
    <DataTableRow>
      <DataTableCell className="whitespace-normal">
        <div className="font-medium">{o.label}</div>
        <div className="text-xs text-muted-foreground">{o.course_title}</div>
        <div className="text-xs text-muted-foreground">
          {o.instructors.join(', ') || 'Unassigned'}
        </div>
      </DataTableCell>
      <DataTableCell className="whitespace-normal">
        <ul className="flex flex-wrap gap-1">
          {o.programs.map((p) => (
            <li key={p.id} title={p.title}>
              <Badge variant="outline">{p.code}</Badge>
            </li>
          ))}
        </ul>
      </DataTableCell>
      <DataTableCell>
        <SyllabusCell offering={o} />
        {o.stale_publication && (
          <div className="mt-1">
            <StaleTag label="Stale publication" />
          </div>
        )}
      </DataTableCell>
      <DataTableCell className="whitespace-normal text-xs tabular-nums">
        {o.mapped_pos.length > 0
          ? o.mapped_pos
              .map(
                (po) =>
                  `${po.code}${po.weight ? ` (weight ${po.weight})` : ''}`,
              )
              .join(', ')
          : 'None mapped'}
      </DataTableCell>
      <DataTableCell className="whitespace-normal text-xs tabular-nums">
        {o.po_means.length > 0 ? (
          o.po_means.map((m) => `${m.code} ${m.mean} (n=${m.n})`).join(', ')
        ) : (
          <NotAssessedText />
        )}
      </DataTableCell>
      <DataTableCell className="whitespace-normal">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            className="underline"
            onClick={() => onOpenSyllabus(o)}
          >
            Syllabus &amp; mapping
            <span className="sr-only"> for {o.label}</span>
          </button>
          <Link
            className="underline"
            href={scopedHref(
              '/coordinator/approvals',
              { program: programId },
              '#course-po-weights',
            )}
          >
            Weights
            <span className="sr-only"> for {o.label}</span>
          </Link>
          <Link
            className="underline"
            href={scopedHref('/coordinator/analytics', {
              program: programId,
              course: o.course_id,
              term: termId,
            })}
          >
            Analytics
            <span className="sr-only"> for {o.label}</span>
          </Link>
          <RosterCsvImportDialog offeringId={o.id} offeringLabel={o.label} />
        </div>
      </DataTableCell>
    </DataTableRow>
  );
}

function Directory({
  data,
  initialSearch,
}: {
  data: CoordinatorDashboardData;
  initialSearch: string;
}) {
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<DataTableSort | null>({
    key: 'course',
    direction: 'asc',
  });
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<SyllabusFilter>('all');
  const [active, setActive] = useState<ReadinessOffering | null>(null);
  const needle = search.trim().toLowerCase();
  const filtered = data.offerings.filter(
    (o) =>
      (status === 'all' ||
        o.syllabus_status === status ||
        (status === 'draft' && Boolean(o.pending_syllabus_id))) &&
      [o.label, o.course_title, ...o.instructors].some((text) =>
        text.toLowerCase().includes(needle),
      ),
  );
  const rows = sortDataRows(filtered, sort, { course: (o) => o.label });

  return (
    <>
      <DataTable
        sort={sort}
        onSortChange={setSort}
        search={search}
        onSearchChange={setSearch}
      >
        <DataTableToolbar>
          <DataTableSearch
            label="Search program courses"
            placeholder="Filter by code, title or instructor…"
          />
          <label className="flex items-center gap-2 text-sm">
            Syllabus
            <NativeSelect
              size="sm"
              value={status}
              onChange={(e) => setStatus(e.target.value as SyllabusFilter)}
            >
              <NativeSelectOption value="all">All</NativeSelectOption>
              <NativeSelectOption value="approved">Approved</NativeSelectOption>
              <NativeSelectOption value="draft">
                Pending approval
              </NativeSelectOption>
              <NativeSelectOption value="none">No syllabus</NativeSelectOption>
            </NativeSelect>
          </label>
          <FilterSummary
            shown={rows.length}
            total={data.offerings.length}
            itemLabel="offerings"
            onClear={() => {
              setSearch('');
              setStatus('all');
            }}
          />
        </DataTableToolbar>
        <DataTableContainer>
          <DataTableContent>
            <DataTableCaption className="sr-only">
              Offerings in the selected program and term
            </DataTableCaption>
            <DataTableHeader>
              <DataTableRow interactive={false}>
                <DataTableHead sortKey="course">Course</DataTableHead>
                <DataTableHead>Programs</DataTableHead>
                <DataTableHead>Syllabus</DataTableHead>
                <DataTableHead>Mapped POs</DataTableHead>
                <DataTableHead>Provisional PO means</DataTableHead>
                <DataTableHead>Actions</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {rows.length === 0 ? (
                <DataTableEmpty colSpan={6}>
                  {data.offerings.length === 0 ? (
                    'No offerings for this program in the selected term.'
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <p>No offerings match these filters.</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSearch('');
                          setStatus('all');
                        }}
                      >
                        Clear filters
                      </Button>
                    </div>
                  )}
                </DataTableEmpty>
              ) : (
                rows.map((o) => (
                  <DirectoryRow
                    key={o.id}
                    offering={o}
                    programId={data.selected_program}
                    termId={data.selected_term}
                    onOpenSyllabus={setActive}
                  />
                ))
              )}
            </DataTableBody>
          </DataTableContent>
        </DataTableContainer>
      </DataTable>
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
