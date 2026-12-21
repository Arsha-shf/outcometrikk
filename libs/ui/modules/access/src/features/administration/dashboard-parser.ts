import { ApiError } from '@outcometrik/api';
import { isRecord, isScope, isUser } from '../session/api';
import type { Dashboard } from './types';

function isAssignment(value: unknown) {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.user_id === 'number' &&
    typeof value.scope_id === 'string' &&
    (typeof value.role_id === 'string' ||
      typeof value.capability_id === 'string')
  );
}

function isRole(value: unknown) {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    typeof value.name === 'string' &&
    ['institution', 'program', 'offering'].includes(String(value.scope_kind))
  );
}

function isPerson(value: unknown) {
  return (
    isUser(value) &&
    isRecord(value) &&
    Array.isArray(value.roles) &&
    value.roles.every(isAssignment) &&
    Array.isArray(value.grants) &&
    value.grants.every(isAssignment)
  );
}

function isCounts(value: unknown) {
  return (
    isRecord(value) &&
    ['users', 'roles', 'grants', 'scopes', 'programs', 'offerings'].every(
      (key) => typeof value[key] === 'number',
    )
  );
}

function isAuditEntry(value: unknown) {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.action === 'string' &&
    typeof value.actor === 'string' &&
    (value.subject === null || typeof value.subject === 'string') &&
    typeof value.scope_id === 'string' &&
    typeof value.occurred_at === 'string'
  );
}

export function parseDashboard(value: unknown): Dashboard {
  if (
    !isRecord(value) ||
    typeof value.scope_id !== 'string' ||
    !Array.isArray(value.scopes) ||
    !value.scopes.every(isScope) ||
    !Array.isArray(value.roles) ||
    !value.roles.every(isRole) ||
    !Array.isArray(value.capabilities) ||
    !value.capabilities.every((item) => typeof item === 'string') ||
    !Array.isArray(value.users) ||
    !value.users.every(isPerson) ||
    !isCounts(value.counts) ||
    !['total', 'page', 'page_size'].every(
      (key) => typeof value[key] === 'number',
    ) ||
    !Array.isArray(value.audit) ||
    !value.audit.every(isAuditEntry)
  ) {
    throw new ApiError('unexpected', 200);
  }

  return value as unknown as Dashboard;
}
