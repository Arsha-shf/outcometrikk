'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartContainer, ChartTooltip } from '@outcometrik/ui';
import { MeasuredZeroTag, NotAssessedText } from '../../status-tags';
import { formatCoveragePercent } from '../api';
import type { CohortOutcomeMetric } from '../types';
import {
  DISTRIBUTION_BANDS,
  InteractivePoBarShape,
  PO_CHART_CONFIG,
  PoChartTooltip,
  type CustomBarShapeProps,
  type PoChartDatum,
} from './po-attainment-chart-shapes';

export { DISTRIBUTION_BANDS };

export interface PoAttainmentBarChartProps {
  outcomes: CohortOutcomeMetric[];
}

/**
 * Interactive PO1-PO11 horizontal attainment chart with animated 4-band
 * distribution expansion, live inspector strip, and screen-reader mirror.
 */
export function PoAttainmentBarChart({ outcomes }: PoAttainmentBarChartProps) {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [pinnedCode, setPinnedCode] = useState<string | null>(null);

  const chartData = useMemo<PoChartDatum[]>(
    () =>
      outcomes.map((outcome) => {
        const isUnassessed = outcome.n === 0 || outcome.mean === null;
        const parsed = outcome.mean !== null ? Number(outcome.mean) : 0;
        const safeMean =
          !isUnassessed && Number.isFinite(parsed)
            ? Math.max(0, Math.min(100, parsed))
            : 0;
        const isMeasuredZero = !isUnassessed && safeMean === 0;
        return {
          code: outcome.code,
          label: outcome.label,
          displayLabel: `${outcome.code} · ${outcome.label}`,
          meanValue: safeMean,
          rawMean: outcome.mean,
          n: outcome.n,
          populationSize: outcome.population_size,
          coveragePct: formatCoveragePercent(outcome.coverage),
          isMeasuredZero,
          isUnassessed,
          distribution: outcome.distribution,
          outcome,
        };
      }),
    [outcomes],
  );

  const activeDatum = useMemo(() => {
    const code = hoveredCode ?? pinnedCode;
    if (!code) return null;
    return chartData.find((d) => d.code === code) ?? null;
  }, [chartData, hoveredCode, pinnedCode]);

  const rowHeight = 42;
  const chartHeight = Math.max(120, chartData.length * rowHeight + 24);
  const hasMeasuredOutcomes = chartData.some((d) => !d.isUnassessed);

  function handleTogglePin(code: string) {
    setPinnedCode((prev) => (prev === code ? null : code));
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-3 rounded-[var(--radius-card,10px)] border border-border/80 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Hover or click any measured PO bar to expand its full 100% 4-band
            student distribution. Dashed rule marks 70.0 target.
          </span>
          {pinnedCode && (
            <button
              type="button"
              onClick={() => setPinnedCode(null)}
              className="font-medium text-[var(--accent-primary)] underline-offset-4 hover:underline"
            >
              Collapse pinned ({pinnedCode})
            </button>
          )}
        </div>

        <ChartContainer
          config={PO_CHART_CONFIG}
          className="w-full"
          style={{ height: `${chartHeight}px` }}
        >
          <BarChart
            accessibilityLayer
            data={chartData}
            layout="vertical"
            margin={{ left: 0, right: 92, top: 8, bottom: 8 }}
            barCategoryGap={8}
          >
            <CartesianGrid
              horizontal={false}
              stroke="var(--border-hairline)"
              strokeDasharray="3 3"
            />
            <YAxis
              dataKey="code"
              type="category"
              tickLine={false}
              axisLine={false}
              hide
            />
            <XAxis type="number" domain={[0, 100]} hide />
            <ReferenceLine
              x={70}
              stroke="var(--accent-primary)"
              strokeOpacity={0.4}
              strokeDasharray="4 4"
            />
            <ChartTooltip cursor={false} content={<PoChartTooltip />} />
            <Bar
              dataKey="meanValue"
              fill="var(--color-meanValue)"
              radius={6}
              barSize={30}
              isAnimationActive={false}
              background={{ fill: 'transparent' }}
              shape={(props: unknown) => {
                const barProps = props as Omit<
                  CustomBarShapeProps,
                  'activeCode' | 'pinnedCode' | 'onHover' | 'onTogglePin'
                >;
                return (
                  <InteractivePoBarShape
                    {...barProps}
                    activeCode={hoveredCode}
                    pinnedCode={pinnedCode}
                    onHover={setHoveredCode}
                    onTogglePin={handleTogglePin}
                  />
                );
              }}
            />
          </BarChart>
        </ChartContainer>

        <AnimatePresence initial={false} mode="wait">
          {activeDatum && !activeDatum.isUnassessed && (
            <motion.div
              key={activeDatum.code}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 2 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-input,6px)] border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-mono font-semibold text-foreground">
                  {activeDatum.code}
                </span>
                <span className="text-muted-foreground">
                  {activeDatum.label}
                </span>
                {activeDatum.isMeasuredZero ? (
                  <MeasuredZeroTag value="0.0" />
                ) : (
                  <span className="tabular-mono font-semibold text-foreground">
                    Mean {activeDatum.rawMean}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {DISTRIBUTION_BANDS.map((band) => (
                  <span
                    key={band.key}
                    className="inline-flex items-center gap-1.5 text-muted-foreground"
                  >
                    <span
                      className={`size-2 rounded-[2px] ${band.swatchClass}`}
                      aria-hidden="true"
                    />
                    <span className="tabular-mono">
                      {band.label}:{' '}
                      <strong className="font-semibold text-foreground">
                        {activeDatum.distribution[band.key]}
                      </strong>
                    </span>
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className="sr-only"
          {...(hasMeasuredOutcomes
            ? {
                role: 'img',
                'aria-label': `PO1–PO11 horizontal attainment chart for ${chartData.length} program outcomes`,
              }
            : {})}
        >
          {chartData.map((item) => (
            <div key={item.code}>
              <span>{item.code}</span> <span>{item.label}</span>{' '}
              {item.isUnassessed ? (
                <NotAssessedText />
              ) : (
                <>
                  <span>Mean: {item.rawMean}</span>{' '}
                  {item.isMeasuredZero && <MeasuredZeroTag value="0.0" />}{' '}
                  <span>
                    n = {item.n} ({item.n} / {item.populationSize})
                  </span>{' '}
                  <span>Coverage: {item.coveragePct}</span>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </MotionConfig>
  );
}
