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
  const rank = new Map<string, number>();
  LAYERS.forEach((kind, layerIndex) => {
    const layer = graph.nodes.filter((n) => n.kind === kind);
    const score = (node: MapNode, index: number) => {
      const feeds = graph.edges
        .filter((e) => e.target === node.id)
        .map((e) => rank.get(e.source) ?? 0);
      return feeds.length
        ? feeds.reduce((a, b) => a + b, 0) / feeds.length
        : index;
    };
    const ordered =
      layerIndex === 0
        ? layer
        : layer
            .map((node, index) => ({ node, key: score(node, index) }))
            .sort((a, b) => a.key - b.key)
            .map((x) => x.node);
    ordered.forEach((node, index) => {
      rank.set(node.id, index);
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
