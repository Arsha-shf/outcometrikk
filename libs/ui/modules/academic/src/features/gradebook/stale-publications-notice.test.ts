import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ data: [] as unknown[] }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: state.data }),
}));

import { StalePublicationsNotice } from './stale-publications-notice';

const publication = (id: string, stale: boolean, series: number) => ({
  id,
  offering: 'o1',
  series_version: series,
  audience: 'student',
  published_at: '2026-11-20T10:00:00Z',
  stale,
});

beforeEach(() => {
  state.data = [];
});

it('renders nothing while every publication is current', () => {
  state.data = [publication('p1', false, 1)];
  expect(
    renderToStaticMarkup(
      createElement(StalePublicationsNotice, { offeringId: 'o1' }),
    ),
  ).toBe('');
});

it('flags only stale publications and says they stay immutable', () => {
  state.data = [publication('p1', false, 1), publication('p2', true, 2)];
  const markup = renderToStaticMarkup(
    createElement(StalePublicationsNotice, { offeringId: 'o1' }),
  );
  expect(markup).toContain('STALE');
  expect(markup).toContain('Series v2');
  expect(markup).not.toContain('Series v1');
  expect(markup).toContain('immutable');
});
