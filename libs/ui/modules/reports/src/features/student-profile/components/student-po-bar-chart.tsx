'use client';

import { memo } from 'react';
import type { StudentPOProfileItem } from '../types';

const SCALE_TICKS = [0, 25, 50, 75, 100] as const;

export const StudentPoAttainmentChart = memo(function StudentPoAttainmentChart({
  items,
  measuredCount,
}: {
  items: readonly StudentPOProfileItem[];
  measuredCount: number;
}) {
  return (
    <div
      aria-label="Program Outcome attainment chart (0 to 100 scale)"
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          PO1–PO11 Attainment Overview (0–100 scale)
        </span>
        <span>
          {measuredCount} of {items.length} outcomes measured
        </span>
      </div>

      <div
        aria-hidden="true"
        className="grid grid-cols-[6rem_1fr_9rem] items-center gap-3 text-[11px] text-muted-foreground"
      >
        <span>Outcome</span>
        <div className="flex justify-between border-b pb-1 font-mono">
          {SCALE_TICKS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
        <span className="text-right">Score · Status</span>
      </div>

      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const isMeasured = item.value !== null;
          const barWidth = isMeasured
            ? Math.max(0, Math.min(100, item.value as number))
            : 0;
          return (
            <li
              key={item.code}
              className="grid grid-cols-[6rem_1fr_9rem] items-center gap-3 text-xs"
            >
              <span className="font-mono font-semibold">{item.code}</span>
              {isMeasured ? (
                <div className="relative h-5 w-full overflow-hidden rounded bg-muted">
                  <div
                    className="h-full rounded bg-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
                    style={{ width: `${barWidth}%` }}
                  />
                  <span className="sr-only">
                    {item.code}: {item.displayValue} out of 100,{' '}
                    {item.statusLabel}, coverage {item.coverageDisplay}
                  </span>
                </div>
              ) : (
                <div className="flex h-5 w-full items-center rounded border border-dashed border-muted-foreground/40 px-2 text-[11px] text-muted-foreground">
                  <span>— {item.statusLabel}</span>
                </div>
              )}
              <div className="flex items-center justify-end gap-1.5 text-right font-mono">
                <span className="font-semibold">{item.displayValue}</span>
                <span className="text-muted-foreground">
                  · {item.statusLabel}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
