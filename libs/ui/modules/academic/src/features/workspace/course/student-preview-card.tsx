import type { ReactNode } from 'react';
import { ActivityIcon, ClipboardListIcon, UserRoundIcon } from 'lucide-react';
import { Avatar, AvatarFallback, Card, CardContent, StatusBadge } from '@outcometrik/ui';
import type { GradeSummary } from './course-data';

interface StudentPreviewResult {
  id: string;
  assessmentTitle: string;
  result: string;
}

export function StudentPreviewCard({
  name,
  email,
  studentNumber,
  eligibility,
  summary,
  assessmentCount,
  latestResults,
}: {
  name: string;
  email?: string;
  studentNumber?: string | null;
  eligibility: string;
  summary: GradeSummary;
  assessmentCount: number;
  latestResults: readonly StudentPreviewResult[];
}) {
  const statusLabel = eligibility[0]?.toLocaleUpperCase() + eligibility.slice(1);

  return (
    <Card className="gap-0 overflow-hidden rounded-xl border-border/80 py-0 shadow-sm">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start gap-3">
          <Avatar className="size-10 shrink-0">
            <AvatarFallback>
              <UserRoundIcon className="size-4" aria-hidden="true" />
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="truncate text-sm font-semibold">{name}</h3>
              <StatusBadge variant={eligibility === 'enrolled' ? 'success' : 'neutral'}>
                {statusLabel}
              </StatusBadge>
            </div>
            {email && <p className="mt-1 truncate text-xs text-muted-foreground">{email}</p>}
            {studentNumber && (
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                {studentNumber}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5" aria-label="Student grade summary">
          <SummaryPill icon={<ClipboardListIcon className="size-3" aria-hidden="true" />}>
            {summary.scored} scored
          </SummaryPill>
          <SummaryPill icon={<ActivityIcon className="size-3" aria-hidden="true" />}>
            {summary.absent} absent
          </SummaryPill>
          {summary.exempt > 0 && <SummaryPill>{summary.exempt} exempt</SummaryPill>}
          <SummaryPill>{assessmentCount} assessments</SummaryPill>
        </div>

        <section aria-labelledby="student-recent-results" className="space-y-2">
          <h4
            id="student-recent-results"
            className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
          >
            Recent grade activity
          </h4>
          {latestResults.length > 0 ? (
            <ul className="divide-y rounded-lg border">
              {latestResults.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 truncate">{item.assessmentTitle}</span>
                  <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                    {item.result}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border px-3 py-2 text-xs text-muted-foreground">
              No grades recorded yet.
            </p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

function SummaryPill({
  icon,
  children,
}: {
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-muted/30 px-2 py-1 text-[11px] text-muted-foreground">
      {icon}
      {children}
    </span>
  );
}
