import type { Metadata } from 'next';
import { OutcomeMapView } from '../coordinator-view';

export const metadata: Metadata = {
  title: 'Outcome map | Outcometrik',
};

export default async function CoordinatorOutcomeMapPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; term?: string }>;
}) {
  const { program, term } = await searchParams;
  return <OutcomeMapView programId={program} termId={term} />;
}
