'use client';

import { AlertCircle, ArrowRight, GripVertical } from 'lucide-react';
import type { MappingDefinition } from './types';

export function UnmappedRail({
  items,
  editable,
  onDragStart,
}: {
  items: MappingDefinition[];
  editable: boolean;
  onDragStart: (event: React.DragEvent<HTMLButtonElement>, id: string) => void;
}) {
  return (
    <aside className="flex min-h-0 flex-col border-b border-border/80 bg-card/85 lg:border-r lg:border-b-0">
      <div className="border-b border-border/70 px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <h6 className="text-sm font-semibold">Unmapped items</h6>
          <span className="tabular-nums rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {items.length}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Drag an isolated item onto a compatible node.
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--accent-border)] bg-[var(--accent-soft)]/40 px-3 py-6 text-center text-xs">
            <AlertCircle
              className="size-4 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <p className="font-medium">Everything is connected</p>
            <p className="text-muted-foreground">No isolated nodes remain.</p>
          </div>
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              draggable={editable}
              onDragStart={(event) => onDragStart(event, item.id)}
              className="group flex min-h-11 w-full items-center gap-2 rounded-lg border border-border/80 bg-background px-2.5 py-2 text-left transition-[background-color,border-color,transform] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/45 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none"
              disabled={!editable}
              aria-label={`Drag ${item.code} to connect it`}
            >
              <GripVertical
                className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                  {item.kind === 'assessment'
                    ? 'Assessment'
                    : item.kind === 'lo'
                      ? 'Learning outcome'
                      : 'Program outcome'}
                </span>
                <span className="block truncate text-sm font-medium">
                  {item.code}
                </span>
              </span>
              <ArrowRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
