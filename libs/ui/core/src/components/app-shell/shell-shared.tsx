'use client';

import * as React from 'react';
import { LogOut } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Avatar, AvatarFallback } from '../avatar';
import { Button } from '../button';
import { AppShellNavItem } from './app-shell';
import type {
  ShellLinkComponent,
  ShellNavItem,
  ShellUser,
} from './app-shell.types';

/** Renders a navigation item using either a custom link component or a native anchor. */
export function renderNavLink(
  item: ShellNavItem,
  variant: 'sidebar' | 'topbar',
  isCompact: boolean,
  LinkComp?: ShellLinkComponent,
  onNavigate?: () => void,
  className?: string,
) {
  const isActive = Boolean(item.active);
  const inner = (
    <>
      <span
        className={cn(
          'flex min-w-0 items-center',
          isCompact ? 'w-full flex-col justify-center gap-1' : 'gap-2.5',
        )}
      >
        {item.icon ? (
          <span
            className={cn(
              'shrink-0',
              isCompact ? '[&_svg]:size-5' : '[&_svg]:size-4',
            )}
            aria-hidden="true"
          >
            {item.icon}
          </span>
        ) : null}
        {isCompact ? (
          <span className="line-clamp-2 w-full text-center text-[11px] leading-tight break-words">
            {item.label}
          </span>
        ) : (
          <span className="truncate">{item.label}</span>
        )}
      </span>
      {!isCompact && variant === 'sidebar' && item.badge ? (
        <span className="tabular-mono shrink-0 rounded-[var(--radius-tag)] bg-background/70 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          {item.badge}
        </span>
      ) : null}
    </>
  );

  if (LinkComp) {
    return (
      <AppShellNavItem
        key={item.id}
        asChild
        variant={variant}
        compact={isCompact}
        active={isActive}
        className={className}
      >
        <LinkComp
          href={item.href}
          aria-current={isActive ? 'page' : undefined}
          title={isCompact ? item.label : undefined}
          onClick={onNavigate}
        >
          {inner}
        </LinkComp>
      </AppShellNavItem>
    );
  }

  return (
    <AppShellNavItem
      key={item.id}
      href={item.href}
      variant={variant}
      compact={isCompact}
      active={isActive}
      className={className}
      title={isCompact ? item.label : undefined}
      onClick={onNavigate}
    >
      {inner}
    </AppShellNavItem>
  );
}

/** Shared avatar and identity text block displayed in shell navigation footers/menus. */
export function ShellUserIdentity({
  user,
  compact = false,
  className,
}: {
  user: ShellUser;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2.5',
        compact ? 'justify-center' : 'min-w-0',
        className,
      )}
    >
      <Avatar size="sm" className="shrink-0">
        <AvatarFallback className="bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-primary)]">
          {user.initials}
        </AvatarFallback>
      </Avatar>
      {!compact ? (
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-medium text-foreground">
            {user.name}
          </p>
          {user.subtitle ? (
            <p className="truncate text-[11.5px] text-muted-foreground">
              {user.subtitle}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Shared sign-out trigger button with accessible status text. */
export function ShellSignOutButton({
  onSignOut,
  signingOut = false,
  compact = false,
  variant = 'ghost',
  size,
  className,
}: {
  onSignOut: () => void;
  signingOut?: boolean;
  compact?: boolean;
  variant?: 'ghost' | 'outline';
  size?: 'sm' | 'icon-sm';
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size ?? (compact ? 'icon-sm' : 'sm')}
      disabled={signingOut}
      onClick={onSignOut}
      aria-label={signingOut ? 'Signing out' : 'Sign out'}
      title={compact ? 'Sign out' : undefined}
      className={cn('text-muted-foreground hover:text-foreground', className)}
    >
      <LogOut className="size-4" aria-hidden="true" />
      {compact ? (
        <span className="sr-only">Sign out</span>
      ) : (
        <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
      )}
    </Button>
  );
}
