'use client';

import { type EdgeChangeset, type NodeChangeset } from '@xyflow/react';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import type { FlowEdge, FlowNode } from './types';

interface MappingFlowStoreState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  replaceGraph: (nodes: FlowNode[], edges: FlowEdge[]) => void;
  onNodesChange: (changes: NodeChangeset<FlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<FlowEdge>) => void;
}

export function createMappingFlowStore(
  nodes: FlowNode[],
  edges: FlowEdge[],
): StoreApi<MappingFlowStoreState> {
  return createStore<MappingFlowStoreState>((set) => ({
    nodes,
    edges,
    replaceGraph: (nextNodes, nextEdges) =>
      set((state) => {
        const sameNodeSet =
          state.nodes.length === nextNodes.length &&
          state.nodes.every((node) =>
            nextNodes.some((nextNode) => nextNode.id === node.id),
          );
        const positions = new Map(
          state.nodes.map((node) => [node.id, node.position]),
        );
        return {
          nodes: nextNodes.map((node) =>
            sameNodeSet
              ? { ...node, position: positions.get(node.id) ?? node.position }
              : node,
          ),
          edges: nextEdges,
        };
      }),
    onNodesChange: (changes) =>
      set((state) => ({ nodes: changes.applyTo(state.nodes) })),
    onEdgesChange: (changes) =>
      set((state) => ({ edges: changes.applyTo(state.edges) })),
  }));
}

const MappingFlowStoreContext =
  createContext<StoreApi<MappingFlowStoreState> | null>(null);

export function MappingFlowProvider({
  children,
  initialNodes,
  initialEdges,
}: {
  children: ReactNode;
  initialNodes: FlowNode[];
  initialEdges: FlowEdge[];
}) {
  const [store] = useState(() =>
    createMappingFlowStore(initialNodes, initialEdges),
  );

  useEffect(() => {
    store.getState().replaceGraph(initialNodes, initialEdges);
  }, [initialEdges, initialNodes, store]);

  return (
    <MappingFlowStoreContext.Provider value={store}>
      {children}
    </MappingFlowStoreContext.Provider>
  );
}

export function useMappingFlowStore<T>(
  selector: (state: MappingFlowStoreState) => T,
): T {
  const store = useContext(MappingFlowStoreContext);
  if (!store)
    throw new Error(
      'useMappingFlowStore must be used inside <MappingFlowProvider>.',
    );
  return useStore(store, selector);
}
