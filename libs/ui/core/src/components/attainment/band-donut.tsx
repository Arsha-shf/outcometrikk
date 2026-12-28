import { Cell, Pie, PieChart, Tooltip } from 'recharts';
import {
  ChartContainer,
  ChartTooltipContent,
  type ChartConfig,
} from '../chart';
import { SCORE_BANDS, type BandCounts } from './scale';

/** Share of grades per score band. The legend carries every number. */
export function BandDonut({
  label,
  counts,
  excluded = [],
  unit = 'grades',
}: {
  label: string;
  counts: BandCounts;
  excluded?: ReadonlyArray<{ label: string; count: number }>;
  unit?: string;
}) {
  const unscored = excluded.filter((item) => item.count > 0);
  const slices = [
    ...SCORE_BANDS.map((band) => ({
      label: band.label,
      count: counts[band.key],
      color: band.color as string,
    })),
    ...unscored.map((item) => ({ ...item, color: 'var(--border-strong)' })),
  ];
  const scored = SCORE_BANDS.reduce((sum, band) => sum + counts[band.key], 0);
  const drawn = slices.filter((slice) => slice.count > 0);
  const chartConfig = Object.fromEntries(
    slices.map((slice) => [
      slice.label,
      { label: slice.label, color: slice.color },
    ]),
  ) satisfies ChartConfig;

  return (
    <div role="group" aria-label={label} className="flex items-center gap-5">
      <div className="relative size-28 shrink-0" aria-hidden="true">
        <ChartContainer config={chartConfig} className="size-full">
          <PieChart>
            <Tooltip content={<ChartTooltipContent hideLabel />} />
            <Pie
              data={drawn}
              dataKey="count"
              nameKey="label"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={drawn.length > 1 ? 2 : 0}
              stroke="var(--background)"
              strokeWidth={2}
              isAnimationActive
              animationDuration={500}
            >
              {drawn.map((slice) => (
                <Cell key={slice.label} fill={slice.color} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <p className="absolute inset-0 flex flex-col items-center justify-center text-xs text-muted-foreground">
          <span className="text-xl leading-6 font-semibold tabular-nums text-foreground">
            {scored}
          </span>
          scored
        </p>
      </div>
      <ul className="grid min-w-0 flex-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
        {slices.map((slice) => (
          <li key={slice.label} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: slice.color }}
            />
            <span className="text-muted-foreground">{slice.label}</span>
            <span className="ml-auto font-semibold tabular-nums">
              {slice.count}
              <span className="sr-only"> {unit}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
