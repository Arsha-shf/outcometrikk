import { cn } from '../../utils/cn';
import { RecordStateBadge } from '../record-state-badge';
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
                  <span aria-hidden="true" className="flex h-6 gap-0.5">
                    {SCORE_BANDS.map(
                      (band) =>
                        row.counts[band.key] > 0 && (
                          <span
                            key={band.key}
                            title={`${band.label}: ${row.counts[band.key]}`}
                            className={cn('min-w-1 rounded-sm', band.fill)}
                            style={{
                              flexGrow: row.counts[band.key],
                              flexBasis: 0,
                            }}
                          />
                        ),
                    )}
                  </span>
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
  const tallest = Math.max(1, ...SCORE_BANDS.map((b) => counts[b.key]));
  const rest = excluded.filter((item) => item.count > 0);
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
          <ul className="grid max-w-md grid-cols-4 items-end gap-2">
            {SCORE_BANDS.map((band) => (
              <li
                key={band.key}
                className="flex flex-col items-center gap-1 text-xs"
              >
                <span className="font-semibold tabular-nums">
                  {counts[band.key]}
                </span>
                <span aria-hidden="true" className="flex h-24 w-full items-end">
                  <span
                    className={cn('w-full rounded-t-sm', band.fill)}
                    style={{ height: `${(counts[band.key] / tallest) * 100}%` }}
                  />
                </span>
                <span className="border-t border-border pt-1 text-muted-foreground">
                  {band.label}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          {scored} scored
          {rest.map((item) => `, ${item.count} ${item.label.toLowerCase()}`)}.
        </p>
      </div>
    </ChartFrame>
  );
}
