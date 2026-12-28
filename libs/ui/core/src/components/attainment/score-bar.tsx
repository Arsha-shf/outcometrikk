import { Bar, BarChart, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '../chart';
import { cn } from '../../utils/cn';
import { bandColor } from './scale';

/** Thin 0–100 bar in the score's band colour. Decorative: the number must sit beside it. */
export function ScoreBar({
  value,
  className,
}: {
  value: number | null;
  className?: string;
}) {
  if (value === null) return null;
  const chartConfig = {
    value: { label: 'Score', color: bandColor(value) },
  } satisfies ChartConfig;
  return (
    <ChartContainer
      config={chartConfig}
      aria-hidden="true"
      className={cn('pointer-events-none h-full min-h-2 w-full', className)}
    >
      <BarChart
        layout="vertical"
        data={[{ name: 'score', value }]}
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
      >
        <XAxis type="number" domain={[0, 100]} hide />
        <YAxis type="category" dataKey="name" hide />
        <Bar
          dataKey="value"
          fill="var(--color-value)"
          background={{ fill: 'var(--chart-track)' }}
          radius={999}
          isAnimationActive
          animationDuration={350}
        />
      </BarChart>
    </ChartContainer>
  );
}
