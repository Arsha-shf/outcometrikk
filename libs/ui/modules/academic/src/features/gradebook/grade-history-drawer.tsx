'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  HistoryIcon,
  MessageSquareTextIcon,
  PencilLineIcon,
  RefreshCwIcon,
  XIcon,
} from 'lucide-react';
import { errorMessage } from '@outcometrik/access';
import {
  Badge,
  Button,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  PullToRefresh,
  Skeleton,
  ErrorState,
} from '@outcometrik/ui';
import { getGradeHistory, type GradeHistoryEntry } from './api';
import { stateLabel } from './gradebook-math';

type HistoryFilter = 'all' | 'scores' | 'reasons';

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function classifyEntry(entry: GradeHistoryEntry): {
  title: string;
  kind: 'initial' | 'score' | 'state';
} {
  if (!entry.old_state) {
    return { title: 'Recorded initial grade', kind: 'initial' };
  }
  if (entry.old_state !== entry.new_state) {
    return {
      title: `Changed state to ${stateLabel(entry.new_state)}`,
      kind: 'state',
    };
  }
  return { title: 'Updated score', kind: 'score' };
}

function formatStateValue(
  state: GradeHistoryEntry['old_state'] | GradeHistoryEntry['new_state'],
  points: string | null,
): string {
  if (!state) return 'Not entered';
  if (state === 'scored') return `${points ?? '0'} pts`;
  return stateLabel(state);
}

function EntryIcon({ kind }: { kind: 'initial' | 'score' | 'state' }) {
  if (kind === 'initial') {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
        <CheckCircle2Icon className="size-4" aria-hidden="true" />
      </span>
    );
  }
  if (kind === 'state') {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400">
        <RefreshCwIcon className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
      <PencilLineIcon className="size-4" aria-hidden="true" />
    </span>
  );
}

function GradeHistoryFeed({
  gradeId,
  batchName,
  version,
}: {
  gradeId: string;
  batchName: string;
  version: number;
}) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const history = useQuery({
    queryKey: ['academic', 'grade-history', gradeId],
    queryFn: ({ signal }) => getGradeHistory(gradeId, signal),
  });

  const entries = Array.isArray(history.data) ? history.data : [];
  const scoreEntries = entries.filter(
    (entry) =>
      entry.new_state === 'scored' &&
      entry.old_points_earned !== entry.new_points_earned,
  );
  const reasonEntries = entries.filter((entry) => Boolean(entry.reason.trim()));

  const visibleEntries =
    filter === 'scores'
      ? scoreEntries
      : filter === 'reasons'
        ? reasonEntries
        : entries;

  return (
    <>
      {/* BoardUI segmented filter bar + refresh trigger */}
      <div className="flex items-center gap-1.5 border-b border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--muted))]/40 px-3 py-2">
        <div
          role="tablist"
          aria-label="Filter grade activity"
          className="grid flex-1 grid-cols-3 gap-1 rounded-lg bg-[var(--surface-tray,var(--muted))]/90 p-0.5"
        >
          {(
            [
              { id: 'all', label: 'All', count: entries.length },
              { id: 'scores', label: 'Scores', count: scoreEntries.length },
              { id: 'reasons', label: 'Reasons', count: reasonEntries.length },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'bg-[var(--surface-panel,var(--card))] text-foreground shadow-[var(--elevation-raised)]'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-mono rounded px-1 text-[10px] ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'bg-background/60 text-muted-foreground'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={() => void history.refetch()}
          disabled={history.isFetching}
          aria-label="Refresh grade activity"
          title="Refresh grade activity (or pull down feed)"
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <RefreshCwIcon
            className={`size-3.5 ${history.isFetching ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </Button>
      </div>

      {/* Scrollable beUI PullToRefresh grouped feed */}
      <PullToRefresh
        onRefresh={async () => {
          await history.refetch();
        }}
        refreshing={history.isRefetching}
        ariaLabel="Grade activity feed"
        className="max-h-80"
        contentClassName="divide-y divide-[var(--hairline,var(--border))]"
      >
        {history.isPending && (
          <div className="space-y-2.5 p-3" role="status">
            <span className="sr-only">Loading change history…</span>
            <div className="flex items-start gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
            </div>
          </div>
        )}

        {history.isError && (
          <ErrorState
            title="Unable to load change history"
            message={errorMessage(history.error)}
            onRetry={() => void history.refetch()}
          />
        )}

        {!history.isPending &&
          !history.isError &&
          visibleEntries.length === 0 && (
            <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
              <HistoryIcon
                className="mb-2 size-5 text-muted-foreground/60"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-foreground">
                {entries.length === 0
                  ? 'No historical revisions recorded yet.'
                  : 'No entries match this filter.'}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {entries.length === 0
                  ? 'Every saved edit and post-release correction will appear here.'
                  : 'Switch back to All to inspect the complete audit trail.'}
              </p>
            </div>
          )}

        {visibleEntries.map((entry) => {
          const { title, kind } = classifyEntry(entry);
          const beforeVal = formatStateValue(
            entry.old_state,
            entry.old_points_earned,
          );
          const afterVal = formatStateValue(
            entry.new_state,
            entry.new_points_earned,
          );

          return (
            <div
              key={entry.version}
              className="flex items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[var(--surface-tray,var(--muted))]/40"
            >
              <EntryIcon kind={kind} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-foreground">
                      {title}
                    </span>
                    <Badge
                      variant="outline"
                      className="tabular-mono shrink-0 px-1.5 py-0 text-[10px]"
                    >
                      v{entry.version}
                    </Badge>
                  </div>
                  <time
                    dateTime={entry.created_at}
                    title={new Date(entry.created_at).toLocaleString()}
                    className="shrink-0 text-[11px] text-muted-foreground"
                  >
                    {formatRelativeTime(entry.created_at)}
                  </time>
                </div>

                {/* Before → After delta strip */}
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
                  {entry.old_state ? (
                    <>
                      <span className="tabular-mono rounded bg-[var(--surface-tray,var(--muted))] px-1.5 py-0.5 text-muted-foreground line-through">
                        {beforeVal}
                      </span>
                      <ArrowRightIcon
                        className="size-3 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="tabular-mono rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-semibold text-[var(--accent-primary)]">
                        {afterVal}
                      </span>
                    </>
                  ) : (
                    <span className="tabular-mono rounded bg-emerald-500/12 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      {afterVal}
                    </span>
                  )}
                </div>

                {entry.reason && (
                  <div className="mt-1.5 flex items-start gap-1.5 rounded-md bg-[var(--surface-tray,var(--muted))]/65 px-2 py-1 text-[11px] text-muted-foreground">
                    <MessageSquareTextIcon
                      className="mt-0.5 size-3 shrink-0 text-muted-foreground/80"
                      aria-hidden="true"
                    />
                    <span className="leading-snug">{entry.reason}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </PullToRefresh>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--muted))]/45 px-3.5 py-2 text-[11px] text-muted-foreground">
        <span className="truncate">Pull to refresh · {batchName}</span>
        <span className="tabular-mono shrink-0 font-medium text-foreground">
          Current v{version}
        </span>
      </div>
    </>
  );
}

/**
 * BoardUI NotificationCenter-inspired interactive grade activity popover.
 * Replaces the tiny icon-only trigger with a comfortable, tactile revision pill
 * (`HistoryIcon` + `v{version}` + live revision dot) that opens a filterable
 * activity feed right beside the cell.
 */
export function GradeHistoryDrawer({
  gradeId,
  studentName,
  assessmentTitle,
  batchName,
  version,
  open,
  onOpenChange,
}: {
  gradeId: string;
  studentName: string;
  assessmentTitle: string;
  batchName: string;
  version: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const hasRevisions = version > 1;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="xs"
          variant="outline"
          aria-label={`History for ${studentName} (${assessmentTitle})`}
          title="View grade activity & revision history"
          className={`tabular-mono relative h-7 gap-1.5 px-2 text-[11px] font-medium ${
            hasRevisions
              ? 'border-[var(--accent-primary)]/30 bg-[var(--accent-soft)]/60 text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]'
              : 'border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--muted))]/55 text-muted-foreground hover:bg-[var(--surface-panel,var(--card))] hover:text-foreground'
          }`}
        >
          <HistoryIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>v{version}</span>
          {hasRevisions && (
            <span
              className="size-1.5 rounded-full bg-[var(--accent-primary)]"
              aria-hidden="true"
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[360px] overflow-hidden sm:w-[400px]"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--hairline,var(--border))] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm leading-tight font-semibold text-foreground">
                Grade activity
              </h3>
              <Badge variant={hasRevisions ? 'info' : 'secondary'}>
                v{version}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {studentName} · {assessmentTitle}
            </p>
          </div>
          <PopoverClose asChild>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label="Close grade activity"
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </Button>
          </PopoverClose>
        </div>

        {open && (
          <GradeHistoryFeed
            gradeId={gradeId}
            batchName={batchName}
            version={version}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
