'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { RoleWorkspaceShell } from '@outcometrik/access';

export default function StudentLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname() || '/student';

  return (
    <RoleWorkspaceShell role="student" currentPath={pathname}>
      {children}
    </RoleWorkspaceShell>
  );
}
