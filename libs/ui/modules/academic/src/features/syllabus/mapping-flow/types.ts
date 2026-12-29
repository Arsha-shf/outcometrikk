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
  /** Normalized contribution of this edge among all LO inputs to its PO. */
  percentage: number;
}

export type FlowNode = Node<MappingNodeData>;
export type FlowEdge = Edge<MappingEdgeData>;

export interface LoPoRemapValue {
  source: string;
  weight: string;
}

const LAYER_X = { assessment: 24, lo: 328, po: 632 } as const;
const ROW_HEIGHT = 152;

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
      data: {
        kind: 'assessment-lo',
        weight,
        percentage: Number(weight),
      },
      label: `${Number(weight)}%`,
      style: { strokeWidth: 1.5 + Math.min(Number(weight) / 100, 1) * 2 },
    });
  }
  const totals = new Map<string, number>();
  for (const [cellKey, weight] of Object.entries(loPoDraft)) {
    const [, target] = cellKey.split(':');
    const numericWeight = Number(weight);
    if (target && Number.isFinite(numericWeight) && numericWeight > 0)
      totals.set(target, (totals.get(target) ?? 0) + numericWeight);
  }
  for (const [cellKey, weight] of Object.entries(loPoDraft)) {
    if (!weight.trim() || Number(weight) <= 0) continue;
    const [source, target] = cellKey.split(':');
    if (!source || !target) continue;
    const percentage = (Number(weight) / (totals.get(target) ?? 1)) * 100;
    result.push({
      id: cellKey,
      source,
      target,
      type: 'smoothstep',
      data: { kind: 'lo-po', weight, percentage },
      label: `${formatContributionPercentage(percentage)}%`,
      style: { strokeWidth: 1.5 + Number(weight) / 2 },
    });
  }
  return result;
}

export function formatContributionPercentage(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Number(value.toFixed(1)).toString();
}

export function getLoPoContributionPercentage(
  loPoDraft: Record<string, string>,
  cellKey: string,
): number {
  const [, target] = cellKey.split(':');
  if (!target) return 0;
  const total = Object.entries(loPoDraft).reduce((sum, [key, value]) => {
    if (key.split(':')[1] !== target) return sum;
    const numericWeight = Number(value);
    return Number.isFinite(numericWeight) && numericWeight > 0
      ? sum + numericWeight
      : sum;
  }, 0);
  const weight = Number(loPoDraft[cellKey]);
  return total > 0 && Number.isFinite(weight) && weight > 0
    ? (weight / total) * 100
    : 0;
}

export function getLoPoRemapShares(values: LoPoRemapValue[]) {
  const total = values.reduce((sum, item) => sum + Number(item.weight), 0);
  return new Map(
    values.map((item) => [
      item.source,
      total > 0 ? (Number(item.weight) / total) * 100 : 0,
    ]),
  );
}

export function validateLoPoRemapValues(
  values: LoPoRemapValue[],
): string | null {
  if (values.length === 0) return 'At least one learning outcome is required.';
  for (const item of values) {
    if (!/^[1-5]$/.test(item.weight.trim())) {
      return 'Each LO→PO mapping weight must be an integer from 1 to 5.';
    }
  }
  const total = values.reduce((sum, item) => sum + Number(item.weight), 0);
  if (total <= 0)
    return 'The incoming LO contribution total must be greater than 0.';
  return null;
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
