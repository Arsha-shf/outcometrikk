import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EvidenceDrillDown } from './components/student-evidence-drilldown';
import type { StudentPOProfileItem, StudentPublication } from './types';

const HASH = 'f'.repeat(64);

const publication = {
  id: '11111111-1111-4111-8111-111111111111',
  po_set_version: 1,
  series_version: 1,
  input_hash: HASH,
  rounding_policy: 'ROUND_HALF_UP',
} as StudentPublication;

const item: StudentPOProfileItem = {
  code: 'PO1',
  label: 'Engineering knowledge',
  description: '',
  status: 'OK',
  statusLabel: 'Measured',
  value: 86.9,
  displayValue: '86.9',
  coveragePercent: 100,
  coverageDisplay: '100%',
  belowTarget: false,
  targetStatus: 'At/above target',
  numerator: '869',
  denominator: '10',
  formula: 'Σ (weight × source_score) / Σ (weight)',
  level: 'cumulative_po',
  learningOutcomes: [],
  missing: [],
  exemptions: [],
  sourceRevisions: [],
  courses: [
    {
      course_code: 'CSE 311',
      offering_id: 'o1',
      term: '2026 Fall',
      syllabus_id: null,
      syllabus_version: 1,
      attempt_number: 1,
      weight: '5',
      course_po_status: 'OK',
      course_po_value: '85.0',
      value: '85.0',
      lo_contributions: [
        {
          lo_code: 'LO1',
          learning_outcome_id: null,
          weight: '4',
          value: '86.04',
          lo_status: 'OK',
          numerator: '344.16',
          denominator: '4',
          missing: [],
          exemptions: [],
          assessment_contributions: [
            {
              assessment_code: 'Midterm',
              weight: '1',
              points_earned: '43',
              points_possible: '50',
              normalized_score: '86.0',
              grade_state: 'scored',
              grade_version: 1,
              batch_released_at: '2026-12-01T00:00:00Z',
            },
          ],
        },
      ],
    },
  ],
};

describe('EvidenceDrillDown', () => {
  const html = renderToStaticMarkup(
    createElement(EvidenceDrillDown, { item, publication }),
  );

  it('renders all three levels', () => {
    expect(html).toContain('Level 3 · Cumulative Courses → PO');
    expect(html).toContain('Level 2 · Learning Outcomes → PO');
    expect(html).toContain('Level 1 · Assessments → LO');
  });

  it('shows intermediate values unrounded', () => {
    expect(html).toContain('86.04');
    expect(html).toContain('344.16');
  });

  it('shows the frozen manifest hash and rounding policy', () => {
    expect(html).toContain(HASH);
    expect(html).toContain('ROUND_HALF_UP');
  });
});
