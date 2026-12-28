'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UsersIcon } from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  RecordDataTable,
  DataTableRowActions,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Skeleton,
  StatCard,
  StatCardDescription,
  StatCardHeader,
  StatCardLabel,
  StatCardValue,
} from '@outcometrik/ui';
import { AcademicQuery } from '../academic-query';
import { RoleAccessGate, useRoleAccess } from '../role-access';
import { SyllabusWorkspace } from '../syllabus/components';
import { getInstructorWorkspace, type InstructorOffering } from './api';

function rosterInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function RosterPreviewCell({ offering }: { offering: InstructorOffering }) {
  const activeStudents = offering.roster.filter(
    (student) => student.status === 'enrolled',
  ).length;
  const totalStudents = offering.roster.length;
  const activeRatio =
    totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 100) : 0;

  return (
    <HoverCard openDelay={220} closeDelay={120}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className="group/roster flex w-48 flex-col gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[var(--surface-tray,var(--muted))]/75 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            {totalStudents > 0 ? (
              <div className="flex items-center -space-x-1.5">
                {offering.roster.slice(0, 4).map((student) => (
                  <Avatar
                    key={student.enrollment_id}
                    size="sm"
                    className="size-5 ring-2 ring-[var(--surface-panel,var(--card))]"
                  >
                    <AvatarFallback className="bg-[var(--accent-soft)] text-[9px] font-semibold text-[var(--accent-primary)]">
                      {rosterInitials(student.name)}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {totalStudents > 4 && (
                  <span className="tabular-mono flex size-5 items-center justify-center rounded-full bg-[var(--surface-tray,var(--muted))] text-[9px] font-semibold text-muted-foreground ring-2 ring-[var(--surface-panel,var(--card))]">
                    +{totalStudents - 4}
                  </span>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <UsersIcon className="size-3" aria-hidden="true" />
                Empty
              </span>
            )}
            <span className="tabular-mono text-[11px] font-medium text-foreground">
              {activeStudents}/{totalStudents}{' '}
              <span className="text-muted-foreground">({activeRatio}%)</span>
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-tray,var(--muted))]">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
              style={{ width: `${activeRatio}%` }}
            />
          </div>
        </button>
      </HoverCardTrigger>

      <HoverCardContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-72 overflow-hidden bg-[var(--surface-tray,var(--muted))]/85 p-1 backdrop-blur-sm"
      >
        <div className="rounded-[calc(var(--radius-xl,14px)-4px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] p-3 shadow-[var(--elevation-raised)]">
          <div className="flex items-center justify-between gap-2 pb-2">
            <p className="text-xs font-semibold text-foreground">
              {offering.label} roster
            </p>
            <Badge variant={activeStudents > 0 ? 'success' : 'secondary'}>
              {activeStudents} active
            </Badge>
          </div>
          {totalStudents > 0 ? (
            <ul className="max-h-48 divide-y divide-[var(--hairline,var(--border))] overflow-y-auto">
              {offering.roster.slice(0, 8).map((student) => (
                <li
                  key={student.enrollment_id}
                  className="flex items-center justify-between gap-2 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar size="sm" className="size-5 shrink-0">
                      <AvatarFallback className="bg-[var(--accent-soft)] text-[9px] font-semibold text-[var(--accent-primary)]">
                        {rosterInitials(student.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate font-medium text-foreground">
                      {student.name}
                    </span>
                  </div>
                  <Badge
                    variant={
                      student.status === 'enrolled' ? 'success' : 'secondary'
                    }
                  >
                    {student.status}
                  </Badge>
                </li>
              ))}
              {totalStudents > 8 && (
                <li className="pt-1.5 text-[11px] text-muted-foreground">
                  +{totalStudents - 8} more students in gradebook
                </li>
              )}
            </ul>
          ) : (
            <p className="py-2 text-xs text-muted-foreground">
              No students are enrolled in this offering yet.
            </p>
          )}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

function InstructorOfferingsSection({
  offerings,
}: {
  offerings: InstructorOffering[];
}) {
  const [activeSyllabusOffering, setActiveSyllabusOffering] =
    useState<InstructorOffering | null>(null);

  const enrolledCount = offerings.reduce(
    (total, offering) =>
      total +
      offering.roster.filter((student) => student.status === 'enrolled').length,
    0,
  );
  const totalRoster = offerings.reduce(
    (total, offering) => total + offering.roster.length,
    0,
  );

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard density="compact" tone="accent">
          <StatCardHeader>
            <StatCardLabel>Assigned offerings</StatCardLabel>
            <Badge variant="outline">Active term</Badge>
          </StatCardHeader>
          <StatCardValue>{offerings.length}</StatCardValue>
          <StatCardDescription>
            Courses open for mapping &amp; grading
          </StatCardDescription>
        </StatCard>
        <StatCard density="compact">
          <StatCardHeader>
            <StatCardLabel>Active students</StatCardLabel>
            <Badge variant="success">Enrolled</Badge>
          </StatCardHeader>
          <StatCardValue>{enrolledCount}</StatCardValue>
          <StatCardDescription>
            Across {offerings.length} section
            {offerings.length === 1 ? '' : 's'}
          </StatCardDescription>
        </StatCard>
        <StatCard density="compact">
          <StatCardHeader>
            <StatCardLabel>Total roster seats</StatCardLabel>
          </StatCardHeader>
          <StatCardValue>{totalRoster}</StatCardValue>
          <StatCardDescription>
            {totalRoster - enrolledCount} inactive or withdrawn
          </StatCardDescription>
        </StatCard>
      </div>

      {offerings.length > 0 ? (
        <section
          aria-labelledby="assigned-offerings-title"
          className="space-y-3"
        >
          <h2 id="assigned-offerings-title" className="text-section-title">
            Assigned offerings
          </h2>
          <RecordDataTable
            rows={offerings}
            caption="Assigned course offerings"
            itemLabel="offerings"
            searchLabel="Search assigned offerings"
            getRowId={(o) => o.id}
            getSearchText={(o) =>
              [o.label, o.course, o.program, o.term].join(' ')
            }
            filters={[
              { key: 'term', label: 'Term', value: (o) => o.term },
              { key: 'program', label: 'Program', value: (o) => o.program },
            ]}
            columns={[
              {
                key: 'course',
                header: 'Course & section',
                rowHeader: true,
                value: (o) => o.label,
                cell: (o) => (
                  <div>
                    <span className="font-semibold">{o.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {o.course}
                    </span>
                  </div>
                ),
              },
              {
                key: 'term',
                header: 'Term & program',
                value: (o) => o.term,
                cell: (o) => (
                  <div>
                    {o.term}
                    <span className="block text-xs text-muted-foreground">
                      {o.program}
                    </span>
                  </div>
                ),
              },
              {
                key: 'roster',
                header: 'Roster',
                numeric: true,
                value: (o) => o.roster.length,
                cell: (o) => <RosterPreviewCell offering={o} />,
              },
              {
                key: 'actions',
                header: 'Actions',
                cell: (o) => (
                  <DataTableRowActions
                    label={`Actions for ${o.label}`}
                    actions={[
                      {
                        label: 'Syllabus & mapping',
                        onSelect: () => setActiveSyllabusOffering(o),
                      },
                    ]}
                  />
                ),
              },
            ]}
          />

          {/* Dedicated slide-over dialog for Syllabus & LO/PO Mapping */}
          <Dialog
            open={activeSyllabusOffering !== null}
            onOpenChange={(open) => {
              if (!open) setActiveSyllabusOffering(null);
            }}
          >
            <DialogContent
              variant="drawer-right"
              className="w-full max-w-3xl overflow-y-auto sm:max-w-3xl"
            >
              {activeSyllabusOffering && (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      {activeSyllabusOffering.label} · Syllabus &amp; mapping
                    </DialogTitle>
                    <DialogDescription>
                      {activeSyllabusOffering.course} ·{' '}
                      {activeSyllabusOffering.program} ·{' '}
                      {activeSyllabusOffering.term}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="mt-4">
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={`/instructor/gradebook?offering=${encodeURIComponent(activeSyllabusOffering.id)}`}
                      >
                        Open gradebook
                      </Link>
                    </Button>
                    <SyllabusWorkspace
                      offering={activeSyllabusOffering.id}
                      canDraft
                      canApprove={false}
                    />
                  </div>
                </>
              )}
            </DialogContent>
          </Dialog>
        </section>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No offerings assigned</EmptyTitle>
            <EmptyDescription>
              When an offering is assigned to you, its roster and grade
              operations will appear here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </>
  );
}

/**
 * Cohesive instructor workspace using a big-row BoardUI DataTable for assigned
 * offerings, HoverCard roster previews, and a slide-over dialog for syllabus mapping.
 */
export function InstructorDashboard() {
  const { session, allowed } = useRoleAccess('instructor');
  const workspace = useQuery({
    queryKey: ['academic', 'instructor'],
    queryFn: ({ signal }) => getInstructorWorkspace(signal),
    enabled: allowed,
  });

  return (
    <RoleAccessGate
      session={session}
      allowed={allowed}
      roleLabel="Instructor"
      loadingFallback={
        <div className="space-y-4" role="status">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <section
        aria-labelledby="instructor-page-title"
        className="flex w-full flex-col gap-5"
      >
        <header className="space-y-0.5">
          <h1
            id="instructor-page-title"
            className="text-xl font-semibold tracking-tight text-balance text-foreground"
          >
            My courses &amp; mapping
          </h1>
          <p className="text-xs text-muted-foreground">
            Offerings, rosters, syllabus structure, and gradebook access.
          </p>
        </header>

        <AcademicQuery query={workspace}>
          <AcademicQuery.Loading label="Loading your assigned offerings…" />
          <AcademicQuery.Error title="Unable to load assigned offerings" />
          <AcademicQuery.Ready<{ offerings: InstructorOffering[] }>>
            {(data) => (
              <InstructorOfferingsSection offerings={data.offerings} />
            )}
          </AcademicQuery.Ready>
        </AcademicQuery>
      </section>
    </RoleAccessGate>
  );
}
