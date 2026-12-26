import { StatusDot } from '@outcometrik/ui';
import type { ReadinessOffering } from './api';

export function SyllabusCell({ offering }: { offering: ReadinessOffering }) {
  if (offering.syllabus_status === 'approved') {
    return offering.pending_syllabus_id ? (
      <StatusDot variant="warning" label="Approved, revision pending" />
    ) : (
      <StatusDot variant="success" label="Approved" />
    );
  }
  return offering.syllabus_status === 'draft' ? (
    <StatusDot variant="warning" label="Pending approval" />
  ) : (
    <StatusDot variant="neutral" label="No syllabus" />
  );
}

export function ReleaseProgress({
  grades,
  label,
}: {
  grades: ReadinessOffering['grades'];
  label: string;
}) {
  if (grades.total === 0)
    return <span className="text-xs text-muted-foreground">No grades yet</span>;
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={`Grades released for ${label}`}
        aria-valuemin={0}
        aria-valuemax={grades.total}
        aria-valuenow={grades.released}
        className="h-2 w-24 overflow-hidden rounded-sm bg-muted"
      >
        <div
          className="h-full bg-primary"
          style={{ width: `${(grades.released / grades.total) * 100}%` }}
        />
      </div>
      <span className="text-xs tabular-nums">
        {grades.released}/{grades.total}
      </span>
    </div>
  );
}
