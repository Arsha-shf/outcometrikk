'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CohortFilterValues,
  CohortOverviewProps,
  CohortOverviewTab,
} from '../components/cohort-overview';
import type { CohortOverviewContextValue } from '../components/cohort-overview-context';
import {
  useCohortAnalyticsQuery,
  useCohortCoursesQuery,
  useCohortTermsQuery,
  useCoordinatorProgramsQuery,
  useCoordinatorPublicationsQuery,
} from './use-cohort-overview';
import { defaultPublication } from '../publication-series';

/**
 * Coordinates controlled/uncontrolled cohort filters, active program/publication
 * resolution, analytics queries, and tab state for `CohortOverview`.
 */
export function useCohortOverviewState({
  programs: providedPrograms,
  terms: providedTerms,
  courses: providedCourses,
  defaultProgramId,
  defaultPublicationId,
  defaultTermId = '',
  defaultCourseId = '',
  programId: controlledProgramId,
  publicationId: controlledPublicationId,
  termId: controlledTermId,
  courseId: controlledCourseId,
  activeTab: controlledTab,
  defaultShowTrends = false,
  onFiltersChange,
  onTabChange,
  onSelectionChange,
}: Pick<
  CohortOverviewProps,
  | 'programs'
  | 'terms'
  | 'courses'
  | 'defaultProgramId'
  | 'defaultPublicationId'
  | 'defaultTermId'
  | 'defaultCourseId'
  | 'programId'
  | 'publicationId'
  | 'termId'
  | 'courseId'
  | 'activeTab'
  | 'defaultShowTrends'
  | 'onFiltersChange'
  | 'onTabChange'
  | 'onSelectionChange'
>) {
  const programsQuery = useCoordinatorProgramsQuery(
    providedPrograms === undefined,
  );
  const termsQuery = useCohortTermsQuery(providedTerms === undefined);
  const coursesQuery = useCohortCoursesQuery(providedCourses === undefined);

  const programs = providedPrograms ?? programsQuery.data ?? [];
  const terms = providedTerms ?? termsQuery.data ?? [];
  const courses = providedCourses ?? coursesQuery.data ?? [];

  const [internalProgramId, setInternalProgramId] = useState<string>(
    defaultProgramId ?? '',
  );
  const [internalPublicationId, setInternalPublicationId] = useState<string>(
    defaultPublicationId ?? '',
  );
  const [internalTermId, setInternalTermId] = useState<string>(defaultTermId);
  const [internalCourseId, setInternalCourseId] =
    useState<string>(defaultCourseId);
  const [internalTab, setInternalTab] = useState<CohortOverviewTab>(
    defaultShowTrends ? 'trends' : 'overview',
  );

  const selectedProgramId = controlledProgramId ?? internalProgramId;
  const selectedPublicationId =
    controlledPublicationId ?? internalPublicationId;
  const selectedTermId = controlledTermId ?? internalTermId;
  const selectedCourseId = controlledCourseId ?? internalCourseId;
  const activeTab: CohortOverviewTab = controlledTab ?? internalTab;

  const activeProgramId =
    selectedProgramId && programs.some((p) => p.id === selectedProgramId)
      ? selectedProgramId
      : (programs[0]?.id ?? '');

  const publicationsQuery = useCoordinatorPublicationsQuery(
    activeProgramId || null,
    Boolean(activeProgramId),
  );
  const publications = publicationsQuery.data ?? [];

  const defaultId = defaultPublication(publications)?.id ?? '';
  const activePublicationId =
    selectedPublicationId &&
    publications.some((pub) => pub.id === selectedPublicationId)
      ? selectedPublicationId
      : defaultId;

  const analyticsQuery = useCohortAnalyticsQuery(
    activeProgramId
      ? {
          programId: activeProgramId,
          publicationId: activePublicationId || undefined,
          termId: selectedTermId || undefined,
          courseId: selectedCourseId || undefined,
        }
      : null,
    Boolean(activeProgramId),
  );

  const analytics = analyticsQuery.data ?? null;
  const resolvedPublicationId =
    analytics?.publication_id ?? (activePublicationId || null);

  const activePoSetVersion =
    analytics?.po_set_version ??
    publications.find((p) => p.id === activePublicationId)?.po_set_version;

  // The server owns the target; the screen never assumes one.
  const threshold =
    publications.find((p) => p.id === resolvedPublicationId)
      ?.attainment_threshold ?? null;

  const updateFilters = useCallback(
    (patch: Partial<CohortFilterValues>) => {
      const next: CohortFilterValues = {
        programId: patch.programId ?? activeProgramId,
        publicationId:
          patch.publicationId !== undefined
            ? patch.publicationId
            : selectedPublicationId,
        termId: patch.termId !== undefined ? patch.termId : selectedTermId,
        courseId:
          patch.courseId !== undefined ? patch.courseId : selectedCourseId,
      };
      if (controlledProgramId === undefined)
        setInternalProgramId(next.programId);
      if (controlledPublicationId === undefined)
        setInternalPublicationId(next.publicationId);
      if (controlledTermId === undefined) setInternalTermId(next.termId);
      if (controlledCourseId === undefined) setInternalCourseId(next.courseId);
      onFiltersChange?.(next);
    },
    [
      activeProgramId,
      selectedPublicationId,
      selectedTermId,
      selectedCourseId,
      controlledProgramId,
      controlledPublicationId,
      controlledTermId,
      controlledCourseId,
      onFiltersChange,
    ],
  );

  const handleProgramChange = useCallback(
    (nextProgramId: string) =>
      updateFilters({
        programId: nextProgramId,
        publicationId: '',
        // A course belongs to the old program and would empty the new view.
        courseId: '',
      }),
    [updateFilters],
  );
  const handlePublicationChange = useCallback(
    (nextPubId: string) => updateFilters({ publicationId: nextPubId }),
    [updateFilters],
  );
  const handleTermChange = useCallback(
    (nextTermId: string) => updateFilters({ termId: nextTermId }),
    [updateFilters],
  );
  const handleCourseChange = useCallback(
    (nextCourseId: string) => updateFilters({ courseId: nextCourseId }),
    [updateFilters],
  );
  const handleResetFilters = useCallback(
    () => updateFilters({ publicationId: '', termId: '', courseId: '' }),
    [updateFilters],
  );

  const handleTabChange = useCallback(
    (nextTab: CohortOverviewTab) => {
      if (controlledTab === undefined) setInternalTab(nextTab);
      onTabChange?.(nextTab);
    },
    [controlledTab, onTabChange],
  );

  const hasActiveFilters =
    Boolean(selectedTermId) ||
    Boolean(selectedCourseId) ||
    (Boolean(selectedPublicationId) &&
      publications.length > 0 &&
      selectedPublicationId !== defaultId);

  useEffect(() => {
    onSelectionChange?.({
      programId: activeProgramId || null,
      publicationId: resolvedPublicationId,
      termId: selectedTermId || null,
      courseId: selectedCourseId || null,
    });
  }, [
    activeProgramId,
    resolvedPublicationId,
    selectedTermId,
    selectedCourseId,
    onSelectionChange,
  ]);

  const contextValue = useMemo<CohortOverviewContextValue>(
    () => ({
      programs,
      publications,
      publicationsPending: publicationsQuery.isPending,
      terms,
      courses,
      activeProgramId,
      activePublicationId,
      selectedTermId,
      selectedCourseId,
      activePoSetVersion,
      threshold,
      hasActiveFilters,
      onProgramChange: handleProgramChange,
      onPublicationChange: handlePublicationChange,
      onTermChange: handleTermChange,
      onCourseChange: handleCourseChange,
      onResetFilters: handleResetFilters,
    }),
    [
      programs,
      publications,
      publicationsQuery.isPending,
      terms,
      courses,
      activeProgramId,
      activePublicationId,
      selectedTermId,
      selectedCourseId,
      activePoSetVersion,
      threshold,
      hasActiveFilters,
      handleProgramChange,
      handlePublicationChange,
      handleTermChange,
      handleCourseChange,
      handleResetFilters,
    ],
  );

  return {
    programsQuery,
    publicationsQuery,
    analyticsQuery,
    activeProgramId,
    activeTab,
    handleTabChange,
    threshold,
    contextValue,
  };
}
