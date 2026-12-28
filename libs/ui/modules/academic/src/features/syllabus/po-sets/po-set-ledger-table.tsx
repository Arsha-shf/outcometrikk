'use client';

import { memo } from 'react';
import { RecordDataTable, DataTableRowActions } from '@outcometrik/ui';
import type { ProgramOutcome } from '../api';

interface PoSetLedgerTableProps {
  version: number;
  lifecycle: 'active' | 'archived' | 'draft';
  outcomes: ProgramOutcome[];
  isDraft: boolean;
  onEditOutcome: (outcome: ProgramOutcome) => void;
}

export const PoSetLedgerTable = memo(function PoSetLedgerTable({
  version,
  lifecycle,
  outcomes,
  isDraft,
  onEditOutcome,
}: PoSetLedgerTableProps) {
  return (
    <RecordDataTable
      rows={outcomes}
      itemLabel="outcomes"
      caption={`Authoritative Program Outcomes for PO-Set v${version} (${lifecycle}).`}
      getRowId={(o) => o.id}
      getSearchText={(o) =>
        [o.code, o.label, o.description, o.source_reference].join(' ')
      }
      filters={[
        {
          key: 'source',
          label: 'Source reference',
          value: (o) => o.source_reference || 'Unspecified',
        },
      ]}
      columns={[
        {
          key: 'code',
          header: 'Code',
          rowHeader: true,
          value: (o) => o.code,
          cell: (o) => o.code,
        },
        {
          key: 'label',
          header: 'Label',
          value: (o) => o.label,
          cell: (o) => o.label,
        },
        {
          key: 'description',
          header: 'Authoritative description',
          value: (o) => o.description,
          cell: (o) => (
            <span className="block min-w-80 whitespace-normal">
              {o.description}
            </span>
          ),
        },
        {
          key: 'source',
          header: 'Source reference',
          value: (o) => o.source_reference,
          cell: (o) => (
            <span
              className="block max-w-56 truncate text-muted-foreground"
              title={o.source_reference}
            >
              {o.source_reference || '—'}
            </span>
          ),
        },
        ...(isDraft
          ? [
              {
                key: 'actions',
                header: 'Actions',
                cell: (o: ProgramOutcome) => (
                  <DataTableRowActions
                    label={`Actions for ${o.code}`}
                    actions={[
                      {
                        label: 'Edit outcome',
                        onSelect: () => onEditOutcome(o),
                      },
                    ]}
                  />
                ),
              },
            ]
          : []),
      ]}
    />
  );
});
