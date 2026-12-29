import { cn } from '../../utils/cn';
import { bandColor } from './scale';

/** Thin 0–100 bar in the score's band colour. Decorative: the number must sit beside it. */
export function ScoreBar({
  value,
  className,
}: {
  /** Null draws nothing, so a missing grade never looks like a zero. */
  value: number | null;
  className?: string;
}) {
  if (value === null) return null;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none block overflow-hidden rounded-full bg-[var(--chart-track)]',
        className,
      )}
    >
      <span
        className="block h-full rounded-full transition-[width] duration-300"
        style={{ width: `${clamped}%`, backgroundColor: bandColor(value) }}
      />
    </span>
  );
}
