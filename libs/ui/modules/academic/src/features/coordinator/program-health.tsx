import Link from 'next/link';
import type { CoordinatorDashboardData } from './api';
import { describeHealth, scopedHref } from './helpers';

export function ProgramHealth({ data }: { data: CoordinatorDashboardData }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <p className="max-w-[70ch] text-base font-medium">
        {describeHealth(data)}
      </p>
      <Link
        href={scopedHref('/coordinator/outcome-map', {
          program: data.selected_program,
          term: data.selected_term,
        })}
        className="text-sm font-medium underline underline-offset-4"
      >
        Open the outcome map
      </Link>
    </div>
  );
}
