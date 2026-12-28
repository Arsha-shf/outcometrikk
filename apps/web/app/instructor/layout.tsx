import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { RoleLayoutShell } from '../_components/role-layout-shell';

export const metadata: Metadata = {
  title: 'Instructor Workspace | Outcometrik',
  description: 'Course syllabi, outcome mappings, rosters, and gradebook.',
};

export default function InstructorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense>
      <RoleLayoutShell role="instructor">{children}</RoleLayoutShell>
    </Suspense>
  );
}
