'use client';

import { memo, useId } from 'react';
import {
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  SearchableDropdown,
} from '@outcometrik/ui';
import { formatPublicationLabel } from './cohort-formatters';
import { useCohortOverviewContext } from './cohort-overview-context';

/**
 * Filter bar consuming `CohortOverviewContext` directly with SmoothUI
 * searchable dropdowns (zero native selects, zero prop drilling).
 */
export const CohortFilterBar = memo(function CohortFilterBar() {
  const {
    programs,
    publications,
    publicationsPending,
    terms,
    courses,
    activeProgramId,
    activePublicationId,
    selectedTermId,
    selectedCourseId,
    hasActiveFilters,
    onProgramChange,
    onPublicationChange,
    onTermChange,
    onCourseChange,
    onResetFilters,
  } = useCohortOverviewContext();

  const programSelectId = useId();
  const publicationSelectId = useId();
  const termSelectId = useId();
  const courseSelectId = useId();

  const programOptions = programs.map((program) => ({
    value: program.id,
    label: program.label,
  }));

  const publicationOptions = publications.map((pub) => ({
    value: pub.id,
    label: formatPublicationLabel(pub),
  }));

  const termOptions = [
    { value: '', label: 'All terms' },
    ...terms.map((term) => ({ value: term.id, label: term.label })),
  ];

  const courseOptions = [
    { value: '', label: 'All courses' },
    ...courses.map((course) => ({ value: course.id, label: course.label })),
  ];

  return (
    <div className="space-y-2">
      <FieldGroup className="grid grid-cols-1 gap-3 rounded-[var(--radius-xl,14px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--surface-subtle))]/55 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field>
          <FieldLabel
            htmlFor={programSelectId}
            className="text-xs font-medium text-muted-foreground"
          >
            Program
          </FieldLabel>
          <SearchableDropdown
            id={programSelectId}
            aria-label="Program"
            value={activeProgramId}
            onValueChange={onProgramChange}
            options={programOptions}
            placeholder="Select program…"
            searchPlaceholder="Search programs…"
            className="w-full"
          />
        </Field>

        <Field>
          <FieldLabel
            htmlFor={publicationSelectId}
            className="text-xs font-medium text-muted-foreground"
          >
            Publication snapshot
          </FieldLabel>
          <SearchableDropdown
            id={publicationSelectId}
            aria-label="Publication snapshot"
            value={activePublicationId}
            onValueChange={onPublicationChange}
            options={publicationOptions}
            placeholder={
              publicationsPending
                ? 'Loading snapshots…'
                : 'No published snapshots'
            }
            searchPlaceholder="Search snapshots…"
            disabled={publicationsPending || publications.length === 0}
            className="w-full"
          />
        </Field>

        <Field>
          <FieldLabel
            htmlFor={termSelectId}
            className="text-xs font-medium text-muted-foreground"
          >
            Term
          </FieldLabel>
          <SearchableDropdown
            id={termSelectId}
            aria-label="Term"
            value={selectedTermId}
            onValueChange={onTermChange}
            options={termOptions}
            placeholder="All terms"
            searchPlaceholder="Search terms…"
            className="w-full"
          />
        </Field>

        <Field>
          <FieldLabel
            htmlFor={courseSelectId}
            className="text-xs font-medium text-muted-foreground"
          >
            Course
          </FieldLabel>
          <SearchableDropdown
            id={courseSelectId}
            aria-label="Course"
            value={selectedCourseId}
            onValueChange={onCourseChange}
            options={courseOptions}
            placeholder="All courses"
            searchPlaceholder="Search courses…"
            className="w-full"
          />
        </Field>
      </FieldGroup>

      {hasActiveFilters && (
        <div className="flex items-center justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            Reset filters
          </Button>
        </div>
      )}
    </div>
  );
});
