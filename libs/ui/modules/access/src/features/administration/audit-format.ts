const provenanceFormat = (timeZone?: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });

/** Absolute provenance stamp such as `Nov 18, 2026 · 14:22` (24-hour clock). */
export function formatProvenance(iso: string, timeZone?: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const part = Object.fromEntries(
    provenanceFormat(timeZone)
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return `${part.month} ${part.day}, ${part.year} · ${part.hour}:${part.minute}`;
}

/** `grade.corrected` reads as "Grade corrected"; the raw code stays visible beside it. */
export function formatAuditAction(action: string) {
  const words = action.replace(/[._-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function auditRange(
  page: number,
  pageSize: number,
  total: number,
  noun = 'events',
) {
  if (total === 0) return `0 ${noun}`;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return `Showing ${first}–${last} of ${total} ${noun}`;
}
