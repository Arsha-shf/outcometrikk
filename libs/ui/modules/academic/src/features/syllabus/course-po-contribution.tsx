'use client';

import { memo } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  NativeSelect,
  TableSkeleton,
  ErrorState,
} from '@outcometrik/ui';
import {
  deleteSyllabusPOContribution,
  getProgramOutcomes,
  getProgramOutcomeSets,
  saveSyllabusPOContribution,
  type CoursePOContribution,
  type Syllabus,
} from './api';

export const CoursePOContributionSection = memo(
  function CoursePOContributionSection({
    syllabus,
    programId,
    canApprove,
    onChanged,
    onSelectPO,
  }: {
    syllabus: Syllabus;
    programId?: string;
    canApprove: boolean;
    onChanged: () => void;
    onSelectPO?: (programOutcomeId: string) => void;
  }) {
    const poSetsQuery = useQuery({
      queryKey: ['academic', 'po-sets', programId],
      queryFn: ({ signal }) => getProgramOutcomeSets(programId ?? '', signal),
      enabled: Boolean(programId),
    });
    const boundSet = poSetsQuery.data?.find(
      (item) => item.version === syllabus.po_set_version,
    );
    const outcomesQuery = useQuery({
      queryKey: ['academic', 'po-set-outcomes', boundSet?.id],
      queryFn: ({ signal }) => getProgramOutcomes(boundSet?.id ?? '', signal),
      enabled: Boolean(boundSet?.id),
    });

    const saveMutation = useMutation({
      mutationFn: ({
        program_outcome,
        weight,
        contributionId,
      }: {
        program_outcome: string;
        weight: number;
        contributionId?: string;
      }) =>
        saveSyllabusPOContribution(
          syllabus.id,
          { program_outcome, weight },
          contributionId,
        ),
      onSuccess: () => onChanged(),
    });

    const deleteMutation = useMutation({
      mutationFn: (contributionId: string) =>
        deleteSyllabusPOContribution(syllabus.id, contributionId),
      onSuccess: () => onChanged(),
    });

    const contributions: CoursePOContribution[] =
      syllabus.po_contributions ?? [];
    const isEditable = canApprove && syllabus.status === 'draft';
    const pending = saveMutation.isPending || deleteMutation.isPending;

    return (
      <Card
        className="gap-0 overflow-hidden"
        aria-label="Course-to-PO Contribution Weights (1–5)"
      >
        <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
          <CardTitle>Course-to-PO Contribution Weights (1–5)</CardTitle>
          <CardDescription>
            Governance policy: Program Coordinator at offering syllabus version
            level. Unmapped POs produce “Not assessed” (never 0).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pt-5">
          {syllabus.status === 'approved' && (
            <p className="text-xs text-muted-foreground">
              This syllabus version is approved and its contribution weights are
              locked. Create a new syllabus revision to change weights (which
              marks prior calculations stale without mutating earlier
              publications).
            </p>
          )}
          {saveMutation.isError && (
            <p role="alert">{errorMessage(saveMutation.error)}</p>
          )}
          {deleteMutation.isError && (
            <p role="alert">{errorMessage(deleteMutation.error)}</p>
          )}
          {outcomesQuery.isPending && boundSet && (
            <TableSkeleton
              label="Loading bound program outcomes…"
              columns={2}
            />
          )}
          {outcomesQuery.isError && (
            <ErrorState
              title="Unable to load program outcomes"
              message={errorMessage(outcomesQuery.error)}
              onRetry={() => void outcomesQuery.refetch()}
            />
          )}
          {outcomesQuery.data ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {outcomesQuery.data.map((po) => {
                const existing = contributions.find(
                  (c) =>
                    c.program_outcome === po.id ||
                    c.program_outcome_code === po.code,
                );
                const mapped = Boolean(existing);
                return (
                  <li
                    key={po.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-input)] border px-3 py-2.5 text-sm transition-[background-color,border-color,opacity] duration-150 motion-reduce:transition-none ${mapped ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/55' : 'border-border/70 bg-muted/15 opacity-70 hover:opacity-100'}`}
                  >
                    <button
                      type="button"
                      className="group min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      onClick={() => onSelectPO?.(po.id)}
                      aria-label={`Jump to connect ${po.code}`}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate">
                          <span className="font-semibold">{po.code}</span>{' '}
                          <span className="text-muted-foreground">
                            {po.label}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-medium text-muted-foreground group-hover:text-foreground">
                          {mapped ? 'Edit mapping →' : 'Connect →'}
                        </span>
                      </span>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <span
                          className={`block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${mapped ? 'bg-[var(--accent-primary)]' : 'bg-transparent'}`}
                          style={{
                            width: mapped
                              ? `${(existing?.weight ?? 0) * 20}%`
                              : '0%',
                          }}
                        />
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                      {existing ? (
                        <Badge variant="outline">
                          Weight {existing.weight}/5
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Not mapped</Badge>
                      )}
                      {isEditable && (
                        <form
                          className="flex items-center gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const data = new FormData(event.currentTarget);
                            const rawWeight = Number(data.get('weight'));
                            saveMutation.mutate({
                              program_outcome: po.id,
                              weight: rawWeight,
                              contributionId: existing?.id,
                            });
                          }}
                        >
                          <label
                            className="sr-only"
                            htmlFor={`po-weight-${po.id}`}
                          >
                            {po.code} contribution weight
                          </label>
                          <NativeSelect
                            id={`po-weight-${po.id}`}
                            name="weight"
                            defaultValue={String(existing?.weight ?? 3)}
                            aria-label={`${po.code} contribution weight`}
                          >
                            {[1, 2, 3, 4, 5].map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                          </NativeSelect>
                          <Button type="submit" size="sm" disabled={pending}>
                            {existing ? 'Update weight' : 'Assign weight'}
                          </Button>
                          {existing && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={pending}
                              onClick={() => deleteMutation.mutate(existing.id)}
                            >
                              Remove
                            </Button>
                          )}
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : contributions.length > 0 ? (
            <ul className="flex flex-col gap-1 text-sm">
              {contributions.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <span className="font-medium">
                    {item.program_outcome_code}
                  </span>
                  <Badge variant="outline">Weight {item.weight}/5</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No course-to-PO contribution weights mapped.
            </p>
          )}
        </CardContent>
      </Card>
    );
  },
);
