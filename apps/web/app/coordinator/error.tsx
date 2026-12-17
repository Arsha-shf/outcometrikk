'use client';

import { WorkspaceErrorFallback } from '../_components/route-boundaries';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <WorkspaceErrorFallback error={error} reset={reset} />;
}
