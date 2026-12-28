import { SCORE_BANDS, type BandCounts } from './scale';

const RADIUS = 40;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 2;

/** Share of grades per score band. The legend carries every number, so no table is needed. */
export function BandDonut({
  label,
  counts,
  excluded = [],
  unit = 'grades',
}: {
  label: string;
  counts: BandCounts;
  /** Records without a score. Drawn in neutral grey, never as a band. */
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
    ...unscored.map((item) => ({
      ...item,
      color: 'var(--border-strong)',
    })),
  ];
  const scored = SCORE_BANDS.reduce((sum, band) => sum + counts[band.key], 0);
  const total = slices.reduce((sum, slice) => sum + slice.count, 0);
  const drawn = slices.filter((slice) => slice.count > 0);
  const gap = drawn.length > 1 ? GAP : 0;

  return (
    <div role="group" aria-label={label} className="flex items-center gap-5">
      <div className="relative size-28 shrink-0">
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className="size-full -rotate-90"
        >
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="var(--chart-track)"
            strokeWidth="12"
          />
          {drawn.map((slice, index) => {
            const before = drawn
              .slice(0, index)
              .reduce((sum, item) => sum + item.count, 0);
            const length = (slice.count / total) * LENGTH;
            return (
              <circle
                key={slice.label}
                cx="50"
                cy="50"
                r={RADIUS}
                fill="none"
                stroke={slice.color}
                strokeWidth="12"
                strokeDasharray={`${Math.max(length - gap, 0.5)} ${LENGTH}`}
                strokeDashoffset={-(before / total) * LENGTH}
              />
            );
          })}
        </svg>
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
