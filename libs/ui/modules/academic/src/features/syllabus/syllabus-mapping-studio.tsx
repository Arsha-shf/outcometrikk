'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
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
  Skeleton,
} from '@outcometrik/ui';
import type { Syllabus } from './api';
import { MappingDataTables } from './mapping-data-tables';

const MappingFlowEditor = dynamic(
  () => import('./mapping-flow').then((mod) => mod.MappingFlowEditor),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[36rem] w-full" />,
  },
);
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
  focusProgramOutcomeId,
}: {
  version: Syllabus;
  canDraft: boolean;
  programId?: string;
  activePoSetVersion?: number | null;
  initialALoOverrides?: Record<string, string>;
  initialLoPoOverrides?: Record<string, string>;
  onSaved: () => void;
  focusProgramOutcomeId?: string | null;
}) {
  const [view, setView] = useState<'matrices' | 'table' | 'graph'>('matrices');
  useEffect(() => {
    if (!focusProgramOutcomeId) return;
    setView('matrices');
    window.requestAnimationFrame(() => {
      document
        .getElementById(`mapping-po-${focusProgramOutcomeId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [focusProgramOutcomeId]);
  const studio = useSyllabusMappingStudio({
    version,
    canDraft,
    programId,
    activePoSetVersion,
    initialALoOverrides,
    initialLoPoOverrides,
    onSaved,
  });
  const views = [
    ['matrices', 'Matrix'] as const,
    ['table', 'Table'] as const,
    ['graph', 'Graph'] as const,
  ];

  return (
    <Card
      className="gap-0 overflow-hidden"
      aria-label="Curriculum Mapping Matrices"
    >
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Curriculum mapping matrices</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Mapping views"
            className="inline-flex rounded-lg border border-border/80 bg-muted/55 p-1"
          >
            {views.map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={view === value}
                onClick={() => setView(value)}
                className={`min-h-9 rounded-md px-3 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${view === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            A→LO percentages · LO→PO weights 1–5 · click a PO above to jump here
          </p>
        </div>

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
