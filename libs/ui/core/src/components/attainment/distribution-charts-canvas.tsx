'use client';

import { Bar, BarChart, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltipContent,
  type ChartConfig,
} from '../chart';
import { SCORE_BANDS, type BandCounts } from './scale';

export interface OutcomeBarRow {
  id: string;
  code: string;
  label?: string;
  value: number | null;
  detail?: string;
}

export function OutcomeBarCanvas({ rows }: { rows: readonly OutcomeBarRow[] }) {
  const chartConfig = {
    score: { label: 'Class average', color: 'var(--chart-value)' },
  } satisfies ChartConfig;

  return (
    <ChartContainer
      config={chartConfig}
      className="h-[min(28rem,70vh)] w-full min-w-0"
    >
      <BarChart
        layout="vertical"
        data={[...rows]}
        margin={{ top: 4, right: 12, bottom: 4, left: 4 }}
      >
        <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
        <YAxis
          type="category"
          dataKey="code"
          width={52}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip content={<ChartTooltipContent />} />
        <Bar
          dataKey="value"
          name="Class average"
          fill="var(--color-score)"
          radius={[0, 4, 4, 0]}
          isAnimationActive
          animationDuration={450}
        />
      </BarChart>
    </ChartContainer>
  );
}

export function GradeDistributionCanvas({ counts }: { counts: BandCounts }) {
  const chartConfig = {
    value: { label: 'Students', color: 'var(--chart-value)' },
  } satisfies ChartConfig;

  return (
    <ChartContainer config={chartConfig} className="h-48 w-full max-w-lg">
      <BarChart
        data={SCORE_BANDS.map((band) => ({
          band: band.label,
          count: counts[band.key],
        }))}
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
      >
        <XAxis dataKey="band" tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} hide />
        <Bar
          dataKey="count"
          name="Students"
          radius={[4, 4, 0, 0]}
          isAnimationActive
          animationDuration={450}
        >
          {SCORE_BANDS.map((band) => (
            <Cell key={band.key} fill={band.color} />
          ))}
        </Bar>
        <Tooltip content={<ChartTooltipContent />} />
      </BarChart>
    </ChartContainer>
  );
}
