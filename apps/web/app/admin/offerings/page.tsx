import type { Metadata } from 'next';
import { AdminOfferings } from '@outcometrik/access/admin';

export const metadata: Metadata = {
  title: 'Programs & Offerings | Outcometrik',
};

export default function AdminOfferingsPage() {
  return <AdminOfferings />;
}
