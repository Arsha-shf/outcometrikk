import { CoordinatorDashboard } from '@outcometrik/access';
import { CoordinatorAcademicOverview } from '@outcometrik/academic';
import { CourseDirectoryView } from '../coordinator-view';

export default async function CoordinatorCoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; term?: string; q?: string }>;
}) {
  const { program, term, q } = await searchParams;
  return (
    <div className="flex w-full flex-col gap-10">
      <CourseDirectoryView
        programId={program}
        termId={term}
        initialSearch={q}
      />
      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-base font-semibold">
          Roster, PO sets and accounts
        </summary>
        <div className="mt-4 flex flex-col gap-8">
          <CoordinatorAcademicOverview embedded />
          <CoordinatorDashboard embedded />
        </div>
      </details>
    </div>
  );
}
