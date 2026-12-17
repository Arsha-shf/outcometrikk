import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../utils/cn';

/** Styling variants for compound `StatCard` containers using SevenUI layered surface tokens. */
export const statCardVariants = cva(
  'flex flex-col rounded-[var(--radius-card,10px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] text-card-foreground shadow-[var(--elevation-raised,var(--shadow-sm))] dark:shadow-none',
  {
    variants: {
      density: {
        default: 'gap-2 p-5',
        compact: 'gap-1 p-3.5',
      },
      tone: {
        default: '',
        subtle: 'bg-[var(--surface-tray,var(--surface-subtle))] shadow-none',
        accent:
          'border-[var(--accent-border)] bg-[var(--accent-soft)]/55 shadow-[var(--elevation-highlight)]',
      },
    },
    defaultVariants: {
      density: 'default',
      tone: 'default',
    },
  },
);

export type StatCardProps = React.ComponentProps<'div'> &
  VariantProps<typeof statCardVariants>;

/** Composable KPI / metric summary card container. */
export function StatCard({
  className,
  density,
  tone,
  ...props
}: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      className={cn(statCardVariants({ density, tone }), className)}
      {...props}
    />
  );
}

/** Header row pairing a `StatCardLabel` with an optional trailing badge or icon. */
export function StatCardHeader({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="stat-card-header"
      className={cn('flex items-center justify-between gap-2', className)}
      {...props}
    />
  );
}

/** Muted metric label for `StatCard`. */
export function StatCardLabel({
  className,
  ...props
}: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="stat-card-label"
      className={cn('text-xs font-medium text-muted-foreground', className)}
      {...props}
    />
  );
}

/** Primary numeric or scalar value display with tabular figure alignment. */
export function StatCardValue({
  className,
  ...props
}: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="stat-card-value"
      className={cn(
        'text-2xl font-semibold tracking-tight text-foreground tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

/** Supporting hint or delta line below `StatCardValue`. */
export function StatCardDescription({
  className,
  ...props
}: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="stat-card-description"
      className={cn('text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}
