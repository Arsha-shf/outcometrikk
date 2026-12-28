'use client';

import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AlertCircle, ArrowRight, GripVertical } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@outcometrik/ui';
import type { Syllabus } from './api';
import { layoutGraph, type MapNode } from '../outcome-map/graph';

type MappingKind = 'assessment-lo' | 'lo-po';
type MappingNodeKind = 'assessment' | 'lo' | 'po';

interface MappingNodeData extends Record<string, unknown> {
  id: string;
  code: string;
  title: string;
  kind: MappingNodeKind;
  onDropOnNode: (sourceId: string, targetId: string) => void;
}

interface MappingEdgeData extends Record<string, unknown> {
  kind: MappingKind;
  weight: string;
}

interface EditingMapping {
  source: string;
  target: string;
  kind: MappingKind;
  weight: string;
}

const LAYER_X = { assessment: 24, lo: 300, po: 576 } as const;
const ROW_HEIGHT = 124;
const PORT_STYLE = {
  width: 10,
  height: 10,
  background: 'var(--surface-raised)',
  border: '2px solid var(--accent-border)',
};

function MappingNode({ data }: NodeProps<Node<MappingNodeData>>) {
  const label =
    data.kind === 'assessment'
      ? 'Assessment'
      : data.kind === 'lo'
        ? 'Learning outcome'
        : 'Program outcome';
  return (
    <div
      className="min-w-[210px] rounded-lg border bg-card px-3 py-2 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent-border)] hover:shadow-md focus-within:border-[var(--accent-border)] motion-reduce:transition-none"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('application/x-outcometrik-node'))
          event.preventDefault();
      }}
      onDrop={(event) => {
        const sourceId = event.dataTransfer.getData(
          'application/x-outcometrik-node',
        );
        if (!sourceId) return;
        event.preventDefault();
        data.onDropOnNode(sourceId, data.id);
      }}
    >
      {data.kind !== 'assessment' && (
        <Handle type="target" position={Position.Left} style={PORT_STYLE} />
      )}
      <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 font-semibold">{data.code}</p>
      {data.title.trim() && (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
          {data.title}
        </p>
      )}
      {data.kind !== 'po' && (
        <Handle type="source" position={Position.Right} style={PORT_STYLE} />
      )}
    </div>
  );
}

const nodeTypes = { mapping: MappingNode };

function edgeKind(sourceKind: MappingNodeKind, targetKind: MappingNodeKind) {
  if (sourceKind === 'assessment' && targetKind === 'lo')
    return 'assessment-lo' as const;
  if (sourceKind === 'lo' && targetKind === 'po') return 'lo-po' as const;
  return null;
}

function buildMappingEdges(
  aLoDraft: Record<string, string>,
  loPoDraft: Record<string, string>,
): Edge<MappingEdgeData>[] {
  const result: Edge<MappingEdgeData>[] = [];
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
      markerEnd: { type: MarkerType.ArrowClosed },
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
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { strokeWidth: 1.5 + Number(weight) / 2 },
    });
  }
  return result;
}

function MappingFlowEditorContent({
  version,
  programOutcomes,
  aLoDraft,
  loPoDraft,
  editable,
  dirtyALoCount,
  dirtyLoPoCount,
  isSaving,
  onUpdateALo,
  onUpdateLoPo,
  onSaveALo,
  onSaveLoPo,
}: MappingFlowEditorProps) {
  const [editing, setEditing] = useState<EditingMapping | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const nodeKinds = useMemo(() => {
    const result = new Map<string, MappingNodeKind>();
    version.assessments
      .filter((item) => item.is_active)
      .forEach((item) => result.set(item.id, 'assessment'));
    version.learning_outcomes.forEach((item) => result.set(item.id, 'lo'));
    programOutcomes.forEach((item) => result.set(item.id, 'po'));
    return result;
  }, [programOutcomes, version.assessments, version.learning_outcomes]);

  const openEditor = (source: string, target: string, kind: MappingKind) => {
    const value =
      kind === 'assessment-lo'
        ? (aLoDraft[`${source}:${target}`] ?? '')
        : (loPoDraft[`${source}:${target}`] ?? '');
    setMessage(null);
    setEditing({ source, target, kind, weight: value });
  };

  const connectDroppedNode = (itemId: string, targetId: string) => {
    const itemKind = nodeKinds.get(itemId);
    const targetKind = nodeKinds.get(targetId);
    if (!itemKind || !targetKind || itemId === targetId) return;
    const forward = edgeKind(itemKind, targetKind);
    if (forward) {
      openEditor(itemId, targetId, forward);
      return;
    }
    const reverse = edgeKind(targetKind, itemKind);
    if (reverse) {
      openEditor(targetId, itemId, reverse);
      return;
    }
    setMessage(
      'Connect assessments to learning outcomes, or learning outcomes to program outcomes.',
    );
  };

  const edges = useMemo(
    () => buildMappingEdges(aLoDraft, loPoDraft),
    [aLoDraft, loPoDraft],
  );

  const nodeDefinitions = useMemo(() => {
    const definitions: Array<{
      id: string;
      kind: MappingNodeKind;
      code: string;
      title: string;
    }> = [];
    const add = (
      id: string,
      kind: MappingNodeKind,
      code: string,
      title: string,
    ) => {
      definitions.push({ id, kind, code, title });
    };
    version.assessments
      .filter((item) => item.is_active)
      .forEach((item) =>
        add(item.id, 'assessment', item.code, item.name ?? ''),
      );
    version.learning_outcomes.forEach((item) =>
      add(item.id, 'lo', item.code, item.title || item.description),
    );
    programOutcomes.forEach((item) => add(item.id, 'po', item.code, ''));
    return definitions;
  }, [programOutcomes, version.assessments, version.learning_outcomes]);

  const nodes = useMemo<Node<MappingNodeData>[]>(() => {
    const connectedIds = new Set(
      edges.flatMap((edge) => [edge.source, edge.target]),
    );
    const definitions = nodeDefinitions.filter((node) =>
      connectedIds.has(node.id),
    );
    if (definitions.length === 0) return [];

    const graphNodes: MapNode[] = definitions.map((node) => ({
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
    for (const node of definitions)
      layerCounts.set(node.kind, (layerCounts.get(node.kind) ?? 0) + 1);
    const maxLayerCount = Math.max(...layerCounts.values(), 1);

    return definitions.map((definition) => {
      const at = layout.get(definition.id);
      return {
        id: definition.id,
        type: 'mapping',
        position: {
          x: LAYER_X[definition.kind],
          y: ((at?.offset ?? 0) + (maxLayerCount - 1) / 2) * ROW_HEIGHT,
        },
        data: {
          ...definition,
          onDropOnNode: connectDroppedNode,
        },
      };
    });
  }, [connectDroppedNode, edges, nodeDefinitions]);

  const onConnect = (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    const kind = edgeKind(
      nodeKinds.get(connection.source) ?? 'assessment',
      nodeKinds.get(connection.target) ?? 'assessment',
    );
    if (!kind) {
      setMessage(
        'Connect assessments to learning outcomes, or learning outcomes to program outcomes.',
      );
      return;
    }
    openEditor(connection.source, connection.target, kind);
  };

  const unmappedItems = useMemo(() => {
    const hasIncoming = new Set(edges.map((edge) => edge.target));
    const hasOutgoing = new Set(edges.map((edge) => edge.source));
    return nodeDefinitions.filter((node) => {
      const kind = node.kind;
      return kind === 'assessment'
        ? !hasOutgoing.has(node.id)
        : kind === 'lo'
          ? !hasIncoming.has(node.id) && !hasOutgoing.has(node.id)
          : !hasIncoming.has(node.id);
    });
  }, [edges, nodeDefinitions]);

  const startSidebarDrag = (
    event: React.DragEvent<HTMLButtonElement>,
    nodeId: string,
  ) => {
    event.dataTransfer.effectAllowed = 'link';
    event.dataTransfer.setData('application/x-outcometrik-node', nodeId);
  };

  const apply = () => {
    if (!editing) return;
    const value = editing.weight.trim();
    if (editing.kind === 'assessment-lo') {
      if (value && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
        setMessage(
          'A→LO weights must be a nonnegative number or blank to remove the edge.',
        );
        return;
      }
      onUpdateALo(`${editing.source}:${editing.target}`, value);
    } else {
      if (value && !/^[1-5]$/.test(value)) {
        setMessage(
          'LO→PO weights must be an integer from 1 to 5 or blank to remove the edge.',
        );
        return;
      }
      onUpdateLoPo(`${editing.source}:${editing.target}`, value);
    }
    setEditing(null);
    setMessage(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="font-medium">Outcome map</h5>
          <p className="text-xs text-muted-foreground">
            Connect the layers left-to-right. Select an edge to edit its weight.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!editable || dirtyALoCount === 0 || isSaving}
            onClick={onSaveALo}
          >
            Save A→LO ({dirtyALoCount})
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!editable || dirtyLoPoCount === 0 || isSaving}
            onClick={onSaveLoPo}
          >
            Save LO→PO ({dirtyLoPoCount})
          </Button>
        </div>
      </div>
      {message && (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      )}
      <div className="grid h-[560px] min-h-0 overflow-hidden rounded-xl border border-border/80 bg-muted/15 shadow-[var(--elevation-inset)] lg:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-border/80 bg-card/85 lg:border-r lg:border-b-0">
          <div className="border-b border-border/70 px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <h6 className="text-sm font-semibold">Unmapped items</h6>
              <span className="tabular-nums rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {unmappedItems.length}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Drag an item onto a compatible node to connect it.
            </p>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
            {unmappedItems.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--accent-border)] bg-[var(--accent-soft)]/40 px-3 py-6 text-center text-xs">
                <AlertCircle
                  className="size-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <p className="font-medium">Everything is connected</p>
                <p className="text-muted-foreground">
                  Your mapping has no visible gaps.
                </p>
              </div>
            ) : (
              unmappedItems.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  draggable={editable}
                  onDragStart={(event) => startSidebarDrag(event, node.id)}
                  onClick={() =>
                    setMessage(
                      `${node.code} is ready to connect on the canvas.`,
                    )
                  }
                  className="group flex min-h-11 w-full items-center gap-2 rounded-lg border border-border/80 bg-background px-2.5 py-2 text-left transition-[background-color,border-color,transform] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/45 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none"
                  disabled={!editable}
                  aria-label={`Drag ${node.code} to connect it`}
                >
                  <GripVertical
                    className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                      {node.kind === 'assessment'
                        ? 'Assessment'
                        : node.kind === 'lo'
                          ? 'Learning outcome'
                          : 'Program outcome'}
                    </span>
                    <span className="block truncate text-sm font-medium">
                      {node.code}
                    </span>
                  </span>
                  <ArrowRight
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              ))
            )}
          </div>
        </aside>
        <div className="relative min-h-0 min-w-0">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            nodesDraggable={false}
            nodesConnectable={editable}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            minZoom={0.45}
            onConnect={onConnect}
            isValidConnection={(connection) => {
              if (!connection.source || !connection.target) return false;
              return Boolean(
                edgeKind(
                  nodeKinds.get(connection.source) ?? 'assessment',
                  nodeKinds.get(connection.target) ?? 'assessment',
                ),
              );
            }}
            onEdgeClick={(_, edge) => {
              const data = edge.data;
              if (data) openEditor(edge.source, edge.target, data.kind);
            }}
            proOptions={{ hideAttribution: false }}
            style={
              {
                '--xy-background-color': 'transparent',
                '--xy-edge-stroke': 'var(--border-strong)',
                '--xy-edge-stroke-selected': 'var(--brand-gold)',
                '--xy-controls-button-background-color':
                  'var(--surface-raised)',
                '--xy-controls-button-color': 'var(--text-primary)',
              } as React.CSSProperties
            }
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={16}
              color="var(--border-strong)"
            />
            <Controls position="top-right" showInteractive={false} />
          </ReactFlow>
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8 text-center">
              <div className="max-w-xs rounded-xl border border-dashed border-border bg-card/90 px-5 py-4 shadow-sm">
                <p className="text-sm font-semibold">
                  No connected mappings yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Use Matrix to create the first connection. Connected items
                  will appear here automatically.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      {!editable && (
        <p className="text-xs text-muted-foreground">
          This map is read-only. Create or open a draft with drafting permission
          to connect nodes.
        </p>
      )}
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.kind === 'assessment-lo'
                ? 'Assessment → learning outcome'
                : 'Learning outcome → program outcome'}
            </DialogTitle>
            <DialogDescription>
              Set the edge weight, or leave it empty to remove this connection.
            </DialogDescription>
          </DialogHeader>
          <label
            className="flex flex-col gap-2 text-sm font-medium"
            htmlFor="mapping-edge-weight"
          >
            Weight {editing?.kind === 'assessment-lo' ? '(%)' : '(1–5)'}
            <Input
              id="mapping-edge-weight"
              inputMode={
                editing?.kind === 'assessment-lo' ? 'decimal' : 'numeric'
              }
              min={editing?.kind === 'assessment-lo' ? 0 : 1}
              max={editing?.kind === 'lo-po' ? 5 : undefined}
              step={editing?.kind === 'assessment-lo' ? 'any' : 1}
              value={editing?.weight ?? ''}
              onChange={(event) =>
                setEditing((current) =>
                  current
                    ? { ...current, weight: event.target.value }
                    : current,
                )
              }
            />
          </label>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={apply} disabled={!editable}>
              Apply connection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export interface MappingFlowEditorProps {
  version: Syllabus;
  programOutcomes: ReadonlyArray<{ id: string; code: string }>;
  aLoDraft: Record<string, string>;
  loPoDraft: Record<string, string>;
  editable: boolean;
  dirtyALoCount: number;
  dirtyLoPoCount: number;
  isSaving: boolean;
  onUpdateALo: (cellKey: string, value: string) => void;
  onUpdateLoPo: (cellKey: string, value: string) => void;
  onSaveALo: () => void;
  onSaveLoPo: () => void;
}

export function MappingFlowEditor(props: MappingFlowEditorProps) {
  return (
    <ReactFlowProvider>
      <MappingFlowEditorContent {...props} />
    </ReactFlowProvider>
  );
}
