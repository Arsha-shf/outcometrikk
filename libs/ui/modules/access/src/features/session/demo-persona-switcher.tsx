'use client';

import { DEMO_PERSONAS, type DemoPersona } from './personas';

/** Development-only quick switcher for local `seed_demo` institutional personas. */
export function DemoPersonaSwitcher({
  pending,
  activePersonaId,
  onSelectPersona,
}: {
  pending: boolean;
  activePersonaId: string | null;
  onSelectPersona: (persona: DemoPersona) => void;
}) {
  return (
    <section
      aria-label="Quick seeded persona switcher"
      data-slot="demo-persona-switcher"
      className="mt-6"
    >
      <div className="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        <span>or sign in as a seeded persona</span>
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {DEMO_PERSONAS.map((persona) => {
          const isBusy = pending && activePersonaId === persona.id;
          return (
            <button
              key={persona.id}
              type="button"
              disabled={pending}
              onClick={() => onSelectPersona(persona)}
              data-persona={persona.id}
              className="flex flex-col items-start rounded-[var(--radius-card)] border border-border bg-card px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-[var(--accent-border)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
            >
              <span className="text-[13px] font-semibold text-foreground">
                {isBusy ? 'Signing in…' : persona.name}
              </span>
              <span className="text-[11.5px] text-muted-foreground">
                {persona.summary}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-2.5 text-[11.5px] text-muted-foreground">
        Development only. Uses local seeded accounts from{' '}
        <code className="tabular-mono">seed_demo</code>.
      </p>
    </section>
  );
}
