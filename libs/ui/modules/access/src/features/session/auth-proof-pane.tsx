const STEPS = [
  {
    title: 'Instructors record grades',
    text: 'Every correction keeps its author, time and reason.',
  },
  {
    title: 'Mappings turn grades into outcomes',
    text: 'Weighted averages in exact decimals. Missing work is never counted as zero.',
  },
  {
    title: 'Coordinators publish snapshots',
    text: 'A published result never changes. Anyone allowed to see it can trace it back to its grades.',
  },
] as const;

/** What the product does, beside the sign-in form. No figures: nothing here is live data. */
export function AuthProofPane() {
  return (
    <aside
      aria-labelledby="auth-proof-title"
      data-slot="auth-proof-pane"
      className="hidden flex-col justify-center border-l border-border bg-sidebar p-12 lg:flex"
    >
      <div className="mx-auto w-full max-w-[420px]">
        <h2 id="auth-proof-title" className="text-page-title">
          Every outcome score has a trail
        </h2>
        <ol className="mt-6 border-l-2 border-[var(--brand-gold)]">
          {STEPS.map((step) => (
            <li key={step.title} className="pb-6 pl-5 last:pb-0">
              <p className="text-sm font-semibold">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
