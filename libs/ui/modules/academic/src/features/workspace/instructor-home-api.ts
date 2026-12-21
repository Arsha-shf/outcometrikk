import { ApiError, request } from '@outcometrik/api';

export interface InstructorTerm { id: string; label: string; is_current: boolean; read_only: boolean }
export interface InstructorProgramTag { id: string; code: string; title: string }
export interface InstructorGradeProgress {
  total: number; scored: number; released: number; unreleased: number; absent: number; graded_pct: number;
}
export interface InstructorCourseRow {
  id: string; offering_ids: string[]; label: string; course_code: string; course_title: string;
  section: string; programs: InstructorProgramTag[]; enrolled: number; grades: InstructorGradeProgress;
  syllabus_status: 'approved' | 'draft' | 'none'; has_draft: boolean;
  unreleased_batches: number; stale_publication: boolean;
}
export type InstructorActionKind = 'stale_publication' | 'absent' | 'syllabus_draft' | 'unreleased';
export interface InstructorAction {
  kind: InstructorActionKind; offering_id: string; offering_label: string;
  count: number | null; tab: 'publications' | 'gradebook' | 'syllabus';
}
export interface InstructorHomeData {
  terms: InstructorTerm[]; selected_term: string | null; read_only: boolean;
  offerings: InstructorCourseRow[]; actions: InstructorAction[];
}

function isHomeData(v: unknown): v is InstructorHomeData {
  return (
    typeof v === 'object' && v !== null &&
    Array.isArray((v as InstructorHomeData).terms) &&
    Array.isArray((v as InstructorHomeData).offerings) &&
    Array.isArray((v as InstructorHomeData).actions)
  );
}

export async function getInstructorHome(termId?: string, signal?: AbortSignal) {
  const qs = termId ? `?${new URLSearchParams({ term: termId })}` : '';
  const data: unknown = await request(`/api/v1/instructor-offerings/${qs}`, { signal, cache: 'no-store' });
  if (!isHomeData(data)) throw new ApiError('unexpected', 200);
  return data;
}

export const instructorHomeQueryKey = (termId?: string) =>
  ['instructor-home', termId ?? null] as const;
