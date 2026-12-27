import type { Metadata } from 'next';
import { Suspense } from 'react';
import { InstructorCourseWorkspace } from '@outcometrik/academic';
import { Skeleton } from '@outcometrik/ui';

export const metadata: Metadata = { title: 'Course workspace | Outcometrik' };

export default async function InstructorCoursePage({
  params,
}: {
  params: Promise<{ offeringId: string }>;
}) {
  const { offeringId } = await params;
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full" />}>
      <InstructorCourseWorkspace key={offeringId} offeringId={offeringId} />
    </Suspense>
  );
}
