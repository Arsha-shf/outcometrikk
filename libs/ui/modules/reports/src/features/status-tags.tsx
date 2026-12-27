import * as React from 'react';
import { RecordStateBadge, cn } from '@outcometrik/ui';

export function MeasuredZeroTag({
  value = '0.0',
  ...props
}: React.ComponentProps<'span'> & { value?: string }) {
  return (
    <RecordStateBadge
      state="zero"
      label={value}
      aria-label={`Measured score ${value}`}
      {...props}
    />
  );
}

export function StaleTag({
  label,
  ...props
}: React.ComponentProps<'span'> & { label?: string }) {
  return <RecordStateBadge state="stale" label={label} {...props} />;
}

export function NotAssessedText({
  label = '— Not assessed',
  className,
  ...props
}: React.ComponentProps<'span'> & { label?: string }) {
  return (
    <RecordStateBadge
      state="not-assessed"
      data-slot="not-assessed-text"
      label={label}
      className={cn('whitespace-normal', className)}
      {...props}
    />
  );
}
