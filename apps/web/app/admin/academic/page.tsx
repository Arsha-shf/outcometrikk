import type { Metadata } from 'next';
import { AcademicCatalogDashboard } from '@outcometrik/academic';

export const metadata: Metadata = {
  title: 'Academic Catalog | Outcometrik',
};

export default function AcademicSetupPage() {
  return <AcademicCatalogDashboard />;
}
