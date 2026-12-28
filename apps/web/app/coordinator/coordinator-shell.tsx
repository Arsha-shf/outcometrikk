'use client';

import { useMemo, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { buildDefaultRoleNav } from '@outcometrik/access';
import { RoleLayoutShell } from '../_components/role-layout-shell';

/** Coordinator shell whose sidebar links keep the program the coordinator is working on. */
export function CoordinatorShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const program = useSearchParams().get('program');
  const navItems = useMemo(
    () =>
      buildDefaultRoleNav('coordinator', pathname).map((item) => ({
        ...item,
        href: program
          ? `${item.href}?${new URLSearchParams({ program })}`
          : item.href,
      })),
    [pathname, program],
  );
  return (
    <RoleLayoutShell role="coordinator" trackHash navItems={navItems}>
      {children}
    </RoleLayoutShell>
  );
}
