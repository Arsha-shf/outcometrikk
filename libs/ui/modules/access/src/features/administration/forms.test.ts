import { describe, expect, it } from 'vitest';
import { resolveRoleForScope, resolveScopeForRole } from './forms';
import type { Dashboard } from './types';

const scopes: Dashboard['scopes'] = [
  {
    id: 'inst-1',
    kind: 'institution',
    label: 'Acibadem University',
    parent_id: null,
  },
  { id: 'prog-1', kind: 'program', label: 'CSE', parent_id: 'inst-1' },
  { id: 'off-1', kind: 'offering', label: 'CSE 214-01', parent_id: 'prog-1' },
  { id: 'off-2', kind: 'offering', label: 'CSE 311-01', parent_id: 'prog-1' },
];

const roles: Dashboard['roles'] = [
  { slug: 'student', name: 'Student', scope_kind: 'offering' },
  { slug: 'instructor', name: 'Instructor', scope_kind: 'offering' },
  {
    slug: 'program-coordinator',
    name: 'Program coordinator',
    scope_kind: 'program',
  },
];

describe('AccessForm scope/role resolution', () => {
  it('preserves the selected scope when choosing a compatible role', () => {
    const instructor = roles.find((r) => r.slug === 'instructor');
    expect(resolveScopeForRole(scopes, 'off-2', instructor)).toBe('off-2');
  });

  it('switches to the first compatible scope when the role requires a different scope kind', () => {
    const coordinator = roles.find((r) => r.slug === 'program-coordinator');
    expect(resolveScopeForRole(scopes, 'off-2', coordinator)).toBe('prog-1');
  });

  it('preserves the selected role when switching between scopes of the same kind', () => {
    const off1 = scopes.find((s) => s.id === 'off-1');
    const prog1 = scopes.find((s) => s.id === 'prog-1');
    expect(resolveRoleForScope(roles, 'instructor', off1)).toBe('instructor');
    expect(resolveRoleForScope(roles, 'instructor', prog1)).toBe(
      'program-coordinator',
    );
  });
});
