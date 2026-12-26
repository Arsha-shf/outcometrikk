'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { CheckIcon, EyeIcon, Lock } from 'lucide-react';
import { errorMessage } from '@outcometrik/access';
import { COORDINATOR_DASHBOARD_QUERY_KEY } from '../../coordinator/api';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  SwipeableList,
  Tabs,
  TabsList,
  TabsTrigger,
  type QueryLike,
  type SwipeableListItem,
} from '@outcometrik/ui';
import { AcademicQuery } from '../../academic-query';
import {
  approveSyllabus,
  getSyllabusMappingValidation,
  type ProgramOutcome,
  type Syllabus,
} from '../api';
import { SyllabusMatrixPreview } from './syllabus-matrix-preview';
import { SyllabusStatusDot } from './validation';

type QueueFilter = 'draft' | 'approved' | 'all';

interface QueueOfferingSummary {
  id: string;
  label: string;
  course: string;
  term: string;
}

interface SyllabusApprovalQueueProps {
  syllabiQuery: QueryLike<Syllabus[]>;
  syllabi: Syllabus[];
  offeringById: Map<string, QueueOfferingSummary>;
  programOutcomes: ProgramOutcome[];
  initialSyllabusId?: string;
}

/**
 * Program coordinator approval queue combining SevenUI filter Tabs,
 * a beUI SwipeableList queue rail with quick inspect/approve actions, and matrix review.
 */
export function SyllabusApprovalQueue({
  syllabiQuery,
  syllabi,
  offeringById,
  programOutcomes,
  initialSyllabusId = '',
}: SyllabusApprovalQueueProps) {
  const queryClient = useQueryClient();
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('draft');
  const [selectedSyllabusId, setSelectedSyllabusId] =
    useState(initialSyllabusId);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);

  const draftCount = useMemo(
    () => syllabi.filter((s) => s.status === 'draft').length,
    [syllabi],
  );
  const approvedCount = useMemo(
    () => syllabi.filter((s) => s.status === 'approved').length,
    [syllabi],
  );

  const filteredSyllabi = useMemo(() => {
    if (queueFilter === 'all') return syllabi;
    return syllabi.filter((s) => s.status === queueFilter);
  }, [syllabi, queueFilter]);

  const activeSyllabus =
    filteredSyllabi.find((s) => s.id === selectedSyllabusId) ??
    filteredSyllabi[0] ??
    null;

  const validationQuery = useQuery({
    queryKey: ['academic', 'syllabus-validation', activeSyllabus?.id ?? null],
    queryFn: ({ signal }) =>
      getSyllabusMappingValidation(activeSyllabus?.id ?? '', signal),
    enabled: Boolean(activeSyllabus?.id),
  });

  const approveMutation = useMutation({
    mutationFn: (syllabusId: string) => approveSyllabus(syllabusId),
    onSuccess: async () => {
      setConfirmApproveOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['academic', 'syllabi'] }),
        queryClient.invalidateQueries({
          queryKey: ['academic', 'syllabus-validation'],
        }),
        queryClient.invalidateQueries({
          queryKey: COORDINATOR_DASHBOARD_QUERY_KEY,
        }),
      ]);
    },
  });

  const queueItems = useMemo<SwipeableListItem[]>(
    () =>
      filteredSyllabi.map((syllabus) => {
        const offering = offeringById.get(syllabus.offering);
        const isSelected = activeSyllabus?.id === syllabus.id;
        return {
          id: syllabus.id,
          selected: isSelected,
          title: offering?.label ?? syllabus.offering.slice(0, 8),
          description: offering?.term ?? '',
          meta: (
            <div className="flex flex-col items-end gap-1">
              <Badge variant="outline" className="tabular-mono text-[11px]">
                v{syllabus.version}
              </Badge>
              <SyllabusStatusDot status={syllabus.status} />
            </div>
          ),
          onSelect: () => setSelectedSyllabusId(syllabus.id),
          rightActions: [
            {
              id: 'inspect',
              label: `Inspect ${offering?.label ?? syllabus.id}`,
              icon: <EyeIcon className="size-4" />,
              tone: 'primary',
              onClick: () => setSelectedSyllabusId(syllabus.id),
            },
            ...(syllabus.status === 'draft'
              ? [
                  {
                    id: 'approve',
                    label: `Approve ${offering?.label ?? syllabus.id}`,
                    icon: <CheckIcon className="size-4" />,
                    tone: 'success' as const,
                    onClick: () => {
                      setSelectedSyllabusId(syllabus.id);
                      setConfirmApproveOpen(true);
                    },
                  },
                ]
              : []),
          ],
        };
      }),
    [filteredSyllabi, offeringById, activeSyllabus?.id],
  );

  return (
    <>
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle>
                <h2 className="text-lg font-semibold tracking-tight">
                  Syllabus approval queue
                </h2>
              </CardTitle>
              <CardDescription>
                Inspect A×LO and LO×PO mapping matrices before locking a
                syllabus version.
              </CardDescription>
            </div>
            <Tabs
              value={queueFilter}
              onValueChange={(value) => setQueueFilter(value as QueueFilter)}
            >
              <TabsList aria-label="Filter syllabus queue">
                <TabsTrigger value="draft">
                  Pending drafts ({draftCount})
                </TabsTrigger>
                <TabsTrigger value="approved">
                  Approved ({approvedCount})
                </TabsTrigger>
                <TabsTrigger value="all">All ({syllabi.length})</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          <AcademicQuery
            query={syllabiQuery}
            isEmpty={() => filteredSyllabi.length === 0}
          >
            <AcademicQuery.Loading>
              <div className="space-y-3" role="status">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-44 w-full" />
              </div>
            </AcademicQuery.Loading>

            <AcademicQuery.Error title="Unable to load syllabi" />

            <AcademicQuery.Empty>
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>
                    {queueFilter === 'draft'
                      ? 'No draft syllabi awaiting approval'
                      : 'No syllabi in this filter'}
                  </EmptyTitle>
                  <EmptyDescription>
                    Switch to Approved or All to inspect locked syllabus
                    versions.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </AcademicQuery.Empty>

            <AcademicQuery.Ready>
              <div className="grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
                <SwipeableList items={queueItems} />

                {activeSyllabus && (
                  <div className="min-w-0 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 rounded-[var(--radius-card,10px)] border border-border bg-[var(--surface-subtle)]/40 p-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold tracking-tight">
                            {offeringById.get(activeSyllabus.offering)?.label ??
                              'Offering'}{' '}
                            — Syllabus v{activeSyllabus.version}
                          </h3>
                          <SyllabusStatusDot status={activeSyllabus.status} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {offeringById.get(activeSyllabus.offering)?.course} ·{' '}
                          {offeringById.get(activeSyllabus.offering)?.term}
                          {activeSyllabus.approved_at
                            ? ` · Locked ${activeSyllabus.approved_at.slice(0, 10)}`
                            : ''}
                        </p>
                      </div>

                      {activeSyllabus.status === 'draft' ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setConfirmApproveOpen(true)}
                          disabled={
                            approveMutation.isPending ||
                            (validationQuery.data !== undefined &&
                              !validationQuery.data.is_valid_for_approval)
                          }
                        >
                          <Lock className="size-3.5" aria-hidden="true" />
                          Approve &amp; lock
                        </Button>
                      ) : (
                        <Badge
                          variant="secondary"
                          className="inline-flex items-center gap-1.5"
                        >
                          <Lock className="size-3" aria-hidden="true" />
                          Immutable locked version
                        </Badge>
                      )}
                    </div>

                    {approveMutation.isError && (
                      <Alert variant="destructive">
                        <AlertTitle>Approval blocked</AlertTitle>
                        <AlertDescription>
                          {errorMessage(approveMutation.error)}
                        </AlertDescription>
                      </Alert>
                    )}

                    <SyllabusMatrixPreview
                      syllabus={activeSyllabus}
                      programOutcomes={programOutcomes}
                      validation={validationQuery.data}
                      validationPending={validationQuery.isPending}
                    />
                  </div>
                )}
              </div>
            </AcademicQuery.Ready>
          </AcademicQuery>
        </CardContent>
      </Card>

      <Dialog open={confirmApproveOpen} onOpenChange={setConfirmApproveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve and permanently lock syllabus?</DialogTitle>
            <DialogDescription>
              Approving{' '}
              <strong>
                {activeSyllabus
                  ? `${offeringById.get(activeSyllabus.offering)?.label ?? 'Syllabus'} v${activeSyllabus.version}`
                  : 'this syllabus'}
              </strong>{' '}
              permanently locks its learning outcomes, assessments, A×LO
              mappings, LO×PO mappings, and Course→PO relevance weights. Any
              future edits will require creating a new draft revision.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setConfirmApproveOpen(false)}
              disabled={approveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!activeSyllabus || approveMutation.isPending}
              onClick={() =>
                activeSyllabus && approveMutation.mutate(activeSyllabus.id)
              }
            >
              {approveMutation.isPending
                ? 'Locking…'
                : 'Confirm approve & lock'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
