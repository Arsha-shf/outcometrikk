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

type MappingKind = 'assessment-lo' | 'lo-po';
type MappingNodeKind = 'assessment' | 'lo' | 'po';

interface MappingNodeData extends Record<string, unknown> {
  code: string;
  title: string;
  kind: MappingNodeKind;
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

const NODE_GAP = 28;
const LAYER_X = { assessment: 24, lo: 302, po: 580 } as const;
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
    <div className="min-w-[210px] rounded-lg border bg-card px-3 py-2 shadow-sm">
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

  const nodes = useMemo<Node<MappingNodeData>[]>(() => {
    const layerIndex = { assessment: 0, lo: 0, po: 0 };
    const result: Node<MappingNodeData>[] = [];
    const add = (
      id: string,
      kind: MappingNodeKind,
      code: string,
      title: string,
    ) => {
      const index = layerIndex[kind]++;
      result.push({
        id,
        type: 'mapping',
        position: {
          x: LAYER_X[kind],
          y: index * (NODE_GAP + 96),
        },
        data: { code, title, kind },
      });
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
    return result;
  }, [programOutcomes, version.assessments, version.learning_outcomes]);

  const edges = useMemo<Edge<MappingEdgeData>[]>(() => {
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
  }, [aLoDraft, loPoDraft]);

  const openEditor = (source: string, target: string, kind: MappingKind) => {
    const value =
      kind === 'assessment-lo'
        ? (aLoDraft[`${source}:${target}`] ?? '')
        : (loPoDraft[`${source}:${target}`] ?? '');
    setMessage(null);
    setEditing({ source, target, kind, weight: value });
  };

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
      <div className="h-[560px] overflow-hidden rounded-lg border bg-muted/20">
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
              '--xy-controls-button-background-color': 'var(--surface-raised)',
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
