'use client';

import * as React from 'react';
import { useControllableState } from '../../hooks/use-controllable-state';
import { useMediaQuery } from '../../hooks/use-media-query';
import { Slot } from '../../primitives/slot';
import { cn } from '../../utils/cn';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../dialog';
import { AppShellContext, useAppShell } from './app-shell.context';
import type { AppShellProps } from './app-shell.types';
import { appShellNavItemVariants } from './app-shell.variants';

/** Root layout context provider managing responsive sidebar collapse and mobile drawer state. */
export function AppShell({
  layout = 'sidebar',
  collapsed: collapsedProp,
  defaultCollapsed = false,
  onCollapsedChange,
  mobileOpen: mobileOpenProp,
  defaultMobileOpen = false,
  onMobileOpenChange,
  className,
  children,
  ...props
}: AppShellProps) {
  const isTabletRail = useMediaQuery(
    '(min-width: 768px) and (max-width: 1023px)',
  );
  const [manualCollapsed, setManualCollapsed] = useControllableState<
    boolean | undefined
  >({
    prop: collapsedProp,
    defaultProp: defaultCollapsed ? true : undefined,
    onChange: (next) => {
      if (next !== undefined) onCollapsedChange?.(next);
    },
  });

  const [mobileOpen, setMobileOpen] = useControllableState<boolean>({
    prop: mobileOpenProp,
    defaultProp: defaultMobileOpen,
    onChange: onMobileOpenChange,
  });

  const collapsed = manualCollapsed ?? isTabletRail;

  const setCollapsed = React.useCallback(
    (next: boolean) => setManualCollapsed(next),
    [setManualCollapsed],
  );

  const toggleCollapsed = React.useCallback(
    () => setManualCollapsed((prev) => !(prev ?? isTabletRail)),
    [setManualCollapsed, isTabletRail],
  );

  const ctx = React.useMemo(
    () => ({
      collapsed,
      setCollapsed,
      toggleCollapsed,
      mobileOpen,
      setMobileOpen,
    }),
    [collapsed, setCollapsed, toggleCollapsed, mobileOpen, setMobileOpen],
  );

  return (
    <AppShellContext.Provider value={ctx}>
      <div
        data-slot={
          layout === 'topbar' ? 'student-topnav-shell' : 'role-sidebar-shell'
        }
        data-layout={layout}
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'flex min-h-svh w-full flex-col bg-background text-foreground',
          layout === 'sidebar' && 'md:flex-row',
          className,
        )}
        {...props}
      >
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        {children}
      </div>
    </AppShellContext.Provider>
  );
}

/** Sticky desktop sidebar region for `AppShell`. */
export function AppShellSidebar({
  className,
  children,
  ...props
}: React.ComponentProps<'aside'>) {
  const { collapsed } = useAppShell();

  return (
    <aside
      aria-label="Primary navigation"
      data-slot="role-sidebar"
      className={cn(
        'sticky top-0 hidden h-svh shrink-0 flex-col border-r border-sidebar-border bg-sidebar py-4 transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex',
        collapsed ? 'w-[92px]' : 'w-[248px]',
        className,
      )}
      {...props}
    >
      {children}
    </aside>
  );
}

/** Polymorphic navigation item supporting `asChild` link composition and compact icon rail mode. */
export function AppShellNavItem({
  asChild = false,
  variant = 'sidebar',
  compact = false,
  active = false,
  className,
  ...props
}: React.ComponentProps<'a'> & {
  asChild?: boolean;
  variant?: 'sidebar' | 'topbar';
  compact?: boolean;
  active?: boolean;
}) {
  const Comp = asChild ? Slot : 'a';

  return (
    <Comp
      data-slot={
        variant === 'topbar' ? 'student-nav-tab' : 'role-sidebar-nav-item'
      }
      data-active={active ? 'true' : 'false'}
      aria-current={active ? 'page' : undefined}
      className={cn(
        appShellNavItemVariants({ variant, compact, active }),
        className,
      )}
      {...props}
    />
  );
}

/** Main workspace content region with skip-link landmark target (`#main-content`). */
export function AppShellContent({
  className,
  children,
  containerClassName,
  ...props
}: React.ComponentProps<'main'> & {
  containerClassName?: string;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={cn('min-w-0 flex-1 outline-none', className)}
      {...props}
    >
      <div
        data-slot="role-sidebar-content"
        className={cn(
          'mx-auto min-h-[calc(100svh-3.5rem)] w-full max-w-7xl bg-[var(--surface-tray)]/20 px-5 py-6 sm:px-8 lg:px-10 lg:py-8',
          containerClassName,
        )}
      >
        {children}
      </div>
    </main>
  );
}

/** Mobile slide-out drawer backed by accessible `Dialog` focus trapping and backdrop dismiss. */
export function AppShellMobileDrawer({
  title,
  side = 'left',
  className,
  children,
}: {
  title: string;
  side?: 'left' | 'right';
  className?: string;
  children: React.ReactNode;
}) {
  const { mobileOpen, setMobileOpen } = useAppShell();

  return (
    <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
      <DialogContent
        variant={side === 'left' ? 'drawer-left' : 'drawer-right'}
        closeLabel={`Close ${title.toLowerCase()}`}
        className={cn(
          'flex flex-col gap-0 p-0 py-4 md:hidden',
          side === 'left' ? 'bg-sidebar' : 'bg-card',
          className,
        )}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">
          Workspace navigation links and account actions.
        </DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
