import type { Metadata } from 'next';
import { AdminOfferings } from '@outcometrik/access';

export const metadata: Metadata = {
  title: 'Programs & Offerings | Outcometrik',
};

export default function AdminOfferingsPage() {
  return <AdminOfferings />;
}
