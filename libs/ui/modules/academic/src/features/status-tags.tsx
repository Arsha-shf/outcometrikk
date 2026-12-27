import * as React from 'react';
import { RecordStateBadge, cn } from '@outcometrik/ui';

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
