import { expect, it } from 'vitest';
import type { MapNode, OutcomeGraph } from './graph';
import { publishedScores, weakestInput } from './published';

const node = (id: string, kind: MapNode['kind'], title = ''): MapNode => ({
  id,
  kind,
  code: id.toUpperCase(),
  title,
  category: '',
  offeringId: '',
  course: '',
});
const nodes = [
  node('po1', 'po'),
  node('po2', 'po'),
  node('po3', 'po'),
  node('po4', 'po'),
  node('lo1', 'lo', 'Technical writing'),
  node('lo2', 'lo', 'Algorithm analysis'),
];

it('shows published means and flags only outcomes the server marks below target', () => {
  const { labels, below, weakest } = publishedScores(nodes, {
    threshold: 60,
    outcomes: [
      { code: 'PO1', mean: '73.7', below_target: false },
      { code: 'PO2', mean: '57.1', below_target: true },
      { code: 'PO3', mean: null, below_target: false },
      { code: 'PO4', mean: '9.5', below_target: true },
    ],
  });
  expect(labels.get('po2')).toBe('57.1, below 60');
  expect(labels.has('po3')).toBe(false);
  expect([...below]).toEqual(['po2', 'po4']);
  // Ordered as numbers: '9.5' sorts after '57.1' as text.
  expect(weakest.map((w) => w.node.id)).toEqual(['po4', 'po2']);
});

it('says nothing when there is no publication', () => {
  expect(publishedScores(nodes, undefined).labels.size).toBe(0);
});

it('finds the lowest direct input and ignores inputs without a score', () => {
  const edge = (source: string) => ({
    id: source,
    source,
    target: 'po2',
    label: '',
    strength: 1,
  });
  const graph: OutcomeGraph = { nodes, edges: [edge('lo1'), edge('lo2')] };
  expect(weakestInput(graph, 'po2', new Map())).toBeNull();
  expect(
    weakestInput(
      graph,
      'po2',
      new Map([
        ['lo1', 50.6],
        ['lo2', 70],
      ]),
    ),
  ).toMatchObject({ name: 'Technical writing', mean: 50.6 });
});
