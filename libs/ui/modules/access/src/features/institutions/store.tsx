'use client';

import { ArrowRightIcon } from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import { Button, Skeleton } from '@outcometrik/ui';
import { SessionMenu, useSession } from '../session/components';
import { errorMessage, type Scope } from '../session/api';
import { Gate } from '../gate';

export interface InstitutionsStoreState {
  institutions: Scope[];
  selectedId: string;
  selectInstitution: (id: string) => void;
}

function createInstitutionsStore(
  institutions: Scope[],
): StoreApi<InstitutionsStoreState> {
  return createStore<InstitutionsStoreState>((set) => ({
    institutions,
    selectedId: institutions[0]?.id ?? '',
    selectInstitution: (id) => set({ selectedId: id }),
  }));
}

const InstitutionsStoreContext =
  createContext<StoreApi<InstitutionsStoreState> | null>(null);

/**
 * Resolves the signed-in administrator's institutions and exposes them, plus
 * the currently selected institution, to the admin workspace.
 */
export function InstitutionsStoreProvider({
  children,
}: {
  children: ReactNode;
}) {
  const session = useSession();

  if (session.isPending)
    return (
      <div className="flex flex-col gap-6" role="status">
        <span className="sr-only">Loading your institution…</span>
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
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
  if (institutions.length === 0)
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
  return (
    <InstitutionsStoreRoot institutions={institutions}>
      {children}
    </InstitutionsStoreRoot>
  );
}

function InstitutionsStoreRoot({
  institutions,
  children,
}: {
  institutions: Scope[];
  children: ReactNode;
}) {
  const [store] = useState(() => createInstitutionsStore(institutions));
  return (
    <InstitutionsStoreContext.Provider value={store}>
      {children}
    </InstitutionsStoreContext.Provider>
  );
}

export function useInstitutionsStore<T>(
  selector: (state: InstitutionsStoreState) => T,
): T {
  const store = useContext(InstitutionsStoreContext);
  if (!store) {
    throw new Error(
      'useInstitutionsStore must be used inside <InstitutionsStoreProvider>.',
    );
  }
  return useStore(store, selector);
}

/** The institution currently selected in the admin workspace. */
export function useSelectedInstitution(): Scope {
  const institutions = useInstitutionsStore((state) => state.institutions);
  const selectedId = useInstitutionsStore((state) => state.selectedId);
  return institutions.find((s) => s.id === selectedId) ?? institutions[0];
}
