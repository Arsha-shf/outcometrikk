import { StudentDashboard } from '@outcometrik/academic';
import { StudentSnapshotsPanel } from '@outcometrik/reports';

export default function StudentSnapshotsPage() {
  return (
    <section
      aria-labelledby="student-snapshots-title"
      className="flex w-full flex-col gap-6"
    >
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Student portal</p>
        <h1
          id="student-snapshots-title"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          Snapshots &amp; reports
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Browse immutable publication snapshots and download official CSV or
          PDF reports.
        </p>
      </header>
      <StudentDashboard>
        <StudentSnapshotsPanel />
      </StudentDashboard>
    </section>
  );
}
