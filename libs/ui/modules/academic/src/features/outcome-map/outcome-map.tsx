'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import {
  Button,
  ErrorState,
  NativeSelect,
  NativeSelectOption,
  Skeleton,
} from '@outcometrik/ui';
import { useAverages } from './use-averages';
import {
  publishedScores,
  weakestInput,
  type PublishedResults,
} from './published';
import { DetailPanel } from './detail-panel';
import { buildGraph, findGaps, nodeName, tracePath } from './graph';
import { KindMark } from './node-card';
import { useOutcomeMap, type MapCourse } from './use-outcome-map';

const loading = () => <Skeleton className="h-full w-full" />;
// Heavy libraries load only when their view is opened.
const FlowView = dynamic(() => import('./flow-view'), { ssr: false, loading });
const TableView = dynamic(() => import('./table-view'), { loading });

type View = 'map' | 'table';

export function OutcomeMap({
  offeringId,
  courses,
  programId,
  programWide = false,
  published,
  initialTrace,
}: {
  offeringId: string;
  /** This instructor's courses in the same program and term, current one included. */
  courses: MapCourse[];
  programId?: string;
  /** Coordinator view: always every course in `courses`, with no single-course toggle. */
  programWide?: boolean;
  /** Published program means, shown on the program outcome cards. */
  published?: PublishedResults;
  /** Program outcome code to trace on arrival, e.g. from a dashboard link. */
  initialTrace?: string;
}) {
  const [view, setView] = useState<View>('map');
  const [allCourses, setAllCourses] = useState(programWide);
  const [showAverages, setShowAverages] = useState(Boolean(initialTrace));
  // Undefined until the reader picks something, so a linked outcome can open first.
  const [picked, setSelected] = useState<string | null | undefined>();
  const [hovered, setHovered] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [showUnreached, setShowUnreached] = useState(false);

  const shown = allCourses
    ? courses
    : courses.filter((c) => c.offeringId === offeringId);
  const data = useOutcomeMap(shown, programId);
  const graph = buildGraph(data.sources);
  const scores = useAverages(shown, graph.nodes, showAverages);
  // A course reaching only some program outcomes is normal; a broken chain is not.
  const gaps = findGaps(graph).filter((n) => n.kind !== 'po');
  const reached = new Set(graph.edges.map((e) => e.target));
  const unreached = graph.nodes.filter(
    (n) => n.kind === 'po' && !reached.has(n.id),
  );
  const selected =
    picked === undefined
      ? (graph.nodes.find((n) => n.kind === 'po' && n.code === initialTrace)
          ?.id ?? null)
      : picked;
  const current = graph.nodes.find((n) => n.id === selected) ?? null;
  const results = publishedScores(graph.nodes, published);
  const cardScores = new Map([...scores.averages, ...results.labels]);
  const weakest = results.weakest[0];
  const path = tracePath(graph, hovered ?? current?.id ?? null);

  if (data.isPending) return <Skeleton className="h-[32rem] w-full" />;
  if (data.isError)
    return (
      <ErrorState
        title="The outcome map could not be loaded"
        message="Check your connection and try again."
        onRetry={data.refetch}
      />
    );
  if (graph.nodes.length === 0)
    return (
      <p className="text-sm">
        {programWide
          ? 'Nothing to map yet. No course in this term has a draft or approved syllabus.'
          : 'Nothing to map yet. Add a syllabus with learning outcomes and assessments, then connect them in the Mapping studio.'}
      </p>
    );

  const visible = showUnreached
    ? graph
    : {
        ...graph,
        nodes: graph.nodes.filter(
          (n) => n.id === selected || !unreached.some((u) => u.id === n.id),
        ),
      };
  const viewProps = {
    graph: visible,
    path,
    selected: current?.id ?? null,
    averages: cardScores,
    below: results.below,
    onSelect: setSelected,
    onHover: setHovered,
  };
  const drafts = data.sources
    .filter((s) => s.syllabus.status === 'draft')
    .map((s) => s.course);
  const views: [View, string][] = [
    ['map', 'Map'],
    ['table', 'Table'],
  ];

  return (
    <section
      aria-labelledby="outcome-map-title"
      className="space-y-3"
      onKeyDown={(e) => e.key === 'Escape' && setSelected(null)}
    >
      <div className="space-y-1">
        <h2 id="outcome-map-title" className="text-section-title">
          How a grade becomes a program outcome score
        </h2>
        <p className="text-sm text-muted-foreground">
          Each step is a weighted average: assessments by their share, learning
          outcomes by their 1–5 weight, courses by their course weight. Select
          any item to trace it.
        </p>
      </div>

      {weakest && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 py-3">
          <p className="text-sm">
            <span className="font-semibold text-[var(--status-danger-fg)]">
              {results.weakest.length === 1
                ? 'One outcome is below target.'
                : `${results.weakest.length} outcomes are below target.`}
            </span>{' '}
            {nodeName(weakest.node)} averages {weakest.mean} against a target of{' '}
            {published?.threshold}.
          </p>
          <Button
            type="button"
            size="sm"
            disabled={selected === weakest.node.id && showAverages}
            onClick={() => {
              setView('map');
              setShowAverages(true);
              setSelected(weakest.node.id);
            }}
          >
            Trace the cause
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="View" className="flex gap-1">
          {views.map(([id, label]) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={view === id ? 'default' : 'outline'}
              aria-pressed={view === id}
              onClick={() => setView(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <NativeSelect
          aria-label="Trace a program outcome"
          value={current?.kind === 'po' ? current.id : ''}
          onChange={(e) => setSelected(e.target.value || null)}
        >
          <NativeSelectOption value="">
            Trace a program outcome
          </NativeSelectOption>
          {graph.nodes
            .filter((n) => n.kind === 'po')
            .sort((a, b) =>
              a.code.localeCompare(b.code, undefined, { numeric: true }),
            )
            .map((n) => (
              <NativeSelectOption key={n.id} value={n.id}>
                {nodeName(n)}
              </NativeSelectOption>
            ))}
        </NativeSelect>
        {!programWide && courses.length > 1 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={allCourses}
            onClick={() => setAllCourses(!allCourses)}
          >
            {allCourses
              ? 'Show this course only'
              : `Show my ${courses.length} courses`}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={showAverages}
          onClick={() => setShowAverages(!showAverages)}
        >
          {showAverages ? 'Hide class averages' : 'Show class averages'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setSelected(null);
            setResetKey((k) => k + 1);
          }}
        >
          Reset view
        </Button>
      </div>

      {scores.failed && (
        <p role="alert" className="text-sm">
          Some class averages could not be calculated. Reload to try again. The
          links are unaffected.
        </p>
      )}
      <div
        className={
          current ? 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]' : ''
        }
      >
        <div className="min-w-0 space-y-2">
          <div className="h-[calc(100svh-24rem)] max-h-[44rem] min-h-[26rem] overflow-hidden rounded-lg border bg-card">
            {view === 'map' && (
              <FlowView
                key={`${resetKey}-${allCourses}-${showUnreached}`}
                {...viewProps}
              />
            )}
            {view === 'table' && (
              <div className="h-full overflow-auto p-3">
                <TableView {...viewProps} />
              </div>
            )}
          </div>
          {showAverages && !scores.failed && (
            <p role="status" className="text-xs text-muted-foreground">
              {scores.loading
                ? 'Calculating provisional averages…'
                : 'Class averages are provisional and not published. The target applies to published program means only.'}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <KindMark kind="assessment" /> Assessment
            </span>
            <span className="flex items-center gap-1.5">
              <KindMark kind="lo" /> Learning outcome
            </span>
            <span className="flex items-center gap-1.5">
              <KindMark kind="po" /> Program outcome
            </span>
            {view !== 'table' && <span>Thicker line, larger weight.</span>}
            {view === 'map' && <span>Drag to pan, scroll to zoom.</span>}
          </p>
        </div>
        {current && (
          <DetailPanel
            node={current}
            graph={graph}
            sources={data.sources}
            averages={cardScores}
            weakest={weakestInput(graph, current.id, scores.means)}
            isPublished={results.labels.has(current.id)}
            coordinatorProgramId={programWide ? programId : undefined}
            onSelect={setSelected}
          />
        )}
      </div>

      {/* Notes sit under the map, so nothing that appears late can push it down. */}
      {gaps.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Needs attention, not fully connected:</span>
          {gaps.map((n) => (
            <Button
              key={n.id}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSelected(n.id)}
            >
              {shown.length > 1 ? `${n.course}: ${nodeName(n)}` : nodeName(n)}
            </Button>
          ))}
        </div>
      )}

      {unreached.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {unreached.length} program{' '}
          {unreached.length === 1 ? 'outcome is' : 'outcomes are'} not assessed
          by {shown.length > 1 ? 'these courses' : 'this course'}.{' '}
          <Button
            type="button"
            size="sm"
            variant="link"
            onClick={() => setShowUnreached(!showUnreached)}
          >
            {showUnreached ? 'Hide them' : 'Show them'}
          </Button>
        </p>
      )}

      {drafts.length > 0 && (
        <p className="text-sm">
          Draft mapping, not approved yet: {drafts.join(', ')}.
        </p>
      )}
    </section>
  );
}
