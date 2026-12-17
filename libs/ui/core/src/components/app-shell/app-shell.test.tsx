import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BrandCrest } from '../brand-crest';
import { ThemeProvider } from '../theme-provider';
import {
  RoleSidebarShell,
  StudentTopNavShell,
  type ShellNavItem,
} from './index';

const adminNav: ShellNavItem[] = [
  { id: 'overview', label: 'Overview', href: '/admin', active: true },
  {
    id: 'academic',
    label: 'Academic catalog',
    href: '/admin/academic',
    badge: '4',
  },
];

const studentNav: ShellNavItem[] = [
  { id: 'profile', label: 'PO profile', href: '/student', active: true },
  { id: 'courses', label: 'My courses', href: '/student/courses' },
  {
    id: 'snapshots',
    label: 'Snapshots & reports',
    href: '/student/snapshots',
  },
];

describe('BrandCrest', () => {
  it('links home with accessible label and hides subtitle when collapsed', () => {
    const { rerender } = render(<BrandCrest subtitle="Engineering" />);
    const link = screen.getByRole('link', { name: 'Outcometrik home' });
    expect(link).toHaveAttribute('href', '/');
    expect(screen.getByText('Outcometrik')).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();

    rerender(<BrandCrest subtitle="Engineering" collapsed />);
    expect(screen.queryByText('Engineering')).not.toBeInTheDocument();
  });
});

describe('RoleSidebarShell', () => {
  it('renders sidebar, active rail indicator, skip link, footer controls, and toggles collapse', async () => {
    const user = userEvent.setup();

    render(
      <ThemeProvider defaultTheme="light">
        <RoleSidebarShell
          workspaceLabel="Administrator workspace"
          navItems={adminNav}
          user={{
            name: 'System Administrator',
            subtitle: 'Institution Administrator',
            initials: 'SA',
          }}
          onSignOut={() => undefined}
        >
          <h1>Admin dashboard</h1>
        </RoleSidebarShell>
      </ThemeProvider>,
    );

    expect(
      screen.getByRole('link', { name: 'Skip to main content' }),
    ).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('SA')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument();

    const collapseBtn = screen.getByRole('button', {
      name: 'Collapse sidebar',
    });
    await user.click(collapseBtn);

    expect(
      screen.getByRole('button', { name: 'Expand sidebar' }),
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-slot="role-sidebar-shell"]'),
    ).toHaveAttribute('data-collapsed', 'true');
  });

  it('opens and dismisses accessible Radix Dialog mobile drawer', async () => {
    const user = userEvent.setup();

    render(
      <ThemeProvider defaultTheme="light">
        <RoleSidebarShell
          workspaceLabel="Instructor workspace"
          navItems={adminNav}
        >
          <p>Workspace</p>
        </RoleSidebarShell>
      </ThemeProvider>,
    );

    const openBtn = screen.getByRole('button', {
      name: 'Open navigation menu',
    });
    await user.click(openBtn);

    expect(
      screen.getByRole('dialog', { name: 'Navigation menu' }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: 'Navigation menu' }),
    ).not.toBeInTheDocument();
  });

  it('supports custom linkComponent for framework SPA routing', () => {
    function CustomLink({
      href,
      children,
      ...props
    }: React.ComponentProps<'a'> & { href: string }) {
      return (
        <a data-custom-router="true" href={href} {...props}>
          {children}
        </a>
      );
    }

    render(
      <ThemeProvider defaultTheme="light">
        <RoleSidebarShell
          workspaceLabel="Coordinator workspace"
          navItems={adminNav}
          linkComponent={CustomLink}
        >
          <p>Content</p>
        </RoleSidebarShell>
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'data-custom-router',
      'true',
    );
  });
});

describe('StudentTopNavShell', () => {
  it('renders top bar navigation, ThemeToggle, user avatar, and sign-out', () => {
    render(
      <ThemeProvider defaultTheme="light">
        <StudentTopNavShell
          navItems={studentNav}
          user={{
            name: 'Deniz Aydın',
            subtitle: 'Student',
            initials: 'DA',
          }}
          onSignOut={() => undefined}
        >
          <h1>Program Outcome profile</h1>
        </StudentTopNavShell>
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: 'PO profile' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('Deniz Aydın')).toBeInTheDocument();
    expect(screen.getByText('DA')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument();
  });
});
