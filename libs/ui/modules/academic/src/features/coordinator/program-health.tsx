import Link from 'next/link';
import type { CoordinatorDashboardData } from './api';
import { describeHealth, scopedHref } from './helpers';

export function ProgramHealth({ data }: { data: CoordinatorDashboardData }) {
  const weakest = data.outcomes
    .filter((o) => o.below_target)
    .sort((a, b) => Number(a.mean) - Number(b.mean))[0];
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <p className="max-w-[70ch] text-base font-medium">
        {describeHealth(data)}
      </p>
      <Link
        href={scopedHref('/coordinator/outcome-map', {
          program: data.selected_program,
          term: data.selected_term,
          trace: weakest?.code,
        })}
        className="text-sm font-medium underline underline-offset-4"
      >
        {weakest
          ? `Trace why ${weakest.code} is below target`
          : 'Open the outcome map'}
      </Link>
    </div>
  );
}
