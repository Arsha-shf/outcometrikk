import type { Scope, User } from '../session/api';

interface Assignment {
  id: string;
  user_id: number;
  scope_id: string;
  role_id?: string;
  capability_id?: string;
}

export interface Person extends User {
  roles: Assignment[];
  grants: Assignment[];
}

interface Audit {
  id: string;
  action: string;
  actor: string;
  subject: string | null;
  scope_id: string;
  occurred_at: string;
}

interface DashboardCounts {
  users: number;
  roles: number;
  grants: number;
  scopes: number;
  programs: number;
  offerings: number;
}

export interface Dashboard {
  scope_id: string;
  scopes: Scope[];
  roles: { slug: string; name: string; scope_kind: Scope['kind'] }[];
  capabilities: string[];
  users: Person[];
  counts: DashboardCounts;
  total: number;
  page: number;
  page_size: number;
  audit: Audit[];
}
