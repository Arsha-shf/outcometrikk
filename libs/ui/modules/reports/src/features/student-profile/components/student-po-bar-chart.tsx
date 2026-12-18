'use client';

import { memo } from 'react';
import type { StudentPOProfileItem } from '../types';

const SCALE_TICKS = [0, 25, 50, 75, 100] as const;

function rowStatus(item: StudentPOProfileItem, threshold: number | null) {
  if (item.value === null) return `— ${item.statusLabel}`;
  if (threshold === null) return item.statusLabel;
  return item.value >= threshold ? 'At/above target' : 'Below target';
}

export const StudentPoAttainmentChart = memo(function StudentPoAttainmentChart({
  items,
  measuredCount,
  threshold = null,
  onInspect,
}: {
  items: readonly StudentPOProfileItem[];
  measuredCount: number;
  threshold?: number | null;
  onInspect?: (code: string, trigger: HTMLElement) => void;
}) {
  return (
    <div
      aria-label="Program Outcome attainment chart (0 to 100 scale)"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          PO1–PO11 attainment (0–100 scale)
        </span>
        <span>
          {`${measuredCount} of ${items.length} outcomes measured`}
          {threshold !== null ? ` · Target marker at ${threshold}` : ''}
        </span>
      </div>

      <div
        aria-hidden="true"
        className="grid grid-cols-[4rem_1fr_11rem] items-center gap-3 px-1 text-[11px] text-muted-foreground"
      >
        <span>Outcome</span>
        <div className="flex justify-between border-b pb-1 font-mono">
          {SCALE_TICKS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
        <span className="text-right">Score · Status</span>
      </div>

      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const measured = item.value !== null;
          const width = measured
            ? Math.max(0, Math.min(100, item.value as number))
            : 0;
          const belowTarget =
            measured && threshold !== null && (item.value as number) < threshold;
          const status = rowStatus(item, threshold);
          return (
            <li key={item.code}>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`${item.code}: ${
                  measured ? `${item.displayValue} out of 100` : 'not assessed'
                }, ${status}. Open evidence trace.`}
                onClick={(event) => onInspect?.(item.code, event.currentTarget)}
                className="grid w-full grid-cols-[4rem_1fr_11rem] items-center gap-3 rounded-md px-1 py-1 text-left text-xs hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="font-mono font-semibold">{item.code}</span>
                {measured ? (
                  <span className="relative block h-5 w-full rounded bg-muted">
                    <span
                      className={`block h-full rounded-l transition-[width] duration-200 ease-out motion-reduce:transition-none ${
                        belowTarget ? 'bg-destructive/70' : 'bg-primary'
                      }`}
                      style={{ width: `${width}%` }}
                    />
                    {threshold !== null && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-foreground"
                        style={{ left: `${threshold}%` }}
                      />
                    )}
                  </span>
                ) : (
                  <span className="flex h-5 w-full items-center rounded border border-dashed border-muted-foreground/40 px-2 text-[11px] text-muted-foreground">
                    {`— ${item.statusLabel}`}
                  </span>
                )}
                <span className="flex items-center justify-end gap-1.5 text-right font-mono">
                  <span className="font-semibold">{item.displayValue}</span>
                  <span className="text-muted-foreground">{`· ${status}`}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
