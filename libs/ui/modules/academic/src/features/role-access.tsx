'use client';

import { ArrowRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage, SessionMenu, useSession } from '@outcometrik/access';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from '@outcometrik/ui';

type SessionResult = ReturnType<typeof useSession>;

/** Returns whether the active session includes the given institution role. */
function hasSessionRole(session: SessionResult, role: string): boolean {
  return Boolean(
    session.data?.roles.some((assignment) => assignment.role === role),
  );
}

/** Reads the active user session and checks membership for a required role. */
export function useRoleAccess(role: string) {
  const session = useSession();
  const allowed = hasSessionRole(session, role);
  return { session, allowed };
}

/**
 * Centered or full-page message frame rendered when a feature route lacks session/role access.
 */
export function RoleMessageFrame({
  title,
  layout = 'centered',
  children,
}: {
  title: string;
  layout?: 'centered' | 'page';
  children: ReactNode;
}) {
  if (layout === 'page') {
    return (
      <main className="mx-auto flex min-h-svh max-w-4xl flex-col gap-4 p-8">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <SessionMenu />
        </header>
        {children}
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-lg items-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          <EmptyDescription>{children}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}

/**
 * Shared authentication and role authorization gate for `@outcometrik/academic` workspaces.
 */
export function RoleAccessGate({
  session,
  allowed,
  roleLabel,
  deniedMessage,
  layout = 'centered',
  loadingLabel = 'Loading workspace',
  loadingFallback,
  children,
}: {
  session: SessionResult;
  allowed: boolean;
  roleLabel: string;
  deniedMessage?: string;
  layout?: 'centered' | 'page';
  loadingLabel?: string;
  loadingFallback?: ReactNode;
  children: ReactNode;
}) {
  if (session.isPending) {
    return (
      loadingFallback ?? (
        <main className="mx-auto flex max-w-4xl flex-col gap-4 p-8">
          <Skeleton className="h-10 w-64" />
          <span className="sr-only">{loadingLabel}</span>
          <Skeleton className="h-48 w-full" />
        </main>
      )
    );
  }

  if (session.isError) {
    return (
      <RoleMessageFrame title="Unable to load your session." layout={layout}>
        <p role="alert">{errorMessage(session.error)}</p>
        <Button onClick={() => void session.refetch()}>Try again</Button>
      </RoleMessageFrame>
    );
  }

  if (!session.data?.user) {
    return (
      <RoleMessageFrame title="Sign in to continue." layout={layout}>
        <a href="/login">
          Go to sign in
          <ArrowRightIcon className="ml-1 inline size-3.5" aria-hidden="true" />
        </a>
      </RoleMessageFrame>
    );
  }

  if (!allowed) {
    return (
      <RoleMessageFrame title={`${roleLabel} access required.`} layout={layout}>
        {layout === 'page' ? (
          <p>
            {deniedMessage ??
              `This account has no active ${roleLabel.toLowerCase()} role.`}
          </p>
        ) : (
          <>
            {deniedMessage ??
              `This account has no active ${roleLabel.toLowerCase()} role.`}
            <SessionMenu />
          </>
        )}
      </RoleMessageFrame>
    );
  }

  return <>{children}</>;
}
