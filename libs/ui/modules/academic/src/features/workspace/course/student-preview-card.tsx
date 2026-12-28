import type { ReactNode } from 'react';
import { ActivityIcon, ClipboardListIcon, UserRoundIcon } from 'lucide-react';
import { Avatar, AvatarFallback, StatusBadge } from '@outcometrik/ui';
import type { GradeSummary } from './course-data';

export interface StudentIdentityBlockProps {
  name: string;
  email?: string;
  studentNumber?: string | null;
  status: string;
  compact?: boolean;
}

export function StudentIdentityBlock({
  name,
  email,
  studentNumber,
  status,
  compact = false,
}: StudentIdentityBlockProps) {
  const statusLabel = status[0]?.toLocaleUpperCase() + status.slice(1);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Avatar className={compact ? 'size-9 shrink-0' : 'size-12 shrink-0'}>
        <AvatarFallback className="bg-muted text-muted-foreground">
          <UserRoundIcon
            aria-hidden="true"
            className={compact ? 'size-4' : 'size-5'}
          />
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3
            className={
              compact
                ? 'truncate text-sm font-semibold'
                : 'truncate text-base font-semibold'
            }
          >
            {name}
          </h3>
          <StatusBadge variant={status === 'enrolled' ? 'success' : 'neutral'}>
            {statusLabel}
          </StatusBadge>
        </div>
        {email && (
          <p className="mt-1 truncate text-sm text-muted-foreground">{email}</p>
        )}
        {studentNumber && (
          <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
            {studentNumber}
          </p>
        )}
      </div>
    </div>
  );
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
  return (
    <div className="flex flex-col gap-5">
      <StudentIdentityBlock
        name={name}
        email={email}
        studentNumber={studentNumber}
        status={eligibility}
      />

      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        aria-label="Student grade summary"
      >
        <SummaryMetric
          icon={<ClipboardListIcon aria-hidden="true" />}
          label="Scored"
          value={summary.scored}
        />
        <SummaryMetric
          icon={<ActivityIcon aria-hidden="true" />}
          label="Absent"
          value={summary.absent}
        />
        <SummaryMetric label="Exempt" value={summary.exempt} />
        <SummaryMetric label="Assessments" value={assessmentCount} />
      </div>

      <section
        aria-labelledby="student-recent-results"
        className="flex flex-col gap-2"
      >
        <SectionHeading id="student-recent-results">
          Recent grade activity
        </SectionHeading>
        {latestResults.length > 0 ? (
          <ul className="overflow-hidden rounded-lg border bg-muted/20">
            {latestResults.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 border-b px-3 py-2.5 text-sm last:border-b-0"
              >
                <span className="min-w-0 truncate">{item.assessmentTitle}</span>
                <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                  {item.result}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border bg-muted/20 px-3 py-3 text-sm text-muted-foreground">
            No grades recorded yet.
          </p>
        )}
      </section>
    </div>
  );
}

interface StudentPreviewResult {
  id: string;
  assessmentTitle: string;
  result: string;
}

function SummaryMetric({
  icon,
  label,
  value,
}: {
  icon?: ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h4 id={id} className="text-sm font-semibold text-foreground">
      {children}
    </h4>
  );
}
