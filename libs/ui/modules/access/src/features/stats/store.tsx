'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import { useQuery } from '@tanstack/react-query';
import { getDashboard } from '../administration/api';
import { useSelectedInstitution } from '../institutions';

/**
 * UI state for the institution dashboard query (people search + paging).
 * Server data itself stays in TanStack Query; see `useInstitutionDashboard`.
 */
export interface StatsStoreState {
  search: string;
  page: number;
  setSearch: (search: string) => void;
  setPage: (page: number) => void;
}

export function createStatsStore(): StoreApi<StatsStoreState> {
  return createStore<StatsStoreState>((set) => ({
    search: '',
    page: 1,
    setSearch: (search) => set({ search, page: 1 }),
    setPage: (page) => set({ page }),
  }));
}

const StatsStoreContext = createContext<StoreApi<StatsStoreState> | null>(
  null,
);

/** Must be rendered inside `<InstitutionsStoreProvider>`. */
export function StatsStoreProvider({ children }: { children: ReactNode }) {
  const institution = useSelectedInstitution();
  // Re-keying resets search and paging whenever the institution changes.
  return <StatsStoreRoot key={institution.id}>{children}</StatsStoreRoot>;
}

function StatsStoreRoot({ children }: { children: ReactNode }) {
  const [store] = useState(createStatsStore);
  return (
    <StatsStoreContext.Provider value={store}>
      {children}
    </StatsStoreContext.Provider>
  );
}

export function useStatsStore<T>(selector: (state: StatsStoreState) => T): T {
  const store = useContext(StatsStoreContext);
  if (!store) {
    throw new Error('useStatsStore must be used inside <StatsStoreProvider>.');
  }
  return useStore(store, selector);
}

export const institutionDashboardKey = 'institution-admin';

/** Dashboard data for the selected institution, filtered by the store's search/page. */
export function useInstitutionDashboard() {
  const institution = useSelectedInstitution();
  const search = useStatsStore((state) => state.search);
  const page = useStatsStore((state) => state.page);
  return useQuery({
    queryKey: [institutionDashboardKey, institution.id, search, page],
    queryFn: ({ signal }) => getDashboard(institution.id, search, page, signal),
    staleTime: 0,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === institution.id ? previous : undefined,
  });
}
