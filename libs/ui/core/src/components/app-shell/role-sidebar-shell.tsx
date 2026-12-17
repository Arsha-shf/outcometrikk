'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Menu } from 'lucide-react';
import { cn } from '../../utils/cn';
import { BrandCrest } from '../brand-crest';
import { Button } from '../button';
import { StatusDot } from '../status';
import { ThemeToggle } from '../theme-toggle';
import {
  AppShell,
  AppShellContent,
  AppShellMobileDrawer,
  AppShellSidebar,
} from './app-shell';
import { useAppShell } from './app-shell.context';
import type {
  RoleSidebarShellProps,
  ShellNavItem,
  ShellUser,
} from './app-shell.types';
import {
  ShellSignOutButton,
  ShellUserIdentity,
  renderNavLink,
} from './shell-shared';

function groupNavItems(
  items: ShellNavItem[],
  fallbackSection: string,
): Array<{ section: string; items: ShellNavItem[] }> {
  const groups = new Map<string, ShellNavItem[]>();
  for (const item of items) {
    const key = item.section ?? fallbackSection;
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }
  return Array.from(groups.entries(), ([section, sectionItems]) => ({
    section,
    items: sectionItems,
  }));
}

function SidebarFooterBlock({
  isCompact,
  user,
  onSignOut,
  signingOut,
  signOutError,
}: {
  isCompact: boolean;
  user?: ShellUser;
  onSignOut?: () => void;
  signingOut: boolean;
  signOutError: string | null;
}) {
  return (
    <div
      data-slot="role-sidebar-footer"
      className={cn(
        'mt-auto flex flex-col gap-2 border-t border-sidebar-border pt-3',
        isCompact ? 'items-center px-1.5' : 'px-3',
      )}
    >
      {user ? (
        <div
          className={cn(
            'rounded-[var(--radius-input)] border border-[var(--hairline)] bg-[var(--surface-tray)]/55',
            isCompact ? 'p-1.5' : 'p-2.5',
          )}
        >
          <ShellUserIdentity user={user} compact={isCompact} />
        </div>
      ) : null}

      <div
        className={cn(
          'flex items-center gap-1.5',
          isCompact ? 'flex-col' : 'justify-between',
        )}
      >
        <ThemeToggle
          showLabel={!isCompact}
          variant="ghost"
          size={isCompact ? 'icon-sm' : 'sm'}
          className={cn(!isCompact && 'flex-1 justify-start')}
        />
        {onSignOut ? (
          <ShellSignOutButton
            onSignOut={onSignOut}
            signingOut={signingOut}
            compact={isCompact}
            className={cn(!isCompact && 'shrink-0')}
          />
        ) : null}
      </div>
      {signOutError && !isCompact ? (
        <p role="alert" className="text-xs text-destructive">
          {signOutError}
        </p>
      ) : null}
    </div>
  );
}

function RoleSidebarShellInner({
  workspaceLabel,
  brandSubtitle,
  navItems,
  user,
  onSignOut,
  signingOut = false,
  signOutError = null,
  linkComponent,
  children,
}: Omit<RoleSidebarShellProps, 'defaultCollapsed'>) {
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen } =
    useAppShell();
  const closeMobile = React.useCallback(
    () => setMobileOpen(false),
    [setMobileOpen],
  );
  const groupedNav = React.useMemo(
    () => groupNavItems(navItems, workspaceLabel),
    [navItems, workspaceLabel],
  );
  const activeNav = navItems.find((item) => item.active);
  const monogram = (brandSubtitle ?? workspaceLabel)
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-sidebar px-4 md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-4" aria-hidden="true" />
          </Button>
          <BrandCrest
            size="sm"
            subtitle={brandSubtitle}
            linkComponent={linkComponent}
          />
        </div>
        <ThemeToggle variant="ghost" size="icon-sm" />
      </header>

      <AppShellMobileDrawer title="Navigation menu" side="left">
        <div className="px-3 pb-4">
          <BrandCrest
            size="sm"
            subtitle={brandSubtitle}
            linkComponent={linkComponent}
          />
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-2">
          {groupedNav.map((group) => (
            <div key={group.section} className="space-y-1">
              <p className="px-2 pb-1 text-[10.5px] font-semibold tracking-[0.07em] text-muted-foreground uppercase">
                {group.section}
              </p>
              <nav
                aria-label={group.section}
                className="flex flex-col gap-0.5"
                data-slot="role-sidebar-nav"
              >
                {group.items.map((item) =>
                  renderNavLink(
                    item,
                    'sidebar',
                    false,
                    linkComponent,
                    closeMobile,
                  ),
                )}
              </nav>
            </div>
          ))}
        </div>
        <SidebarFooterBlock
          isCompact={false}
          user={user}
          onSignOut={onSignOut}
          signingOut={signingOut}
          signOutError={signOutError}
        />
      </AppShellMobileDrawer>

      <AppShellSidebar>
        {/* Coursewell-style floating edge collapse pill */}
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={toggleCollapsed}
          className="absolute top-6 -right-3 z-30 size-6 rounded-full border-[var(--hairline-strong)] bg-[var(--surface-panel)] text-muted-foreground shadow-xs hover:text-foreground"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          )}
        </Button>

        <div
          className={cn(
            'flex flex-col gap-3 pb-4',
            collapsed ? 'items-center px-1.5' : 'px-3',
          )}
        >
          <BrandCrest
            size="sm"
            subtitle={brandSubtitle}
            collapsed={collapsed}
            linkComponent={linkComponent}
          />

          {!collapsed && (
            <div className="flex items-center gap-2.5 rounded-[var(--radius-input)] border border-[var(--hairline)] bg-[var(--surface-tray)]/55 px-2.5 py-2">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-[5px] bg-primary text-xs font-semibold text-primary-foreground"
              >
                {monogram || 'O'}
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-xs font-semibold text-foreground">
                  {workspaceLabel}
                </p>
                {brandSubtitle && (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {brandSubtitle}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div
          className={cn(
            'flex-1 space-y-4 overflow-y-auto',
            collapsed ? 'px-1.5' : 'px-2.5',
          )}
        >
          {groupedNav.map((group) => (
            <div key={group.section} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 pb-0.5 text-[10.5px] font-semibold tracking-[0.07em] text-muted-foreground uppercase">
                  {group.section}
                </p>
              )}
              <nav
                aria-label={group.section}
                className="flex flex-col gap-0.5"
                data-slot="role-sidebar-nav"
              >
                {group.items.map((item) =>
                  renderNavLink(item, 'sidebar', collapsed, linkComponent),
                )}
              </nav>
            </div>
          ))}
        </div>

        <SidebarFooterBlock
          isCompact={collapsed}
          user={user}
          onSignOut={onSignOut}
          signingOut={signingOut}
          signOutError={signOutError}
        />
      </AppShellSidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Coursewell-style unified top utility bar across all desktop workspaces */}
        <header
          data-slot="role-topbar"
          className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-4 border-b border-[var(--hairline)] bg-[var(--surface-panel)]/95 px-8 backdrop-blur-xs md:flex"
        >
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="font-medium text-muted-foreground">
              {workspaceLabel}
            </span>
            {activeNav && (
              <>
                <span className="text-muted-foreground/50" aria-hidden="true">
                  /
                </span>
                <span className="truncate font-semibold text-foreground">
                  {activeNav.label}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <StatusDot variant="success" label="2026–2027 Fall" />
            <ThemeToggle variant="ghost" size="icon-sm" />
          </div>
        </header>

        <AppShellContent>{children}</AppShellContent>
      </div>
    </>
  );
}

/** Responsive collapsible role sidebar shell composed from `AppShell` primitives. */
export function RoleSidebarShell({
  defaultCollapsed = false,
  ...props
}: RoleSidebarShellProps) {
  return (
    <AppShell layout="sidebar" defaultCollapsed={defaultCollapsed}>
      <RoleSidebarShellInner {...props} />
    </AppShell>
  );
}
