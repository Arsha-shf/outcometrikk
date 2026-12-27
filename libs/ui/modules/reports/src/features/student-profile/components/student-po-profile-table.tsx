'use client';

import { memo } from 'react';
import {
  Badge,
  Button,
  RecordStateBadge,
  RecordDataTable,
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
    <RecordDataTable
      rows={items}
      itemLabel="outcomes"
      getRowId={(item) => item.code}
      getSearchText={(item) =>
        [item.code, item.label, item.statusLabel].join(' ')
      }
      filters={[
        { key: 'status', label: 'Status', value: (item) => item.statusLabel },
      ]}
      columns={[
        {
          key: 'code',
          header: 'Outcome',
          value: (item) => item.code,
          rowHeader: true,
          cell: (item) => (
            <>
              <div className="font-mono font-semibold">{item.code}</div>
              {item.label && (
                <div className="text-xs font-normal text-muted-foreground">
                  {item.label}
                </div>
              )}
            </>
          ),
        },
        {
          key: 'value',
          header: 'Score (0–100)',
          value: (item) => item.value,
          numeric: true,
          cell: (item) =>
            item.value !== null ? (
              item.displayValue
            ) : item.status === 'ALL_EXEMPT' ? (
              <RecordStateBadge
                state="exempt"
                label={`— ${item.statusLabel}`}
              />
            ) : (
              <NotAssessedText label={`— ${item.statusLabel}`} />
            ),
        },
        {
          key: 'coverage',
          header: 'Coverage',
          value: (item) => item.coveragePercent,
          numeric: true,
          cell: (item) => item.coverageDisplay,
        },
        {
          key: 'status',
          header: 'Status',
          value: (item) => item.statusLabel,
          cell: (item) => (
            <Badge variant={statusBadgeVariant(item.status)}>
              {item.statusLabel}
            </Badge>
          ),
        },
        {
          key: 'evidence',
          header: 'Evidence',
          cell: (item) => (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-haspopup="dialog"
              aria-label={`Inspect evidence for ${item.code}`}
              onClick={(event) => onInspect(item.code, event.currentTarget)}
            >
              Inspect evidence
            </Button>
          ),
        },
      ]}
      caption={`Published PO1–PO11 attainment (0–100 scale) for series v${seriesVersion}, PO set v${poSetVersion}. Measured outcomes: ${measuredCount} of ${items.length}.`}
    />
  );
});
