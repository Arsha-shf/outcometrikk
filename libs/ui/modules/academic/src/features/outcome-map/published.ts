import { nodeName, type MapNode, type OutcomeGraph } from './graph';

/** Published program means, so the map shows the same figures as the dashboard. */
export interface PublishedOutcome {
  code: string;
  mean: string | null;
  below_target: boolean;
}

export interface PublishedResults {
  outcomes: readonly PublishedOutcome[];
  threshold: number;
}

/** Card text and target status per program outcome on the map. Unassessed ones are left out. */
export function publishedScores(
  nodes: readonly MapNode[],
  results: PublishedResults | undefined,
) {
  const labels = new Map<string, string>();
  const below = new Set<string>();
  const weakest: { node: MapNode; mean: string }[] = [];
  for (const node of nodes) {
    if (node.kind !== 'po') continue;
    const outcome = results?.outcomes.find((o) => o.code === node.code);
    if (!results || !outcome || outcome.mean === null) continue;
    labels.set(
      node.id,
      `${outcome.mean}, ${outcome.below_target ? 'below' : 'target'} ${results.threshold}`,
    );
    if (outcome.below_target) {
      below.add(node.id);
      weakest.push({ node, mean: outcome.mean });
    }
  }
  weakest.sort((a, b) => Number(a.mean) - Number(b.mean));
  return { labels, below, weakest };
}

/** The lowest-scoring direct input of a node, once averages are known. */
export function weakestInput(
  graph: OutcomeGraph,
  id: string,
  means: ReadonlyMap<string, number>,
) {
  let lowest: { node: MapNode; mean: number } | null = null;
  for (const edge of graph.edges) {
    if (edge.target !== id) continue;
    const node = graph.nodes.find((n) => n.id === edge.source);
    const mean = means.get(edge.source);
    if (!node || mean === undefined) continue;
    if (!lowest || mean < lowest.mean) lowest = { node, mean };
  }
  return lowest && { name: nodeName(lowest.node), ...lowest };
}
