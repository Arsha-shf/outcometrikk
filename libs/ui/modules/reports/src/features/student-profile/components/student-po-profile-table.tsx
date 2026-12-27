'use client';

import { memo } from 'react';
import {
  Badge,
  Button,
  DataTable,
  DataTableBody,
  DataTableCaption,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  RecordStateBadge,
} from '@outcometrik/ui';
import type { StudentPOProfileItem } from '../types';
import { statusBadgeVariant } from './student-evidence-drilldown';
import { NotAssessedText } from '../../status-tags';

export const StudentPOProfileTable = memo(function StudentPOProfileTable({
  items,
  seriesVersion,
  poSetVersion,
  measuredCount,
  onInspect,
}: {
  items: readonly StudentPOProfileItem[];
  seriesVersion: number;
  poSetVersion: number;
  measuredCount: number;
  onInspect: (code: string, trigger: HTMLElement) => void;
}) {
  return (
    <DataTable>
      <DataTableContainer>
        <DataTableContent>
          <DataTableCaption>
            {`Published PO1–PO11 attainment (0–100 scale) for series v${seriesVersion}, PO set v${poSetVersion}. Measured outcomes: ${measuredCount} of ${items.length}.`}
          </DataTableCaption>
          <DataTableHeader>
            <DataTableRow interactive={false}>
              <DataTableHead>Outcome</DataTableHead>
              <DataTableHead numeric>Score (0–100)</DataTableHead>
              <DataTableHead numeric>Coverage</DataTableHead>
              <DataTableHead>Status</DataTableHead>
              <DataTableHead>Evidence</DataTableHead>
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {items.map((item) => (
              <DataTableRow key={item.code}>
                <th
                  scope="row"
                  className="p-2 text-left align-middle font-medium"
                >
                  <div className="font-mono font-semibold">{item.code}</div>
                  {item.label && (
                    <div className="text-xs font-normal text-muted-foreground">
                      {item.label}
                    </div>
                  )}
                </th>
                <DataTableCell numeric className="font-medium">
                  {item.value !== null ? (
                    item.displayValue
                  ) : item.status === 'ALL_EXEMPT' ? (
                    <RecordStateBadge
                      state="exempt"
                      label={`— ${item.statusLabel}`}
                    />
                  ) : (
                    <NotAssessedText label={`— ${item.statusLabel}`} />
                  )}
                </DataTableCell>
                <DataTableCell numeric>{item.coverageDisplay}</DataTableCell>
                <DataTableCell>
                  <Badge variant={statusBadgeVariant(item.status)}>
                    {item.statusLabel}
                  </Badge>
                </DataTableCell>
                <DataTableCell>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-haspopup="dialog"
                    aria-label={`Inspect evidence for ${item.code}`}
                    onClick={(event) =>
                      onInspect(item.code, event.currentTarget)
                    }
                  >
                    Inspect evidence
                  </Button>
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
    </DataTable>
  );
});
