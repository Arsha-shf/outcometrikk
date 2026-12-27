import { PageHeader } from '@outcometrik/ui';
import { CoordinatorPOSetManager } from '@outcometrik/academic';

export default function CoordinatorPOSetsPage() {
  return (
    <section
      aria-labelledby="coordinator-po-sets-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="coordinator-po-sets-title"
        title="Versioned PO1–PO11 set manager"
        description="Inspect historical and active Program Outcome sets, author new draft revisions, and activate immutable PO sets for accreditation."
      />
      <CoordinatorPOSetManager />
    </section>
  );
}
