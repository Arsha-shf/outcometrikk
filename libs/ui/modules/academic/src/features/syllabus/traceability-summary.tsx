'use client';

import { memo } from 'react';
import { Badge, RecordDataTable } from '@outcometrik/ui';
import type { SyllabusMappingValidation } from './api';
import {
  formatWeightNumber,
  type LiveMappingDiagnostics,
} from './syllabus-validation';

/** Textual traceability summary and server pre-approval readiness checks. */
export const TraceabilitySummarySection = memo(
  function TraceabilitySummarySection({
    liveDiagnostics,
    report,
  }: {
    liveDiagnostics: LiveMappingDiagnostics;
    report: SyllabusMappingValidation | undefined;
  }) {
    return (
      <>
        {liveDiagnostics.traceabilityRows.length > 0 && (
          <div
            className="flex flex-col gap-2 border-t pt-3"
            aria-label="Equivalent traceability summary table"
          >
            <h5 className="text-sm font-medium">
              3. Equivalent Assessment → LO → PO traceability summary
            </h5>
            <RecordDataTable
              rows={liveDiagnostics.traceabilityRows}
              itemLabel="paths"
              caption="Equivalent textual summary of active Assessment to Learning Outcome to Program Outcome traceability paths"
              getRowId={(r) => r.loId}
              getSearchText={(r) =>
                [
                  r.loCode,
                  r.loStatus,
                  ...r.assessmentShares.map((s) => s.shareLabel),
                  ...r.poLinks.map((s) => s.poShareLabel),
                ].join(' ')
              }
              filters={[
                { key: 'status', label: 'Status', value: (r) => r.loStatus },
              ]}
              columns={[
                {
                  key: 'lo',
                  header: 'Learning Outcome',
                  rowHeader: true,
                  value: (r) => r.loCode,
                  cell: (r) => r.loCode,
                },
                {
                  key: 'share',
                  header: 'A→LO Relative Shares',
                  value: (r) => r.totalAssessmentWeight,
                  cell: (r) =>
                    r.assessmentShares.map((s) => s.shareLabel).join(' + ') ||
                    'None (UNMAPPED)',
                },
                {
                  key: 'weight',
                  header: 'LO→PO Weights',
                  value: (r) => r.poLinks.length,
                  cell: (r) =>
                    r.poLinks.map((s) => s.poShareLabel).join(', ') ||
                    'None (NOT_ASSESSED)',
                },
                {
                  key: 'status',
                  header: 'Status',
                  value: (r) => r.loStatus,
                  cell: (row) => (
                    <div className="flex flex-wrap gap-1">
                      <Badge
                        variant={
                          row.loStatus === 'MAPPED' ? 'outline' : 'secondary'
                        }
                      >
                        {row.loStatus === 'MAPPED'
                          ? `MAPPED (Σ=${formatWeightNumber(row.totalAssessmentWeight)})`
                          : 'UNMAPPED'}
                      </Badge>
                      {row.isOrphan && (
                        <Badge variant="secondary">ORPHAN</Badge>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}

        <div
          className="flex flex-col gap-2 border-t pt-3 text-sm"
          aria-label="Mapping diagnostics"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Live draft diagnostics:</span>
            {liveDiagnostics.unmappedLOs.length > 0 && (
              <Badge variant="secondary">
                UNMAPPED: {liveDiagnostics.unmappedLOs.join(', ')}
              </Badge>
            )}
            {liveDiagnostics.orphanedLOs.length > 0 && (
              <Badge variant="secondary">
                ORPHAN: {liveDiagnostics.orphanedLOs.join(', ')}
              </Badge>
            )}
            {liveDiagnostics.unreachablePOs.length > 0 && (
              <Badge variant="destructive">
                UNREACHABLE: {liveDiagnostics.unreachablePOs.join(', ')}
              </Badge>
            )}
            {liveDiagnostics.unassessedPOs.length > 0 && (
              <Badge variant="secondary">
                NOT_ASSESSED: {liveDiagnostics.unassessedPOs.join(', ')}
              </Badge>
            )}
            {liveDiagnostics.unmappedLOs.length === 0 &&
              liveDiagnostics.orphanedLOs.length === 0 &&
              liveDiagnostics.unreachablePOs.length === 0 &&
              !liveDiagnostics.incompatibleVersion &&
              liveDiagnostics.allCellErrors.length === 0 && (
                <Badge variant="outline">Draft paths valid</Badge>
              )}
          </div>

          {report && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  Server pre-approval readiness:
                </span>
                <Badge
                  variant={
                    report.is_valid_for_approval ? 'outline' : 'secondary'
                  }
                >
                  {report.is_valid_for_approval
                    ? 'Ready for approval'
                    : 'Issues detected'}
                </Badge>
              </div>
              {report.errors.length > 0 && (
                <ul className="list-disc pl-5 text-sm" role="alert">
                  {report.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </>
    );
  },
);
