'use client';

import { memo } from 'react';
import { OutcomeRadar } from '@outcometrik/ui';
import { profileHighlights } from '../highlights';
import type { StudentPOProfileItem } from '../types';

type Inspect = (code: string, trigger: HTMLElement) => void;

const evidenceLabel = (item: StudentPOProfileItem) =>
  `Show evidence for ${item.code}, ${
    item.value === null ? item.statusLabel : `score ${item.displayValue}`
  }${item.belowTarget ? ', below target' : ''}`;

/** One column per outcome. Used when too few are scored to draw a radar shape. */
function OutcomeStrip({
  items,
  threshold,
  onInspect,
}: {
  items: readonly StudentPOProfileItem[];
  threshold: number | null;
  onInspect: Inspect;
}) {
  return (
    <ul
      aria-label="All program outcomes"
      className="grid gap-1 sm:gap-2"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => (
        <li key={item.code}>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={evidenceLabel(item)}
            title={item.label || item.code}
            onClick={(event) => onInspect(item.code, event.currentTarget)}
            className="group flex w-full flex-col items-center gap-1 rounded-md py-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className={`relative block h-24 w-full max-w-8 overflow-hidden rounded ${
                item.value === null
                  ? 'border border-dashed border-muted-foreground/50'
                  : 'bg-[var(--chart-track)]'
              }`}
            >
              {item.value !== null && (
                <span
                  className={`absolute inset-x-0 bottom-0 ${
                    item.belowTarget
                      ? 'bg-[var(--chart-below)]'
                      : 'bg-[var(--chart-value)]'
                  }`}
                  style={{
                    height: `${Math.min(100, Math.max(0, item.value))}%`,
                  }}
                />
              )}
              {threshold !== null && (
                <span
                  className="absolute inset-x-0 h-0.5 bg-[var(--chart-target)]"
                  style={{ bottom: `${threshold}%` }}
                />
              )}
            </span>
            <span
              aria-hidden
              className="text-[10px] font-semibold tabular-nums sm:text-sm"
            >
              {item.value === null ? '—' : item.displayValue}
            </span>
            <span
              aria-hidden
              className="text-[10px] text-muted-foreground sm:text-xs"
            >
              <span className="max-sm:hidden">PO</span>
              {item.code.replace(/^PO/, '')}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function HighlightList({
  title,
  hint,
  empty,
  items,
  onInspect,
}: {
  title: string;
  hint?: string;
  empty: string;
  items: readonly StudentPOProfileItem[];
  onInspect: Inspect;
}) {
  return (
    <div className="min-w-0">
      <h4 className="text-sm font-semibold">{title}</h4>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-1 divide-y">
          {items.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(event) => onInspect(item.code, event.currentTarget)}
                className="flex min-h-11 w-full items-center gap-3 rounded-sm py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">
                    {item.label || item.code}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {item.code}
                    {item.coveragePercent !== null &&
                      item.coveragePercent < 100 &&
                      `, only ${item.coverageDisplay} assessed so far`}
                  </span>
                </span>
                <span
                  className={`text-base font-semibold tabular-nums ${
                    item.belowTarget ? 'text-destructive' : ''
                  }`}
                >
                  {item.displayValue}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const StudentPOOverview = memo(function StudentPOOverview({
  items,
  threshold,
  onInspect,
}: {
  items: readonly StudentPOProfileItem[];
  threshold: number | null;
  onInspect: Inspect;
}) {
  const { headline, strengths, gaps, lowest, unmeasured } = profileHighlights(
    items,
    threshold,
  );
  const hasGaps = gaps.length > 0;
  const asRadar = items.length - unmeasured.length >= 3;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-xl font-semibold tracking-tight">{headline}</h3>
        <p className="text-sm text-muted-foreground">
          Select any outcome to see the grades behind it.
        </p>
      </div>
      <div
        className={
          asRadar
            ? 'grid items-center gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-10'
            : 'flex flex-col gap-5'
        }
      >
        {asRadar ? (
          <OutcomeRadar
            label="All program outcomes"
            threshold={threshold}
            points={items.map((item) => ({
              id: item.code,
              code: item.code,
              title: item.label || item.code,
              value: item.value,
              display: item.displayValue,
              below: item.belowTarget,
              actionLabel: evidenceLabel(item),
            }))}
            onSelect={onInspect}
          />
        ) : (
          <OutcomeStrip
            items={items}
            threshold={threshold}
            onInspect={onInspect}
          />
        )}
        <div
          className={
            asRadar
              ? 'grid gap-6 max-lg:border-t max-lg:pt-4 md:max-lg:grid-cols-2'
              : 'grid gap-6 border-t pt-4 md:grid-cols-2'
          }
        >
          <HighlightList
            title="Strengths"
            hint="Your highest published scores"
            empty="No assessed outcome is at target yet."
            items={strengths}
            onInspect={onInspect}
          />
          <HighlightList
            title={hasGaps ? 'Gaps' : 'Room to grow'}
            hint={
              hasGaps
                ? 'Below the target, lowest first'
                : 'Your lowest scores among the rest'
            }
            empty="Nothing else to show."
            items={hasGaps ? gaps : lowest}
            onInspect={onInspect}
          />
        </div>
      </div>
      {unmeasured.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Without a score, which is not the same as zero:{' '}
          {unmeasured
            .map((item) => `${item.code} (${item.statusLabel.toLowerCase()})`)
            .join(', ')}
          .
        </p>
      )}
    </div>
  );
});
