import * as React from 'react';
import {
  AwardIcon,
  BookMarkedIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  ClipboardCheckIcon,
  GraduationCapIcon,
  KeyRoundIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  SchoolIcon,
  ShieldCheckIcon,
  UsersIcon,
} from 'lucide-react';

import type { ShellNavItem } from '@outcometrik/ui';

export function buildAdminRoleNav(currentPath = ''): ShellNavItem[] {
  return [
    {
      id: 'overview',
      section: '',
      label: 'Overview',
      href: '/admin',
      icon: <LayoutDashboardIcon />,
      active: currentPath === '/admin' || currentPath === '',
    },
    {
      id: 'academic-departments',
      section: 'Catalog',
      label: 'Departments',
      href: '/admin/academic/departments',
      icon: <LandmarkIcon />,
      active: currentPath === '/admin/academic/departments',
    },
    {
      id: 'academic-programs',
      section: 'Catalog',
      label: 'Programs',
      href: '/admin/academic/programs',
      icon: <GraduationCapIcon />,
      active: currentPath === '/admin/academic/programs',
      children: [
        {
          id: 'academic-program-courses',
          label: 'Program courses',
          href: '/admin/academic/program-courses',
          icon: <BookMarkedIcon />,
          active: currentPath === '/admin/academic/program-courses',
        },
        {
          id: 'academic-memberships',
          label: 'Program memberships',
          href: '/admin/academic/program-memberships',
          icon: <UsersIcon />,
          active: currentPath === '/admin/academic/program-memberships',
        },
      ],
    },
    {
      id: 'academic-terms',
      section: 'Catalog',
      label: 'Terms',
      href: '/admin/academic/terms',
      icon: <CalendarDaysIcon />,
      active: currentPath === '/admin/academic/terms',
    },
    {
      id: 'academic-courses',
      section: 'Catalog',
      label: 'Courses',
      href: '/admin/academic/courses',
      icon: <BookOpenIcon />,
      active: currentPath === '/admin/academic/courses',
      children: [
        {
          id: 'academic-offerings',
          label: 'Course offerings',
          href: '/admin/academic/offerings',
          icon: <SchoolIcon />,
          active: currentPath === '/admin/academic/offerings',
        },
        {
          id: 'academic-enrollments',
          label: 'Enrollments',
          href: '/admin/academic/enrollments',
          icon: <ListChecksIcon />,
          active: currentPath === '/admin/academic/enrollments',
        },
      ],
    },
    {
      id: 'access',
      section: 'User access',
      label: 'All people',
      href: '/admin/users',
      icon: <UsersIcon />,
      active: currentPath.startsWith('/admin/users'),
      children: [
        {
          id: 'admin-students',
          label: 'Students',
          href: '/admin/users/students',
          icon: <GraduationCapIcon />,
          active: currentPath === '/admin/users/students',
        },
        {
          id: 'admin-instructors',
          label: 'Instructors',
          href: '/admin/users/instructors',
          icon: <AwardIcon />,
          active: currentPath === '/admin/users/instructors',
          children: [
            {
              id: 'admin-instructor-assignments',
              label: 'Teaching assignments',
              href: '/admin/academic/instructor-assignments',
              icon: <BookMarkedIcon />,
              active: currentPath === '/admin/academic/instructor-assignments',
            },
          ],
        },
        {
          id: 'admin-coordinators',
          label: 'Coordinators',
          href: '/admin/users/coordinators',
          icon: <ClipboardCheckIcon />,
          active: currentPath === '/admin/users/coordinators',
        },
        {
          id: 'admin-access-management',
          label: 'Access management',
          href: '/admin/access',
          icon: <KeyRoundIcon />,
          active: currentPath === '/admin/access',
        },
      ],
    },
    {
      id: 'audit',
      section: 'Security',
      label: 'Audit log',
      href: '/admin/audit',
      icon: <ShieldCheckIcon />,
      active: currentPath.startsWith('/admin/audit'),
    },
  ];
}
