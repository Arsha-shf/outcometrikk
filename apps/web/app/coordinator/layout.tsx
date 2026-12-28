import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { CoordinatorShell } from './coordinator-shell';

export const metadata: Metadata = {
  title: 'Coordinator Governance | Outcometrik',
  description:
    'Cohort attainment analytics, syllabus approvals, PO1–PO11 sets, and immutable publications.',
};

export default function CoordinatorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense>
      <CoordinatorShell>{children}</CoordinatorShell>
    </Suspense>
  );
}
