import type { Edge, Node } from '@xyflow/react';
import { layoutGraph, type MapNode } from '../../outcome-map/graph';

export type MappingKind = 'assessment-lo' | 'lo-po';
export type MappingNodeKind = 'assessment' | 'lo' | 'po';

export interface MappingDefinition {
  id: string;
  kind: MappingNodeKind;
  code: string;
  title: string;
}

export interface MappingNodeData extends Record<string, unknown> {
  id: string;
  code: string;
  title: string;
  kind: MappingNodeKind;
  onDropOnNode: (sourceId: string, targetId: string) => void;
}

export interface MappingEdgeData extends Record<string, unknown> {
  kind: MappingKind;
  weight: string;
}

export type FlowNode = Node<MappingNodeData>;
export type FlowEdge = Edge<MappingEdgeData>;

const LAYER_X = { assessment: 24, lo: 300, po: 576 } as const;
const ROW_HEIGHT = 124;

export function edgeKind(
  sourceKind: MappingNodeKind,
  targetKind: MappingNodeKind,
): MappingKind | null {
  if (sourceKind === 'assessment' && targetKind === 'lo')
    return 'assessment-lo';
  if (sourceKind === 'lo' && targetKind === 'po') return 'lo-po';
  return null;
}

export function buildMappingEdges(
  aLoDraft: Record<string, string>,
  loPoDraft: Record<string, string>,
): FlowEdge[] {
  const result: FlowEdge[] = [];
  for (const [cellKey, weight] of Object.entries(aLoDraft)) {
    if (!weight.trim() || Number(weight) <= 0) continue;
    const [source, target] = cellKey.split(':');
    if (!source || !target) continue;
    result.push({
      id: cellKey,
      source,
      target,
      type: 'smoothstep',
      data: { kind: 'assessment-lo', weight },
      label: `${Number(weight)}%`,
      style: { strokeWidth: 1.5 + Math.min(Number(weight) / 100, 1) * 2 },
    });
  }
  for (const [cellKey, weight] of Object.entries(loPoDraft)) {
    if (!weight.trim() || Number(weight) <= 0) continue;
    const [source, target] = cellKey.split(':');
    if (!source || !target) continue;
    result.push({
      id: cellKey,
      source,
      target,
      type: 'smoothstep',
      data: { kind: 'lo-po', weight },
      label: `${weight} / 5`,
      style: { strokeWidth: 1.5 + Number(weight) / 2 },
    });
  }
  return result;
}

/** Builds only connected nodes; isolated items belong in the unresolved rail. */
export function buildConnectedNodes(
  definitions: MappingDefinition[],
  edges: FlowEdge[],
  onDropOnNode: MappingNodeData['onDropOnNode'],
): FlowNode[] {
  const connectedIds = new Set(
    edges.flatMap((edge) => [edge.source, edge.target]),
  );
  const connected = definitions.filter((node) => connectedIds.has(node.id));
  if (connected.length === 0) return [];

  const graphNodes: MapNode[] = connected.map((node) => ({
    ...node,
    category: '',
    offeringId: '',
    course: '',
  }));
  const layout = layoutGraph({
    nodes: graphNodes,
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: String(edge.label ?? ''),
      strength: 1,
    })),
  });
  const layerCounts = new Map<MappingNodeKind, number>();
  for (const node of connected)
    layerCounts.set(node.kind, (layerCounts.get(node.kind) ?? 0) + 1);
  const maxLayerCount = Math.max(...layerCounts.values(), 1);

  return connected.map((definition) => {
    const at = layout.get(definition.id);
    return {
      id: definition.id,
      type: 'mapping',
      position: {
        x: LAYER_X[definition.kind],
        y: ((at?.offset ?? 0) + (maxLayerCount - 1) / 2) * ROW_HEIGHT,
      },
      data: { ...definition, onDropOnNode },
    };
  });
}
