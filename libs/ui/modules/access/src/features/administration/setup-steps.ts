import type { Dashboard } from './types';

/** What still blocks the institution from running, in the order to fix it. */
export function setupSteps({
  counts,
  scopes,
}: Pick<Dashboard, 'counts' | 'scopes'>) {
  const steps: { label: string; href: string }[] = [];
  if (counts.programs === 0)
    steps.push({
      label: 'Create the first program',
      href: '/admin/academic/programs',
    });
  else if (counts.offerings === 0)
    steps.push({
      label: 'Create the first course offering',
      href: '/admin/academic/offerings',
    });
  else {
    const empty = scopes.filter(
      (s) => s.kind === 'program' && !scopes.some((c) => c.parent_id === s.id),
    ).length;
    if (empty > 0)
      steps.push({
        label: `${empty} ${empty === 1 ? 'program has' : 'programs have'} no offerings`,
        href: '/admin/offerings',
      });
  }
  // The administrator's own account is always one of them.
  if (counts.users <= 1)
    steps.push({ label: 'Add people', href: '/admin/users' });
  return steps;
}
