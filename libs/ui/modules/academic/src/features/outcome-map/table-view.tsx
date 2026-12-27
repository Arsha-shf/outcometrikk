import { Button, RecordDataTable } from '@outcometrik/ui';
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

export default function TableView(props: MapViewProps) {
  const rows = chainRows(props);
  const course = (row: Row) => row.lo?.course || row.a?.node.course || 'None';
  const name = (node?: MapNode) => (node ? nodeName(node) : 'Not mapped');
  const cell = (node?: MapNode) =>
    node ? (
      <Button
        type="button"
        size="sm"
        variant="link"
        aria-pressed={props.selected === node.id}
        onClick={() => props.onSelect(node.id)}
      >
        {nodeName(node)}
      </Button>
    ) : (
      'Not mapped'
    );
  return (
    <div className="h-full overflow-auto">
      <RecordDataTable
        rows={rows}
        caption="How assessments reach program outcomes"
        itemLabel="links"
        getRowId={(row) =>
          JSON.stringify([row.a?.node.id, row.lo?.id, row.po?.id])
        }
        getSearchText={(row) =>
          [
            course(row),
            name(row.a?.node),
            name(row.lo),
            name(row.po),
            row.a?.label,
            row.b?.label,
          ].join(' ')
        }
        filters={[{ key: 'course', label: 'Course', value: course }]}
        columns={[
          { key: 'course', header: 'Course', value: course, cell: course },
          {
            key: 'assessment',
            header: 'Assessment',
            value: (r) => name(r.a?.node),
            cell: (r) => cell(r.a?.node),
          },
          {
            key: 'share',
            header: 'Share of LO',
            value: (r) => r.a?.label,
            cell: (r) => r.a?.label || '—',
          },
          {
            key: 'lo',
            header: 'Learning outcome',
            value: (r) => name(r.lo),
            cell: (r) => cell(r.lo),
          },
          {
            key: 'weight',
            header: 'Weight to PO',
            value: (r) => r.b?.label,
            cell: (r) => r.b?.label ?? '—',
          },
          {
            key: 'po',
            header: 'Program outcome',
            value: (r) => name(r.po),
            cell: (r) => cell(r.po),
          },
        ]}
      />
    </div>
  );
}
