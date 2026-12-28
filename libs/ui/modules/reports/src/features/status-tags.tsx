import * as React from 'react';
import { RecordStateBadge, StatusDot, cn } from '@outcometrik/ui';
import { freshnessLabel } from './student-profile/format';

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

/** One look for a published snapshot's freshness, wherever it is listed. */
export function FreshnessTag({
  publication,
}: {
  publication: { stale: boolean };
}) {
  return publication.stale ? (
    <StaleTag label={freshnessLabel(publication)} />
  ) : (
    <StatusDot variant="success" label={freshnessLabel(publication)} />
  );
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
