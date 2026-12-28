const STEPS = [
  {
    title: 'A grade is recorded',
    body: 'Instructors connect each assessment to learning outcomes, then enter grades.',
    example: [
      ['Midterm', '90 / 100'],
      ['Project', '80 / 100'],
    ],
  },
  {
    title: 'It becomes a learning outcome score',
    body: 'Each assessment counts by its share. For outcome 1, the midterm weighs 60 and the project 40.',
    example: [
      ['Learning outcome 1', '86'],
      ['Learning outcome 2', '82.9'],
    ],
  },
  {
    title: 'Then a program outcome score',
    body: 'Outcome 1 weighs twice as much as outcome 2 here. The program publishes the result, and you can trace it back.',
    example: [['PO1 in this course', '85.0']],
  },
] as const;

/** The product story told as one worked example, from raw grade to outcome. */
export function GradeTraceStory() {
  return (
    <section
      aria-labelledby="story-title"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <h2 id="story-title" className="text-section-title">
        How one grade becomes an outcome score
      </h2>
      <p className="text-xs text-muted-foreground">
        A worked example, not your results
      </p>
      <ol className="mt-4">
        {STEPS.map((step) => (
          <li
            key={step.title}
            className="relative border-l-2 border-brand-gold pb-5 pl-4 last:border-transparent last:pb-0"
          >
            <span
              aria-hidden
              className="absolute top-1 -left-[7px] size-3 rounded-full bg-brand-gold"
            />
            <h3 className="text-sm font-semibold">{step.title}</h3>
            <p className="text-sm text-muted-foreground">{step.body}</p>
            <dl className="mt-2 space-y-1">
              {step.example.map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 rounded-md bg-muted px-3 py-1.5 text-sm"
                >
                  <dt>{label}</dt>
                  <dd className="font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
    </section>
  );
}
