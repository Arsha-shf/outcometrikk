'use client';

import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { Syllabus } from '../api';
import { MappingFlowProvider, useMappingFlowStore } from './mapping-flow-store';
import { MappingNode } from './mapping-node';
import { UnmappedRail } from './unmapped-rail';
import {
  buildConnectedNodes,
  buildMappingEdges,
  edgeKind,
  type MappingDefinition,
  type MappingKind,
  type MappingNodeKind,
} from './types';

interface EditingMapping {
  source: string;
  target: string;
  kind: MappingKind;
  weight: string;
}

const nodeTypes = { mapping: MappingNode };
const DND_TYPE = 'application/x-outcometrik-node';

function definitionsFor(
  version: Syllabus,
  programOutcomes: ReadonlyArray<{ id: string; code: string }>,
): MappingDefinition[] {
  return [
    ...version.assessments
      .filter((item) => item.is_active)
      .map((item) => ({
        id: item.id,
        kind: 'assessment' as const,
        code: item.code,
        title: item.name ?? '',
      })),
    ...version.learning_outcomes.map((item) => ({
      id: item.id,
      kind: 'lo' as const,
      code: item.code,
      title: item.title || item.description,
    })),
    ...programOutcomes.map((item) => ({
      id: item.id,
      kind: 'po' as const,
      code: item.code,
      title: '',
    })),
  ];
}

function MappingFlowCanvas({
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
  onDropHandlerReady,
}: MappingFlowEditorProps & {
  onDropHandlerReady?: (
    handler: (sourceId: string, targetId: string) => void,
  ) => void;
}) {
  const [editing, setEditing] = useState<EditingMapping | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const flowNodes = useMappingFlowStore((state) => state.nodes);
  const flowEdges = useMappingFlowStore((state) => state.edges);
  const onNodesChange = useMappingFlowStore((state) => state.onNodesChange);
  const onEdgesChange = useMappingFlowStore((state) => state.onEdgesChange);

  const definitions = useMemo(
    () => definitionsFor(version, programOutcomes),
    [programOutcomes, version],
  );
  const nodeKinds = useMemo(
    () => new Map(definitions.map((node) => [node.id, node.kind])),
    [definitions],
  );

  const openEditor = useCallback(
    (source: string, target: string, kind: MappingKind) => {
      const value =
        kind === 'assessment-lo'
          ? (aLoDraft[`${source}:${target}`] ?? '')
          : (loPoDraft[`${source}:${target}`] ?? '');
      setMessage(null);
      setEditing({ source, target, kind, weight: value });
    },
    [aLoDraft, loPoDraft],
  );

  const openDroppedConnection = useCallback(
    (itemId: string, targetId: string) => {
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
    },
    [nodeKinds, openEditor],
  );

  useEffect(() => {
    onDropHandlerReady?.(openDroppedConnection);
  }, [onDropHandlerReady, openDroppedConnection]);

  const unmappedItems = useMemo(() => {
    const incoming = new Set(flowEdges.map((edge) => edge.target));
    const outgoing = new Set(flowEdges.map((edge) => edge.source));
    return definitions.filter((item) => {
      if (item.kind === 'assessment') return !outgoing.has(item.id);
      if (item.kind === 'po') return !incoming.has(item.id);
      return !incoming.has(item.id) && !outgoing.has(item.id);
    });
  }, [definitions, flowEdges]);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const kind = edgeKind(
        nodeKinds.get(connection.source) as MappingNodeKind,
        nodeKinds.get(connection.target) as MappingNodeKind,
      );
      if (!kind) {
        setMessage(
          'Connect assessments to learning outcomes, or learning outcomes to program outcomes.',
        );
        return;
      }
      openEditor(connection.source, connection.target, kind);
    },
    [nodeKinds, openEditor],
  );

  const apply = () => {
    if (!editing) return;
    const value = editing.weight.trim();
    if (editing.kind === 'assessment-lo') {
      if (value && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
        setMessage('A→LO weights must be a nonnegative number or blank.');
        return;
      }
      onUpdateALo(`${editing.source}:${editing.target}`, value);
    } else {
      if (value && !/^[1-5]$/.test(value)) {
        setMessage('LO→PO weights must be an integer from 1 to 5 or blank.');
        return;
      }
      onUpdateLoPo(`${editing.source}:${editing.target}`, value);
    }
    setEditing(null);
    setMessage(null);
  };

  const startSidebarDrag = (
    event: React.DragEvent<HTMLButtonElement>,
    nodeId: string,
  ) => {
    event.dataTransfer.effectAllowed = 'link';
    event.dataTransfer.setData(DND_TYPE, nodeId);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="font-medium">Outcome map</h5>
          <p className="text-xs text-muted-foreground">
            Drag nodes to arrange the map. Drag an isolated item onto a node to
            connect it.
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
        <UnmappedRail
          items={unmappedItems}
          editable={editable}
          onDragStart={startSidebarDrag}
        />
        <div className="relative min-h-0 min-w-0">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            nodesDraggable={editable}
            nodesConnectable={editable}
            edgesReconnectable={editable}
            connectionMode={ConnectionMode.Strict}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={(connection) => {
              const sourceKind = nodeKinds.get(connection.source ?? '');
              const targetKind = nodeKinds.get(connection.target ?? '');
              return Boolean(
                sourceKind && targetKind && edgeKind(sourceKind, targetKind),
              );
            }}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            minZoom={0.45}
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
            onEdgeClick={(_, edge) => {
              const kind = edge.data?.kind;
              if (kind) openEditor(edge.source, edge.target, kind);
            }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={16}
              color="var(--border-strong)"
            />
            <Controls position="top-right" showInteractive={false} />
          </ReactFlow>
          {flowNodes.length === 0 && (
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
          This map is read-only. Open a draft with drafting permission to move
          nodes or create connections.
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
  const definitions = useMemo(
    () => definitionsFor(props.version, props.programOutcomes),
    [props.programOutcomes, props.version],
  );
  const edges = useMemo(
    () => buildMappingEdges(props.aLoDraft, props.loPoDraft),
    [props.aLoDraft, props.loPoDraft],
  );
  const dropHandlerRef = useRef<(sourceId: string, targetId: string) => void>(
    () => undefined,
  );
  const onDropOnNode = useCallback(
    (sourceId: string, targetId: string) =>
      dropHandlerRef.current(sourceId, targetId),
    [],
  );
  const registerDropHandler = useCallback(
    (handler: (sourceId: string, targetId: string) => void) => {
      dropHandlerRef.current = handler;
    },
    [],
  );
  const initialNodes = useMemo(
    () => buildConnectedNodes(definitions, edges, onDropOnNode),
    [definitions, edges, onDropOnNode],
  );

  return (
    <ReactFlowProvider>
      <MappingFlowProvider initialNodes={initialNodes} initialEdges={edges}>
        <MappingFlowCanvas
          {...props}
          onDropHandlerReady={registerDropHandler}
        />
      </MappingFlowProvider>
    </ReactFlowProvider>
  );
}
