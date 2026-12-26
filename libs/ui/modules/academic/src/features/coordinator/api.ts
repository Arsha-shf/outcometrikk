import { ApiError, request } from '@outcometrik/api';
import { COORDINATOR_DASHBOARD_QUERY_KEY } from '../academic-query';

export interface ProgramTag {
  id: string;
  code: string;
  title: string;
}
export interface CoordinatorTerm {
  id: string;
  label: string;
  is_current: boolean;
}
export interface AttainmentOutcome {
  code: string;
  label: string;
  mean: string | null;
  n: number;
  population_size: number;
  coverage: string;
  mapped: boolean;
  below_target: boolean;
}
export interface ReadinessOffering {
  id: string;
  course_id: string;
  label: string;
  course_title: string;
  programs: ProgramTag[];
  instructors: string[];
  enrolled: number;
  grades: {
    total: number;
    scored: number;
    released: number;
    unreleased: number;
    absent: number;
  };
  syllabus_status: 'approved' | 'draft' | 'none';
  pending_syllabus_id: string | null;
  mapped_pos: { code: string; weight: number | null }[];
  po_means: { code: string; mean: string; n: number }[];
  stale_publication: boolean;
}
export type CoordinatorActionKind =
  'syllabus_approval' | 'stale_publication' | 'absent' | 'unmapped';
export interface CoordinatorAction {
  kind: CoordinatorActionKind;
  offering_id: string | null;
  offering_label: string | null;
  count: number | null;
  syllabus_id: string | null;
  codes: string[];
}
export interface CoordinatorDashboardData {
  programs: ProgramTag[];
  selected_program: string;
  terms: CoordinatorTerm[];
  selected_term: string | null;
  threshold: number;
  active_po_set_version: number | null;
  publication: {
    id: string;
    po_set_version: number;
    published_at: string | null;
    stale: boolean;
    sample_size: number;
    population_size: number;
    coverage: string;
  } | null;
  outcomes: AttainmentOutcome[];
  offerings: ReadinessOffering[];
  unoffered_courses: { id: string; code: string; title: string }[];
  actions: CoordinatorAction[];
}

export interface CoordinatorScope {
  programId?: string;
  termId?: string;
}

export { COORDINATOR_DASHBOARD_QUERY_KEY };

export function coordinatorDashboardQueryKey({
  programId,
  termId,
}: CoordinatorScope) {
  return [
    ...COORDINATOR_DASHBOARD_QUERY_KEY,
    programId ?? null,
    termId ?? null,
  ] as const;
}

function isDashboard(value: unknown): value is CoordinatorDashboardData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as CoordinatorDashboardData;
  return (
    typeof data.selected_program === 'string' &&
    typeof data.threshold === 'number' &&
    [
      data.programs,
      data.terms,
      data.outcomes,
      data.offerings,
      data.unoffered_courses,
      data.actions,
    ].every(Array.isArray)
  );
}

export async function getCoordinatorDashboard(
  { programId, termId }: CoordinatorScope,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (programId) params.set('program', programId);
  if (termId) params.set('term', termId);
  const query = params.size ? `?${params}` : '';
  const data: unknown = await request(
    `/api/v1/coordinator-dashboard/${query}`,
    { signal, cache: 'no-store' },
  );
  if (!isDashboard(data)) throw new ApiError('unexpected', 200);
  return data;
}
