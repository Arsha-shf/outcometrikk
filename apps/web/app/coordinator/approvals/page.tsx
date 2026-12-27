import { PageHeader } from '@outcometrik/ui';
import { CoordinatorApprovalsPanel } from '@outcometrik/academic';

export default async function CoordinatorApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; syllabus?: string }>;
}) {
  const { program, syllabus } = await searchParams;
  return (
    <section
      aria-labelledby="coordinator-approvals-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="coordinator-approvals-title"
        title="Syllabus approvals & Course→PO weights"
        description="Review draft A×LO and LO×PO mapping matrices before locking syllabus versions, and maintain 1–5 Course→PO relevance weights across linked programs."
      />
      <CoordinatorApprovalsPanel
        key={`${program}-${syllabus}`}
        initialProgramId={program}
        initialSyllabusId={syllabus}
      />
    </section>
  );
}
