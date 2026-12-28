'use client';

import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  NativeSelect,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TableSkeleton,
  ErrorState,
} from '@outcometrik/ui';
import { changeSyllabus, getSyllabi, type Syllabus } from './api';
import { CoursePOContributionSection } from './course-po-contribution';
import { AssessmentForm, OutcomeForm } from './syllabus-forms';
import { SyllabusMappingStudio } from './syllabus-mapping-studio';

/**
 * Compact Coursewell-inspired syllabus workspace organizing Outcomes & Assessments
 * and Mappings & PO Weights cleanly into focused tabs with minimal text clutter.
 */
export function SyllabusWorkspace({
  offering,
  programId,
  canDraft,
  canApprove,
}: {
  offering: string;
  programId?: string;
  canDraft: boolean;
  canApprove: boolean;
}) {
  const queryClient = useQueryClient();
  const key = useMemo(() => ['academic', 'syllabi', offering], [offering]);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getSyllabi(offering, signal),
  });
  const [selected, setSelected] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: ({
      path,
      body,
      method,
    }: {
      path: string;
      body?: object;
      method?: string;
    }) => changeSyllabus(path, body, method),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const versions = useMemo(() => query.data ?? [], [query.data]);
  const version: Syllabus | undefined =
    versions.find((item) => item.id === selected) ??
    versions.find((item) => item.status === 'draft') ??
    versions.find((item) => item.status === 'approved') ??
    versions.at(-1);

  const run = useCallback(
    (path: string, body?: object, method?: string) =>
      mutation.mutate({ path, body, method }),
    [mutation],
  );

  const invalidateSyllabi = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: key });
  }, [queryClient, key]);

  return (
    <Card className="gap-0 overflow-hidden" aria-label="Syllabus">
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Syllabus</CardTitle>
            {version && (
              <Badge
                variant={
                  version.status === 'approved'
                    ? 'success'
                    : version.status === 'draft'
                      ? 'warning'
                      : 'secondary'
                }
              >
                v{version.version} · {version.status}
              </Badge>
            )}
            {version && version.po_set_version !== null && (
              <Badge variant="outline" className="tabular-mono">
                PO-Set v{version.po_set_version}
              </Badge>
            )}
          </div>

          {query.isSuccess &&
            canDraft &&
            !versions.some(
              (item) => item.status === 'draft' || item.status === 'approved',
            ) && (
              <Button
                size="sm"
                disabled={mutation.isPending}
                onClick={() => run('', { offering })}
              >
                Create draft
              </Button>
            )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 pt-5">
        {query.isPending && (
          <TableSkeleton label="Loading syllabus versions…" columns={3} />
        )}
        {query.isError && (
          <ErrorState
            title="Unable to load syllabus versions"
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        )}
        {mutation.isError && (
          <p role="alert" className="text-xs text-destructive">
            {errorMessage(mutation.error)}
          </p>
        )}
        {mutation.isPending && (
          <p role="status" className="text-xs text-muted-foreground">
            Saving changes…
          </p>
        )}
        {query.isSuccess && versions.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No syllabus versions yet.
          </p>
        )}

        {version && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>Version</span>
                <NativeSelect
                  value={version.id}
                  onChange={(event) => setSelected(event.target.value)}
                  className="h-7 w-auto min-w-36 text-xs"
                >
                  {versions.map((item) => (
                    <option key={item.id} value={item.id}>
                      Version {item.version} · {item.status}
                    </option>
                  ))}
                </NativeSelect>
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {canDraft && version.status === 'draft' && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutation.isPending}
                    onClick={() => run(`${version.id}/bind-active-po-set/`)}
                  >
                    Bind active outcome set
                  </Button>
                )}
                {canApprove && version.status === 'draft' && (
                  <Button
                    size="sm"
                    disabled={mutation.isPending}
                    onClick={() => run(`${version.id}/approve/`)}
                  >
                    Approve syllabus
                  </Button>
                )}
                {canDraft &&
                  version.status === 'approved' &&
                  !versions.some((item) => item.status === 'draft') && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={mutation.isPending}
                      onClick={() => {
                        setSelected(null);
                        run(`${version.id}/revise/`);
                      }}
                    >
                      Create revision
                    </Button>
                  )}
                {canDraft &&
                  version.status === 'draft' &&
                  version.learning_outcomes.length === 0 &&
                  version.assessments.length === 0 &&
                  (version.po_contributions?.length ?? 0) === 0 &&
                  (version.assessment_lo_mappings?.length ?? 0) === 0 &&
                  (version.lo_po_mappings?.length ?? 0) === 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={mutation.isPending}
                      onClick={() => run(`${version.id}/retire/`)}
                    >
                      Retire empty draft
                    </Button>
                  )}
              </div>
            </div>

            <Tabs defaultValue="structure" className="w-full">
              <TabsList className="h-8">
                <TabsTrigger value="structure" className="h-7 px-2.5 text-xs">
                  Outcomes &amp; Assessments (
                  {version.learning_outcomes.length +
                    version.assessments.length}
                  )
                </TabsTrigger>
                <TabsTrigger value="mapping" className="h-7 px-2.5 text-xs">
                  Mappings &amp; PO
                </TabsTrigger>
              </TabsList>

              <TabsContent value="structure" className="space-y-3 pt-2">
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    Learning outcomes
                  </h4>
                  {version.learning_outcomes.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No learning outcomes yet.
                    </p>
                  )}
                  {version.learning_outcomes.map((item) =>
                    canDraft && version.status === 'draft' ? (
                      <OutcomeForm
                        key={item.id}
                        value={item}
                        pending={mutation.isPending}
                        save={(data) =>
                          run(
                            `${version.id}/learning-outcomes/${item.id}/`,
                            data,
                            'PATCH',
                          )
                        }
                      />
                    ) : (
                      <p
                        key={item.id}
                        className="text-xs text-muted-foreground"
                      >
                        <span className="tabular-mono font-medium text-foreground">
                          {item.order}. {item.code}:
                        </span>{' '}
                        {item.description}
                      </p>
                    ),
                  )}
                  {canDraft && version.status === 'draft' && (
                    <OutcomeForm
                      key={`${version.id}-new-outcome`}
                      pending={mutation.isPending}
                      save={(data) =>
                        run(`${version.id}/learning-outcomes/`, data)
                      }
                    />
                  )}
                </section>

                <section className="space-y-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    Assessments
                  </h4>
                  {version.assessments.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No assessments yet.
                    </p>
                  )}
                  {version.assessments.map((item) =>
                    canDraft && version.status === 'draft' ? (
                      <AssessmentForm
                        key={item.id}
                        value={item}
                        pending={mutation.isPending}
                        save={(data) =>
                          run(
                            `${version.id}/assessments/${item.id}/`,
                            data,
                            'PATCH',
                          )
                        }
                      />
                    ) : (
                      <p
                        key={item.id}
                        className="text-xs text-muted-foreground"
                      >
                        <span className="tabular-mono font-medium text-foreground">
                          {item.order}. {item.code}
                        </span>{' '}
                        · {item.kind} · {item.max_points} pts ·{' '}
                        {item.is_required ? 'required' : 'optional'} ·{' '}
                        {item.is_active ? 'active' : 'inactive'}
                      </p>
                    ),
                  )}
                  {canDraft && version.status === 'draft' && (
                    <AssessmentForm
                      key={`${version.id}-new-assessment`}
                      pending={mutation.isPending}
                      save={(data) => run(`${version.id}/assessments/`, data)}
                    />
                  )}
                </section>
              </TabsContent>

              <TabsContent value="mapping" className="space-y-3 pt-2">
                <CoursePOContributionSection
                  syllabus={version}
                  programId={programId}
                  canApprove={canApprove}
                  onChanged={invalidateSyllabi}
                />
                <SyllabusMappingStudio
                  version={version}
                  canDraft={canDraft}
                  programId={programId}
                  onSaved={invalidateSyllabi}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </CardContent>
    </Card>
  );
}
