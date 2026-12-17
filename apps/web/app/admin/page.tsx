import type { Metadata } from 'next';
import { AdminOverview } from '@outcometrik/access';

export const metadata: Metadata = {
  title: 'Admin Overview | Outcometrik',
};

export default function AdminPage() {
  return <AdminOverview />;
}
