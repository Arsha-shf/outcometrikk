import { ArrowDown, ClipboardList, Lightbulb, Target } from 'lucide-react';
import { memo } from 'react';
import { KIND_LABEL, nodeName, type MapNode, type NodeKind } from './graph';
import type { MapViewProps } from './view-props';

const KIND_STYLE = {
  assessment: {
    Icon: ClipboardList,
    tone: 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
  },
  lo: {
    Icon: Lightbulb,
    tone: 'bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]',
  },
  po: {
    Icon: Target,
    tone: 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
  },
};

/** Icon tile that tells the kind apart, so gold stays free to mean "on the traced path". */
export const KindMark = memo(function KindMark({
  kind,
  large = false,
}: {
  kind: NodeKind;
  large?: boolean;
}) {
  const { Icon, tone } = KIND_STYLE[kind];
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-md ${large ? 'size-10' : 'size-6'} ${tone}`}
    >
      <Icon className={large ? 'size-6' : 'size-3.5'} />
    </span>
  );
});

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

function summary(node: MapNode, graph: MapViewProps['graph']) {
  if (node.kind === 'assessment') {
    const n = graph.edges.filter((e) => e.source === node.id).length;
    return n
      ? `Counts toward ${count(n, 'learning outcome')}`
      : 'Not connected yet';
  }
  const n = graph.edges.filter((e) => e.target === node.id).length;
  if (!n) return 'Not assessed yet';
  return `Built from ${count(n, node.kind === 'lo' ? 'assessment' : 'learning outcome')}`;
}

export function NodeCard({
  node,
  graph,
  path,
  selected,
  averages,
  below,
  far = false,
  onSelect,
  onHover,
}: MapViewProps & {
  node: MapNode;
  /** Zoomed out: only the name, large enough to read, in a box of the same width. */
  far?: boolean;
}) {
  const on = path.nodes.has(node.id);
  const dim = path.nodes.size > 0 && !on;
  const average = averages.get(node.id);
  const weak = below?.has(node.id) ?? false;
  const name = nodeName(node);
  const severalCourses =
    new Set(graph.nodes.map((n) => n.course).filter(Boolean)).size > 1;
  const context = severalCourses ? node.course : node.category;
  return (
    <button
      type="button"
      title={name}
      aria-pressed={selected === node.id}
      aria-label={`${KIND_LABEL[node.kind]} ${name} ${node.course}${average ? `, ${average}` : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(selected === node.id ? null : node.id);
      }}
      onPointerEnter={() => onHover(node.id)}
      onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(node.id)}
      onBlur={() => onHover(null)}
      className={`nodrag nopan block w-64 cursor-pointer rounded-xl border bg-muted p-1 text-left text-card-foreground transition-opacity duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${
        on
          ? 'border-brand-gold ring-1 ring-brand-gold'
          : weak
            ? 'border-destructive'
            : 'border-border'
      } ${dim ? 'opacity-35' : ''}`}
    >
      {far ? (
        <span className="flex min-h-28 items-center gap-3 rounded-lg border border-border bg-card p-3">
          <KindMark kind={node.kind} large />
          <span
            className={`min-w-0 text-xl leading-tight font-semibold ${weak ? 'text-destructive' : ''}`}
          >
            <span className="line-clamp-3">
              {weak && (
                <ArrowDown
                  aria-hidden
                  className="mr-1 inline size-5 align-[-2px]"
                />
              )}
              {name}
            </span>
            {average && (
              <span className="mt-1 block truncate text-lg font-normal tabular-nums">
                {average}
              </span>
            )}
          </span>
        </span>
      ) : (
        <>
          <span className="flex justify-between gap-2 px-2 pb-1.5 pt-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            <span className="shrink-0">{KIND_LABEL[node.kind]}</span>
            <span className="truncate">{context}</span>
          </span>
          <span className="block rounded-lg border border-border bg-card px-3 py-2.5 shadow-sm">
            <span className="flex items-center gap-2">
              <KindMark kind={node.kind} />
              <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-snug">
                {name}
              </span>
            </span>
            <span className="mt-1.5 block truncate text-xs text-muted-foreground">
              {summary(node, graph)}
            </span>
            {average && (
              <span
                className={`block text-xs tabular-nums ${weak ? 'font-semibold text-destructive' : ''}`}
              >
                {weak && (
                  <ArrowDown
                    aria-hidden
                    className="mr-1 inline size-3 align-[-1px]"
                  />
                )}
                {average}
              </span>
            )}
          </span>
        </>
      )}
    </button>
  );
}
