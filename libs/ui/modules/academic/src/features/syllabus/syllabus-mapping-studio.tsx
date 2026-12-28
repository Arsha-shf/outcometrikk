'use client';

import { useState } from 'react';
import { errorMessage } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
} from '@outcometrik/ui';
import type { Syllabus } from './api';
import { MappingDataTables } from './mapping-data-tables';
import { MappingFlowEditor } from './mapping-flow-editor';
import {
  ALoMatrixSection,
  LoPoMatrixSection,
  TraceabilitySummarySection,
} from './syllabus-mapping-matrices';
import { isVersionConflictError } from './syllabus-validation';
import { useSyllabusMappingStudio } from './use-syllabus-mapping-studio';

/**
 * Curriculum mapping studio orchestrating editable A->LO and LO->PO matrices,
 * live traceability diagnostics, and version-conflict recovery.
 */
export function SyllabusMappingStudio({
  version,
  canDraft,
  programId,
  activePoSetVersion,
  initialALoOverrides,
  initialLoPoOverrides,
  onSaved,
}: {
  version: Syllabus;
  canDraft: boolean;
  programId?: string;
  activePoSetVersion?: number | null;
  initialALoOverrides?: Record<string, string>;
  initialLoPoOverrides?: Record<string, string>;
  onSaved: () => void;
}) {
  const [view, setView] = useState<'matrices' | 'table' | 'graph'>('matrices');
  const studio = useSyllabusMappingStudio({
    version,
    canDraft,
    programId,
    activePoSetVersion,
    initialALoOverrides,
    initialLoPoOverrides,
    onSaved,
  });

  return (
    <Card
      className="gap-0 overflow-hidden"
      aria-label="Curriculum Mapping Matrices"
    >
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Curriculum mapping matrices</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={view === 'table'}
              onClick={() =>
                setView((current) =>
                  current === 'table' ? 'matrices' : 'table',
                )
              }
            >
              {view === 'table' ? 'Edit matrices' : 'Accessible data table'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={view === 'graph'}
              onClick={() =>
                setView((current) =>
                  current === 'graph' ? 'matrices' : 'graph',
                )
              }
            >
              {view === 'graph' ? 'Edit matrices' : 'Graph editor'}
            </Button>
            <Badge variant={studio.editable ? 'outline' : 'secondary'}>
              {studio.versionStateLabel}
            </Badge>
            <Badge
              variant={
                studio.hasConflict
                  ? 'destructive'
                  : studio.totalDirtyCount > 0
                    ? 'secondary'
                    : 'outline'
              }
            >
              {studio.syncStateLabel}
            </Badge>
            {studio.liveDiagnostics.allCellErrors.length > 0 && (
              <Badge variant="destructive">
                Invalid weights ({studio.liveDiagnostics.allCellErrors.length})
              </Badge>
            )}
            {studio.liveDiagnostics.incompatibleVersion && (
              <Badge variant="destructive">PO set out of date</Badge>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Assessment → learning outcome → program outcome traceability
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5 pt-5">
        <p className="text-xs text-muted-foreground">
          Weights: A→LO ≥ 0 · LO→PO 1–5 (0 = unmapped) · Arrows to navigate
          cells.
        </p>

        {version.status === 'approved' && (
          <Alert>
            <AlertDescription>
              <p>
                <strong>Locked:</strong> Approved syllabus versions are
                immutable to preserve historical evidence. Use{' '}
                <strong>Create revision</strong> above to start a new editable
                draft version.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {!canDraft && version.status === 'draft' && (
          <Alert>
            <AlertDescription>
              <p>
                <strong>Read-only:</strong> You do not have drafting permission
                to edit mapping matrices for this offering.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {studio.liveDiagnostics.incompatibleVersion &&
          studio.liveDiagnostics.incompatibleVersionMessage && (
            <div
              role="alert"
              className="rounded border border-destructive p-3 text-sm"
            >
              <p className="font-medium">PO set out of date</p>
              <p>{studio.liveDiagnostics.incompatibleVersionMessage}</p>
            </div>
          )}

        {studio.hasConflict && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded border border-destructive p-3 text-sm"
          >
            <p className="font-medium">Someone else saved a newer version</p>
            <p>
              Another user saved a newer mapping revision on the server. Your
              unsaved draft edits have been preserved below. Refresh server
              mappings to load the latest revision before re-applying your
              changes.
            </p>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={studio.handleRefreshAfterConflict}
              >
                Refresh server mappings
              </Button>
            </div>
          </div>
        )}

        {studio.liveDiagnostics.allCellErrors.length > 0 && (
          <div
            role="alert"
            className="flex flex-col gap-1 rounded border border-destructive p-3 text-sm"
          >
            <p className="font-medium">
              Mapping validation errors (
              {studio.liveDiagnostics.allCellErrors.length})
            </p>
            <ul className="list-disc pl-5">
              {studio.liveDiagnostics.allCellErrors.map((err) => (
                <li key={`${err.matrix}-${err.cellKey}`}>{err.message}</li>
              ))}
            </ul>
          </div>
        )}

        {studio.validationQuery.isPending && (
          <p role="status">Validating mapping matrices…</p>
        )}
        {studio.validationQuery.isError && (
          <ErrorState
            title="Unable to validate the matrices"
            message={errorMessage(studio.validationQuery.error)}
            onRetry={() => void studio.validationQuery.refetch()}
          />
        )}
        {studio.aLoMutation.isError &&
          !isVersionConflictError(studio.aLoMutation.error) && (
            <p role="alert">{errorMessage(studio.aLoMutation.error)}</p>
          )}
        {studio.loPoMutation.isError &&
          !isVersionConflictError(studio.loPoMutation.error) && (
            <p role="alert">{errorMessage(studio.loPoMutation.error)}</p>
          )}

        {view === 'table' ? (
          <MappingDataTables
            version={version}
            programOutcomes={studio.programOutcomes}
            aLoDraft={studio.aLoDraft}
            loPoDraft={studio.loPoDraft}
          />
        ) : view === 'graph' ? (
          <MappingFlowEditor
            version={version}
            programOutcomes={studio.programOutcomes}
            aLoDraft={studio.aLoDraft}
            loPoDraft={studio.loPoDraft}
            editable={studio.editable}
            dirtyALoCount={studio.dirtyALoCount}
            dirtyLoPoCount={studio.dirtyLoPoCount}
            isSaving={
              studio.aLoMutation.isPending || studio.loPoMutation.isPending
            }
            onUpdateALo={studio.updateALoCell}
            onUpdateLoPo={studio.updateLoPoCell}
            onSaveALo={studio.saveALo}
            onSaveLoPo={studio.saveLoPo}
          />
        ) : (
          <>
            <ALoMatrixSection
              version={version}
              editable={studio.editable}
              aLoDraft={studio.aLoDraft}
              dirtyALoCount={studio.dirtyALoCount}
              loDiagMap={studio.loDiagMap}
              liveDiagnostics={studio.liveDiagnostics}
              isSaving={studio.aLoMutation.isPending}
              onUpdateCell={studio.updateALoCell}
              onDiscard={studio.discardALoDraft}
              onSubmit={studio.submitALo}
              onKeyDown={studio.handleMatrixKeyDown}
            />

            <LoPoMatrixSection
              version={version}
              programOutcomes={studio.programOutcomes}
              editable={studio.editable}
              loPoDraft={studio.loPoDraft}
              dirtyLoPoCount={studio.dirtyLoPoCount}
              loDiagMap={studio.loDiagMap}
              poDiagMap={studio.poDiagMap}
              liveDiagnostics={studio.liveDiagnostics}
              isSaving={studio.loPoMutation.isPending}
              onUpdateCell={studio.updateLoPoCell}
              onDiscard={studio.discardLoPoDraft}
              onSubmit={studio.submitLoPo}
              onKeyDown={studio.handleMatrixKeyDown}
            />
          </>
        )}

        <TraceabilitySummarySection
          liveDiagnostics={studio.liveDiagnostics}
          report={studio.report}
        />
      </CardContent>
    </Card>
  );
}
