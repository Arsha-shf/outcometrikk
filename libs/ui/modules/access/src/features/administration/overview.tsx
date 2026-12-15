'use client';

import { memo, type ComponentType, type SVGProps } from 'react';
import {
  BookOpenIcon,
  Building2Icon,
  ShieldCheckIcon,
  UsersIcon,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@outcometrik/ui';
import { useSelectedInstitution } from '../institutions';
import type { Dashboard } from './api';

interface Metric {
  label: string;
  count: number;
  description: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

function overviewMetrics(counts: Dashboard['counts']): Metric[] {
  return [
    {
      label: 'People',
      count: counts.users,
      description: 'Accounts in your institution',
      icon: UsersIcon,
    },
    {
      label: 'Programs',
      count: counts.programs,
      description: 'Across your institution',
      icon: Building2Icon,
    },
    {
      label: 'Course offerings',
      count: counts.offerings,
      description: 'Spaces for teaching and learning',
      icon: BookOpenIcon,
    },
    {
      label: 'Active roles',
      count: counts.roles,
      description: 'Scoped access assignments',
      icon: ShieldCheckIcon,
    },
  ];
}

export function OverviewAnalytics({ data }: { data: Dashboard }) {
  const institution = useSelectedInstitution();
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overviewMetrics(data.counts).map((metric) => (
          <AnalyticCard key={metric.label} {...metric} />
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>One institution. Connected.</CardTitle>
          <CardDescription>
            Build your structure, bring your people together, and keep access
            intentional.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{institution.label}</Badge>
            <Badge variant="secondary">Institution administration</Badge>
          </div>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href="/admin/access">Manage people &amp; access</a>
          </Button>
          <Button asChild variant="outline">
            <a href="/admin/offerings">Manage programs &amp; offerings</a>
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}

const AnalyticCard = memo(function AnalyticCard({
  label,
  count,
  description,
  icon: Icon,
}: Metric) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{label}</CardTitle>
        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold tabular-nums">{count}</p>
      </CardContent>
      <CardFooter>
        <CardDescription>{description}</CardDescription>
      </CardFooter>
    </Card>
  );
});
