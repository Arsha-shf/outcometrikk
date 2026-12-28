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
  useReactFlow,
  useViewportStore,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useRef } from 'react';
import {
  KIND_LABEL,
  layoutGraph,
  nodeName,
  tracePath,
  type MapNode,
} from './graph';
import type { MapViewProps } from './view-props';
import { NodeCard } from './node-card';

type FlowData = Record<string, unknown> & {
  node: MapNode;
  props: MapViewProps;
};

const COLUMN = 288;
const ROW = 280;

const PORT = {
  width: 10,
  height: 10,
  background: 'var(--surface-raised)',
  border: '2px solid var(--accent-border)',
};

function MapFlowNode({ data }: NodeProps<Node<FlowData>>) {
  const { node, props } = data;
  const far = useViewportStore((state) => state.transform[2] < FAR_ZOOM);
  return (
    <>
      {node.kind !== 'assessment' && (
        <Handle type="target" position={Position.Top} className="!opacity-0" />
      )}
      <NodeCard node={node} far={far} {...props} />
      {node.kind !== 'po' && (
        <Handle type="source" position={Position.Bottom} style={PORT} />
      )}
    </>
  );
}

/** Below this zoom, cards switch to their large-name form. */
const FAR_ZOOM = 0.72;
/** A bare number would mean pixels. */
const FIT = {
  padding: { x: '1%', y: '6%' } as const,
  minZoom: 0.4,
  maxZoom: 1.1,
};
const MOVE_MS = 320;

/**
 * Selecting an item moves in on its evidence chain; clearing it moves back out.
 * Also refits when the canvas changes width, e.g. when the evidence panel opens.
 */
function Refit({ graph, selected }: Pick<MapViewProps, 'graph' | 'selected'>) {
  const { fitView } = useReactFlow();
  const width = useViewportStore((state) => state.width);
  const moved = useRef(false);
  useEffect(() => {
    const chain = tracePath(graph, selected).nodes;
    const still =
      !moved.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (width > 0) moved.current = true;
    void fitView({
      ...FIT,
      nodes: chain.size > 0 ? [...chain].map((id) => ({ id })) : undefined,
      duration: still ? 0 : MOVE_MS,
    });
    // The graph object is rebuilt on every render; its size changes only with its content.
  }, [fitView, width, selected, graph.nodes.length]);
  return null;
}

const nodeTypes = { outcome: MapFlowNode };

export default function FlowView(props: MapViewProps) {
  return (
    <ReactFlowProvider>
      <Flow {...props} />
    </ReactFlowProvider>
  );
}

function Flow(props: MapViewProps) {
  const { graph, path, onSelect } = props;
  const layout = layoutGraph(graph);
  const active = path.nodes.size > 0;

  const nodes: Node<FlowData>[] = graph.nodes.map((node) => {
    const at = layout.get(node.id);
    return {
      id: node.id,
      type: 'outcome',
      position: {
        x: (at?.offset ?? 0) * COLUMN,
        y: (at?.layer ?? 0) * ROW,
      },
      data: { node, props },
      ariaLabel: `${KIND_LABEL[node.kind]} ${nodeName(node)}`,
    };
  });
  const edges: Edge[] = graph.edges.map((edge) => {
    const on = path.edges.has(edge.id);
    const color = on ? 'var(--brand-gold)' : 'var(--text-muted)';
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'smoothstep',
      pathOptions: { borderRadius: 12 },
      // Weights appear on the traced path only, so the overview stays readable.
      label: on ? edge.label : undefined,
      markerEnd: { type: MarkerType.ArrowClosed, color },
      style: {
        stroke: color,
        strokeWidth: 1 + edge.strength * 1.5,
        opacity: active && !on ? 0.12 : on ? 1 : 0.45,
      },
      labelStyle: {
        fill: 'var(--text-primary)',
        fontSize: 12,
        fontWeight: 600,
      },
      labelBgStyle: {
        fill: 'var(--surface-raised)',
        stroke: 'var(--brand-gold)',
      },
      labelBgPadding: [8, 4],
      labelBgBorderRadius: 8,
      zIndex: on ? 1 : 0,
    };
  });

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={FIT}
      minZoom={0.3}
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      onPaneClick={() => onSelect(null)}
      proOptions={{ hideAttribution: false }}
      style={
        {
          '--xy-background-color': 'transparent',
          '--xy-controls-button-background-color': 'var(--surface-raised)',
          '--xy-controls-button-background-color-hover': 'var(--surface-hover)',
          '--xy-controls-button-color': 'var(--text-primary)',
          '--xy-controls-button-border-color': 'var(--border-strong)',
          '--xy-attribution-background-color': 'transparent',
        } as React.CSSProperties
      }
    >
      <Refit graph={graph} selected={props.selected} />
      <Background
        variant={BackgroundVariant.Dots}
        gap={16}
        color="var(--border-strong)"
      />
      <Controls position="top-right" showInteractive={false} />
    </ReactFlow>
  );
}
