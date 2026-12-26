'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { InstructorCourseWorkspace } from '@outcometrik/academic';
import { Skeleton } from '@outcometrik/ui';

export default function InstructorCoursePage() {
  const { offeringId } = useParams<{ offeringId: string }>();
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full" />}>
      <InstructorCourseWorkspace key={offeringId} offeringId={offeringId} />
    </Suspense>
  );
}
