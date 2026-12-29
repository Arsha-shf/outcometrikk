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
import {
  formatWeightNumber,
  type LiveLODiagnostic,
  type LiveMappingDiagnostics,
} from './syllabus-validation';
import {
  MATRIX_CELL_CLASS,
  MATRIX_CORNER_CLASS,
  MATRIX_ROW_HEADER_CLASS,
  MATRIX_SCROLL_CLASS,
  useMatrixCrosshair,
} from './matrix-crosshair';

export interface ALoMatrixSectionProps {
  version: Syllabus;
  editable: boolean;
  aLoDraft: Record<string, string>;
  dirtyALoCount: number;
  loDiagMap: Map<string, LiveLODiagnostic>;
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

/** Editable Assessment-to-Learning-Outcome relative weight matrix. */
export const ALoMatrixSection = memo(function ALoMatrixSection({
  version,
  editable,
  aLoDraft,
  dirtyALoCount,
  loDiagMap,
  liveDiagnostics,
  isSaving,
  onUpdateCell,
  onDiscard,
  onSubmit,
  onKeyDown,
}: ALoMatrixSectionProps) {
  const crosshair = useMatrixCrosshair();
  if (
    version.assessments.length === 0 ||
    version.learning_outcomes.length === 0
  ) {
    return (
      <p className="text-sm text-muted-foreground">
        Add at least one learning outcome and one assessment to configure the
        A→LO matrix.
      </p>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] p-5 shadow-[var(--elevation-raised,var(--shadow-sm))]"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-sm font-medium">
          1. Assessment → Learning Outcome (A→LO) relative weights
        </h5>
        {dirtyALoCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              Unsaved A→LO changes ({dirtyALoCount} cells)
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
          Assessment to Learning Outcome (A→LO) relative weight matrix
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className={MATRIX_CORNER_CLASS}>
              Assessment
            </TableHead>
            {version.learning_outcomes.map((lo, colIndex) => {
              const diag = loDiagMap.get(lo.id);
              return (
                <TableHead
                  key={lo.id}
                  scope="col"
                  data-col={colIndex}
                  title={lo.description}
                  className={MATRIX_CELL_CLASS}
                >
                  <div className="flex flex-col gap-1">
                    <span>{lo.code}</span>
                    {diag && (
                      <div className="flex flex-wrap gap-1">
                        <Badge
                          variant={
                            diag.status === 'MAPPED' ? 'outline' : 'secondary'
                          }
                        >
                          {diag.status === 'MAPPED'
                            ? `Mapped (Σ=${formatWeightNumber(diag.totalAssessmentWeight)})`
                            : 'Unmapped'}
                        </Badge>
                        {diag.isOrphan && (
                          <Badge variant="secondary">No assessment</Badge>
                        )}
                      </div>
                    )}
                  </div>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {version.assessments.map((assessment, rowIndex) => (
            <TableRow key={assessment.id}>
              <th
                scope="row"
                data-row={rowIndex}
                className={`p-2 text-left align-middle font-medium whitespace-nowrap ${MATRIX_ROW_HEADER_CLASS}`}
              >
                {assessment.code}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  ({assessment.max_points} pts
                  {assessment.is_active ? '' : ', inactive'})
                </span>
              </th>
              {version.learning_outcomes.map((lo, colIndex) => {
                const cellKey = `${assessment.id}:${lo.id}`;
                const value = aLoDraft[cellKey] ?? '';
                const cellError =
                  liveDiagnostics.aLoValidation.errorByCell[cellKey];
                const errorId = `alo-err-${version.id}-${assessment.id}-${lo.id}`;
                return (
                  <TableCell
                    key={lo.id}
                    data-row={rowIndex}
                    data-col={colIndex}
                    className={MATRIX_CELL_CLASS}
                  >
                    {editable ? (
                      <div>
                        <Input
                          aria-label={`Assessment ${assessment.code} to ${lo.code} relative weight`}
                          aria-invalid={cellError ? 'true' : undefined}
                          aria-describedby={cellError ? errorId : undefined}
                          data-matrix-cell={`alo-${rowIndex}-${colIndex}`}
                          name={`alo_${assessment.id}_${lo.id}`}
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
                          value={value}
                          onChange={(event) =>
                            onUpdateCell(cellKey, event.target.value)
                          }
                          onKeyDown={(event) =>
                            onKeyDown(
                              event,
                              'alo',
                              rowIndex,
                              colIndex,
                              version.assessments.length,
                              version.learning_outcomes.length,
                            )
                          }
                          className="w-24"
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
                        {value.trim() !== '' && Number(value) > 0 ? value : '—'}
                      </span>
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {editable && (
        <div>
          <Button
            type="submit"
            disabled={isSaving || !liveDiagnostics.aLoValidation.valid}
          >
            {isSaving ? 'Saving…' : 'Save A→LO matrix'}
          </Button>
        </div>
      )}
    </form>
  );
});
