import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { AdminLayoutShell } from '../_components/admin-layout-shell';

export const metadata: Metadata = {
  title: 'Administration | Outcometrik',
  description: 'Institution structure, accounts, and role-based access.',
};

export default function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense>
      <AdminLayoutShell>{children}</AdminLayoutShell>
    </Suspense>
  );
}
