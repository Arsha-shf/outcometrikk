import { describe, expect, it } from 'vitest';
import type { FlowNode } from './types';
import { createMappingFlowStore } from './mapping-flow-store';

function node(id: string): FlowNode {
  return {
    id,
    type: 'mapping',
    position: { x: 0, y: 0 },
    data: {
      id,
      code: id,
      title: id,
      kind: 'assessment',
      onDropOnNode: () => undefined,
    },
  };
}

describe('mapping flow store', () => {
  it('keeps each mounted canvas state isolated', () => {
    const first = createMappingFlowStore([node('assessment-a')], []);
    const second = createMappingFlowStore([node('assessment-b')], []);

    first.setState({
      nodes: [{ ...node('assessment-a'), position: { x: 120, y: 40 } }],
    });

    expect(first.getState().nodes[0]?.position).toEqual({ x: 120, y: 40 });
    expect(second.getState().nodes[0]?.position).toEqual({ x: 0, y: 0 });
  });
});
