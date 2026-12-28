'use client';

import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  AwardIcon,
  BarChart3Icon,
  BookOpenIcon,
  ClipboardCheckIcon,
  EyeIcon,
  FileTextIcon,
  LayersIcon,
  LayoutDashboardIcon,
  NetworkIcon,
  UsersIcon,
  WorkflowIcon,
} from 'lucide-react';

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Button,
  RoleSidebarShell,
  Skeleton,
  StudentTopNavShell,
  type ShellLinkComponent,
  type ShellNavItem,
} from '@outcometrik/ui';

import { errorMessage, signOut } from './api';
import { useSession } from './components';

import {
  formatShellUser,
  getUnauthorizedRedirect,
  type WorkspaceRole,
} from './role-access';

export interface RoleWorkspaceShellProps {
  role: WorkspaceRole;
  workspaceLabel?: string;
  brandSubtitle?: string;
  workspaceSwitcher?: (compact: boolean) => React.ReactNode;
  navItems?: ShellNavItem[];
  currentPath?: string;
  currentHash?: string;
  linkComponent?: ShellLinkComponent;
  onRedirect?: (target: string) => void;
  children: React.ReactNode;
}

const DEFAULT_WORKSPACE_LABELS: Record<WorkspaceRole, string> = {
  admin: 'Administrator workspace',
  coordinator: 'Coordinator workspace',
  instructor: 'Instructor workspace',
  student: 'Student portal',
};

export function buildDefaultRoleNav(
  role: WorkspaceRole,
  currentPath = '',
  _currentHash = '',
): ShellNavItem[] {
  void _currentHash;

  if (role === 'admin') return [];

  if (role === 'coordinator') {
    return [
      {
        id: 'overview',
        section: 'Program',
        label: 'Overview',
        href: '/coordinator',
        icon: <LayoutDashboardIcon />,
        active: currentPath === '/coordinator' || currentPath === '',
      },
      {
        id: 'courses',
        section: 'Program',
        label: 'Program courses',
        href: '/coordinator/courses',
        icon: <BookOpenIcon />,
        active: currentPath.startsWith('/coordinator/courses'),
      },
      {
        id: 'outcome-map',
        section: 'Program',
        label: 'Outcome map',
        href: '/coordinator/outcome-map',
        icon: <WorkflowIcon />,
        active: currentPath.startsWith('/coordinator/outcome-map'),
      },
      {
        id: 'analytics',
        section: 'Analytics',
        label: 'Cohort analytics & trends',
        href: '/coordinator/analytics',
        icon: <BarChart3Icon />,
        active: currentPath.startsWith('/coordinator/analytics'),
      },
      {
        id: 'approvals',
        section: 'Curriculum',
        label: 'Approvals & PO weights',
        href: '/coordinator/approvals',
        icon: <ClipboardCheckIcon />,
        active: currentPath.startsWith('/coordinator/approvals'),
      },
      {
        id: 'po-sets',
        section: 'Curriculum',
        label: 'PO1–PO11 set manager',
        href: '/coordinator/po-sets',
        icon: <LayersIcon />,
        active: currentPath.startsWith('/coordinator/po-sets'),
      },
      {
        id: 'publications',
        section: 'Curriculum',
        label: 'Calculations & publications',
        href: '/coordinator/publications',
        icon: <FileTextIcon />,
        active: currentPath.startsWith('/coordinator/publications'),
      },
    ];
  }

  if (role === 'instructor') {
    const baseNav: ShellNavItem[] = [
      {
        id: 'overview',
        section: 'Teaching',
        label: 'Overview',
        href: '/instructor',
        icon: <BookOpenIcon />,
        active: currentPath === '/instructor' || currentPath === '',
      },
      {
        id: 'courses',
        section: 'Teaching',
        label: 'My courses',
        href: '/instructor/courses',
        icon: <BookOpenIcon />,
        active: currentPath.startsWith('/instructor/courses'),
      },
      {
        id: 'gradebook',
        section: 'Teaching',
        label: 'Gradebook',
        href: '/instructor/gradebook',
        icon: <ClipboardCheckIcon />,
        active: currentPath.startsWith('/instructor/gradebook'),
      },
    ];

    const match = /^\/instructor\/courses\/([^/]+)(?:\/([^/]+))?$/.exec(
      currentPath,
    );
    if (!match) return baseNav;

    const offeringId = decodeURIComponent(match[1]);
    const currentSection = match[2] ?? 'overview';
    return [
      ...baseNav.map((item) =>
        item.id === 'courses'
          ? { ...item, active: currentPath === '/instructor/courses' }
          : item,
      ),
      {
        id: 'course-overview',
        section: 'Current course',
        label: 'Overview',
        href: `/instructor/courses/${offeringId}`,
        icon: <BookOpenIcon />,
        active: currentSection === 'overview',
      },
      {
        id: 'course-students',
        section: 'Current course',
        label: 'Students',
        href: `/instructor/courses/${offeringId}/students`,
        icon: <UsersIcon />,
        active: currentSection === 'students',
      },
      {
        id: 'course-syllabus',
        section: 'Current course',
        label: 'Syllabus & assessments',
        href: `/instructor/courses/${offeringId}/syllabus`,
        icon: <FileTextIcon />,
        active: currentSection === 'syllabus',
      },
      {
        id: 'course-mapping',
        section: 'Current course',
        label: 'Mapping studio',
        href: `/instructor/courses/${offeringId}/mapping`,
        icon: <NetworkIcon />,
        active: currentSection === 'mapping',
      },
      {
        id: 'course-outcome-map',
        section: 'Current course',
        label: 'Outcome map',
        href: `/instructor/courses/${offeringId}/map`,
        icon: <WorkflowIcon />,
        active: currentSection === 'map',
      },
      {
        id: 'course-outcomes',
        section: 'Current course',
        label: 'Provisional outcomes',
        href: `/instructor/courses/${offeringId}/outcomes`,
        icon: <EyeIcon />,
        active: currentSection === 'outcomes',
      },
    ];
  }

  return [
    {
      id: 'profile',
      label: 'PO profile',
      href: '/student',
      icon: <AwardIcon />,
      active: currentPath === '/student' || currentPath === '',
    },
    {
      id: 'courses',
      label: 'My courses',
      href: '/student/courses',
      icon: <BookOpenIcon />,
      active: currentPath.startsWith('/student/courses'),
    },
    {
      id: 'reports',
      label: 'Snapshots & reports',
      href: '/student/reports',
      icon: <FileTextIcon />,
      active: currentPath.startsWith('/student/reports'),
    },
  ];
}

export function RoleWorkspaceShell({
  role,
  workspaceLabel,
  brandSubtitle = 'Acıbadem CSE',
  workspaceSwitcher,
  navItems,
  currentPath,
  currentHash = '',
  linkComponent,
  onRedirect,
  children,
}: RoleWorkspaceShellProps) {
  const session = useSession();
  const client = useQueryClient();

  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      await client.cancelQueries();
      client.clear();

      if (onRedirect) {
        onRedirect('/login');
      } else {
        window.location.assign('/login');
      }
    },
  });

  // Signing out redirects itself; the guard must not add ?next= on top of it.
  const signingOut = logout.isPending || logout.isSuccess;
  const redirectTarget =
    session.isSuccess && !signingOut
      ? getUnauthorizedRedirect(session.data, role, currentPath)
      : null;

  React.useEffect(() => {
    if (!redirectTarget) return;

    if (onRedirect) {
      onRedirect(redirectTarget);
    } else if (typeof window !== 'undefined') {
      window.location.replace(redirectTarget);
    }
  }, [redirectTarget, onRedirect]);

  const resolvedNavItems =
    navItems ?? buildDefaultRoleNav(role, currentPath, currentHash);

  const user = session.data?.user
    ? formatShellUser(session.data.user, role)
    : undefined;

  const signOutError = logout.isError ? errorMessage(logout.error) : null;

  const content = session.isPending ? (
    <div
      className="mx-auto flex max-w-5xl flex-col gap-5 p-6 sm:p-8"
      role="status"
      aria-label="Loading workspace"
    >
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  ) : session.isError ? (
    <div className="mx-auto max-w-2xl p-6 sm:p-8">
      <Alert variant="destructive">
        <AlertTitle>Unable to verify session</AlertTitle>
        <AlertDescription>{errorMessage(session.error)}</AlertDescription>
        <AlertAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void session.refetch()}
          >
            Try again
          </Button>
        </AlertAction>
      </Alert>
    </div>
  ) : redirectTarget ? (
    <div
      className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 p-6 text-center"
      role="status"
    >
      <p className="text-sm font-medium text-foreground">
        Redirecting to your authorized workspace…
      </p>
      <a
        href={redirectTarget}
        className="text-sm text-[var(--accent-primary)] underline-offset-4 hover:underline"
      >
        Continue manually
      </a>
    </div>
  ) : (
    children
  );

  if (role === 'student') {
    return (
      <StudentTopNavShell
        navItems={resolvedNavItems}
        user={user}
        onSignOut={() => logout.mutate()}
        signingOut={logout.isPending}
        signOutError={signOutError}
        linkComponent={linkComponent}
      >
        {content}
      </StudentTopNavShell>
    );
  }

  return (
    <RoleSidebarShell
      workspaceLabel={workspaceLabel ?? DEFAULT_WORKSPACE_LABELS[role]}
      brandSubtitle={brandSubtitle}
      workspaceSwitcher={workspaceSwitcher}
      navItems={resolvedNavItems}
      user={user}
      onSignOut={() => logout.mutate()}
      signingOut={logout.isPending}
      signOutError={signOutError}
      linkComponent={linkComponent}
    >
      {content}
    </RoleSidebarShell>
  );
}
