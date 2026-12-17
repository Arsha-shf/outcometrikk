import * as React from 'react';
import { Clock } from 'lucide-react';
import { StatusBadge, cn } from '@outcometrik/ui';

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
      <Clock aria-hidden="true" />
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
