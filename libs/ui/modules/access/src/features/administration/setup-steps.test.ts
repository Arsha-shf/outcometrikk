import { describe, expect, it } from 'vitest';
import { setupSteps } from './setup-steps';

const counts = {
  users: 1,
  programs: 0,
  offerings: 0,
  grants: 0,
  roles: 0,
  scopes: 0,
};

describe('setupSteps', () => {
  it('starts a new institution with programs and people', () => {
    expect(setupSteps({ counts, scopes: [] }).map((s) => s.href)).toEqual([
      '/admin/academic/programs',
      '/admin/users',
    ]);
  });

  it('asks for nothing once the basics exist', () => {
    expect(
      setupSteps({
        counts: {
          users: 5,
          programs: 1,
          offerings: 1,
          grants: 0,
          roles: 0,
          scopes: 0,
        },
        scopes: [],
      }),
    ).toEqual([]);
  });
});
