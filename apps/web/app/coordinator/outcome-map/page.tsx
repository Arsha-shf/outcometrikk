import type { Metadata } from 'next';
import { OutcomeMapView } from '../coordinator-view';

export const metadata: Metadata = {
  title: 'Outcome map | Outcometrik',
};

export default async function CoordinatorOutcomeMapPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; term?: string; trace?: string }>;
}) {
  const { program, term, trace } = await searchParams;
  return (
    <OutcomeMapView
      key={trace}
      programId={program}
      termId={term}
      trace={trace}
    />
  );
}
