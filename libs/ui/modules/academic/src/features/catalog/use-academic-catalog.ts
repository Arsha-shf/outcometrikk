'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@outcometrik/access';
import { useSelectedInstitution } from '@outcometrik/access/admin';
import { getCatalogRows } from './api';
import type { CatalogData } from './catalog-schema';

/**
 * Resolves institution administrator scope and loads scoped catalog collections.
 */
export function useAcademicCatalog() {
  const session = useSession();
  const selectedInstitution = useSelectedInstitution();
  const [notice, setNotice] = useState('');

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
        allProgramMemberships,
        allInstructorAssignments,
        allEnrollments,
      ] = await Promise.all([
        getCatalogRows('departments', { institution }, signal),
        getCatalogRows('programs', {}, signal),
        getCatalogRows('terms', { institution }, signal),
        getCatalogRows('courses', {}, signal),
        getCatalogRows('program-courses', {}, signal),
        getCatalogRows('offerings', {}, signal),
        getCatalogRows('program-memberships', {}, signal),
        getCatalogRows('instructor-assignments', {}, signal),
        getCatalogRows('enrollments', {}, signal),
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
      const offeringIds = new Set(offerings.map((row) => row.id));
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
        'program-memberships': allProgramMemberships.filter((row) =>
          programIds.has(String(row.program)),
        ),
        'instructor-assignments': allInstructorAssignments.filter((row) =>
          offeringIds.has(String(row.offering)),
        ),
        enrollments: allEnrollments.filter((row) =>
          offeringIds.has(String(row.offering)),
        ),
      };
    },
  });

  return {
    session,
    selectedInstitution,
    isAdministrator,
    notice,
    setNotice,
    catalog,
  };
}
