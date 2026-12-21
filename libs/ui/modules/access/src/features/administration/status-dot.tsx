import { cn } from '@outcometrik/ui';

const tones = {
  active: 'bg-primary',
  inactive: 'bg-muted-foreground',
  invalid: 'bg-destructive',
} as const;

/** A 6px status dot paired with a text label, so colour is never the only cue. */
export function StatusDot({
  tone,
  children,
}: {
  tone: keyof typeof tones;
  children: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span
        aria-hidden="true"
        className={cn('size-1.5 shrink-0 rounded-full', tones[tone])}
      />
      {children}
    </span>
  );
}
