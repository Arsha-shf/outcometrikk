import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Syllabus } from './api';
import { MappingDataTables } from './mapping-data-tables';

const version = {
  id: 's1',
  offering: 'o1',
  version: 1,
  status: 'approved',
  approved_at: null,
  po_set_version: 1,
  learning_outcomes: [
    { id: 'lo1', code: 'LO1', description: '', order: 1 },
    { id: 'lo2', code: 'LO2', description: '', order: 2 },
  ],
  assessments: [
    {
      id: 'a1',
      code: 'Midterm',
      kind: 'exam',
      order: 1,
      is_required: true,
      is_active: true,
      max_points: '100',
    },
  ],
} satisfies Syllabus;

it('renders both matrices as labelled tables with unmapped cells as dashes', () => {
  const markup = renderToStaticMarkup(
    createElement(MappingDataTables, {
      version,
      programOutcomes: [{ id: 'po1', code: 'PO1' }],
      aLoDraft: { 'a1:lo1': '60', 'a1:lo2': '' },
      loPoDraft: { 'lo1:po1': '2' },
    }),
  );
  expect(markup).toContain('Assessment to learning outcome relative weights');
  expect(markup).toContain('Learning outcome to program outcome weights');
  expect(markup).toContain('>60<');
  expect(markup).toContain('>—<');
  expect(markup).toContain('scope="row"');
});
