import type { Metadata } from 'next';
import {
  AcademicCatalogDashboard,
  type CatalogResource,
} from '@outcometrik/academic';

export const metadata: Metadata = {
  title: 'Academic Catalog | Outcometrik',
};

export default async function AcademicSetupPage({
  searchParams,
}: {
  searchParams?: Promise<{ record?: string | string[] }>;
}) {
  const record = (await searchParams)?.record;
  const initialResource: CatalogResource | undefined =
    record === 'offerings' ? 'offerings' : undefined;
  return <AcademicCatalogDashboard initialResource={initialResource} />;
}
