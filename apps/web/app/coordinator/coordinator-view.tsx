'use client';

import { useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  CoordinatorCommandCenter,
  CoordinatorCourseDirectory,
  CoordinatorOutcomeMap,
} from '@outcometrik/academic';
import type { CoordinatorScope } from '@outcometrik/academic';

/** Keeps the program and term selection in the URL so it survives navigation. */
function useScopeChange() {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    ({ programId, termId }: CoordinatorScope) => {
      const params = new URLSearchParams();
      if (programId) params.set('program', programId);
      if (termId) params.set('term', termId);
      router.replace(`${pathname}?${params}`, { scroll: false });
    },
    [pathname, router],
  );
}

export function CommandCenterView(scope: CoordinatorScope) {
  return (
    <CoordinatorCommandCenter {...scope} onScopeChange={useScopeChange()} />
  );
}

export function CourseDirectoryView({
  initialSearch,
  ...scope
}: CoordinatorScope & { initialSearch?: string }) {
  return (
    <CoordinatorCourseDirectory
      key={initialSearch}
      {...scope}
      initialSearch={initialSearch}
      onScopeChange={useScopeChange()}
    />
  );
}

export function OutcomeMapView({
  trace,
  ...scope
}: CoordinatorScope & { trace?: string }) {
  return (
    <CoordinatorOutcomeMap
      {...scope}
      initialTrace={trace}
      onScopeChange={useScopeChange()}
    />
  );
}
