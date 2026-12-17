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
      <header className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">
          Student portal
        </p>
        <h1
          id="student-profile-title"
          className="text-xl font-semibold tracking-tight text-balance text-foreground"
        >
          Program Outcome profile
        </h1>
        <p className="text-xs text-pretty text-muted-foreground">
          Inspect your published PO1–PO11 attainment scores and supporting
          evidence across courses.
        </p>
      </header>
      <StudentDashboard>
        <StudentOutcomesSection />
      </StudentDashboard>
    </section>
  );
}
