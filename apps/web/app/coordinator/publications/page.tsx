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
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Coordinator workspace</p>
        <h1
          id="coordinator-publications-title"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          Calculation runs &amp; immutable publications
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Verify pre-publication readiness gates, run deterministic decimal
          calculations, and seal immutable publication series with manifest
          hashes.
        </p>
      </header>
      <CoordinatorPublicationsManager
        key={program ?? 'default'}
        initialProgramId={program}
      />
    </section>
  );
}
