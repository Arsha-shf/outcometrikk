'use client';

import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Menu } from 'lucide-react';
import { cn } from '../../utils/cn';
import { BrandCrest } from '../brand-crest';
import { Button } from '../button';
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

function activeNavigationPath(items: ShellNavItem[]): ShellNavItem[] {
  for (const item of items) {
    const childPath = item.children ? activeNavigationPath(item.children) : [];
    if (childPath.length > 0) return [item, ...childPath];
    if (item.active) return [item];
  }
  return [];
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
  workspaceSwitcher,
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
  const activeNavPath = activeNavigationPath(navItems);
  const activeGroupIds = activeNavPath
    .filter((item) => item.children?.length)
    .map((item) => item.id);
  const activeGroupKey = activeGroupIds.join('|');
  const [expandedItems, setExpandedItems] = React.useState<Set<string>>(
    () => new Set(activeGroupIds),
  );
  React.useEffect(() => {
    if (!activeGroupIds.length) return;
    setExpandedItems((current) => {
      const next = new Set(current);
      for (const id of activeGroupIds) next.add(id);
      return next.size === current.size ? current : next;
    });
  }, [activeGroupKey]);
  const toggleNavGroup = React.useCallback((id: string) => {
    setExpandedItems((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const renderSidebarItem = (
    item: ShellNavItem,
    compact: boolean,
    onNavigate?: () => void,
    depth = 0,
  ): React.ReactNode => {
    const hasChildren = Boolean(item.children?.length);
    const expanded = expandedItems.has(item.id);

    return (
      <div key={item.id}>
        <div className="relative flex items-center">
          {renderNavLink(
            item,
            'sidebar',
            compact,
            linkComponent,
            onNavigate,
            cn(
              workspaceSwitcher && 'text-xs',
              depth > 0 &&
                (workspaceSwitcher
                  ? 'text-[11.5px] [&_svg]:size-3.5'
                  : 'text-xs [&_svg]:size-3.5'),
              hasChildren && !compact && 'flex-1 pr-8',
            ),
          )}
          {hasChildren && !compact && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.label} pages`}
              aria-expanded={expanded}
              aria-controls={`sidebar-${item.id}-pages`}
              onClick={() => toggleNavGroup(item.id)}
              className="absolute right-1 size-6 text-muted-foreground"
            >
              <ChevronDown
                className={cn(
                  'size-3.5 transition-transform duration-150 ease-snappy motion-reduce:transition-none',
                  expanded && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </Button>
          )}
        </div>
        {hasChildren && !compact && (
          <div
            id={`sidebar-${item.id}-pages`}
            aria-hidden={!expanded}
            inert={!expanded}
            className={cn(
              'ml-4 grid overflow-hidden border-l border-sidebar-border pl-2 transition-[grid-template-rows,opacity,margin-top] duration-200 ease-snappy motion-reduce:transition-none',
              expanded
                ? 'mt-1 grid-rows-[1fr] opacity-100'
                : 'mt-0 grid-rows-[0fr] opacity-0',
              depth > 0 && 'ml-3',
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-col gap-0.5">
                {item.children?.map((child) =>
                  renderSidebarItem(child, false, onNavigate, depth + 1),
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };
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
            size="icon-lg"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="size-11"
          >
            <Menu className="size-4" aria-hidden="true" />
          </Button>
          {workspaceSwitcher ? (
            <p
              aria-current="page"
              className="truncate text-sm font-semibold tracking-tight"
            >
              {activeNavPath.at(-1)?.label ?? 'Overview'}
            </p>
          ) : (
            <BrandCrest
              size="sm"
              subtitle={brandSubtitle}
              linkComponent={linkComponent}
            />
          )}
        </div>
      </header>

      <AppShellMobileDrawer title="Navigation menu" side="left">
        <div className="px-3 pb-4">
          {!workspaceSwitcher && (
            <BrandCrest
              size="sm"
              subtitle={brandSubtitle}
              linkComponent={linkComponent}
            />
          )}
          {workspaceSwitcher && (
            <div className="mt-3">{workspaceSwitcher(false)}</div>
          )}
        </div>
        <div className="flex-1 overflow-y-auto px-3">
          <div className="flex flex-col gap-3">
            {groupedNav.map((group) => (
              <div key={group.section || 'primary'} className="space-y-1">
                {group.section && (
                  <p className="px-2 pb-1 text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                    {group.section}
                  </p>
                )}
                <nav
                  aria-label={group.section || workspaceLabel}
                  className="flex flex-col gap-1"
                  data-slot="role-sidebar-nav"
                >
                  {group.items.map((item) =>
                    renderSidebarItem(item, false, closeMobile),
                  )}
                </nav>
              </div>
            ))}
          </div>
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
          size="icon-lg"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={toggleCollapsed}
          className="absolute top-4 -right-4 z-30 size-9 rounded-full border-[var(--hairline-strong)] bg-[var(--surface-panel)] p-2 text-muted-foreground shadow-xs transition-[color,background-color,box-shadow] duration-150 ease-snappy hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] motion-reduce:transition-none"
        >
          {collapsed ? (
            <ChevronRight
              className="size-3.5 transition-transform duration-150 ease-snappy motion-reduce:transition-none"
              aria-hidden="true"
            />
          ) : (
            <ChevronLeft
              className="size-3.5 transition-transform duration-150 ease-snappy motion-reduce:transition-none"
              aria-hidden="true"
            />
          )}
        </Button>

        <div
          className={cn(
            'flex flex-col gap-3 pb-4',
            collapsed ? 'items-center px-1.5' : 'px-3',
          )}
        >
          {!workspaceSwitcher && (
            <BrandCrest
              size="sm"
              subtitle={brandSubtitle}
              collapsed={collapsed}
              linkComponent={linkComponent}
            />
          )}

          {workspaceSwitcher
            ? workspaceSwitcher(collapsed)
            : !collapsed && (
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
            'flex-1 overflow-y-auto',
            collapsed ? 'px-1.5' : 'px-2.5',
          )}
        >
          <div className="flex flex-col gap-3">
            {groupedNav.map((group) => (
              <div key={group.section || 'primary'} className="space-y-1">
                {!collapsed && group.section && (
                  <p className="px-2.5 pb-1 text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                    {group.section}
                  </p>
                )}
                <nav
                  aria-label={group.section || workspaceLabel}
                  className="flex flex-col gap-1"
                  data-slot="role-sidebar-nav"
                >
                  {group.items.map((item) =>
                    renderSidebarItem(item, collapsed),
                  )}
                </nav>
              </div>
            ))}
          </div>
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
        {activeNavPath[0]?.id !== 'overview' && activeNavPath.length > 0 && (
          <header
            data-slot="role-topbar"
            className="sticky top-0 z-20 hidden h-11 items-center border-b border-[var(--hairline)] bg-[var(--surface-panel)]/95 px-6 backdrop-blur-xs md:flex"
          >
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-2 text-xs">
                {activeNavPath.map((item, index) => (
                  <li key={item.id} className="flex min-w-0 items-center gap-2">
                    {index > 0 && (
                      <span
                        className="text-muted-foreground/50"
                        aria-hidden="true"
                      >
                        /
                      </span>
                    )}
                    <span
                      aria-current={
                        index === activeNavPath.length - 1 ? 'page' : undefined
                      }
                      className={cn(
                        'truncate',
                        index === activeNavPath.length - 1
                          ? 'font-semibold text-foreground'
                          : 'text-muted-foreground',
                      )}
                    >
                      {item.label}
                    </span>
                  </li>
                ))}
              </ol>
            </nav>
          </header>
        )}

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
