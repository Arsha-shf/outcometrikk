import {
  createCatalogRecord,
  updateCatalogRecord,
  type CatalogRow,
} from './api';

const today = () => new Date().toISOString().slice(0, 10);

/** A link counts only while it is approved and not past its end date. */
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
        (!link.effective_to || String(link.effective_to).slice(0, 10) >= on),
    )
    .map((link) => String(link.program));
}

/**
 * Makes the course's program links match the selection. Links cannot be
 * deleted by the API, so removing one moves it back to "proposed".
 */
export async function syncProgramLinks(
  courseId: string,
  selected: string[],
  links: CatalogRow[],
) {
  const current = linkedProgramIds(links, courseId);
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
        effective_from: today(),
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
        status: 'proposed',
      });
    }
  }
}

export function termPeriod(term: CatalogRow, on = today()) {
  if (String(term.ends_at).slice(0, 10) < on) return 'Historical';
  return String(term.starts_at).slice(0, 10) > on ? 'Upcoming' : 'Active';
}
