import * as React from 'react';
import { cn } from '../utils/cn';

/**
 * Tactile keyboard shortcut cap styled after SevenUI with top optical highlight
 * and crisp monospaced contrast.
 */
export function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'pointer-events-none inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-[4px] border border-[var(--hairline-strong,var(--border-strong))] bg-[var(--surface-panel,var(--card))] px-1.5 font-mono text-[11px] font-medium text-foreground shadow-[var(--elevation-highlight),0_1px_0_var(--hairline)] select-none',
        className,
      )}
      {...props}
    />
  );
}

/** Inline cluster of `Kbd` keycaps representing a chord or shortcut sequence. */
export function KbdGroup({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="kbd-group"
      className={cn('inline-flex items-center gap-1', className)}
      {...props}
    />
  );
}
