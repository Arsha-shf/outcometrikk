'use client';

import { useQuery } from '@tanstack/react-query';
import { TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle, Badge } from '@outcometrik/ui';
import { getOfferingPublications } from './api';

export const publicationsQueryKey = (offeringId: string) =>
  ['academic', 'publications', offeringId] as const;

/**
 * Warns when a grade correction made published outcomes out of date. STALE is
 * derived by the server (input hash mismatch); the notice only reports it and
 * never hides or rewrites the immutable publication.
 */
export function StalePublicationsNotice({
  offeringId,
}: {
  offeringId: string;
}) {
  const publications = useQuery({
    queryKey: publicationsQueryKey(offeringId),
    queryFn: ({ signal }) => getOfferingPublications(offeringId, signal),
    staleTime: 0,
  });
  const stale = (publications.data ?? []).filter((item) => item.stale);
  if (stale.length === 0) return null;
  return (
    <Alert role="status">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle className="flex flex-wrap items-center gap-2">
        <Badge variant="warning">STALE</Badge>
        {stale.length === 1
          ? 'A published outcome no longer matches the current grades'
          : `${stale.length} published outcomes no longer match the current grades`}
      </AlertTitle>
      <AlertDescription>
        Grades changed after publication. The published results are unchanged
        and stay immutable; ask the program coordinator to publish a new series
        version.
        <ul className="mt-2 list-disc pl-5 text-xs tabular-nums">
          {stale.map((item) => (
            <li key={item.id}>
              Series v{item.series_version} · {item.audience} · published{' '}
              {item.published_at.slice(0, 10)}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
