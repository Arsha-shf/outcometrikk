'use client';

import { useId } from 'react';
import { NativeSelect, NativeSelectOption } from '@outcometrik/ui';
import { formatSnapshotLabel } from '../format';
import type { StudentPublication } from '../types';

/** Only snapshots that measure the same thing can be compared. */
export function comparableSnapshots(
  active: StudentPublication,
  publications: readonly StudentPublication[],
) {
  return publications.filter(
    (pub) =>
      pub.id !== active.id &&
      pub.program === active.program &&
      pub.offering === active.offering &&
      pub.po_set_version === active.po_set_version,
  );
}

export function StudentSnapshotCompare({
  options,
  value,
  onChange,
  failed,
}: {
  options: readonly StudentPublication[];
  value: string;
  onChange: (id: string) => void;
  failed: boolean;
}) {
  const id = useId();
  if (options.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor={id}>Compare with</label>
      <NativeSelect
        id={id}
        size="sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <NativeSelectOption value="">Nothing</NativeSelectOption>
        {options.map((pub) => (
          <NativeSelectOption key={pub.id} value={pub.id}>
            {formatSnapshotLabel(pub)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {failed && (
        <span role="alert" className="text-destructive">
          That snapshot could not be loaded. Pick it again to retry.
        </span>
      )}
    </div>
  );
}
