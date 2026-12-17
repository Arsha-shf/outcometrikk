import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../utils/cn';

const statusDotVariants = cva('size-1.5 shrink-0 rounded-full', {
  variants: {
    variant: {
      success: 'bg-[var(--status-success-fg)]',
      warning: 'bg-[var(--status-warn-fg)]',
      danger: 'bg-[var(--status-danger-fg)]',
      info: 'bg-[var(--status-info-fg)]',
      neutral: 'bg-muted-foreground',
    },
  },
  defaultVariants: {
    variant: 'neutral',
  },
});

export interface StatusDotProps
  extends React.ComponentProps<'span'>, VariantProps<typeof statusDotVariants> {
  label: string;
}

export function StatusDot({
  label,
  variant = 'neutral',
  className,
  ...props
}: StatusDotProps) {
  return (
    <span
      data-slot="status-dot"
      data-variant={variant}
      className={cn(
        'inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap text-muted-foreground',
        className,
      )}
      {...props}
    >
      <span className={statusDotVariants({ variant })} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export const statusBadgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[var(--radius-tag,4px)] px-1.5 py-0.5 text-[11.5px] leading-4 font-semibold whitespace-nowrap select-none [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        neutral: 'border-[var(--border-strong)] bg-muted text-muted-foreground',
        contrast:
          'border-[1.5px] border-foreground bg-card font-mono text-foreground [font-variant-numeric:tabular-nums_slashed-zero]',
        success:
          'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
        warning:
          'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]',
        danger:
          'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]',
        info: 'border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
      },
      borderStyle: {
        solid: 'border border-solid',
        dashed: 'border border-dashed',
        dotted: 'border border-dotted',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      borderStyle: 'solid',
    },
  },
);

export interface StatusBadgeProps
  extends
    React.ComponentProps<'span'>,
    VariantProps<typeof statusBadgeVariants> {}

export function StatusBadge({
  variant = 'neutral',
  borderStyle = 'solid',
  className,
  ...props
}: StatusBadgeProps) {
  return (
    <span
      data-slot="status-badge"
      data-variant={variant}
      className={cn(statusBadgeVariants({ variant, borderStyle }), className)}
      {...props}
    />
  );
}
