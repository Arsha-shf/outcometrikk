import { describe, expect, it } from 'vitest';
import {
  formatAcademicTerm,
  formatSnapshotLabel,
  freshnessLabel,
  shortHash,
} from './format';

describe('student profile formatting', () => {
  it('shows the academic year for Fall terms only', () => {
    expect(formatAcademicTerm('2026 Fall')).toBe('2026–2027 Fall');
    expect(formatAcademicTerm('2027 Spring')).toBe('2027 Spring');
    expect(formatAcademicTerm(null)).toBeNull();
  });

  it('builds the snapshot selector label', () => {
    expect(
      formatSnapshotLabel({
        scope_kind: 'program',
        offering_label: null,
        program_code: 'CSE-BS',
        term_label: '2026 Fall',
        series_version: 1,
        stale: false,
      }),
    ).toBe('2026–2027 Fall · Series v1 · CSE-BS cumulative');
  });

  it('uses the exact freshness wording', () => {
    expect(freshnessLabel({ stale: false })).toBe('Verified immutable snapshot');
    expect(freshnessLabel({ stale: true })).toBe(
      'Stale — republication pending',
    );
  });

  it('shortens long hashes and tolerates null', () => {
    expect(shortHash('a'.repeat(64))).toBe(`${'a'.repeat(12)}…`);
    expect(shortHash(null)).toBe('—');
  });
});
