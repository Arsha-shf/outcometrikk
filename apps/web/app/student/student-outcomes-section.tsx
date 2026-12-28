'use client';

import { StudentOutcomeMap } from '@outcometrik/academic';
import { ExportPanel, StudentPOProfile } from '@outcometrik/reports';

export function StudentOutcomesSection() {
  return (
    <StudentPOProfile
      renderActions={(publicationId) => (
        <ExportPanel scope="student" publicationId={publicationId} />
      )}
      renderMap={(items, offeringLabel) => (
        <StudentOutcomeMap outcomes={items} offeringLabel={offeringLabel} />
      )}
    />
  );
}
