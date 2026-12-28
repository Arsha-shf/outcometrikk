import type { StudentPOProfileItem } from './types';

export type MeasuredItem = StudentPOProfileItem & { value: number };

const isMeasured = (item: StudentPOProfileItem): item is MeasuredItem =>
  item.value !== null;

/**
 * Splits a published profile into what to be proud of and what to work on.
 * "Below target" is the server's verdict; unassessed outcomes are never gaps.
 */
export function profileHighlights(
  items: readonly StudentPOProfileItem[],
  threshold: number | null,
) {
  const measured = items.filter(isMeasured);
  const highestFirst = [...measured].sort((a, b) => b.value - a.value);
  const strengths = highestFirst
    .filter((item) => !item.belowTarget)
    .slice(0, 3);
  const gaps = highestFirst.filter((item) => item.belowTarget).reverse();
  // With nothing below target, still point at where there is most room.
  const lowest =
    gaps.length > 0
      ? []
      : highestFirst
          .filter((item) => !strengths.includes(item))
          .reverse()
          .slice(0, 3);
  const unmeasured = items.filter((item) => !isMeasured(item));

  let headline: string;
  if (measured.length === 0) headline = 'No outcome has a score yet';
  else if (threshold === null)
    headline = `${measured.length} of ${items.length} outcomes have a score`;
  else if (gaps.length === 0)
    headline =
      measured.length === 1
        ? `Your one assessed outcome meets the ${threshold} target`
        : `All ${measured.length} assessed outcomes meet the ${threshold} target`;
  else
    headline = `${gaps.length} of ${measured.length} assessed outcomes ${
      gaps.length === 1 ? 'is' : 'are'
    } below the ${threshold} target`;

  return { headline, strengths, gaps, lowest, unmeasured };
}
