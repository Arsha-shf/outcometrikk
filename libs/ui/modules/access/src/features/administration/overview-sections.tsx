import {
  ArrowUpRightIcon,
  BookOpenIcon,
  KeyRoundIcon,
  Layers3Icon,
  UsersIcon,
} from 'lucide-react';
import { setupSteps } from './setup-steps';
import type { Dashboard } from './types';

type AreaLink = readonly [label: string, href: string];

function ManagementSection({
  title,
  icon: Icon,
  metric,
  links,
}: {
  title: string;
  icon: typeof UsersIcon;
  metric?: { label: string; value: number };
  links: readonly AreaLink[];
}) {
  return (
    <section className="min-w-0 border-t border-border pt-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <Icon
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="truncate">{title}</span>
        </h2>
        {metric && (
          <span className="shrink-0 text-right">
            <span className="font-mono text-sm font-semibold tabular-nums">
              {metric.value.toLocaleString()}
            </span>
            <span className="ml-1.5 text-xs text-muted-foreground">
              {metric.label}
            </span>
          </span>
        )}
      </header>
      <ul className="mt-2 divide-y divide-border/70">
        {links.map(([label, href]) => (
          <li key={href}>
            <a
              href={href}
              className="flex min-h-10 items-center justify-between gap-3 py-2 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <span>{label}</span>
              <ArrowUpRightIcon
                className="size-3.5 shrink-0 opacity-60"
                aria-hidden="true"
              />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AdminOverviewSections({ data }: { data: Dashboard }) {
  const steps = setupSteps(data);
  return (
    <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      {steps.length > 0 && (
        <section
          aria-labelledby="next-steps-h"
          className="border-t border-border pt-4 sm:col-span-2"
        >
          <h2 id="next-steps-h" className="text-sm font-semibold">
            Next steps
          </h2>
          <ol className="mt-2 list-decimal pl-5 text-sm">
            {steps.map((step) => (
              <li key={step.href} className="py-1">
                <a href={step.href} className="underline underline-offset-4">
                  {step.label}
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}
      <ManagementSection
        title="People & access"
        icon={UsersIcon}
        metric={{
          label: 'people',
          value: data.counts.users,
        }}
        links={[
          ['All people', '/admin/users'],
          ['Access management', '/admin/access'],
        ]}
      />
      <ManagementSection
        title="Academic catalog"
        icon={BookOpenIcon}
        metric={{
          label: 'programs',
          value: data.counts.programs,
        }}
        links={[
          ['Departments', '/admin/academic/departments'],
          ['Programs', '/admin/academic/programs'],
          ['Courses, offerings, and enrollments', '/admin/academic/courses'],
          ['Academic terms', '/admin/academic/terms'],
        ]}
      />
      <ManagementSection
        title="Program structure"
        icon={Layers3Icon}
        metric={{
          label: 'offerings',
          value: data.counts.offerings,
        }}
        links={[['Review program and offering scopes', '/admin/offerings']]}
      />
      <ManagementSection
        title="Security"
        icon={KeyRoundIcon}
        metric={{
          label: 'direct grants',
          value: data.counts.grants,
        }}
        links={[['Review audit log', '/admin/audit']]}
      />
    </div>
  );
}
