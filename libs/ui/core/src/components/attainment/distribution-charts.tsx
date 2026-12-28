import { cn } from '../../utils/cn';
import { RecordStateBadge } from '../record-state-badge';
import { Bar, BarChart, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltipContent,
  type ChartConfig,
} from '../chart';
import { ChartFrame } from './chart-frame';
import { SCORE_BANDS, type BandCounts } from './scale';

const total = (counts: BandCounts) =>
  SCORE_BANDS.reduce((sum, band) => sum + counts[band.key], 0);

export function BandLegend() {
  return (
    <ul
      aria-label="Score bands"
      className="flex flex-wrap gap-3 text-xs text-muted-foreground"
    >
      {SCORE_BANDS.map((band) => (
        <li key={band.key} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn('size-2.5 rounded-[2px]', band.fill)}
          />
          {band.label}
        </li>
      ))}
    </ul>
  );
}

export interface BandDistributionRow {
  id: string;
  code: string;
  label?: string;
  counts: BandCounts;
}

export interface OutcomeBarRow {
  id: string;
  code: string;
  label?: string;
  value: number | null;
  detail?: string;
}

/** Responsive class-average bars for the instructor course overview. */
export function OutcomeBarChart({
  label,
  rows,
}: {
  label: string;
  rows: readonly OutcomeBarRow[];
}) {
  const chartConfig = {
    score: { label: 'Class average', color: 'var(--chart-value)' },
  } satisfies ChartConfig;
  return (
    <ChartFrame
      table={{
        caption: `${label}.`,
        columns: ['Outcome', 'Class average', 'Coverage'],
        rows: rows.map((row) => ({
          id: row.id,
          cells: [
            row.label ? `${row.code} · ${row.label}` : row.code,
            row.value === null ? '—' : row.value.toFixed(1),
            row.detail ?? '—',
          ],
        })),
      }}
    >
      <ChartContainer
        config={chartConfig}
        className="h-[min(28rem,70vh)] w-full min-w-0"
      >
        <BarChart
          layout="vertical"
          data={rows}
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
    </ChartFrame>
  );
}

/** One stacked bar per outcome: how many students fall in each of the four bands. */
export function BandDistributionChart({
  label,
  rows,
}: {
  label: string;
  rows: readonly BandDistributionRow[];
}) {
  return (
    <ChartFrame
      toolbar={<BandLegend />}
      table={{
        caption: `${label}. Number of students in each score band.`,
        columns: ['Outcome', ...SCORE_BANDS.map((b) => b.label), 'Assessed'],
        rows: rows.map((row) => ({
          id: row.id,
          cells: [
            row.code,
            ...SCORE_BANDS.map((b) => row.counts[b.key]),
            total(row.counts),
          ],
        })),
      }}
    >
      <ul aria-label={label} className="flex flex-col gap-2">
        {rows.map((row) => {
          const assessed = total(row.counts);
          return (
            <li
              key={row.id}
              className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-3 text-sm"
            >
              <span className="font-semibold" title={row.label}>
                {row.code}
              </span>
              {assessed === 0 ? (
                <RecordStateBadge
                  state="not-assessed"
                  label="— Not assessed"
                  className="w-fit"
                />
              ) : (
                <>
                  <BandStackedBar row={row} />
                  <span className="col-start-2 text-xs tabular-nums text-muted-foreground">
                    {SCORE_BANDS.map(
                      (band) => `${band.label}: ${row.counts[band.key]}`,
                    ).join(', ')}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </ChartFrame>
  );
}

/** Histogram of grades for one assessment. Unscored records are listed, never counted as zero. */
export function GradeDistributionChart({
  label,
  counts,
  excluded,
}: {
  label: string;
  counts: BandCounts;
  excluded: ReadonlyArray<{ label: string; count: number }>;
}) {
  const scored = total(counts);
  const rest = excluded.filter((item) => item.count > 0);
  const chartConfig = {
    value: { label: 'Students', color: 'var(--chart-value)' },
  } satisfies ChartConfig;
  return (
    <ChartFrame
      table={{
        caption: `${label}. Scored grades by percentage band.`,
        columns: ['Band', 'Students'],
        rows: [
          ...SCORE_BANDS.map((b) => ({
            id: b.key,
            cells: [b.label, counts[b.key]],
          })),
          ...rest.map((item) => ({
            id: item.label,
            cells: [item.label, item.count],
          })),
        ],
      }}
    >
      <div role="group" aria-label={label} className="flex flex-col gap-2">
        {scored === 0 ? (
          <RecordStateBadge
            state="not-assessed"
            label="— No scored grades yet"
            className="w-fit"
          />
        ) : (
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
        )}
        <p className="text-xs text-muted-foreground">
          {scored} scored
          {rest.map((item) => `, ${item.count} ${item.label.toLowerCase()}`)}.
        </p>
      </div>
    </ChartFrame>
  );
}

function BandStackedBar({ row }: { row: BandDistributionRow }) {
  const chartConfig = Object.fromEntries(
    SCORE_BANDS.map((band, index) => [
      `band${index + 1}`,
      { label: band.label, color: band.color },
    ]),
  ) satisfies ChartConfig;
  const data = [
    Object.fromEntries(
      SCORE_BANDS.map((band, index) => [
        `band${index + 1}`,
        row.counts[band.key],
      ]),
    ),
  ];
  return (
    <ChartContainer config={chartConfig} className="h-6 min-w-0 flex-1">
      <BarChart
        layout="vertical"
        data={data}
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
      >
        <XAxis type="number" domain={[0, 'dataMax']} hide />
        <YAxis type="category" dataKey="code" hide />
        {SCORE_BANDS.map((band, index) => (
          <Bar
            key={band.key}
            dataKey={`band${index + 1}`}
            stackId="bands"
            fill={`var(--color-band${index + 1})`}
            isAnimationActive
            animationDuration={450}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}
