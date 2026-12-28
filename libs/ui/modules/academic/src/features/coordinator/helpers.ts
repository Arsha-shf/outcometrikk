import type { CoordinatorAction, CoordinatorDashboardData } from './api';

export function scopedHref(
  path: string,
  params: Record<string, string | null | undefined>,
  hash = '',
): string {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  ).toString();
  return `${path}${query ? `?${query}` : ''}${hash}`;
}

/** One sentence on the program's health. Unassessed outcomes never count as on target. */
export function describeHealth(
  data: Pick<CoordinatorDashboardData, 'outcomes' | 'threshold' | 'actions'>,
): string {
  const assessed = data.outcomes.filter((o) => o.mean !== null);
  const below = assessed.filter((o) => o.below_target).length;
  const missing = data.outcomes.length - assessed.length;
  const health =
    assessed.length === 0
      ? 'No program outcome has a published result yet.'
      : `${below} of ${assessed.length} assessed outcomes below the target of ${data.threshold}${missing ? `, ${missing} not assessed` : ''}.`;
  const count = data.actions.length;
  return `${health} ${count === 0 ? 'No actions waiting.' : `${count} ${count === 1 ? 'action needs' : 'actions need'} you.`}`;
}

export function describeAction(
  action: CoordinatorAction,
  data: Pick<CoordinatorDashboardData, 'selected_program' | 'selected_term'>,
): { title: string; detail: string; cta: string; href: string } {
  const program = data.selected_program;
  const offering = action.offering_label ?? 'Program publication';
  switch (action.kind) {
    case 'syllabus_approval':
      return {
        title: offering,
        detail: 'Syllabus draft is pending approval',
        cta: 'Review',
        href: scopedHref('/coordinator/approvals', {
          program,
          syllabus: action.syllabus_id,
        }),
      };
    case 'stale_publication':
      return {
        title: offering,
        detail: 'Published results are stale. Recalculate and republish.',
        cta: 'Recalculate',
        href: scopedHref('/coordinator/publications', { program }),
      };
    case 'absent':
      return {
        title: offering,
        detail: `${action.count} blocking absent grade${action.count === 1 ? '' : 's'}`,
        cta: 'Inspect',
        href: scopedHref('/coordinator/courses', {
          program,
          term: data.selected_term,
          q: action.offering_label,
        }),
      };
    case 'unmapped':
      return {
        title: action.codes.join(', '),
        detail: 'No approved syllabus maps these outcomes this term',
        cta: 'Check weights',
        href: scopedHref(
          '/coordinator/approvals',
          { program },
          '#course-po-weights',
        ),
      };
  }
}
export { formatCoverage } from '@outcometrik/ui';
