'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { InstructorGradebook } from '@outcometrik/academic';
import { Skeleton, PageHeader } from '@outcometrik/ui';

function InstructorGradebookContent() {
  const searchParams = useSearchParams();
  const offeringId = searchParams.get('offering') ?? '';
  return <InstructorGradebook embedded defaultOfferingId={offeringId} />;
}

export default function InstructorGradebookPage() {
  return (
    <section
      aria-labelledby="instructor-gradebook-title"
      className="flex w-full flex-col gap-6"
    >
      <PageHeader
        titleId="instructor-gradebook-title"
        title="Gradebook"
        description="Enter and correct grades, review history, and release grades to students."
      />
      <Suspense
        fallback={
          <div className="space-y-4" role="status">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        }
      >
        <InstructorGradebookContent />
      </Suspense>
    </section>
  );
}
