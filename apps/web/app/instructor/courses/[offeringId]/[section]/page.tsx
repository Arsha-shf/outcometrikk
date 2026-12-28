import type { Metadata } from 'next';
import { Suspense } from 'react';
import { InstructorCourseWorkspace } from '@outcometrik/academic';
import { Skeleton } from '@outcometrik/ui';

export const metadata: Metadata = { title: 'Course workspace | Outcometrik' };

export default async function InstructorCourseSectionPage({
  params,
}: {
  params: Promise<{ offeringId: string; section: string }>;
}) {
  const { offeringId, section } = await params;
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full" />}>
      <InstructorCourseWorkspace
        key={`${offeringId}:${section}`}
        offeringId={offeringId}
        section={section}
      />
    </Suspense>
  );
}
