import type * as React from 'react';

export interface ShellNavItem {
  id: string;
  label: string;
  href: string;
  section?: string;
  icon?: React.ReactNode;
  badge?: string;
  active?: boolean;
  children?: ShellNavItem[];
}

export interface ShellUser {
  name: string;
  subtitle?: string;
  initials: string;
  email?: string;
}

export type ShellLinkComponent = React.ComponentType<{
  href: string;
  className?: string;
  'aria-current'?: 'page' | undefined;
  title?: string;
  onClick?: () => void;
  children?: React.ReactNode;
}>;

export interface AppShellContextValue {
  collapsed: boolean;
  setCollapsed: (next: boolean) => void;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (next: boolean) => void;
}

export interface AppShellProps extends React.ComponentProps<'div'> {
  layout?: 'sidebar' | 'topbar';
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  mobileOpen?: boolean;
  defaultMobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
}

export interface RoleSidebarShellProps {
  workspaceLabel: string;
  brandSubtitle?: string;
  workspaceSwitcher?: (compact: boolean) => React.ReactNode;
  navItems: ShellNavItem[];
  user?: ShellUser;
  onSignOut?: () => void;
  signingOut?: boolean;
  signOutError?: string | null;
  defaultCollapsed?: boolean;
  linkComponent?: ShellLinkComponent;
  children: React.ReactNode;
}

export interface StudentTopNavShellProps {
  brandSubtitle?: string;
  navItems: ShellNavItem[];
  user?: ShellUser;
  onSignOut?: () => void;
  signingOut?: boolean;
  signOutError?: string | null;
  linkComponent?: ShellLinkComponent;
  children: React.ReactNode;
}
