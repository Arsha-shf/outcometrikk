'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  InstitutionsStoreProvider,
  RoleWorkspaceShell,
  StatsStoreProvider,
  type WorkspaceRole,
} from '@outcometrik/access';

export function RoleLayoutShell({
  role,
  trackHash = false,
  children,
}: {
  role: WorkspaceRole;
  trackHash?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() || `/${role}`;
  const router = useRouter();
  const [hash, setHash] = useState('');

  useEffect(() => {
    if (!trackHash) return;
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [trackHash]);

  const handleRedirect = useCallback(
    (target: string) => {
      router.replace(target);
    },
    [router],
  );

  return (
    <RoleWorkspaceShell
      role={role}
      brandSubtitle="Acıbadem CSE"
      currentPath={pathname}
      currentHash={hash}
      linkComponent={Link}
      onRedirect={handleRedirect}
    >
      {children}
    </RoleWorkspaceShell>
  );
}

export function AdminLayoutShell({ children }: { children: ReactNode }) {
  return (
    <RoleLayoutShell role="admin">
      <InstitutionsStoreProvider>
        <StatsStoreProvider>{children}</StatsStoreProvider>
      </InstitutionsStoreProvider>
    </RoleLayoutShell>
  );
}
