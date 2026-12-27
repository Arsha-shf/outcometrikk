'use client';
import { ArrowRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
} from '@outcometrik/ui';
import { SessionMenu, useSession } from '../session/components';
import { errorMessage, type Scope } from '../session/api';

function Gate({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-lg items-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          <EmptyDescription>
            <div>{children}</div>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}

/** Shared loading, sign-in and administrator gates for every /admin screen. */
export function AdminSession({
  children,
}: {
  children: (institutions: Scope[]) => ReactNode;
}) {
  const session = useSession();
  if (session.isPending)
    return (
      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-8" role="status">
        <span className="sr-only">Loading your institution…</span>
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-80 w-full" />
      </main>
    );
  if (session.isError)
    return (
      <Gate title="Unable to load your session">
        <p role="alert">{errorMessage(session.error)}</p>
        <Button className="mt-4" onClick={() => void session.refetch()}>
          Try again
        </Button>
      </Gate>
    );
  if (!session.data.user)
    return (
      <Gate title="Sign in to continue.">
        <p>Your institution workspace requires an administrator account.</p>
        <Button asChild className="mt-4">
          <a href="/login">
            Go to sign in
            <ArrowRightIcon
              className="ml-1 inline size-3.5"
              aria-hidden="true"
            />
          </a>
        </Button>
      </Gate>
    );
  const institutions = session.data.scopes.filter(
    (scope) => scope.kind === 'institution',
  );
  if (!institutions.length)
    return (
      <Gate title="Administrator access required">
        <p>Your account does not have institution administration access.</p>
        <div className="mt-4 flex flex-col items-center gap-4">
          <Button asChild variant="outline">
            <a href="/">Return to your workspace</a>
          </Button>
          <SessionMenu />
        </div>
      </Gate>
    );
  return <>{children(institutions)}</>;
}
