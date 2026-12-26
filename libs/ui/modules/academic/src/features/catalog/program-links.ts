import {
  createCatalogRecord,
  getCatalogRows,
  updateCatalogRecord,
  type CatalogRow,
} from './api';

const today = () => new Date().toISOString().slice(0, 10);

/** A link counts only while it is approved and within its effective dates. */
export function linkedProgramIds(
  links: CatalogRow[],
  courseId: string,
  on = today(),
) {
  return links
    .filter(
      (link) =>
        String(link.course) === courseId &&
        link.status === 'approved' &&
        (!link.effective_from ||
          String(link.effective_from).slice(0, 10) <= on) &&
        (!link.effective_to || String(link.effective_to).slice(0, 10) >= on),
    )
    .map((link) => String(link.program));
}

/**
 * Makes the course's program links match the selection. Fetches current links
 * first so retries after a partial failure do not re-POST created links.
 * Removed links are marked "inactive" (ProgramCourse.Status.INACTIVE).
 */
export async function syncProgramLinks(
  courseId: string,
  selected: string[],
  on = today(),
) {
  const links = await getCatalogRows('program-courses', { course: courseId });
  const current = linkedProgramIds(links, courseId, on);
  for (const program of selected.filter((id) => !current.includes(id))) {
    const existing = links.find(
      (link) =>
        String(link.course) === courseId && String(link.program) === program,
    );
    if (existing) {
      await updateCatalogRecord('program-courses', existing.id, {
        status: 'approved',
        effective_to: null,
      });
    } else {
      await createCatalogRecord('program-courses', {
        program,
        course: courseId,
        status: 'approved',
        effective_from: on,
      });
    }
  }
  for (const link of links) {
    if (
      String(link.course) === courseId &&
      current.includes(String(link.program)) &&
      !selected.includes(String(link.program))
    ) {
      await updateCatalogRecord('program-courses', link.id, {
        status: 'inactive',
      });
    }
  }
}

export function termPeriod(term: CatalogRow, on = today()) {
  if (!term.starts_at || !term.ends_at) return '—';
  if (String(term.ends_at).slice(0, 10) < on) return 'Historical';
  return String(term.starts_at).slice(0, 10) > on ? 'Upcoming' : 'Active';
}
