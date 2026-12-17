import type { Metadata } from 'next';
import { StudentDashboard } from '@outcometrik/academic';
import { StudentSnapshotsPanel } from '@outcometrik/reports';

export const metadata: Metadata = {
  title: 'Snapshots & Reports | Outcometrik',
};

export default function StudentReportsPage() {
  return (
    <section
      aria-labelledby="student-reports-title"
      className="flex w-full flex-col gap-6"
    >
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Student portal</p>
        <h1
          id="student-reports-title"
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
