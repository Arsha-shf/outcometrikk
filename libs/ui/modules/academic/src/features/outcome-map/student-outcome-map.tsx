'use client';

import dynamic from 'next/dynamic';
import { useId, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Button,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
} from '@outcometrik/ui';
import { nodeName, tracePath, type MapNode, type OutcomeGraph } from './graph';
import { KindMark } from './node-card';
import { buildStudentGraph, type StudentMapOutcome } from './student-graph';

const FlowView = dynamic(() => import('./flow-view'), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />,
});

const WIDE = '(min-width: 768px)';
function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The same chain as a nested list, which fits a phone without panning. */
function TreeList({
  graph,
  scores,
  id,
}: {
  graph: OutcomeGraph;
  scores: Map<string, string>;
  id: string;
}) {
  const feeds = graph.edges.filter((edge) => edge.target === id);
  if (feeds.length === 0) return null;
  return (
    <ul className="ml-3 space-y-2 border-l pl-3">
      {feeds.map((edge) => {
        const node = graph.nodes.find((n) => n.id === edge.source) as MapNode;
        return (
          <li key={edge.id} className="space-y-2">
            <div className="flex items-start gap-2">
              <KindMark kind={node.kind} />
              <div className="min-w-0">
                <p className="text-sm font-medium break-words">
                  {nodeName(node)}
                  {node.kind === 'lo' && (
                    <span className="font-normal text-muted-foreground">
                      {`, ${node.course}`}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {`${scores.get(node.id)}, ${edge.label}`}
                </p>
              </div>
            </div>
            <TreeList graph={graph} scores={scores} id={node.id} />
          </li>
        );
      })}
    </ul>
  );
}

export function StudentOutcomeMap({
  outcomes,
  offeringLabel = null,
}: {
  outcomes: readonly StudentMapOutcome[];
  offeringLabel?: string | null;
}) {
  const selectId = useId();
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
  const measured = outcomes.filter((o) => o.value !== null);
  const [code, setCode] = useState('');
  const [view, setView] = useState<'map' | 'list' | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const outcome = measured.find((o) => o.code === code) ?? measured[0];
  const data = useMemo(
    () => outcome && buildStudentGraph(outcome, offeringLabel),
    [outcome, offeringLabel],
  );

  if (!outcome || !data)
    return (
      <p className="text-sm">
        Your map appears once an outcome has a published score.
      </p>
    );

  const shown = view ?? (wide ? 'map' : 'list');
  const { graph, scores } = data;

  return (
    <div
      className="space-y-3"
      onKeyDown={(e) => e.key === 'Escape' && setSelected(null)}
    >
      <p className="text-sm text-muted-foreground">
        How your grades add up to one program outcome. Only your own published
        results are shown.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={selectId} className="text-sm">
          Outcome
        </label>
        <NativeSelect
          id={selectId}
          value={outcome.code}
          onChange={(e) => {
            setCode(e.target.value);
            setSelected(null);
            setHovered(null);
          }}
        >
          {measured.map((o) => (
            <NativeSelectOption key={o.code} value={o.code}>
              {`${o.code}: ${o.label || o.code} (${o.displayValue})`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <div role="group" aria-label="Map layout" className="flex gap-1">
          {(['map', 'list'] as const).map((id) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={shown === id ? 'default' : 'outline'}
              aria-pressed={shown === id}
              onClick={() => setView(id)}
            >
              {id === 'map' ? 'Map' : 'List'}
            </Button>
          ))}
        </div>
      </div>
      {shown === 'map' ? (
        <>
          <div className="h-[34rem] max-h-[75vh] overflow-hidden rounded-lg border bg-card">
            <FlowView
              key={outcome.code}
              graph={graph}
              averages={scores}
              path={tracePath(graph, hovered ?? selected)}
              selected={selected}
              onSelect={setSelected}
              onHover={setHovered}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Drag to pan, use the buttons to zoom. Select an item to trace it.
          </p>
        </>
      ) : (
        <div className="space-y-3 rounded-lg border bg-card p-3">
          <div className="flex items-start gap-2">
            <KindMark kind="po" />
            <div>
              <p className="text-sm font-semibold">
                {outcome.label || outcome.code}
              </p>
              <p className="text-xs text-muted-foreground">
                {scores.get(outcome.code)}
              </p>
            </div>
          </div>
          <TreeList graph={graph} scores={scores} id={outcome.code} />
        </div>
      )}
    </div>
  );
}
