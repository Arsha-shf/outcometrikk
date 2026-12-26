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
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Coordinator workspace</p>
        <h1
          id="coordinator-approvals-title"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          Syllabus approvals &amp; Course→PO weights
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Review draft A×LO and LO×PO mapping matrices before locking syllabus
          versions, and maintain 1–5 Course→PO relevance weights across linked
          programs.
        </p>
      </header>
      <CoordinatorApprovalsPanel
        key={`${program}-${syllabus}`}
        initialProgramId={program}
        initialSyllabusId={syllabus}
      />
    </section>
  );
}
