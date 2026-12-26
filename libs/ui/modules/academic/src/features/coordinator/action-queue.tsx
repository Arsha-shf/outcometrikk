import Link from 'next/link';
import type { CoordinatorDashboardData } from './api';
import { describeAction } from './helpers';

const GLYPH = {
  syllabus_approval: '✎',
  stale_publication: '↻',
  absent: '⚠',
  unmapped: '○',
} as const;

export function ActionQueue({ data }: { data: CoordinatorDashboardData }) {
  return (
    <section aria-labelledby="queue-h" className="space-y-3">
      <h2 id="queue-h" className="text-base font-semibold">
        Needs your action
      </h2>
      {data.actions.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing is blocking this program in this term.
        </p>
      ) : (
        <ul className="divide-y rounded-md border border-border">
          {data.actions.map((action) => {
            const copy = describeAction(action, data);
            return (
              <li
                key={`${action.kind}-${action.offering_id ?? 'program'}`}
                className="flex flex-wrap items-center gap-3 p-3 text-sm"
              >
                <span aria-hidden="true">{GLYPH[action.kind]}</span>
                <span className="font-medium">{copy.title}</span>
                <span className="flex-1 text-muted-foreground">
                  {copy.detail}
                </span>
                <Link
                  href={copy.href}
                  className="font-medium underline"
                  aria-label={`${copy.cta}: ${copy.title}`}
                >
                  {copy.cta}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
