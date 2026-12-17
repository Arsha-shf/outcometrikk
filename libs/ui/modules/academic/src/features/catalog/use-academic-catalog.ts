'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@outcometrik/access';
import { getCatalogRows, type CatalogResource } from './api';
import type { CatalogData } from './catalog-schema';

/**
 * Resolves institution administrator scope and loads scoped catalog collections.
 */
export function useAcademicCatalog() {
  const session = useSession();
  const [institutionId, setInstitutionId] = useState('');
  const [resource, setResource] = useState<CatalogResource>('departments');
  const [notice, setNotice] = useState('');

  const institutions =
    session.data?.scopes.filter((scope) => scope.kind === 'institution') ?? [];
  const selectedInstitution =
    institutions.find((scope) => scope.id === institutionId) ?? institutions[0];
  const isAdministrator = Boolean(
    session.data?.roles.some(
      (assignment) =>
        assignment.role === 'administrator' &&
        assignment.scope.kind === 'institution',
    ),
  );

  const catalog = useQuery({
    queryKey: ['academic-catalog', selectedInstitution?.id],
    enabled: Boolean(selectedInstitution && isAdministrator),
    queryFn: async ({ signal }) => {
      const institution = selectedInstitution?.id;
      if (!institution) return {} as CatalogData;
      const [
        departments,
        allPrograms,
        terms,
        allCourses,
        allProgramCourses,
        allOfferings,
      ] = await Promise.all([
        getCatalogRows('departments', { institution }, signal),
        getCatalogRows('programs', {}, signal),
        getCatalogRows('terms', { institution }, signal),
        getCatalogRows('courses', {}, signal),
        getCatalogRows('program-courses', {}, signal),
        getCatalogRows('offerings', {}, signal),
      ]);
      const departmentIds = new Set(departments.map((row) => row.id));
      const programs = allPrograms.filter((row) =>
        departmentIds.has(String(row.department)),
      );
      const programIds = new Set(programs.map((row) => row.id));
      const courses = allCourses.filter((row) =>
        departmentIds.has(String(row.home_department)),
      );
      const offerings = allOfferings.filter((row) =>
        programIds.has(String(row.program)),
      );
      const scopedProgramCourses = allProgramCourses.filter((row) =>
        programIds.has(String(row.program)),
      );
      return {
        departments,
        programs,
        terms,
        courses,
        'program-courses': scopedProgramCourses,
        offerings,
        'program-memberships': [],
        'instructor-assignments': [],
        enrollments: [],
      };
    },
  });

  return {
    session,
    institutions,
    selectedInstitution,
    setInstitutionId,
    isAdministrator,
    resource,
    setResource,
    notice,
    setNotice,
    catalog,
  };
}
