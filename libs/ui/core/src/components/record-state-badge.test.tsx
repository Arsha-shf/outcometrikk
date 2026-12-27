import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RecordStateBadge, type RecordState } from './record-state-badge';

const CASES: [RecordState, string][] = [
  ['zero', 'Recorded zero'],
  ['absent', 'Absent'],
  ['exempt', 'Exempt'],
  ['withdrawn', 'Withdrawn'],
  ['stale', 'Stale'],
  ['not-assessed', 'Not assessed'],
];

describe('RecordStateBadge', () => {
  it.each(CASES)('%s shows a word and a hidden icon', (state, word) => {
    const markup = renderToStaticMarkup(<RecordStateBadge state={state} />);
    expect(markup).toContain(word);
    expect(markup).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it('gives every state its own icon', () => {
    const icons = CASES.map(
      ([state]) =>
        renderToStaticMarkup(<RecordStateBadge state={state} />).match(
          /<svg.*<\/svg>/,
        )?.[0],
    );
    expect(new Set(icons).size).toBe(CASES.length);
  });
});
