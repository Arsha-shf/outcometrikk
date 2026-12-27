import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@outcometrik/ui';
import { nodeName, type MapEdge, type MapNode } from './graph';
import type { MapViewProps } from './view-props';

interface Row {
  a?: { node: MapNode; label: string };
  lo?: MapNode;
  b?: MapEdge;
  po?: MapNode;
}

/** The same links as the map, one row per assessment → LO → PO chain, including gaps. */
export function chainRows({
  graph,
  path,
}: Pick<MapViewProps, 'graph' | 'path'>) {
  const find = (id?: string) => graph.nodes.find((n) => n.id === id);
  const rows = graph.nodes.flatMap((start): Row[] => {
    if (start.kind === 'lo' && !graph.edges.some((e) => e.target === start.id))
      return graph.edges.filter((e) => e.source === start.id).length
        ? graph.edges
            .filter((e) => e.source === start.id)
            .map((b) => ({ a: undefined, lo: start, b, po: find(b.target) }))
        : [{ a: undefined, lo: start, b: undefined, po: undefined }];
    if (start.kind === 'po' && !graph.edges.some((e) => e.target === start.id))
      return [{ a: undefined, lo: undefined, b: undefined, po: start }];
    if (start.kind !== 'assessment') return [];
    const first = graph.edges.filter((e) => e.source === start.id);
    if (!first.length)
      return [
        {
          a: { node: start, label: '' },
          lo: undefined,
          b: undefined,
          po: undefined,
        },
      ];
    return first.flatMap((e): Row[] => {
      const a = { node: start, label: e.label };
      const next = graph.edges.filter((x) => x.source === e.target);
      if (!next.length)
        return [{ a, lo: find(e.target), b: undefined, po: undefined }];
      return next.map((b) => ({
        a,
        lo: find(e.target),
        b,
        po: find(b.target),
      }));
    });
  });
  if (!path.nodes.size) return rows;
  return rows.filter((r) =>
    [r.a?.node, r.lo, r.po].every((n) => !n || path.nodes.has(n.id)),
  );
}

const HEADINGS = [
  'Course',
  'Assessment',
  'Share of LO',
  'Learning outcome',
  'Weight to PO',
  'Program outcome',
];

export default function TableView(props: MapViewProps) {
  const { onSelect, selected } = props;
  return (
    <div className="h-full overflow-auto">
      <Table>
        <caption className="sr-only">
          How assessments reach program outcomes
        </caption>
        <TableHeader>
          <TableRow>
            {HEADINGS.map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {chainRows(props).map((r, index) => {
            const cell = (n?: MapNode) =>
              n ? (
                <button
                  type="button"
                  aria-pressed={selected === n.id}
                  className="rounded underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onSelect(n.id)}
                >
                  {nodeName(n)}
                </button>
              ) : (
                'Not mapped'
              );
            return (
              <TableRow key={index}>
                <TableCell>
                  {r.lo?.course || r.a?.node.course || 'None'}
                </TableCell>
                <TableCell>{cell(r.a?.node)}</TableCell>
                <TableCell className="tabular-nums">
                  {r.a?.label || '—'}
                </TableCell>
                <TableCell>{cell(r.lo)}</TableCell>
                <TableCell className="tabular-nums">
                  {r.b?.label ?? '—'}
                </TableCell>
                <TableCell>{cell(r.po)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
