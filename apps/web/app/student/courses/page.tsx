import { PageHeader } from '@outcometrik/ui';
import { StudentCoursesPanel } from '@outcometrik/academic';

export default function StudentCoursesPage() {
  return (
    <section
      aria-labelledby="student-courses-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="student-courses-title"
        title="My courses"
        description="Your enrolled course offerings and released assessment grades."
      />
      <StudentCoursesPanel />
    </section>
  );
}
