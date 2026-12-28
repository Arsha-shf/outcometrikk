'use client';

import { memo, useMemo } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  Skeleton,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@outcometrik/ui';
import type {
  ProgramOutcome,
  Syllabus,
  SyllabusMappingValidation,
} from '../api';
import {
  MATRIX_CELL_CLASS,
  MATRIX_CORNER_CLASS,
  MATRIX_ROW_HEADER_CLASS,
  MATRIX_SCROLL_CLASS,
  useMatrixCrosshair,
} from '../matrix-crosshair';

interface SyllabusMatrixPreviewProps {
  syllabus: Syllabus;
  programOutcomes: ProgramOutcome[];
  validation: SyllabusMappingValidation | undefined;
  validationPending: boolean;
}

export const SyllabusMatrixPreview = memo(function SyllabusMatrixPreview({
  syllabus,
  programOutcomes,
  validation,
  validationPending,
}: SyllabusMatrixPreviewProps) {
  const aLoCrosshair = useMatrixCrosshair();
  const loPoCrosshair = useMatrixCrosshair();
  const { aLoByCell, aLoRowSum, loPoByCell } = useMemo(() => {
    const aLoMap = new Map<string, string>();
    const rowSumMap = new Map<string, number>();
    for (const m of syllabus.assessment_lo_mappings ?? []) {
      if (!m.is_active) continue;
      aLoMap.set(`${m.assessment}:${m.learning_outcome}`, m.weight);
      rowSumMap.set(
        m.assessment,
        (rowSumMap.get(m.assessment) ?? 0) + Number(m.weight || 0),
      );
    }

    const loPoMap = new Map<string, number>();
    for (const m of syllabus.lo_po_mappings ?? []) {
      if (!m.is_active) continue;
      loPoMap.set(`${m.learning_outcome}:${m.program_outcome}`, m.weight);
    }

    return { aLoByCell: aLoMap, aLoRowSum: rowSumMap, loPoByCell: loPoMap };
  }, [syllabus.assessment_lo_mappings, syllabus.lo_po_mappings]);

  return (
    <div className="space-y-5">
      {validationPending ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        validation && (
          <div
            className={`rounded-[var(--radius-card,10px)] border p-3.5 text-sm ${
              validation.is_valid_for_approval
                ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)]/60'
                : 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)]/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium">
                {validation.is_valid_for_approval ? (
                  <>
                    <CheckCircle2
                      className="size-4 text-[var(--status-success-fg)]"
                      aria-hidden="true"
                    />
                    Ready for approval — all mapping rules satisfied
                  </>
                ) : (
                  <>
                    <ShieldAlert
                      className="size-4 text-[var(--status-danger-fg)]"
                      aria-hidden="true"
                    />
                    Validation blockers must be resolved before locking
                  </>
                )}
              </span>
              <span className="tabular-mono text-xs text-muted-foreground">
                Mapped LOs:{' '}
                {
                  validation.lo_statuses.filter((l) => l.status === 'MAPPED')
                    .length
                }
                /{validation.lo_statuses.length} · Assessed POs:{' '}
                {
                  validation.po_statuses.filter((p) => p.status === 'ASSESSED')
                    .length
                }
                /{validation.po_statuses.length}
              </span>
            </div>
            {validation.errors.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[var(--status-danger-fg)]">
                {validation.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )
      )}

      {/* A×LO Matrix Preview */}
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">
          Assessment × Learning Outcome (A×LO) matrix preview
        </h4>
        <div className="overflow-x-auto rounded-[var(--radius-card,10px)] border border-border">
          <Table containerClassName={MATRIX_SCROLL_CLASS} {...aLoCrosshair}>
            <TableCaption className="pb-2">
              A×LO weights for syllabus v{syllabus.version}.
            </TableCaption>
            <TableHeader className="bg-[var(--surface-subtle)]">
              <TableRow>
                <TableHead scope="col" className={MATRIX_CORNER_CLASS}>
                  Assessment
                </TableHead>
                {syllabus.learning_outcomes.map((lo, colIndex) => (
                  <TableHead
                    key={lo.id}
                    scope="col"
                    data-col={colIndex}
                    title={lo.description}
                    className={`tabular-mono text-right ${MATRIX_CELL_CLASS}`}
                  >
                    {lo.code}
                  </TableHead>
                ))}
                <TableHead scope="col" className="text-right">
                  Row sum
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {syllabus.assessments.map((assessment, rowIndex) => {
                const rowSum = aLoRowSum.get(assessment.id) ?? 0;
                return (
                  <TableRow key={assessment.id}>
                    <th
                      scope="row"
                      data-row={rowIndex}
                      className={`p-2.5 text-left text-xs font-medium whitespace-nowrap ${MATRIX_ROW_HEADER_CLASS}`}
                    >
                      <span className="tabular-mono">{assessment.code}</span>{' '}
                      <span className="text-muted-foreground">
                        ({assessment.kind}, max {assessment.max_points})
                      </span>
                    </th>
                    {syllabus.learning_outcomes.map((lo, colIndex) => {
                      const weight = aLoByCell.get(`${assessment.id}:${lo.id}`);
                      return (
                        <TableCell
                          key={lo.id}
                          data-row={rowIndex}
                          data-col={colIndex}
                          className={`tabular-mono text-right text-xs ${MATRIX_CELL_CLASS}`}
                        >
                          {weight ?? '—'}
                        </TableCell>
                      );
                    })}
                    <TableCell
                      data-row={rowIndex}
                      className={`tabular-mono text-right text-xs font-semibold ${MATRIX_CELL_CLASS}`}
                    >
                      {rowSum.toFixed(2)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* LO×PO Matrix Preview */}
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">
          Learning Outcome × Program Outcome (LO×PO) matrix preview
        </h4>
        <div className="overflow-x-auto rounded-[var(--radius-card,10px)] border border-border">
          <Table containerClassName={MATRIX_SCROLL_CLASS} {...loPoCrosshair}>
            <TableCaption className="pb-2">
              LO×PO mapping weights (1–5) for syllabus v{syllabus.version}.
            </TableCaption>
            <TableHeader className="bg-[var(--surface-subtle)]">
              <TableRow>
                <TableHead scope="col" className={MATRIX_CORNER_CLASS}>
                  Learning outcome
                </TableHead>
                {programOutcomes.map((po, colIndex) => (
                  <TableHead
                    key={po.id}
                    scope="col"
                    data-col={colIndex}
                    className={`tabular-mono text-center ${MATRIX_CELL_CLASS}`}
                    title={po.label}
                  >
                    {po.code}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {syllabus.learning_outcomes.map((lo, rowIndex) => (
                <TableRow key={lo.id}>
                  <th
                    scope="row"
                    data-row={rowIndex}
                    className={`p-2.5 text-left text-xs font-medium ${MATRIX_ROW_HEADER_CLASS}`}
                  >
                    <span className="tabular-mono">{lo.code}</span>
                    <span className="block max-w-[220px] truncate font-normal text-muted-foreground">
                      {lo.description}
                    </span>
                  </th>
                  {programOutcomes.map((po, colIndex) => {
                    const weight = loPoByCell.get(`${lo.id}:${po.id}`);
                    return (
                      <TableCell
                        key={po.id}
                        data-row={rowIndex}
                        data-col={colIndex}
                        className={`tabular-mono text-center text-xs ${MATRIX_CELL_CLASS}`}
                      >
                        {weight !== undefined ? (
                          <span className="inline-flex size-6 items-center justify-center rounded-[4px] bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]">
                            {weight}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
});
