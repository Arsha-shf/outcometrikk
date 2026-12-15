import { StudentCoursesPanel } from '@outcometrik/academic';

export default function StudentCoursesPage() {
  return (
    <section
      aria-labelledby="student-courses-title"
      className="flex w-full flex-col gap-6"
    >
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">Student portal</p>
        <h1
          id="student-courses-title"
          className="text-2xl font-semibold tracking-tight text-balance text-foreground"
        >
          My courses
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Your enrolled course offerings and released assessment grades.
        </p>
      </header>
      <StudentCoursesPanel />
    </section>
  );
}
