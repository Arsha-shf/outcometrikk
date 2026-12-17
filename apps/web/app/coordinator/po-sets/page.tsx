import { CoordinatorPOSetManager } from '@outcometrik/academic';

export default function CoordinatorPOSetsPage() {
  return (
    <section
      aria-labelledby="coordinator-po-sets-title"
      className="flex w-full flex-col gap-6"
    >
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Coordinator workspace</p>
        <h1
          id="coordinator-po-sets-title"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          Versioned PO1–PO11 set manager
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Inspect historical and active Program Outcome sets, author new draft
          revisions, and activate immutable PO sets for accreditation.
        </p>
      </header>
      <CoordinatorPOSetManager />
    </section>
  );
}
