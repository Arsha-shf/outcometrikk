import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  BarChart3Icon,
  BookOpenIcon,
  LayoutDashboardIcon,
  UsersIcon,
} from 'lucide-react';
import { RoleSidebarShell, StudentTopNavShell } from './index';

const meta: Meta<typeof RoleSidebarShell> = {
  title: 'Core/AppShell',
  component: RoleSidebarShell,
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof RoleSidebarShell>;

export const SidebarWorkspace: Story = {
  render: () => (
    <RoleSidebarShell
      workspaceLabel="Administrator workspace"
      brandSubtitle="Engineering"
      navItems={[
        {
          id: 'overview',
          label: 'Overview',
          href: '#overview',
          icon: <LayoutDashboardIcon />,
          active: true,
        },
        {
          id: 'catalog',
          label: 'Academic catalog',
          href: '#catalog',
          icon: <BookOpenIcon />,
          badge: '12',
        },
        {
          id: 'people',
          label: 'People & access',
          href: '#people',
          icon: <UsersIcon />,
        },
      ]}
      user={{
        name: 'System Administrator',
        subtitle: 'Institution Admin',
        initials: 'SA',
      }}
      onSignOut={() => {}}
    >
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Workspace Overview</h1>
        <p className="text-sm text-muted-foreground">
          Collapsible sidebar shell with Radix Dialog mobile drawer.
        </p>
      </div>
    </RoleSidebarShell>
  ),
};

export const StudentTopNav: Story = {
  render: () => (
    <StudentTopNavShell
      navItems={[
        {
          id: 'profile',
          label: 'PO profile',
          href: '#profile',
          icon: <BarChart3Icon />,
          active: true,
        },
        {
          id: 'courses',
          label: 'My courses',
          href: '#courses',
          icon: <BookOpenIcon />,
        },
      ]}
      user={{ name: 'Ada Lovelace', subtitle: 'Student', initials: 'AL' }}
      onSignOut={() => {}}
    >
      <h1 className="text-2xl font-semibold">Program Outcome Profile</h1>
    </StudentTopNavShell>
  ),
};
