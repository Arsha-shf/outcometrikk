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
import { useEffect } from 'react';
import { KIND_LABEL, layoutGraph, nodeName, type MapNode } from './graph';
import type { MapViewProps } from './view-props';
import { NodeCard } from './node-card';

type FlowData = Record<string, unknown> & {
  node: MapNode;
  props: MapViewProps;
};

const COLUMN = 288;
const ROW = 190;

const PORT = {
  width: 10,
  height: 10,
  background: 'var(--surface-raised)',
  border: '2px solid var(--accent-border)',
};

function MapFlowNode({ data }: NodeProps<Node<FlowData>>) {
  const { node, props } = data;
  return (
    <>
      {node.kind !== 'assessment' && (
        <Handle type="target" position={Position.Top} className="!opacity-0" />
      )}
      <NodeCard node={node} {...props} />
      {node.kind !== 'po' && (
        <Handle type="source" position={Position.Bottom} style={PORT} />
      )}
    </>
  );
}

/** Never shrinks names below a readable size; large maps pan instead. */
const FIT = { padding: 0.08, minZoom: 0.55, maxZoom: 1.1 };

/** Refits when the canvas changes width, e.g. when the evidence panel opens. */
function Refit() {
  const { fitView } = useReactFlow();
  const width = useViewportStore((state) => state.width);
  useEffect(() => {
    void fitView(FIT);
  }, [fitView, width]);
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
      minZoom={0.2}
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
      <Refit />
      <Background
        variant={BackgroundVariant.Dots}
        gap={16}
        color="var(--border-strong)"
      />
      <Controls position="top-right" showInteractive={false} />
    </ReactFlow>
  );
}
