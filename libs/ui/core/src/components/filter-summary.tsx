'use client';

import { XIcon } from 'lucide-react';
import { Button } from './button';

export interface FilterSummaryProps {
  shown: number;
  total: number;
  /** Plural noun, for example "courses". */
  itemLabel: string;
  onClear: () => void;
}

/** Says how much a filter is hiding, and undoes it in one step. */
export function FilterSummary({
  shown,
  total,
  itemLabel,
  onClear,
}: FilterSummaryProps) {
  return (
    <div
      aria-live="polite"
      className="flex min-h-8 items-center gap-2 text-xs text-muted-foreground"
    >
      {shown < total && (
        <>
          <span className="tabular-nums">
            {shown} of {total} {itemLabel}
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={onClear}>
            <XIcon aria-hidden="true" />
            Clear filters
          </Button>
        </>
      )}
    </div>
  );
}
