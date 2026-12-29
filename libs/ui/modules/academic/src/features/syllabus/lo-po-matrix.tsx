'use client';

import { memo, type FormEvent, type KeyboardEvent } from 'react';
import {
  Badge,
  Button,
  Input,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@outcometrik/ui';
import type { Syllabus } from './api';
import type {
  LiveLODiagnostic,
  LiveMappingDiagnostics,
  LivePODiagnostic,
} from './syllabus-validation';
import {
  MATRIX_CELL_CLASS,
  MATRIX_CORNER_CLASS,
  MATRIX_ROW_HEADER_CLASS,
  MATRIX_SCROLL_CLASS,
  useMatrixCrosshair,
} from './matrix-crosshair';

export interface LoPoMatrixSectionProps {
  version: Syllabus;
  programOutcomes: ReadonlyArray<{ id: string; code: string; label?: string }>;
  editable: boolean;
  loPoDraft: Record<string, string>;
  dirtyLoPoCount: number;
  loDiagMap: Map<string, LiveLODiagnostic>;
  poDiagMap: Map<string, LivePODiagnostic>;
  liveDiagnostics: LiveMappingDiagnostics;
  isSaving: boolean;
  onUpdateCell: (cellKey: string, value: string) => void;
  onDiscard: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onKeyDown: (
    event: KeyboardEvent<HTMLInputElement>,
    prefix: 'alo' | 'lopo',
    rowIndex: number,
    colIndex: number,
    rowCount: number,
    colCount: number,
  ) => void;
}

/** Editable Learning-Outcome-to-Program-Outcome integer weight (1-5) matrix. */
export const LoPoMatrixSection = memo(function LoPoMatrixSection({
  version,
  programOutcomes,
  editable,
  loPoDraft,
  dirtyLoPoCount,
  loDiagMap,
  poDiagMap,
  liveDiagnostics,
  isSaving,
  onUpdateCell,
  onDiscard,
  onSubmit,
  onKeyDown,
}: LoPoMatrixSectionProps) {
  const crosshair = useMatrixCrosshair();
  if (version.learning_outcomes.length === 0 || programOutcomes.length === 0) {
    return null;
  }

  return (
    <form
      id="mapping-lo-po-section"
      onSubmit={onSubmit}
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] p-5 shadow-[var(--elevation-raised,var(--shadow-sm))]"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-sm font-medium">
          2. Learning Outcome → Program Outcome (LO→PO) integer weights (1–5)
        </h5>
        {dirtyLoPoCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              Unsaved LO→PO changes ({dirtyLoPoCount} cells)
            </Badge>
            {editable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onDiscard}
                disabled={isSaving}
              >
                Discard unsaved changes
              </Button>
            )}
          </div>
        )}
      </div>
      <Table containerClassName={MATRIX_SCROLL_CLASS} {...crosshair}>
        <TableCaption>
          Learning Outcome to Program Outcome (LO→PO) integer weight matrix (1
          to 5, or 0 for unmapped)
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className={MATRIX_CORNER_CLASS}>
              Learning Outcome
            </TableHead>
            {programOutcomes.map((po, colIndex) => {
              const diag = poDiagMap.get(po.id);
              return (
                <TableHead
                  key={po.id}
                  id={`mapping-po-${po.id}`}
                  scope="col"
                  data-col={colIndex}
                  title={po.label}
                  className={MATRIX_CELL_CLASS}
                >
                  <div className="flex flex-col gap-1">
                    <span>{po.code}</span>
                    {diag && (
                      <Badge
                        variant={
                          diag.status === 'ASSESSED'
                            ? 'outline'
                            : diag.status === 'UNREACHABLE'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {diag.status === 'ASSESSED'
                          ? `Assessed (Σ=${diag.totalLoWeight})`
                          : diag.status === 'UNREACHABLE'
                            ? 'No evidence'
                            : 'Not assessed'}
                      </Badge>
                    )}
                  </div>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {version.learning_outcomes.map((lo, rowIndex) => {
            const loDiag = loDiagMap.get(lo.id);
            return (
              <TableRow key={lo.id}>
                <th
                  scope="row"
                  data-row={rowIndex}
                  className={`p-2 text-left align-middle font-medium whitespace-nowrap ${MATRIX_ROW_HEADER_CLASS}`}
                >
                  <div className="flex flex-wrap items-center gap-1">
                    <span>{lo.code}</span>
                    {loDiag?.isOrphan && (
                      <Badge variant="secondary">No assessment</Badge>
                    )}
                  </div>
                  <span
                    title={lo.description}
                    className="block max-w-[220px] truncate text-xs font-normal text-muted-foreground"
                  >
                    {lo.description}
                  </span>
                </th>
                {programOutcomes.map((po, colIndex) => {
                  const cellKey = `${lo.id}:${po.id}`;
                  const value = loPoDraft[cellKey] ?? '';
                  const cellError =
                    liveDiagnostics.loPoValidation.errorByCell[cellKey];
                  const errorId = `lopo-err-${version.id}-${lo.id}-${po.id}`;
                  return (
                    <TableCell
                      key={po.id}
                      data-row={rowIndex}
                      data-col={colIndex}
                      className={MATRIX_CELL_CLASS}
                    >
                      {editable ? (
                        <div>
                          <Input
                            aria-label={`${lo.code} to ${po.code} integer weight (1 to 5, or 0 for unmapped)`}
                            aria-invalid={cellError ? 'true' : undefined}
                            aria-describedby={cellError ? errorId : undefined}
                            data-matrix-cell={`lopo-${rowIndex}-${colIndex}`}
                            name={`lopo_${lo.id}_${po.id}`}
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={value}
                            onChange={(event) =>
                              onUpdateCell(cellKey, event.target.value)
                            }
                            onKeyDown={(event) =>
                              onKeyDown(
                                event,
                                'lopo',
                                rowIndex,
                                colIndex,
                                version.learning_outcomes.length,
                                programOutcomes.length,
                              )
                            }
                            className="w-20"
                          />
                          {cellError && (
                            <p
                              id={errorId}
                              className="mt-1 text-xs text-destructive"
                            >
                              {cellError.message}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span>
                          {value.trim() !== '' && Number(value) >= 1
                            ? value
                            : '—'}
                        </span>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {editable && (
        <div>
          <Button
            type="submit"
            disabled={isSaving || !liveDiagnostics.loPoValidation.valid}
          >
            {isSaving ? 'Saving…' : 'Save LO→PO matrix'}
          </Button>
        </div>
      )}
    </form>
  );
});
