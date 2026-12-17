'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@outcometrik/ui';
import { RoleAccessGate, useRoleAccess } from '../role-access';

/**
 * Auth-gated wrapper for student portal workspace views.
 */
export function StudentDashboard({ children }: { children?: ReactNode }) {
  const { session, allowed } = useRoleAccess('student');

  return (
    <RoleAccessGate
      session={session}
      allowed={allowed}
      roleLabel="Student"
      loadingFallback={
        <div className="space-y-4" role="status">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <div className="flex flex-col gap-6">{children}</div>
    </RoleAccessGate>
  );
}
