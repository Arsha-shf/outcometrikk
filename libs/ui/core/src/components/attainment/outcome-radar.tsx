'use client';

import { cn } from '../../utils/cn';

export interface RadarPoint {
  id: string;
  code: string;
  title: string;
  /** 0..100, or null when unassessed: a dashed axis with no point. */
  value: number | null;
  display: string;
  below?: boolean;
  /** Full accessible name of the button, including the score. */
  actionLabel: string;
}

const RADIUS = 33;
const LABEL_RADIUS = 43;
const RINGS = [25, 50, 75, 100];

function polar(index: number, count: number, radius: number) {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
  // Rounded so the server and the browser print the same attribute.
  const at = (offset: number) => Number((50 + radius * offset).toFixed(3));
  return { x: at(Math.cos(angle)), y: at(Math.sin(angle)) };
}

/** Runs of neighbouring scored outcomes. The shape opens at an unassessed one. */
export function scoredRuns(values: readonly (number | null)[]): number[][] {
  const count = values.length;
  const firstGap = values.indexOf(null);
  if (firstGap === -1) return [values.map((_, index) => index)];
  const runs: number[][] = [];
  let run: number[] = [];
  for (let step = 1; step <= count; step += 1) {
    const index = (firstGap + step) % count;
    if (values[index] !== null) run.push(index);
    else if (run.length > 0) {
      runs.push(run);
      run = [];
    }
  }
  return runs;
}

/** The whole outcome profile as one shape. Needs at least three scored outcomes. */
export function OutcomeRadar({
  label,
  points,
  threshold,
  onSelect,
}: {
  label: string;
  points: readonly RadarPoint[];
  threshold: number | null;
  onSelect: (id: string, trigger: HTMLElement) => void;
}) {
  const count = points.length;
  const values = points.map((point) => point.value);
  const closed = !values.includes(null);
  const at = (index: number) =>
    polar(index, count, (RADIUS * (values[index] ?? 0)) / 100);

  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="relative aspect-square">
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className="absolute inset-0 size-full"
        >
          {RINGS.map((ring) => (
            <circle
              key={ring}
              cx="50"
              cy="50"
              r={(RADIUS * ring) / 100}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="0.25"
            />
          ))}
          {points.map((point, index) => {
            const end = polar(index, count, RADIUS);
            return (
              <line
                key={point.id}
                x1="50"
                y1="50"
                x2={end.x}
                y2={end.y}
                stroke="var(--border-strong)"
                strokeWidth="0.25"
                strokeDasharray={point.value === null ? '1 1' : undefined}
              />
            );
          })}
          {scoredRuns(values).map((run) => {
            const outline = run
              .map((index) => `${at(index).x},${at(index).y}`)
              .join(' ');
            const Outline = closed ? 'polygon' : 'polyline';
            return (
              <g key={run[0]}>
                <polygon
                  points={closed ? outline : `50,50 ${outline}`}
                  fill="var(--chart-value)"
                  fillOpacity="0.14"
                />
                <Outline
                  points={outline}
                  fill="none"
                  stroke="var(--chart-value)"
                  strokeWidth="0.6"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}
          {threshold !== null && (
            <circle
              cx="50"
              cy="50"
              r={(RADIUS * threshold) / 100}
              fill="none"
              stroke="var(--chart-target)"
              strokeWidth="0.6"
            />
          )}
          {points.map(
            (point, index) =>
              point.value !== null && (
                <circle
                  key={point.id}
                  cx={at(index).x}
                  cy={at(index).y}
                  r="1.3"
                  fill={
                    point.below ? 'var(--chart-below)' : 'var(--chart-value)'
                  }
                  stroke="var(--surface-raised)"
                  strokeWidth="0.5"
                />
              ),
          )}
        </svg>
        <ul aria-label={label}>
          {points.map((point, index) => {
            const spot = polar(index, count, LABEL_RADIUS);
            return (
              <li
                key={point.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              >
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={point.actionLabel}
                  title={point.title}
                  onClick={(event) => onSelect(point.id, event.currentTarget)}
                  className="flex min-w-11 flex-col items-center rounded-md px-1 py-0.5 leading-tight outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    aria-hidden="true"
                    className="text-xs text-muted-foreground"
                  >
                    {point.code}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'text-sm font-semibold tabular-nums',
                      point.below && 'text-destructive',
                    )}
                  >
                    {point.value === null ? '—' : point.display}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Rings at 25, 50, 75 and 100.
        {threshold !== null && ` Gold ring: target ${threshold}.`}
      </p>
    </div>
  );
}
