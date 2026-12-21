import type { Metadata } from 'next';
import { AdminAuditLog } from '@outcometrik/access/admin';

export const metadata: Metadata = {
  title: 'Audit log | Administration',
};

export default function AdminAuditPage() {
  return <AdminAuditLog />;
}
