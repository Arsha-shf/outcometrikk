import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { RoleLayoutShell } from '../_components/role-layout-shell';

export const metadata: Metadata = {
  title: 'Student Portal | Outcometrik',
  description: 'Program Outcome attainment profile, courses, and snapshots.',
};

export default function StudentLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense>
      <RoleLayoutShell role="student">{children}</RoleLayoutShell>
    </Suspense>
  );
}
