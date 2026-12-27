'use client';

import {
  ArrowUpRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  LogOutIcon,
  PencilIcon,
  ShieldCheckIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  Badge,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  RecordStateBadge,
} from '@outcometrik/ui';
import type { InstructorOffering } from '../workspace/api';
import type { ApprovedAssessment, GradeRecord } from './api';
import { isDraftDirty, stateLabel, type GradeDraft } from './gradebook-math';

type RosterStudent = InstructorOffering['roster'][number];

function studentInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function shortKey(enrollmentId: string) {
  const compact = enrollmentId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6);
  return `ENR-${compact.toUpperCase() || '000'}`;
}

function StateIcon({
  grade,
  dirty,
}: {
  grade: GradeRecord | undefined;
  dirty: boolean;
}) {
  const [Icon, tone]: [LucideIcon, string] = dirty
    ? [PencilIcon, 'text-amber-600 dark:text-amber-400']
    : !grade
      ? [CircleDashedIcon, 'text-muted-foreground']
      : grade.state === 'scored'
        ? Number(grade.points_earned) === 0
          ? [CircleDotIcon, 'text-foreground']
          : [CircleCheckIcon, 'text-emerald-600 dark:text-emerald-400']
        : grade.state === 'exempt'
          ? [ShieldCheckIcon, 'text-sky-600 dark:text-sky-400']
          : grade.state === 'missing'
            ? [UserXIcon, 'text-destructive']
            : grade.state === 'withdrawn'
              ? [LogOutIcon, 'text-muted-foreground']
              : [CircleAlertIcon, 'text-destructive'];
  return <Icon className={`size-3 shrink-0 ${tone}`} aria-hidden="true" />;
}

function assessmentReadout(grade: GradeRecord | undefined): string {
  if (!grade) return '—';
  if (grade.state === 'scored') {
    return `${grade.points_earned ?? '0'} / ${grade.points_possible}`;
  }
  return stateLabel(grade.state);
}

/**
 * SevenUI LinkedIssuePreview-inspired hover card for gradebook student rows.
 * Keeps the table row ultra-compact (~40px) while revealing student progress,
 * aggregate points, and interactive jump-to-cell linked assessment previews on hover.
 */
export function StudentRowPreview({
  student,
  rowIndex,
  visibleAssessments,
  gradesByCell,
  drafts,
}: {
  student: RosterStudent;
  rowIndex: number;
  visibleAssessments: ApprovedAssessment[];
  gradesByCell: Map<string, GradeRecord>;
  drafts: Record<string, GradeDraft>;
}) {
  let gradedCount = 0;
  let dirtyCount = 0;
  let earnedTotal = 0;
  let possibleTotal = 0;

  const linkedItems = visibleAssessments.map((asmt, colIdx) => {
    const cellKey = `${student.enrollment_id}:${asmt.id}`;
    const grade = gradesByCell.get(cellKey);
    const dirty = isDraftDirty(drafts[cellKey], grade);
    if (grade) gradedCount += 1;
    if (dirty) dirtyCount += 1;
    if (grade?.state === 'scored' && grade.points_earned !== null) {
      const earned = Number(grade.points_earned);
      const possible = Number(grade.points_possible);
      if (Number.isFinite(earned) && Number.isFinite(possible)) {
        earnedTotal += earned;
        possibleTotal += possible;
      }
    }
    return { asmt, colIdx, grade, dirty };
  });

  const completionPct =
    visibleAssessments.length > 0
      ? Math.round((gradedCount / visibleAssessments.length) * 100)
      : 0;
  const scorePct =
    possibleTotal > 0 ? Math.round((earnedTotal / possibleTotal) * 100) : null;

  function focusAssessmentCell(colIdx: number) {
    if (typeof document === 'undefined') return;
    const target = document.querySelector<HTMLElement>(
      `[data-grid-focus="${rowIndex}-${colIdx}"]`,
    );
    target?.focus();
  }

  return (
    <HoverCard openDelay={260} closeDelay={120}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className="group/student flex w-full items-center gap-2 rounded-[var(--radius-input,6px)] px-1 py-0.5 text-left transition-colors hover:bg-[var(--surface-tray,var(--muted))]/75 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Avatar size="sm" className="size-6 shrink-0">
            <AvatarFallback className="bg-[var(--accent-soft)] text-[10px] font-semibold text-[var(--accent-primary)]">
              {studentInitials(student.name)}
            </AvatarFallback>
          </Avatar>
          <span className="truncate text-xs font-medium text-foreground transition-colors group-hover/student:text-[var(--accent-primary)]">
            {student.name}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {dirtyCount > 0 && (
              <span
                className="size-1.5 rounded-full bg-amber-500"
                title={`${dirtyCount} unsaved edit${dirtyCount === 1 ? '' : 's'} in row`}
                aria-label={`${dirtyCount} unsaved edits`}
              />
            )}
            <span className="tabular-mono rounded bg-[var(--surface-tray,var(--muted))] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {gradedCount}/{visibleAssessments.length}
            </span>
          </span>
        </button>
      </HoverCardTrigger>

      <HoverCardContent
        side="right"
        align="start"
        sideOffset={8}
        className="w-80 overflow-hidden bg-[var(--surface-tray,var(--muted))]/85 p-1 backdrop-blur-sm"
      >
        <div className="rounded-[calc(var(--radius-xl,14px)-4px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] p-3 shadow-[var(--elevation-raised)]">
          {/* Header: Identity + Status */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar className="size-8 shrink-0">
                <AvatarFallback className="bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent-primary)]">
                  {studentInitials(student.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm leading-tight font-semibold text-foreground">
                  {student.name}
                </p>
                <p className="tabular-mono mt-0.5 text-[11px] text-muted-foreground">
                  {shortKey(student.enrollment_id)}
                </p>
              </div>
            </div>
            {student.status === 'withdrawn' ? (
              <RecordStateBadge state="withdrawn" className="shrink-0" />
            ) : (
              <Badge
                variant={
                  student.status === 'enrolled' ? 'success' : 'secondary'
                }
                className="shrink-0"
              >
                {student.status}
              </Badge>
            )}
          </div>

          {/* Progress summary */}
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground">
                Graded{' '}
                <span className="tabular-mono font-medium text-foreground">
                  {gradedCount}/{visibleAssessments.length}
                </span>
              </span>
              {scorePct !== null ? (
                <span className="tabular-mono font-medium text-foreground">
                  {earnedTotal.toFixed(1).replace(/\.0$/, '')} /{' '}
                  {possibleTotal.toFixed(1).replace(/\.0$/, '')} pts ({scorePct}
                  %)
                </span>
              ) : (
                <span className="text-muted-foreground">No scored entries</span>
              )}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-tray,var(--muted))]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-200"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          {/* Linked Assessments (SevenUI LinkedIssuePreview list) */}
          <div className="mt-3 border-t border-[var(--hairline,var(--border))] pt-2.5">
            <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              Linked assessments
            </p>
            <div className="space-y-0.5">
              {linkedItems.map(({ asmt, colIdx, grade, dirty }) => (
                <button
                  key={asmt.id}
                  type="button"
                  onClick={() => focusAssessmentCell(colIdx)}
                  className="group/link flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-tray,var(--muted))]/75 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <StateIcon grade={grade} dirty={dirty} />
                    <span className="truncate font-medium text-foreground">
                      {asmt.title}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {grade && grade.version > 1 && (
                      <span className="tabular-mono rounded bg-[var(--accent-soft)] px-1 py-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
                        v{grade.version}
                      </span>
                    )}
                    <span className="tabular-mono text-[11px] text-muted-foreground group-hover/link:text-foreground">
                      {dirty ? 'Unsaved' : assessmentReadout(grade)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tray footer */}
        <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-muted-foreground">
          {dirtyCount > 0 ? (
            <span className="font-medium text-amber-600 dark:text-amber-400">
              {dirtyCount} unsaved edit{dirtyCount === 1 ? '' : 's'} pending
            </span>
          ) : (
            <span>Click an assessment to jump to cell</span>
          )}
          <ArrowUpRightIcon className="size-3 shrink-0" aria-hidden="true" />
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
