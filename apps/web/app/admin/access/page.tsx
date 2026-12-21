import type { Metadata } from 'next';
import { AdminPeopleAccess } from '@outcometrik/access/admin';

export const metadata: Metadata = {
  title: 'People & Access | Outcometrik',
};

export default function AdminAccessPage() {
  return <AdminPeopleAccess />;
}
