'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import {
  buildAdminRoleNav,
  InstitutionsStoreProvider,
  InstitutionWorkspaceSwitcher,
  StatsStoreProvider,
} from '@outcometrik/access/admin';
import { RoleLayoutShell } from './role-layout-shell';

export function AdminLayoutShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/admin';

  return (
    <InstitutionsStoreProvider>
      <StatsStoreProvider>
        <RoleLayoutShell
          role="admin"
          navItems={buildAdminRoleNav(pathname)}
          workspaceSwitcher={(compact) => (
            <InstitutionWorkspaceSwitcher compact={compact} />
          )}
        >
          {children}
        </RoleLayoutShell>
      </StatsStoreProvider>
    </InstitutionsStoreProvider>
  );
}
