import * as React from 'react';
import { StatusBadge, cn } from '@outcometrik/ui';

export function MeasuredZeroTag({
  value = '0.0',
  className,
  ...props
}: React.ComponentProps<'span'> & { value?: string }) {
  return (
    <StatusBadge
      variant="contrast"
      borderStyle="solid"
      data-state-kind="measured-zero"
      aria-label={`Measured score ${value}`}
      className={className}
      {...props}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="1" />
      </svg>
      <span>{value}</span>
    </StatusBadge>
  );
}

export function StaleTag({
  label = 'STALE',
  className,
  ...props
}: React.ComponentProps<'span'> & { label?: string }) {
  return (
    <StatusBadge
      variant="warning"
      borderStyle="solid"
      data-state-kind="stale"
      className={className}
      {...props}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
      <span>{label}</span>
    </StatusBadge>
  );
}

export function NotAssessedText({
  label = '— Not assessed',
  className,
  ...props
}: React.ComponentProps<'span'> & { label?: string }) {
  return (
    <span
      data-slot="not-assessed-text"
      className={cn('text-xs font-normal text-muted-foreground', className)}
      {...props}
    >
      {label}
    </span>
  );
}
