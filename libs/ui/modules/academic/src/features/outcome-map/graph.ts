import type { CoursePOContribution, Syllabus } from '../syllabus/api';

export type NodeKind = 'assessment' | 'lo' | 'po';

export interface CourseSource {
  offeringId: string;
  course: string;
  syllabus: Syllabus;
  programOutcomes: { id: string; code: string; title?: string }[];
  contributions: CoursePOContribution[];
}

export interface MapNode {
  id: string;
  kind: NodeKind;
  code: string;
  title: string;
  /** Assessment kind (exam, homework…). Empty for outcomes. */
  category: string;
  /** Empty for program outcomes, which courses share. */
  offeringId: string;
  course: string;
}

export interface MapEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  /** 0 to 1, used for line thickness only. */
  strength: number;
}

export interface OutcomeGraph {
  nodes: MapNode[];
  edges: MapEdge[];
}

const byOrder = <T extends { order: number }>(items: T[]) =>
  [...items].sort((a, b) => a.order - b.order);

/** Assessment → learning outcome → program outcome, from saved active mappings only. */
export function buildGraph(sources: CourseSource[]): OutcomeGraph {
  const nodes = new Map<string, MapNode>();
  const edges: MapEdge[] = [];
  const link = (
    source: string,
    target: string,
    label: string,
    strength: number,
  ) => {
    if (nodes.has(source) && nodes.has(target) && strength > 0)
      edges.push({
        id: `${source}>${target}`,
        source,
        target,
        label,
        strength,
      });
  };

  for (const { offeringId, course, syllabus, programOutcomes } of sources) {
    for (const po of programOutcomes)
      nodes.set(po.id, {
        id: po.id,
        kind: 'po',
        code: po.code,
        title: po.title ?? '',
        category: '',
        offeringId: '',
        course: '',
      });
    for (const a of byOrder(syllabus.assessments.filter((x) => x.is_active)))
      nodes.set(a.id, {
        id: a.id,
        kind: 'assessment',
        code: a.code,
        title: a.name ?? '',
        category: a.kind,
        offeringId,
        course,
      });
    for (const lo of byOrder(syllabus.learning_outcomes))
      nodes.set(lo.id, {
        id: lo.id,
        kind: 'lo',
        code: lo.code,
        title: lo.title || lo.description,
        category: '',
        offeringId,
        course,
      });
    for (const m of syllabus.assessment_lo_mappings ?? [])
      if (m.is_active)
        link(
          m.assessment,
          m.learning_outcome,
          `${Number(m.weight)}%`,
          Number(m.weight) / 100,
        );
    for (const m of syllabus.lo_po_mappings ?? [])
      if (m.is_active)
        link(
          m.learning_outcome,
          m.program_outcome,
          `${m.weight} of 5`,
          m.weight / 5,
        );
  }
  return { nodes: [...nodes.values()], edges };
}

/** Everything that feeds a node, plus everything it feeds. Never zig-zags to siblings. */
export function tracePath(graph: OutcomeGraph, id: string | null) {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  if (!id) return { nodes, edges };
  nodes.add(id);
  for (const [from, to] of [
    ['target', 'source'],
    ['source', 'target'],
  ] as const) {
    const queue = [id];
    for (const current of queue)
      for (const edge of graph.edges)
        if (edge[from] === current) {
          edges.add(edge.id);
          nodes.add(edge[to]);
          queue.push(edge[to]);
        }
  }
  return { nodes, edges };
}

/** Gaps in the chain, i.e. what needs the instructor's attention. */
export function findGaps(graph: OutcomeGraph) {
  const into = new Set(graph.edges.map((e) => e.target));
  const outOf = new Set(graph.edges.map((e) => e.source));
  return graph.nodes.filter((n) =>
    n.kind === 'po'
      ? !into.has(n.id)
      : n.kind === 'lo'
        ? !into.has(n.id) || !outOf.has(n.id)
        : !outOf.has(n.id),
  );
}

const LAYERS: NodeKind[] = ['assessment', 'lo', 'po'];

/**
 * Layer = kind, top to bottom. Items are ordered by the average position of
 * what feeds them, which keeps lines from crossing. `offset` centres each layer.
 */
export function layoutGraph(graph: OutcomeGraph) {
  const position = new Map<string, { layer: number; offset: number }>();
  const orderedByLayer = new Map<NodeKind, MapNode[]>();

  for (const kind of LAYERS) {
    orderedByLayer.set(
      kind,
      graph.nodes
        .filter((node) => node.kind === kind)
        .sort((a, b) => a.code.localeCompare(b.code)),
    );
  }

  const indexByLayer = (kind: NodeKind) =>
    new Map(
      (orderedByLayer.get(kind) ?? []).map((node, index) => [node.id, index]),
    );

  // Barycentric sweeps keep a node close to the average position of its
  // neighbours. Running both directions reduces crossings without relocating
  // the semantic layers or requiring a heavyweight layout dependency.
  for (let pass = 0; pass < 4; pass += 1) {
    for (let layerIndex = 1; layerIndex < LAYERS.length; layerIndex += 1) {
      const kind = LAYERS[layerIndex];
      const previousKind = LAYERS[layerIndex - 1];
      const previousIndex = indexByLayer(previousKind);
      const current = orderedByLayer.get(kind) ?? [];
      current.sort((a, b) => {
        const score = (node: MapNode) => {
          const neighbours = graph.edges
            .filter((edge) => edge.target === node.id)
            .map((edge) => previousIndex.get(edge.source))
            .filter((index): index is number => index !== undefined);
          return neighbours.length
            ? neighbours.reduce((sum, index) => sum + index, 0) /
                neighbours.length
            : Number.POSITIVE_INFINITY;
        };
        return score(a) - score(b);
      });
    }

    for (let layerIndex = LAYERS.length - 2; layerIndex >= 0; layerIndex -= 1) {
      const kind = LAYERS[layerIndex];
      const nextKind = LAYERS[layerIndex + 1];
      const nextIndex = indexByLayer(nextKind);
      const current = orderedByLayer.get(kind) ?? [];
      current.sort((a, b) => {
        const score = (node: MapNode) => {
          const neighbours = graph.edges
            .filter((edge) => edge.source === node.id)
            .map((edge) => nextIndex.get(edge.target))
            .filter((index): index is number => index !== undefined);
          return neighbours.length
            ? neighbours.reduce((sum, index) => sum + index, 0) /
                neighbours.length
            : Number.POSITIVE_INFINITY;
        };
        return score(a) - score(b);
      });
    }
  }

  LAYERS.forEach((kind, layerIndex) => {
    const ordered = orderedByLayer.get(kind) ?? [];
    ordered.forEach((node, index) => {
      position.set(node.id, {
        layer: layerIndex,
        offset: index - (ordered.length - 1) / 2,
      });
    });
  });
  return position;
}

/** What people read. The code is only a fallback for an item with no name. */
export const nodeName = (node: Pick<MapNode, 'code' | 'title'>) =>
  node.title.trim() || node.code;

export const KIND_LABEL: Record<NodeKind, string> = {
  assessment: 'Assessment',
  lo: 'Learning outcome',
  po: 'Program outcome',
};
