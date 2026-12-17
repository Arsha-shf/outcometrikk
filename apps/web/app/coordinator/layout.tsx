import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { RoleLayoutShell } from '../_components/role-layout-shell';

export const metadata: Metadata = {
  title: 'Coordinator Governance | Outcometrik',
  description:
    'Cohort attainment analytics, syllabus approvals, PO1–PO11 sets, and immutable publications.',
};

export default function CoordinatorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <RoleLayoutShell role="coordinator" trackHash>
      {children}
    </RoleLayoutShell>
  );
}
