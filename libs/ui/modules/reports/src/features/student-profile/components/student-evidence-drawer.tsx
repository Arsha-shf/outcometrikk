'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@outcometrik/ui';
import type { StudentPOProfileItem, StudentPublication } from '../types';
import { EvidenceDrillDown } from './student-evidence-drilldown';

export function StudentEvidenceDrawer({
  item,
  publication,
  onClose,
}: {
  item: StudentPOProfileItem | null;
  publication: StudentPublication;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        variant="drawer-right"
        closeLabel="Close evidence trace"
        className="w-[44rem] max-w-full content-start overflow-y-auto"
      >
        {item && (
          <>
            <DialogHeader className="pr-8 text-left">
              <DialogTitle>{`${item.code} evidence trace`}</DialogTitle>
              <DialogDescription>
                Immutable publication chain: courses → learning outcomes →
                assessments.
              </DialogDescription>
            </DialogHeader>
            <EvidenceDrillDown item={item} publication={publication} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
