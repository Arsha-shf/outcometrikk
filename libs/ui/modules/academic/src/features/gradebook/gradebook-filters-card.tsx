'use client';

import {
  Badge,
  Field,
  FieldLabel,
  LayerCard,
  LayerCardPanel,
  SearchableDropdown,
} from '@outcometrik/ui';
import type { InstructorOffering } from '../workspace/api';
import type { ApprovedAssessment, GradeBatch } from './api';

/**
 * Compact Coursewell-style top context tray unifying Offering, Assessment columns,
 * and active Grade Batch release state with SmoothUI searchable dropdowns.
 */
export function GradebookFiltersCard({
  offerings,
  offeringId,
  selectedOfferingData,
  assessments,
  assessmentChoice,
  batches,
  selectedBatch,
  boardPending,
  writesPending,
  onSelectOffering,
  onSelectAssessment,
  onSelectBatch,
}: {
  offerings: InstructorOffering[];
  offeringId: string;
  selectedOfferingData?: InstructorOffering;
  assessments: ApprovedAssessment[];
  assessmentChoice: string;
  batches: GradeBatch[];
  selectedBatch: GradeBatch | undefined;
  boardPending: boolean;
  writesPending: boolean;
  onSelectOffering: (offeringId: string) => void;
  onSelectAssessment: (assessmentChoice: string) => void;
  onSelectBatch: (batchId: string) => void;
}) {
  const offeringOptions = offerings.map((item) => ({
    value: item.id,
    label: item.label,
    description: `${item.course} · ${item.term}`,
    keywords: `${item.program} ${item.course} ${item.term}`,
  }));

  const assessmentOptions = assessments.length
    ? [
        {
          value: '__all__',
          label: 'All assessments',
          badge: String(assessments.length),
        },
        ...assessments.map((item) => ({
          value: item.id,
          label: item.title,
          badge: `${item.points_possible} pts`,
        })),
      ]
    : [];

  const batchOptions = batches.map((batch) => ({
    value: batch.id,
    label: batch.name,
    badge: batch.released_at ? 'Released' : 'Draft',
  }));

  return (
    <LayerCard size="sm">
      <LayerCardPanel className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
        <Field className="md:col-span-5">
          <FieldLabel htmlFor="gradebook-offering" className="text-xs">
            Course offering
          </FieldLabel>
          <SearchableDropdown
            id="gradebook-offering"
            aria-label="Course offering"
            value={offeringId}
            onValueChange={onSelectOffering}
            options={offeringOptions}
            placeholder="Select offering…"
            searchPlaceholder="Search offerings…"
            disabled={writesPending}
            className="w-full"
          />
        </Field>

        <Field className="md:col-span-4">
          <FieldLabel htmlFor="gradebook-assessment" className="text-xs">
            Assessment view
          </FieldLabel>
          <SearchableDropdown
            id="gradebook-assessment"
            aria-label="Assessment view"
            value={assessmentChoice}
            onValueChange={onSelectAssessment}
            options={assessmentOptions}
            placeholder={
              assessments.length > 0
                ? 'Select assessment…'
                : 'No approved assessments'
            }
            searchPlaceholder="Search assessments…"
            disabled={!assessments.length || boardPending || writesPending}
            className="w-full"
          />
        </Field>

        <Field className="md:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="gradebook-quick-batch" className="text-xs">
              Active batch
            </FieldLabel>
            {selectedBatch && (
              <Badge
                variant={selectedBatch.released_at ? 'success' : 'warning'}
                className="h-4 px-1.5 text-[10px]"
              >
                {selectedBatch.released_at ? 'Released' : 'Draft'}
              </Badge>
            )}
          </div>
          <SearchableDropdown
            id="gradebook-quick-batch"
            aria-label="Active batch"
            value={selectedBatch?.id ?? ''}
            onValueChange={onSelectBatch}
            options={batchOptions}
            placeholder={batches.length > 0 ? 'Select batch…' : 'No batch yet'}
            searchPlaceholder="Search batches…"
            disabled={!batches.length || boardPending || writesPending}
            className="w-full"
          />
        </Field>
      </LayerCardPanel>

      {selectedOfferingData && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-xs text-muted-foreground">
          <span>
            {selectedOfferingData.course} · {selectedOfferingData.program} ·{' '}
            {selectedOfferingData.term}
          </span>
          {selectedOfferingData.input_revision !== undefined && (
            <span className="tabular-mono">
              Revision v{selectedOfferingData.input_revision}
            </span>
          )}
        </div>
      )}
    </LayerCard>
  );
}
