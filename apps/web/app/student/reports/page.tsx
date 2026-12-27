import { PageHeader } from '@outcometrik/ui';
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
      <PageHeader
        titleId="student-reports-title"
        title="Reports"
        description="View your published results and download CSV or PDF reports."
      />
      <StudentDashboard>
        <StudentSnapshotsPanel />
      </StudentDashboard>
    </section>
  );
}
