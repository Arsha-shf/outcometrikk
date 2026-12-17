import type { Metadata } from 'next';
import { AdminActivity } from '@outcometrik/access';

export const metadata: Metadata = {
  title: 'Activity Log | Outcometrik',
};

export default function AdminActivityPage() {
  return <AdminActivity />;
}
