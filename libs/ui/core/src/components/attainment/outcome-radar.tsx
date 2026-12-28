'use client';

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Tooltip,
} from 'recharts';
import {
  ChartContainer,
  ChartTooltipContent,
  type ChartConfig,
} from '../chart';
import { cn } from '../../utils/cn';

export interface RadarPoint {
  id: string;
  code: string;
  title: string;
  value: number | null;
  display: string;
  below?: boolean;
  actionLabel: string;
}

const LABEL_RADIUS = 43;

function polar(index: number, count: number, radius: number) {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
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

/** The whole outcome profile as a responsive, interactive chart. */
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
  const chartData = points.map((point) => ({
    code: point.code,
    title: point.title,
    value: point.value,
    target: threshold,
    display: point.display,
  }));
  const chartConfig = {
    value: { label: 'Score', color: 'var(--chart-value)' },
    target: { label: 'Target', color: 'var(--chart-target)' },
  } satisfies ChartConfig;

  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="relative aspect-square">
        <ChartContainer
          config={chartConfig}
          className="absolute inset-0 aspect-square h-full w-full"
          aria-hidden="true"
        >
          <RadarChart
            data={chartData}
            margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
          >
            <PolarGrid />
            <PolarAngleAxis dataKey="code" tick={false} />
            <PolarRadiusAxis
              domain={[0, 100]}
              ticks={[25, 50, 75, 100]}
              tick={false}
            />
            <Tooltip content={<ChartTooltipContent />} />
            <Radar
              dataKey="value"
              name="Score"
              fill="var(--color-value)"
              fillOpacity={0.18}
              stroke="var(--color-value)"
              strokeWidth={2}
              connectNulls={false}
              isAnimationActive
              animationDuration={500}
            />
            {threshold !== null && (
              <Radar
                dataKey="target"
                name="Target"
                fill="none"
                stroke="var(--color-target)"
                strokeWidth={2}
                dot={false}
                isAnimationActive
                animationDuration={500}
              />
            )}
          </RadarChart>
        </ChartContainer>
        <ul aria-label={label}>
          {points.map((point, index) => {
            const spot = polar(index, points.length, LABEL_RADIUS);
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
