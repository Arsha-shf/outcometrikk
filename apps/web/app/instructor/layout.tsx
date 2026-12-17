import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { RoleLayoutShell } from '../_components/role-layout-shell';

export const metadata: Metadata = {
  title: 'Instructor Workspace | Outcometrik',
  description: 'Course syllabi, outcome mappings, rosters, and gradebook.',
};

export default function InstructorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <RoleLayoutShell role="instructor">{children}</RoleLayoutShell>;
}
