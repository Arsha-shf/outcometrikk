import type { Metadata } from 'next';
import { AdminPageClient } from './admin-page-client';

export const metadata: Metadata = {
  title: 'Admin Overview | Outcometrik',
};

export default function AdminPage() {
  return <AdminPageClient />;
}
