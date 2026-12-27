'use client';

import { memo } from 'react';
import { AttainmentChart, type AttainmentRow } from '@outcometrik/ui';
import type { StudentPOProfileItem } from '../types';

export function toStudentRow(
  item: StudentPOProfileItem,
  previous?: { item: StudentPOProfileItem | undefined; label: string },
): AttainmentRow {
  return {
    id: item.code,
    code: item.code,
    label: item.label || undefined,
    value: item.value,
    display: item.displayValue,
    missing:
      item.value === null
        ? {
            state: item.status === 'ALL_EXEMPT' ? 'exempt' : 'not-assessed',
            label: `— ${item.statusLabel}`,
          }
        : undefined,
    coverage:
      item.coveragePercent === null
        ? undefined
        : `${item.coverageDisplay} coverage`,
    previous: previous && {
      value: previous.item?.value ?? null,
      display: previous.item?.displayValue ?? '—',
      label: previous.label,
    },
  };
}

export const StudentPoAttainmentChart = memo(function StudentPoAttainmentChart({
  items,
  measuredCount,
  threshold = null,
  onInspect,
  compare,
}: {
  items: readonly StudentPOProfileItem[];
  measuredCount: number;
  threshold?: number | null;
  onInspect?: (code: string, trigger: HTMLElement) => void;
  compare?: { items: readonly StudentPOProfileItem[]; label: string };
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        {measuredCount} of {items.length} outcomes measured
      </p>
      <AttainmentChart
        label="Program Outcome attainment chart (0 to 100 scale)"
        rows={items.map((item) =>
          toStudentRow(
            item,
            compare && {
              item: compare.items.find((other) => other.code === item.code),
              label: compare.label,
            },
          ),
        )}
        threshold={threshold}
        onSelect={onInspect}
        selectLabel="Open evidence trace"
        sortable
        hideTable
      />
    </div>
  );
});
