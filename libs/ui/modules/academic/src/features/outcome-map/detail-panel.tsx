'use client';

import Link from 'next/link';
import { Button } from '@outcometrik/ui';
import {
  KIND_LABEL,
  nodeName,
  type CourseSource,
  type MapNode,
  type OutcomeGraph,
} from './graph';
import { KindMark } from './node-card';

interface Props {
  node: MapNode;
  graph: OutcomeGraph;
  sources: CourseSource[];
  averages: Map<string, string>;
  onSelect: (id: string | null) => void;
  /** Lowest-scoring direct input, when class averages are on. */
  weakest?: { name: string; mean: number; node: MapNode } | null;
  /** The figure under the title is a published program mean, not a provisional average. */
  isPublished?: boolean;
  /** Set on the coordinator's map, whose links stay inside the coordinator workspace. */
  coordinatorProgramId?: string;
}

function Feeds({ id, ...props }: Omit<Props, 'node'> & { id: string }) {
  const { graph, averages, onSelect } = props;
  const feeds = graph.edges.filter((e) => e.target === id);
  if (feeds.length === 0) return null;
  return (
    <ul className="space-y-1 border-l pl-3">
      {feeds.map((edge) => {
        const node = graph.nodes.find((n) => n.id === edge.source);
        if (!node) return null;
        return (
          <li key={edge.id}>
            <button
              type="button"
              onClick={() => onSelect(node.id)}
              className="flex w-full items-center gap-2 rounded py-1 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <KindMark kind={node.kind} />
              <span className="min-w-0 flex-1 truncate">{nodeName(node)}</span>
              <span className="tabular-nums">{edge.label}</span>
            </button>
            {averages.get(node.id) && (
              <p className="pl-5 text-xs text-muted-foreground">
                {averages.get(node.id)}
              </p>
            )}
            <Feeds id={node.id} {...props} />
          </li>
        );
      })}
    </ul>
  );
}

export function DetailPanel(props: Props) {
  const {
    node,
    graph,
    sources,
    averages,
    onSelect,
    weakest,
    isPublished = false,
    coordinatorProgramId,
  } = props;
  const feedsInto = graph.edges.filter((e) => e.source === node.id);
  const courses = sources.filter((s) =>
    node.kind === 'po'
      ? graph.edges.some(
          (e) =>
            e.target === node.id &&
            s.syllabus.learning_outcomes.some((lo) => lo.id === e.source),
        )
      : s.offeringId === node.offeringId,
  );
  return (
    <aside
      aria-label="Evidence"
      aria-live="polite"
      className="motion-reveal min-w-0 space-y-4 rounded-lg border bg-card p-4"
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">
            {KIND_LABEL[node.kind]}
          </p>
          <h3 className="text-section-title">{nodeName(node)}</h3>
          {averages.get(node.id) && (
            <p className="text-sm tabular-nums">
              {isPublished && 'Published mean '}
              {averages.get(node.id)}
            </p>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onSelect(null)}
        >
          Clear
        </Button>
      </header>

      {node.kind !== 'assessment' && (
        <section>
          <h4 className="text-sm font-semibold">Built from</h4>
          {weakest && (
            <p className="mb-2 text-sm">
              Lowest input:{' '}
              <button
                type="button"
                className="font-semibold underline underline-offset-4"
                onClick={() => onSelect(weakest.node.id)}
              >
                {weakest.name}
              </button>
              , class average {weakest.mean.toFixed(1)}.
            </p>
          )}
          {graph.edges.some((e) => e.target === node.id) ? (
            <Feeds id={node.id} {...props} />
          ) : (
            <p className="text-sm">
              Not assessed. Nothing is mapped to this outcome yet.
            </p>
          )}
        </section>
      )}

      {node.kind !== 'po' && (
        <section>
          <h4 className="text-sm font-semibold">Feeds into</h4>
          {feedsInto.length === 0 && (
            <p className="text-sm">Not connected yet.</p>
          )}
          <ul>
            {feedsInto.map((edge) => {
              const target = graph.nodes.find((n) => n.id === edge.target);
              return (
                <li key={edge.id}>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto whitespace-normal text-left"
                    onClick={() => onSelect(edge.target)}
                  >
                    {target && nodeName(target)} ({edge.label})
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-1">
        <h4 className="text-sm font-semibold">
          {node.kind === 'po' ? 'Contributing courses' : 'Course'}
        </h4>
        {courses.length === 0 && <p className="text-sm">None yet.</p>}
        {courses.map((s) => {
          const weight = s.contributions.find(
            (c) => c.program_outcome === node.id,
          )?.weight;
          return (
            <div key={s.offeringId} className="text-sm">
              <p>
                {s.course}
                {node.kind === 'po' &&
                  (weight
                    ? `, course weight ${weight} of 5`
                    : ', no course weight set')}
              </p>
              <p className="flex flex-wrap gap-3">
                {(coordinatorProgramId
                  ? [
                      [
                        'Course status',
                        `/coordinator/courses?${new URLSearchParams({ program: coordinatorProgramId, q: s.course })}`,
                      ],
                      [
                        'Mapping weights',
                        `/coordinator/approvals?${new URLSearchParams({ program: coordinatorProgramId })}#course-po-weights`,
                      ],
                    ]
                  : [
                      [
                        'Mapping studio',
                        `/instructor/courses/${s.offeringId}?tab=mapping`,
                      ],
                      [
                        'Gradebook',
                        `/instructor/courses/${s.offeringId}?tab=gradebook`,
                      ],
                    ]
                ).map(([label, href]) => (
                  <Link key={label} className="underline" href={href}>
                    {label}
                  </Link>
                ))}
              </p>
            </div>
          );
        })}
      </section>
    </aside>
  );
}
