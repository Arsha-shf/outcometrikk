import { AcademicCatalogDashboard } from '@outcometrik/academic';

export default async function AcademicCatalogResourcePage({
  params,
}: {
  params: Promise<{ resource: string }>;
}) {
  const { resource } = await params;
  return <AcademicCatalogDashboard resourcePage={resource} />;
}
