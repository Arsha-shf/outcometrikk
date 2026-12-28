import {
  BookOpenIcon,
  ClipboardCheckIcon,
  EyeIcon,
  FileTextIcon,
  NetworkIcon,
  UsersIcon,
  WorkflowIcon,
} from 'lucide-react';
import type { ShellNavItem } from '@outcometrik/ui';
import { decodeRouteSegment } from './navigation-path';

const INSTRUCTOR_BASE_NAV = [
  {
    id: 'overview',
    section: 'Teaching',
    label: 'Overview',
    href: '/instructor',
    icon: <BookOpenIcon />,
  },
  {
    id: 'courses',
    section: 'Teaching',
    label: 'My courses',
    href: '/instructor/courses',
    icon: <BookOpenIcon />,
  },
  {
    id: 'students',
    section: 'Teaching',
    label: 'Students',
    href: '/instructor/students',
    icon: <UsersIcon />,
  },
  {
    id: 'gradebook',
    section: 'Teaching',
    label: 'Gradebook',
    href: '/instructor/gradebook',
    icon: <ClipboardCheckIcon />,
  },
] satisfies Omit<ShellNavItem, 'active'>[];

const COURSE_SECTIONS = [
  {
    id: 'course-overview',
    section: 'Current course',
    label: 'Overview',
    path: (offeringId: string) => `/instructor/courses/${offeringId}`,
    icon: <BookOpenIcon />,
    route: 'overview',
  },
  {
    id: 'course-students',
    section: 'Current course',
    label: 'Students',
    path: (offeringId: string) => `/instructor/courses/${offeringId}/students`,
    icon: <UsersIcon />,
    route: 'students',
  },
  {
    id: 'course-syllabus',
    section: 'Current course',
    label: 'Syllabus & assessments',
    path: (offeringId: string) => `/instructor/courses/${offeringId}/syllabus`,
    icon: <FileTextIcon />,
    route: 'syllabus',
  },
  {
    id: 'course-mapping',
    section: 'Current course',
    label: 'Mapping studio',
    path: (offeringId: string) => `/instructor/courses/${offeringId}/mapping`,
    icon: <NetworkIcon />,
    route: 'mapping',
  },
  {
    id: 'course-outcome-map',
    section: 'Current course',
    label: 'Outcome map',
    path: (offeringId: string) => `/instructor/courses/${offeringId}/map`,
    icon: <WorkflowIcon />,
    route: 'map',
  },
  {
    id: 'course-outcomes',
    section: 'Current course',
    label: 'Provisional outcomes',
    path: (offeringId: string) => `/instructor/courses/${offeringId}/outcomes`,
    icon: <EyeIcon />,
    route: 'outcomes',
  },
  {
    id: 'course-gradebook',
    section: 'Current course',
    label: 'Gradebook',
    path: (offeringId: string) =>
      `/instructor/gradebook?offering=${encodeURIComponent(offeringId)}`,
    icon: <ClipboardCheckIcon />,
    route: 'gradebook',
  },
] as const;

type CourseRoute = (typeof COURSE_SECTIONS)[number]['route'];

function selectedOffering(
  pathname: string,
  search: string,
): { offeringId: string; section: CourseRoute } | null {
  const pathSegments = pathname.split('/').filter(Boolean);
  if (pathSegments[0] !== 'instructor') return null;

  if (
    pathSegments[1] === 'courses' &&
    (pathSegments.length === 3 || pathSegments.length === 4)
  ) {
    const offeringId = decodeRouteSegment(pathSegments[2]);
    if (!offeringId) return null;

    const requestedSection = pathSegments[3];
    const section = COURSE_SECTIONS.find(
      (item) => item.route === requestedSection,
    )?.route;
    return { offeringId, section: section ?? 'overview' };
  }

  if (pathSegments.length === 2 && pathSegments[1] === 'gradebook') {
    const offeringId = new URLSearchParams(search).get('offering');
    return offeringId ? { offeringId, section: 'gradebook' } : null;
  }

  return null;
}

export function buildInstructorNav(
  pathname: string,
  search = '',
): ShellNavItem[] {
  const course = selectedOffering(pathname, search);
  const baseNav = INSTRUCTOR_BASE_NAV.map((item) => ({
    ...item,
    active:
      item.id === 'overview'
        ? pathname === '/instructor' || pathname === '/'
        : item.id === 'courses'
          ? pathname === '/instructor/courses'
          : item.id === 'students'
            ? pathname === '/instructor/students'
            : item.id === 'gradebook' && !course
              ? pathname === '/instructor/gradebook'
              : false,
  }));

  if (!course) return baseNav;

  return [
    ...baseNav,
    ...COURSE_SECTIONS.map((item) => ({
      id: item.id,
      section: item.section,
      label: item.label,
      href: item.path(course.offeringId),
      icon: item.icon,
      active: item.route === course.section,
    })),
  ];
}
