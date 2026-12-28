'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { ArrowDownIcon, ChevronRightIcon } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Button } from '../button';
import { RecordStateBadge, type RecordState } from '../record-state-badge';
import { ChartFrame } from './chart-frame';
import { formatDelta, SCALE_TICKS, scoreDelta } from './scale';

export interface AttainmentRow {
  id: string;
  /** Short name shown first, for example "PO3" or a snapshot name. */
  code: string;
  label?: string;
  /** 0..100, or null when unassessed. Null is drawn as an empty dashed track. */
  value: number | null;
  /** The server's rounded figure. Ignored when value is null. */
  display: string;
  missing?: { state: RecordState; label: string };
  /** How much of the population or evidence the figure rests on. */
  coverage?: string;
  note?: string;
  previous?: { value: number | null; display: string; label: string };
  /** Evidence shown under the row when it is opened. */
  detail?: ReactNode;
}

export interface AttainmentChartProps {
  /** Accessible name of the chart and caption of its table. */
  label: string;
  rows: readonly AttainmentRow[];
  threshold: number | null;
  /** Opens evidence elsewhere, such as a drawer. Takes precedence over detail. */
  onSelect?: (id: string, trigger: HTMLElement) => void;
  selectLabel?: string;
  /** Offer "needs attention first" ordering. */
  sortable?: boolean;
  hideTable?: boolean;
}

const NOT_ASSESSED = {
  state: 'not-assessed',
  label: '— Not assessed',
} as const;

const GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 md:grid-cols-[minmax(6rem,18rem)_minmax(8rem,1fr)_11rem]';

const isBelow = (value: number | null, threshold: number | null) =>
  value !== null && threshold !== null && value < threshold;

function targetStatus(value: number | null, threshold: number | null) {
  if (value === null || threshold === null) return null;
  const gap = scoreDelta(value, threshold) as number;
  return gap < 0 ? `Below target by ${Math.abs(gap).toFixed(1)}` : 'On target';
}

/** Furthest below target first, then the rest by score, unassessed last. */
export function byAttention(
  rows: readonly AttainmentRow[],
): readonly AttainmentRow[] {
  return [...rows].sort((a, b) => (a.value ?? 101) - (b.value ?? 101));
}

function Track({
  row,
  threshold,
}: {
  row: AttainmentRow;
  threshold: number | null;
}) {
  const previous = row.previous?.value;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative col-span-2 row-start-2 block h-4 rounded-sm md:col-span-1 md:col-start-2 md:row-start-1',
        row.value === null
          ? 'border border-dashed border-muted-foreground/50'
          : 'bg-[var(--chart-track)]',
      )}
    >
      {row.value !== null && (
        <span
          className={cn(
            'absolute inset-y-0.5 left-0 min-w-0.5 rounded-sm transition-[width] duration-200 motion-reduce:transition-none',
            isBelow(row.value, threshold)
              ? 'bg-destructive'
              : 'bg-[var(--chart-value)]',
          )}
          style={{ width: `${row.value}%` }}
        />
      )}
      {typeof previous === 'number' && (
        <span
          className="absolute -inset-y-1 w-2 -translate-x-1/2 rounded-sm border-2 border-foreground bg-background/60"
          style={{ left: `${previous}%` }}
        />
      )}
      {threshold !== null && (
        <span
          className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-foreground"
          style={{ left: `${threshold}%` }}
        />
      )}
    </span>
  );
}

function Figure({
  row,
  threshold,
}: {
  row: AttainmentRow;
  threshold: number | null;
}) {
  const delta = scoreDelta(row.value, row.previous?.value ?? null);
  const status = targetStatus(row.value, threshold);
  const missing = row.missing ?? NOT_ASSESSED;
  return (
    <span className="col-start-2 row-start-1 flex flex-col items-end text-right text-xs text-muted-foreground md:col-start-3">
      <span className="flex flex-wrap-reverse items-baseline justify-end gap-x-2">
        {status && (
          <span
            className={cn(
              isBelow(row.value, threshold) && 'font-medium text-destructive',
            )}
          >
            {isBelow(row.value, threshold) && (
              <ArrowDownIcon
                className="mr-1 inline size-3"
                aria-hidden="true"
              />
            )}
            {status}
          </span>
        )}
        {row.value === null ? (
          <RecordStateBadge state={missing.state} label={missing.label} />
        ) : row.value === 0 ? (
          <RecordStateBadge state="zero" label={`${row.display} recorded`} />
        ) : (
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {row.display}
          </span>
        )}
      </span>
      {row.previous && (
        <span className="tabular-nums">
          {delta === null
            ? `Not assessed ${row.value === null ? 'in this one' : `in ${row.previous.label}`}`
            : `${formatDelta(delta)} from ${row.previous.display}`}
        </span>
      )}
      {row.coverage && <span>{row.coverage}</span>}
    </span>
  );
}

function Row({
  row,
  threshold,
  onSelect,
  selectLabel,
}: {
  row: AttainmentRow;
  threshold: number | null;
  onSelect?: AttainmentChartProps['onSelect'];
  selectLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const expandable = !onSelect && Boolean(row.detail);
  const interactive = Boolean(onSelect) || expandable;
  const spoken = [
    `${row.code}: ${row.value === null ? 'not assessed' : `${row.display} out of 100`}`,
    targetStatus(row.value, threshold) ??
      (row.value === null ? (row.missing ?? NOT_ASSESSED).label : null),
    row.coverage,
  ]
    .filter(Boolean)
    .join(', ');

  const content = (
    <>
      <span className="col-start-1 row-start-1 min-w-0">
        <span className="flex items-center gap-1 font-semibold">
          {expandable && (
            <ChevronRightIcon
              aria-hidden="true"
              className={cn(
                'size-3.5 shrink-0 transition-transform motion-reduce:transition-none',
                open && 'rotate-90',
              )}
            />
          )}
          {row.code}
        </span>
        {row.label && (
          <span
            className="block truncate text-xs text-muted-foreground"
            title={row.label}
          >
            {row.label}
          </span>
        )}
        {row.note && (
          <span className="block text-xs text-muted-foreground">
            {row.note}
          </span>
        )}
      </span>
      <Track row={row} threshold={threshold} />
      <Figure row={row} threshold={threshold} />
    </>
  );

  return (
    <li className="border-t border-border first:border-t-0">
      {interactive ? (
        <button
          type="button"
          className={cn(
            GRID,
            'w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          )}
          aria-label={`${spoken}. ${selectLabel}.`}
          aria-haspopup={onSelect ? 'dialog' : undefined}
          aria-expanded={expandable ? open : undefined}
          aria-controls={expandable && open ? detailId : undefined}
          onClick={(event) =>
            onSelect
              ? onSelect(row.id, event.currentTarget)
              : setOpen((value) => !value)
          }
        >
          {content}
        </button>
      ) : (
        <div className={cn(GRID, 'px-2 py-1.5 text-sm')}>
          <span className="sr-only">{spoken}</span>
          {content}
        </div>
      )}
      {expandable && open && (
        <div
          id={detailId}
          className="motion-reveal mb-3 ml-2 border-l-2 border-primary py-1 pl-3 text-sm"
        >
          {row.detail}
        </div>
      )}
    </li>
  );
}

export function AttainmentChart({
  label,
  rows,
  threshold,
  onSelect,
  selectLabel = onSelect ? 'Open evidence' : 'Show details',
  sortable = false,
  hideTable = false,
}: AttainmentChartProps) {
  const [attentionFirst, setAttentionFirst] = useState(false);
  const ordered = useMemo(
    () => (attentionFirst ? byAttention(rows) : rows),
    [rows, attentionFirst],
  );
  const below = rows.filter((row) => isBelow(row.value, threshold));
  const unassessed = rows.filter((row) => row.value === null).length;
  const compared = rows.find((row) => row.previous)?.previous?.label;

  return (
    <ChartFrame
      table={
        hideTable
          ? undefined
          : {
              caption: `${label}${threshold === null ? '' : `. Target ${threshold}`}.`,
              columns: [
                'Item',
                'Score (0–100)',
                'Against target',
                'Coverage',
                ...(compared ? [compared, 'Change'] : []),
              ],
              rows: ordered.map((row) => {
                const delta = scoreDelta(
                  row.value,
                  row.previous?.value ?? null,
                );
                return {
                  id: row.id,
                  cells: [
                    row.label ? `${row.code} · ${row.label}` : row.code,
                    row.value === null
                      ? (row.missing ?? NOT_ASSESSED).label
                      : row.display,
                    targetStatus(row.value, threshold) ?? '—',
                    row.coverage ?? '—',
                    ...(compared
                      ? [
                          row.previous?.display ?? '—',
                          delta === null ? '—' : formatDelta(delta),
                        ]
                      : []),
                  ],
                };
              }),
            }
      }
      toolbar={
        sortable && (
          <div role="group" aria-label="Order" className="flex gap-1">
            {[
              [false, 'Outcome order'],
              [true, 'Needs attention first'],
            ].map(([value, text]) => (
              <Button
                key={String(value)}
                type="button"
                size="sm"
                variant={attentionFirst === value ? 'outline' : 'ghost'}
                aria-pressed={attentionFirst === value}
                onClick={() => setAttentionFirst(value as boolean)}
              >
                {text}
              </Button>
            ))}
          </div>
        )
      }
    >
      <div role="group" aria-label={label} className="flex flex-col gap-2">
        {threshold !== null && (
          <p className="text-sm">
            <span className="font-medium">
              {below.length === 0
                ? 'Nothing assessed is below target.'
                : `Below target: ${below.map((row) => row.code).join(', ')}.`}
            </span>{' '}
            <span className="text-muted-foreground">
              {unassessed > 0 && `${unassessed} not assessed. `}
              Target marker at {threshold}.
            </span>
          </p>
        )}
        <div aria-hidden="true" className={cn(GRID, 'hidden px-2 md:grid')}>
          <span />
          <span className="flex justify-between border-b border-border text-xs tabular-nums text-muted-foreground">
            {SCALE_TICKS.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </span>
        </div>
        <ul>
          {ordered.map((row) => (
            <Row
              key={row.id}
              row={row}
              threshold={threshold}
              onSelect={onSelect}
              selectLabel={selectLabel}
            />
          ))}
        </ul>
      </div>
    </ChartFrame>
  );
}
