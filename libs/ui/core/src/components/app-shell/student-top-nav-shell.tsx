'use client';

import * as React from 'react';
import { Menu } from 'lucide-react';
import { Avatar, AvatarFallback } from '../avatar';
import { BrandCrest } from '../brand-crest';
import { Button } from '../button';
import { ThemeToggle } from '../theme-toggle';
import { AppShell, AppShellContent, AppShellMobileDrawer } from './app-shell';
import { useAppShell } from './app-shell.context';
import type { StudentTopNavShellProps } from './app-shell.types';
import {
  ShellSignOutButton,
  ShellUserIdentity,
  renderNavLink,
} from './shell-shared';

function StudentTopNavShellInner({
  brandSubtitle = 'Student portal',
  navItems,
  user,
  onSignOut,
  signingOut = false,
  signOutError = null,
  linkComponent,
  children,
}: StudentTopNavShellProps) {
  const { mobileOpen, setMobileOpen } = useAppShell();
  const closeMobile = React.useCallback(
    () => setMobileOpen(false),
    [setMobileOpen],
  );

  return (
    <>
      <header
        data-slot="student-topbar"
        className="sticky top-0 z-30 h-14 border-b border-border bg-card/95 backdrop-blur-xs"
      >
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <BrandCrest
              size="sm"
              subtitle={brandSubtitle}
              linkComponent={linkComponent}
            />

            <nav
              aria-label="Student navigation"
              className="hidden items-center gap-1 md:flex"
              data-slot="student-nav"
            >
              {navItems.map((item) =>
                renderNavLink(item, 'topbar', false, linkComponent),
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle variant="ghost" size="icon-sm" />

            {user ? (
              <div className="hidden items-center gap-2 border-l border-border pl-2.5 sm:flex">
                <Avatar size="sm">
                  <AvatarFallback className="bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-primary)]">
                    {user.initials}
                  </AvatarFallback>
                </Avatar>
                <span className="max-w-[140px] truncate text-[13px] font-medium text-foreground">
                  {user.name}
                </span>
              </div>
            ) : null}

            {onSignOut ? (
              <ShellSignOutButton
                onSignOut={onSignOut}
                signingOut={signingOut}
                className="hidden md:inline-flex"
              />
            ) : null}

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open student navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
              className="md:hidden"
            >
              <Menu className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      {signOutError ? (
        <div
          role="alert"
          className="border-b border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 py-2 text-center text-xs text-[var(--status-danger-fg)]"
        >
          {signOutError}
        </div>
      ) : null}

      <AppShellMobileDrawer title="Student navigation menu" side="right">
        <div className="px-4 pb-4">
          <BrandCrest
            size="sm"
            subtitle={brandSubtitle}
            linkComponent={linkComponent}
          />
        </div>
        <nav
          aria-label="Student mobile navigation"
          className="flex flex-1 flex-col gap-1 px-3"
        >
          {navItems.map((item) =>
            renderNavLink(item, 'sidebar', false, linkComponent, closeMobile),
          )}
        </nav>
        <div className="mt-auto border-t border-border px-4 pt-3">
          {user ? <ShellUserIdentity user={user} className="mb-3" /> : null}
          {onSignOut ? (
            <ShellSignOutButton
              onSignOut={onSignOut}
              signingOut={signingOut}
              variant="outline"
              className="w-full justify-start"
            />
          ) : null}
        </div>
      </AppShellMobileDrawer>

      <AppShellContent containerClassName="max-w-6xl">
        {children}
      </AppShellContent>
    </>
  );
}

/** Responsive student top-navigation shell composed from `AppShell` primitives. */
export function StudentTopNavShell(props: StudentTopNavShellProps) {
  return (
    <AppShell layout="topbar">
      <StudentTopNavShellInner {...props} />
    </AppShell>
  );
}
