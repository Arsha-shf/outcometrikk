import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudentPreviewCard } from './student-preview-card';

describe('StudentPreviewCard', () => {
  it('shows the student identity, eligibility, grade counts, and latest results', () => {
    const markup = renderToStaticMarkup(
      createElement(StudentPreviewCard, {
        name: 'Ada Li',
        email: 'ada.li@acibadem.edu.tr',
        studentNumber: '2024001',
        eligibility: 'enrolled',
        summary: {
          scored: 8,
          absent: 1,
          exempt: 2,
          incomplete: 0,
          withdrawn: 0,
          zero: 1,
        },
        assessmentCount: 11,
        latestResults: [
          {
            id: 'grade-1',
            assessmentTitle: 'Final project',
            result: '92 of 100',
          },
        ],
      }),
    );

    expect(markup).toContain('Ada Li');
    expect(markup).toContain('ada.li@acibadem.edu.tr');
    expect(markup).toContain('2024001');
    expect(markup).toContain('Enrolled');
    expect(markup).toContain('Scored');
    expect(markup).toContain('>8<');
    expect(markup).toContain('Absent');
    expect(markup).toContain('>1<');
    expect(markup).toContain('Final project');
    expect(markup).toContain('92 of 100');
  });
});
