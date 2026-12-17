'use client';

import Link from 'next/link';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
} from '@outcometrik/ui';

export function WorkspaceLoadingSkeleton() {
  return (
    <div
      className="flex flex-col gap-5"
      role="status"
      aria-label="Loading workspace route"
    >
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function WorkspaceErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 py-8">
      <Alert variant="destructive">
        <AlertTitle>Unable to render this workspace view</AlertTitle>
        <AlertDescription>
          <p>{error.message || 'An unexpected rendering error occurred.'}</p>
        </AlertDescription>
        <AlertAction>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              Retry
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/">Home</Link>
            </Button>
          </div>
        </AlertAction>
      </Alert>
    </div>
  );
}
