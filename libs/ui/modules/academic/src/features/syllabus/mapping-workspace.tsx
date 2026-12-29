'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
import { Badge, Button } from '@outcometrik/ui';
import { changeSyllabus, getSyllabi, type Syllabus } from './api';
import { CoursePOContributionSection } from './course-po-contribution';
import { SyllabusMappingStudio } from './syllabus-mapping-studio';

/**
 * The offering's mapping studio on its own page: edits the open draft, or shows
 * the approved version read-only with a `Create draft revision` action.
 */
export function SyllabusMappingWorkspace({
  offering,
  programId,
  canDraft,
}: {
  offering: string;
  programId?: string;
  canDraft: boolean;
}) {
  const queryClient = useQueryClient();
  const key = useMemo(() => ['academic', 'syllabi', offering], [offering]);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getSyllabi(offering, signal),
  });
  const versions = useMemo(() => query.data ?? [], [query.data]);
  const [focusedProgramOutcomeId, setFocusedProgramOutcomeId] = useState<
    string | null
  >(null);
  const draft = versions.find((item) => item.status === 'draft');
  const approved = [...versions]
    .filter((item) => item.status === 'approved')
    .sort((a, b) => b.version - a.version)[0];
  const version: Syllabus | undefined = draft ?? approved;
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const focusProgramOutcome = (programOutcomeId: string) =>
    setFocusedProgramOutcomeId(programOutcomeId);
  const revise = useMutation({
    mutationFn: (source: Syllabus) => changeSyllabus(`${source.id}/revise/`),
    onSuccess: refresh,
  });

  return (
    <section className="flex flex-col gap-5" aria-label="Mapping studio">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-[var(--radius-card)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] px-5 py-4 shadow-[var(--elevation-raised,var(--shadow-sm))]">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Course design
          </p>
          <h2 className="text-xl font-semibold tracking-tight">
            Mapping studio
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {version && (
            <Badge variant={version.status === 'draft' ? 'warning' : 'success'}>
              v{version.version} · {version.status}
            </Badge>
          )}
          {canDraft && !draft && approved && (
            <Button
              size="sm"
              disabled={revise.isPending}
              onClick={() => revise.mutate(approved)}
            >
              {revise.isPending ? 'Creating…' : 'Create draft revision'}
            </Button>
          )}
        </div>
      </div>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading syllabus versions…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(query.error)}
        </p>
      )}
      {revise.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(revise.error)}
        </p>
      )}
      {query.isSuccess && !version && (
        <p className="text-sm text-muted-foreground">
          This offering has no syllabus yet. Create a draft under Syllabus &amp;
          assessments before mapping outcomes.
        </p>
      )}
      {version && (
        <>
          <CoursePOContributionSection
            syllabus={version}
            programId={programId}
            canApprove={false}
            onChanged={() => void refresh()}
            onSelectPO={focusProgramOutcome}
          />
          <SyllabusMappingStudio
            key={version.id}
            version={version}
            canDraft={canDraft}
            programId={programId}
            onSaved={() => void refresh()}
            focusProgramOutcomeId={focusedProgramOutcomeId}
          />
        </>
      )}
    </section>
  );
}
