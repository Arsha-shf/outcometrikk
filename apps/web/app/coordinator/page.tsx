import { CommandCenterView } from './coordinator-view';

export default async function CoordinatorPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; term?: string }>;
}) {
  const { program, term } = await searchParams;
  return <CommandCenterView programId={program} termId={term} />;
}
