'use client';

import type { ReactNode } from 'react';
import { CircleAlertIcon, RotateCwIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './alert';
import { Button } from './button';
import { Skeleton } from './skeleton';

export interface ErrorStateProps {
  title: string;
  message: ReactNode;
  onRetry?: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{message}</p>
        {onRetry && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={onRetry}
          >
            <RotateCwIcon aria-hidden="true" />
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

export interface TableSkeletonProps {
  /** Read by screen readers while loading. */
  label: string;
  rows?: number;
  columns?: number;
}

export function TableSkeleton({
  label,
  rows = 5,
  columns = 4,
}: TableSkeletonProps) {
  return (
    <div
      role="status"
      className="overflow-hidden rounded-[var(--radius-card,10px)] border border-border"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows + 1 }, (_, row) => (
        <div
          key={row}
          className="flex gap-4 border-b border-border px-3.5 py-3 last:border-b-0"
        >
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton
              key={column}
              className={row === 0 ? 'h-3 flex-1' : 'h-4 flex-1'}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
