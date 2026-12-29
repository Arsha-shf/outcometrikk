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
  Popover,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
} from '@outcometrik/ui';
import type { Syllabus } from '../api';
import { MappingFlowProvider, useMappingFlowStore } from './mapping-flow-store';
import { MappingNode } from './mapping-node';
import { UnmappedRail } from './unmapped-rail';
import {
  buildConnectedNodes,
  buildMappingEdges,
  edgeKind,
  formatContributionPercentage,
  getLoPoRemapShares,
  getLoPoContributionPercentage,
  validateLoPoRemapValues,
  type MappingDefinition,
  type MappingKind,
  type MappingNodeKind,
  type LoPoRemapValue,
} from './types';

interface EditingMapping {
  source: string;
  target: string;
  kind: MappingKind;
  weight: string;
  percentage: number;
}

interface PopoverPoint {
  x: number;
  y: number;
}

interface Remapping {
  target: string;
  values: LoPoRemapValue[];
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
  const [remapping, setRemapping] = useState<Remapping | null>(null);
  const [remappingError, setRemappingError] = useState<string | null>(null);
  const [popoverPoint, setPopoverPoint] = useState<PopoverPoint>({
    x: 320,
    y: 180,
  });
  const [message, setMessage] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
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
  const definitionsById = useMemo(
    () => new Map(definitions.map((definition) => [definition.id, definition])),
    [definitions],
  );

  const openEditor = useCallback(
    (source: string, target: string, kind: MappingKind) => {
      const value =
        kind === 'assessment-lo'
          ? (aLoDraft[`${source}:${target}`] ?? '')
          : (loPoDraft[`${source}:${target}`] ?? '');
      const percentage =
        kind === 'assessment-lo'
          ? Number(value) || 0
          : getLoPoContributionPercentage(loPoDraft, `${source}:${target}`);
      setMessage(null);
      setEditing({ source, target, kind, weight: value, percentage });
    },
    [aLoDraft, loPoDraft],
  );

  const openConnection = useCallback(
    (source: string, target: string, kind: MappingKind) => {
      if (kind !== 'lo-po') {
        openEditor(source, target, kind);
        return;
      }
      const incoming = flowEdges.filter(
        (edge) => edge.data?.kind === 'lo-po' && edge.target === target,
      );
      if (
        incoming.length === 0 ||
        incoming.some((edge) => edge.source === source)
      ) {
        openEditor(source, target, kind);
        return;
      }
      setEditing(null);
      setMessage(null);
      setRemappingError(null);
      setRemapping({
        target,
        values: [
          ...incoming.map((edge) => ({
            source: edge.source,
            weight: edge.data?.weight ?? '',
          })),
          { source, weight: '1' },
        ],
      });
    },
    [flowEdges, openEditor],
  );

  const openDroppedConnection = useCallback(
    (itemId: string, targetId: string) => {
      const itemKind = nodeKinds.get(itemId);
      const targetKind = nodeKinds.get(targetId);
      if (!itemKind || !targetKind || itemId === targetId) return;
      const forward = edgeKind(itemKind, targetKind);
      if (forward) {
        openConnection(itemId, targetId, forward);
        return;
      }
      const reverse = edgeKind(targetKind, itemKind);
      if (reverse) {
        openConnection(targetId, itemId, reverse);
        return;
      }
      setMessage(
        'Connect assessments to learning outcomes, or learning outcomes to program outcomes.',
      );
    },
    [nodeKinds, openConnection],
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
      openConnection(connection.source, connection.target, kind);
    },
    [nodeKinds, openConnection],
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

  const applyRemapping = () => {
    if (!remapping) return;
    const error = validateLoPoRemapValues(remapping.values);
    if (error) {
      setRemappingError(error);
      return;
    }
    const currentSources = new Set(remapping.values.map((item) => item.source));
    for (const edge of flowEdges) {
      if (
        edge.data?.kind === 'lo-po' &&
        edge.target === remapping.target &&
        !currentSources.has(edge.source)
      ) {
        onUpdateLoPo(`${edge.source}:${edge.target}`, '');
      }
    }
    for (const item of remapping.values) {
      onUpdateLoPo(`${item.source}:${remapping.target}`, item.weight.trim());
    }
    setRemapping(null);
    setRemappingError(null);
  };

  const remapShares = remapping
    ? getLoPoRemapShares(remapping.values)
    : new Map<string, number>();
  const remapTarget = remapping
    ? definitionsById.get(remapping.target)
    : undefined;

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
      <div className="grid h-[600px] min-h-0 overflow-hidden rounded-xl border border-border/80 bg-muted/15 shadow-[var(--elevation-inset)] lg:grid-cols-[232px_minmax(0,1fr)]">
        <UnmappedRail
          items={unmappedItems}
          editable={editable}
          onDragStart={startSidebarDrag}
        />
        <div ref={canvasRef} className="relative min-h-0 min-w-0">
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
            fitViewOptions={{ padding: 0.12, minZoom: 0.72, maxZoom: 1.05 }}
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
            onEdgeClick={(event, edge) => {
              const kind = edge.data?.kind;
              if (!kind) return;
              const bounds = canvasRef.current?.getBoundingClientRect();
              if (bounds) {
                setPopoverPoint({
                  x: event.clientX - bounds.left,
                  y: event.clientY - bounds.top,
                });
              }
              openEditor(edge.source, edge.target, kind);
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
      <Popover
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <PopoverAnchor
          asChild
          style={{ left: popoverPoint.x, top: popoverPoint.y }}
          className="pointer-events-none absolute h-0 w-0"
        >
          <span aria-hidden="true" />
        </PopoverAnchor>
        <PopoverContent side="bottom" align="center" className="w-[320px]">
          <div className="border-b border-border/70 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">
                  {editing?.kind === 'assessment-lo'
                    ? 'Assessment → learning outcome'
                    : 'Learning outcome → program outcome'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click any edge to edit its mapping weight.
                </p>
              </div>
              <PopoverClose asChild>
                <Button type="button" size="icon-xs" variant="ghost">
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">Close mapping editor</span>
                </Button>
              </PopoverClose>
            </div>
          </div>
          <div className="flex flex-col gap-3 px-4 py-3">
            <label
              className="flex flex-col gap-2 text-sm font-medium"
              htmlFor="mapping-edge-weight"
            >
              {editing?.kind === 'assessment-lo'
                ? 'Assessment weight (%)'
                : 'Mapping weight (1–5)'}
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
                      ? {
                          ...current,
                          weight: event.target.value,
                          percentage:
                            current.kind === 'lo-po'
                              ? getLoPoContributionPercentage(
                                  {
                                    ...loPoDraft,
                                    [`${current.source}:${current.target}`]:
                                      event.target.value,
                                  },
                                  `${current.source}:${current.target}`,
                                )
                              : Number(event.target.value) || 0,
                        }
                      : current,
                  )
                }
              />
            </label>
            {editing?.kind === 'lo-po' && (
              <div className="rounded-lg border border-border/70 bg-muted/35 px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">
                    Contribution to this PO
                  </span>
                  <strong>
                    {formatContributionPercentage(editing.percentage)}%
                  </strong>
                </div>
                <p className="mt-1 text-muted-foreground">
                  Incoming LO contributions are normalized to 100%.
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="button" onClick={apply} disabled={!editable}>
                Apply
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <Dialog
        open={remapping !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemapping(null);
            setRemappingError(null);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Remap program outcome contributions</DialogTitle>
            <DialogDescription>
              {remapTarget?.code ?? 'This program outcome'} already has{' '}
              {Math.max((remapping?.values.length ?? 1) - 1, 1)} other learning
              outcome{(remapping?.values.length ?? 1) - 1 === 1 ? '' : 's'}.
              Adjust the relative weights together; their effective shares are
              normalized to 100%.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {remapping?.values.map((item) => {
              const definition = definitionsById.get(item.source);
              return (
                <div
                  key={item.source}
                  className="grid grid-cols-[minmax(0,1fr)_5rem_4.5rem] items-center gap-3 rounded-lg border border-border/70 bg-muted/25 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {definition?.code ?? item.source}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {definition?.title || 'Learning outcome'}
                    </p>
                  </div>
                  <label className="flex flex-col gap-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Weight
                    <Input
                      aria-label={`${definition?.code ?? item.source} mapping weight`}
                      inputMode="numeric"
                      min={1}
                      max={5}
                      value={item.weight}
                      onChange={(event) => {
                        setRemappingError(null);
                        setRemapping((current) =>
                          current
                            ? {
                                ...current,
                                values: current.values.map((value) =>
                                  value.source === item.source
                                    ? { ...value, weight: event.target.value }
                                    : value,
                                ),
                              }
                            : current,
                        );
                      }}
                    />
                  </label>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Share</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">
                      {formatContributionPercentage(
                        remapShares.get(item.source) ?? 0,
                      )}
                      %
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs">
            <span className="text-muted-foreground">Effective total</span>
            <strong className="font-mono tabular-nums">
              {remapping && !validateLoPoRemapValues(remapping.values)
                ? '100%'
                : 'Needs valid weights'}
            </strong>
          </div>
          {remappingError && (
            <p className="text-sm text-destructive" role="alert">
              {remappingError}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRemapping(null)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={applyRemapping} disabled={!editable}>
              Apply remapping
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
