import type { OutcomeGraph, tracePath } from './graph';

export interface MapViewProps {
  graph: OutcomeGraph;
  path: ReturnType<typeof tracePath>;
  selected: string | null;
  averages: Map<string, string>;
  /** Program outcomes whose published mean misses the target. */
  below?: ReadonlySet<string>;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
}
