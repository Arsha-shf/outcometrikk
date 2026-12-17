'use client';

import { AnimatePresence, motion } from 'motion/react';
import type { ChartConfig, TooltipPayloadItem } from '@outcometrik/ui';
import type { CohortDistribution, CohortOutcomeMetric } from '../types';

export const DISTRIBUTION_BANDS: ReadonlyArray<{
  key: keyof CohortDistribution;
  label: string;
  shortLabel: string;
  fill: string;
  textFill: string;
  swatchClass: string;
}> = [
  {
    key: '<50',
    label: '<50',
    shortLabel: '<50',
    fill: 'var(--status-danger-fg)',
    textFill: '#ffffff',
    swatchClass: 'bg-[var(--status-danger-fg)]',
  },
  {
    key: '50-69.9',
    label: '50–69.9',
    shortLabel: '50–69',
    fill: 'color-mix(in oklch, var(--accent-primary) 34%, transparent)',
    textFill: 'var(--text-primary)',
    swatchClass:
      'bg-[color-mix(in_oklch,var(--accent-primary)_34%,transparent)]',
  },
  {
    key: '70-84.9',
    label: '70–84.9',
    shortLabel: '70–84',
    fill: 'color-mix(in oklch, var(--accent-primary) 64%, transparent)',
    textFill: 'var(--accent-contrast)',
    swatchClass:
      'bg-[color-mix(in_oklch,var(--accent-primary)_64%,transparent)]',
  },
  {
    key: '85-100',
    label: '85–100',
    shortLabel: '85–100',
    fill: 'var(--accent-primary)',
    textFill: 'var(--accent-contrast)',
    swatchClass: 'bg-[var(--accent-primary)]',
  },
];

export const PO_CHART_CONFIG = {
  meanValue: {
    label: 'Mean attainment',
    color: 'var(--accent-primary)',
  },
  below50: {
    label: '<50',
    color: 'var(--status-danger-fg)',
  },
  band50: {
    label: '50–69.9',
    color: 'color-mix(in oklch, var(--accent-primary) 34%, transparent)',
  },
  band70: {
    label: '70–84.9',
    color: 'color-mix(in oklch, var(--accent-primary) 64%, transparent)',
  },
  band85: {
    label: '85–100',
    color: 'var(--accent-primary)',
  },
} satisfies ChartConfig;

export interface PoChartDatum {
  code: string;
  label: string;
  displayLabel: string;
  meanValue: number;
  rawMean: string | null;
  n: number;
  populationSize: number;
  coveragePct: string;
  isMeasuredZero: boolean;
  isUnassessed: boolean;
  distribution: CohortDistribution;
  outcome: CohortOutcomeMetric;
}

export interface CustomBarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  background?: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  };
  payload?: PoChartDatum;
  activeCode: string | null;
  pinnedCode: string | null;
  onHover: (code: string | null) => void;
  onTogglePin: (code: string) => void;
}

const EXPAND_TRANSITION = {
  duration: 0.26,
  ease: [0.22, 1, 0.36, 1] as const,
};

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(4, maxChars - 1))}…`;
}

/** Custom SVG bar shape expanding between mean score and full 4-band student distribution. */
export function InteractivePoBarShape({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  background,
  payload,
  activeCode,
  pinnedCode,
  onHover,
  onTogglePin,
}: CustomBarShapeProps) {
  if (!payload || height <= 0) return null;

  const fullWidth = Math.max(background?.width ?? width, width, 1);
  const barRadius = 6;
  const isExpanded =
    !payload.isUnassessed &&
    (activeCode === payload.code || pinnedCode === payload.code);
  const isPinned = pinnedCode === payload.code;

  if (payload.isUnassessed) {
    return (
      <g
        role="group"
        aria-label={`${payload.code} ${payload.label}: Not assessed (0 of ${payload.populationSize} measured)`}
      >
        <rect
          x={x}
          y={y}
          width={fullWidth}
          height={height}
          rx={barRadius}
          fill="var(--surface-subtle)"
          fillOpacity={0.55}
          stroke="var(--border-strong)"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        <text
          x={x + 10}
          y={y + height / 2 + 4}
          fill="var(--text-muted)"
          fontSize={12}
          fontWeight={500}
        >
          {truncateLabel(
            `${payload.code} · ${payload.label}`,
            Math.max(18, Math.floor((fullWidth - 110) / 7)),
          )}
        </text>
        <text
          x={x + fullWidth + 10}
          y={y + height / 2 + 4}
          fill="var(--text-muted)"
          fontSize={11.5}
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          — Not assessed
        </text>
      </g>
    );
  }

  const segments = DISTRIBUTION_BANDS.reduce<
    Array<{
      key: keyof CohortDistribution;
      label: string;
      shortLabel: string;
      count: number;
      pct: number;
      segX: number;
      segWidth: number;
      fill: string;
      textFill: string;
    }>
  >((acc, band) => {
    const count = payload.distribution[band.key];
    if (count <= 0) return acc;
    const prevEnd =
      acc.length > 0
        ? acc[acc.length - 1].segX + acc[acc.length - 1].segWidth
        : x;
    const pct = (count / payload.n) * 100;
    const segWidth = (count / payload.n) * fullWidth;
    acc.push({
      key: band.key,
      label: band.label,
      shortLabel: band.shortLabel,
      count,
      pct,
      segX: prevEnd,
      segWidth,
      fill: band.fill,
      textFill: band.textFill,
    });
    return acc;
  }, []);

  const restingWidth = payload.isMeasuredZero ? 8 : Math.max(width, 6);
  const clipId = `po-bar-clip-${payload.code.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const labelFitsInsideResting = restingWidth >= 140;
  const maxInsideChars = Math.max(10, Math.floor((restingWidth - 20) / 7));

  return (
    <g
      role="button"
      tabIndex={0}
      aria-pressed={isPinned}
      aria-label={`${payload.code} ${payload.label}: Mean ${payload.rawMean ?? '0.0'}, n = ${payload.n} of ${payload.populationSize} (${payload.coveragePct} coverage). Activate to toggle 4-band distribution.`}
      className="cursor-pointer outline-none"
      onMouseEnter={() => onHover(payload.code)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(payload.code)}
      onBlur={() => onHover(null)}
      onClick={() => onTogglePin(payload.code)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTogglePin(payload.code);
        } else if (e.key === 'Escape' && isPinned) {
          e.preventDefault();
          onTogglePin(payload.code);
        }
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <motion.rect
            x={x}
            y={y}
            height={height}
            rx={barRadius}
            initial={false}
            animate={{ width: isExpanded ? fullWidth : restingWidth }}
            transition={EXPAND_TRANSITION}
          />
        </clipPath>
      </defs>

      <rect
        x={x}
        y={y}
        width={fullWidth}
        height={height}
        rx={barRadius}
        fill="var(--surface-subtle)"
        fillOpacity={isExpanded ? 0.9 : 0.65}
        stroke={isPinned ? 'var(--accent-primary)' : 'transparent'}
        strokeWidth={isPinned ? 1.5 : 0}
      />

      <g clipPath={`url(#${clipId})`}>
        <motion.rect
          x={x}
          y={y}
          width={fullWidth}
          height={height}
          fill={
            payload.isMeasuredZero
              ? 'var(--status-danger-fg)'
              : 'var(--color-meanValue, var(--accent-primary))'
          }
          initial={false}
          animate={{ opacity: isExpanded ? 0 : 1 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        />

        <motion.g
          initial={false}
          animate={{ opacity: isExpanded ? 1 : 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          {segments.map((seg, idx) => (
            <g key={seg.key}>
              <rect
                x={seg.segX}
                y={y}
                width={Math.max(
                  seg.segWidth - (idx < segments.length - 1 ? 1.5 : 0),
                  1,
                )}
                height={height}
                fill={seg.fill}
              />
              {seg.segWidth >= 56 && (
                <text
                  x={seg.segX + seg.segWidth / 2}
                  y={y + height / 2 + 4}
                  textAnchor="middle"
                  fill={seg.textFill}
                  fontSize={11}
                  fontWeight={600}
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontVariantNumeric: 'tabular-nums',
                    pointerEvents: 'none',
                  }}
                >
                  {seg.count}
                </text>
              )}
            </g>
          ))}
        </motion.g>
      </g>

      <AnimatePresence initial={false}>
        {!isExpanded && (
          <motion.text
            key="resting-label"
            x={labelFitsInsideResting ? x + 10 : x + restingWidth + 10}
            y={y + height / 2 + 4}
            fill={
              labelFitsInsideResting
                ? 'var(--accent-contrast)'
                : 'var(--text-primary)'
            }
            fontSize={12}
            fontWeight={500}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            style={{ pointerEvents: 'none' }}
          >
            {labelFitsInsideResting
              ? truncateLabel(payload.displayLabel, maxInsideChars)
              : truncateLabel(
                  payload.displayLabel,
                  Math.max(12, Math.floor((fullWidth - restingWidth - 20) / 7)),
                )}
          </motion.text>
        )}
      </AnimatePresence>

      <text
        x={x + fullWidth + 10}
        y={y + height / 2 + 4}
        fill="var(--text-primary)"
        fontSize={12}
        fontWeight={600}
        style={{
          fontFamily: 'var(--font-mono)',
          fontVariantNumeric: 'tabular-nums slashed-zero',
          pointerEvents: 'none',
        }}
      >
        {isExpanded
          ? `n=${payload.n} · ${payload.coveragePct}`
          : (payload.rawMean ?? '0.0')}
      </text>
    </g>
  );
}

/** Accessible hover tooltip displaying PO coverage, cohort mean, and 4-band counts. */
export function PoChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}) {
  if (!active || !payload?.length) return null;
  const datum = payload[0]?.payload as PoChartDatum | undefined;
  if (!datum) return null;

  return (
    <div className="min-w-[230px] rounded-[var(--radius-card,10px)] border border-border bg-popover p-3 text-xs text-popover-foreground shadow-[var(--shadow-lg)]">
      <div className="flex items-baseline justify-between gap-3 border-b border-border/70 pb-2">
        <span className="tabular-mono font-semibold text-foreground">
          {datum.code}
        </span>
        <span className="tabular-mono text-muted-foreground">
          n = {datum.n} / {datum.populationSize} ({datum.coveragePct})
        </span>
      </div>
      <p className="mt-1.5 text-muted-foreground">{datum.label}</p>

      {datum.isUnassessed ? (
        <p className="mt-2 font-medium text-muted-foreground">
          — Not assessed (0 measured students)
        </p>
      ) : (
        <>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-muted-foreground">Cohort mean</span>
            <span className="tabular-mono font-semibold text-foreground">
              {datum.rawMean} / 100
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border/60 pt-2">
            {DISTRIBUTION_BANDS.map((band) => {
              const count = datum.distribution[band.key];
              const pct = datum.n > 0 ? Math.round((count / datum.n) * 100) : 0;
              return (
                <div
                  key={band.key}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <span
                      className={`size-2 rounded-[2px] ${band.swatchClass}`}
                      aria-hidden="true"
                    />
                    <span className="tabular-mono">{band.label}</span>
                  </span>
                  <span className="tabular-mono font-semibold text-foreground">
                    {count}{' '}
                    <span className="font-normal text-muted-foreground">
                      ({pct}%)
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
