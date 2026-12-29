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

export interface OutcomeRadarDatum {
  code: string;
  title: string;
  value: number | null;
  target: number | null;
  display: string;
}

export default function OutcomeRadarCanvas({
  data,
  threshold,
}: {
  data: readonly OutcomeRadarDatum[];
  threshold: number | null;
}) {
  const chartConfig = {
    value: { label: 'Score', color: 'var(--chart-value)' },
    target: { label: 'Target', color: 'var(--chart-target)' },
  } satisfies ChartConfig;

  return (
    <ChartContainer
      config={chartConfig}
      className="absolute inset-0 aspect-square h-full w-full"
      aria-hidden="true"
    >
      <RadarChart
        data={[...data]}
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
  );
}
