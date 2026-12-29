'use client';

import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { FlowNode } from './types';

const PORT_STYLE = {
  width: 10,
  height: 10,
  background: 'var(--surface-raised)',
  border: '2px solid var(--accent-border)',
};

export function MappingNode({ data }: NodeProps<FlowNode>) {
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
