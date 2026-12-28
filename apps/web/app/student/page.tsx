import { PageHeader } from '@outcometrik/ui';
import type { Metadata } from 'next';
import { StudentDashboard } from '@outcometrik/academic';
import { StudentOutcomesSection } from './student-outcomes-section';

export const metadata: Metadata = {
  title: 'Program Outcome Profile | Outcometrik',
};

export default function StudentPage() {
  return (
    <section
      aria-labelledby="student-profile-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="student-profile-title"
        title="Program Outcome profile"
        description="Where you stand on PO1–PO11, and the grades behind every score."
      />
      <StudentDashboard>
        <StudentOutcomesSection />
      </StudentDashboard>
    </section>
  );
}
