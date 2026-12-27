import { PageHeader } from '@outcometrik/ui';
import { CoordinatorPublicationsManager } from '@outcometrik/academic';

export default async function CoordinatorPublicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>;
}) {
  const { program } = await searchParams;
  return (
    <section
      aria-labelledby="coordinator-publications-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="coordinator-publications-title"
        title="Calculation runs & immutable publications"
        description="Verify pre-publication readiness gates, run deterministic decimal calculations, and seal immutable publication series with manifest hashes."
      />
      <CoordinatorPublicationsManager
        key={program ?? 'default'}
        initialProgramId={program}
      />
    </section>
  );
}
