import { describe, expect, it } from 'vitest';
import {
  buildMappingEdges,
  edgeKind,
  getLoPoRemapShares,
  getLoPoContributionPercentage,
  validateLoPoRemapValues,
} from './types';

describe('mapping flow graph rules', () => {
  it('only permits forward assessment-to-LO and LO-to-PO edges', () => {
    expect(edgeKind('assessment', 'lo')).toBe('assessment-lo');
    expect(edgeKind('lo', 'po')).toBe('lo-po');
    expect(edgeKind('assessment', 'po')).toBeNull();
    expect(edgeKind('assessment', 'assessment')).toBeNull();
    expect(edgeKind('lo', 'lo')).toBeNull();
    expect(edgeKind('po', 'po')).toBeNull();
  });

  it('normalizes direct LO-to-PO edges to a 100 percent total per PO', () => {
    const draft = {
      'lo-1:po-1': '2',
      'lo-2:po-1': '3',
      'lo-3:po-2': '4',
    };
    const edges = buildMappingEdges({}, draft);

    expect(edges.map((edge) => edge.label)).toEqual(['40%', '60%', '100%']);
    expect(
      edges
        .filter((edge) => edge.target === 'po-1')
        .reduce((sum, edge) => sum + (edge.data?.percentage ?? 0), 0),
    ).toBe(100);
    expect(getLoPoContributionPercentage(draft, 'lo-2:po-1')).toBe(60);
  });

  it('validates remapping weights and reports normalized shares', () => {
    const values = [
      { source: 'lo-1', weight: '3' },
      { source: 'lo-2', weight: '2' },
    ];
    expect(validateLoPoRemapValues(values)).toBeNull();
    expect(getLoPoRemapShares(values).get('lo-1')).toBe(60);
    expect(getLoPoRemapShares(values).get('lo-2')).toBe(40);
    expect(
      validateLoPoRemapValues([
        { source: 'lo-1', weight: '6' },
        { source: 'lo-2', weight: '2' },
      ]),
    ).toContain('integer from 1 to 5');
  });
});
