import type { Metadata } from 'next';
import { StudentDashboard } from '@outcometrik/academic';
import { StudentSnapshotsPanel } from '@outcometrik/reports';

export const metadata: Metadata = {
  title: 'Reports | Outcometrik',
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
          Reports
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          View your published results and download CSV or PDF reports.
        </p>
      </header>
      <StudentDashboard>
        <StudentSnapshotsPanel />
      </StudentDashboard>
    </section>
  );
}
