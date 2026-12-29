'use client';

import { Cell, Pie, PieChart, Tooltip } from 'recharts';
import {
  ChartContainer,
  ChartTooltipContent,
  type ChartConfig,
} from '../chart';

export interface BandDonutSlice {
  label: string;
  count: number;
  color: string;
}

export default function BandDonutCanvas({
  slices,
  drawn,
}: {
  slices: readonly BandDonutSlice[];
  drawn: readonly BandDonutSlice[];
}) {
  const chartConfig = Object.fromEntries(
    slices.map((slice) => [
      slice.label,
      { label: slice.label, color: slice.color },
    ]),
  ) satisfies ChartConfig;

  return (
    <ChartContainer config={chartConfig} className="size-full">
      <PieChart>
        <Tooltip content={<ChartTooltipContent hideLabel />} />
        <Pie
          data={[...drawn]}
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
  );
}
