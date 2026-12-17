import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  DialogContent,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Skeleton,
  StatusBadge,
  StatusDot,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  THEME_COLORS,
  ThemeProvider,
  ThemeToggle,
  applyThemeToDocument,
  isThemePreference,
  resolveTheme,
} from '../index';

describe('Theme engine', () => {
  it('validates theme preferences and resolves system fallback', () => {
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
    expect(isThemePreference('sepia')).toBe(false);

    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('syncs data-theme, dark class, color-scheme, and theme-color meta', () => {
    const attrs = new Map<string, string>();
    const classes = new Set<string>();
    const style = { colorScheme: '' };
    let metaContent = '';
    const mockMeta = {
      name: '',
      get content() {
        return metaContent;
      },
      set content(value: string) {
        metaContent = value;
      },
    };
    const appended: unknown[] = [];
    const mockDoc = {
      documentElement: {
        setAttribute: (key: string, value: string) => attrs.set(key, value),
        classList: {
          toggle: (name: string, force?: boolean) => {
            if (force) classes.add(name);
            else classes.delete(name);
          },
        },
        style,
      },
      head: {
        appendChild: (node: unknown) => appended.push(node),
      },
      querySelector: () => (appended.length ? mockMeta : null),
      createElement: () => mockMeta,
    } as unknown as Document;

    applyThemeToDocument('dark', mockDoc);
    expect(attrs.get('data-theme')).toBe('dark');
    expect(classes.has('dark')).toBe(true);
    expect(style.colorScheme).toBe('dark');
    expect(metaContent).toBe(THEME_COLORS.dark);

    applyThemeToDocument('light', mockDoc);
    expect(attrs.get('data-theme')).toBe('light');
    expect(classes.has('dark')).toBe(false);
    expect(style.colorScheme).toBe('light');
    expect(metaContent).toBe(THEME_COLORS.light);
  });

  it('renders ThemeToggle inside ThemeProvider with accessible label', () => {
    render(
      <ThemeProvider defaultTheme="light">
        <ThemeToggle showLabel />
      </ThemeProvider>,
    );

    const toggle = screen.getByRole('button', { name: 'Switch to dark mode' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('Dark mode');
  });
});

describe('Status primitives', () => {
  it('renders StatusDot with 6px dot and label', () => {
    const { container } = render(
      <StatusDot variant="success" label="Published" />,
    );
    const dot = container.querySelector('[data-slot="status-dot"]');
    expect(dot).toHaveAttribute('data-variant', 'success');
    expect(screen.getByText('Published')).toBeInTheDocument();
  });

  it('renders generic StatusBadge variants and border styles', () => {
    const { container } = render(
      <StatusBadge variant="warning" borderStyle="dashed">
        Pending
      </StatusBadge>,
    );
    const badge = container.querySelector('[data-slot="status-badge"]');
    expect(badge).toHaveAttribute('data-variant', 'warning');
    expect(badge?.className).toContain('border-dashed');
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
});

describe('Table, Skeleton, Empty, and Alert primitives', () => {
  it('renders Table with scrollbar-gutter, sticky header, and numeric cells', () => {
    const { container } = render(
      <Table>
        <TableHeader sticky>
          <TableRow>
            <TableHead>Program outcome</TableHead>
            <TableHead numeric>Attainment</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>PO1</TableCell>
            <TableCell numeric>84.2%</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(
      container.querySelector('[data-slot="table-container"]')?.className,
    ).toContain('[scrollbar-gutter:stable]');
    expect(
      container.querySelector('[data-slot="table-header"]')?.className,
    ).toContain('sticky top-0');
    expect(
      container.querySelector('[data-slot="table-cell"][data-numeric="true"]')
        ?.className,
    ).toContain('tabular-nums_slashed-zero');
  });

  it('renders Skeleton with reduced-motion support', () => {
    const { container } = render(<Skeleton className="h-4 w-24" />);
    expect(
      container.querySelector('[data-slot="skeleton"]')?.className,
    ).toContain('motion-reduce:animate-none');
  });

  it('renders compound Empty and Alert with AlertAction', () => {
    render(
      <>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <span aria-hidden="true">!</span>
            </EmptyMedia>
            <EmptyTitle>No offerings yet</EmptyTitle>
            <EmptyDescription>
              Create a course offering to start mapping outcomes.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button>Create offering</Button>
          </EmptyContent>
        </Empty>

        <Alert variant="destructive">
          <AlertTitle>Weight validation failed</AlertTitle>
          <AlertDescription>
            Row LO2 exceeds 100% total weight.
          </AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm">
              Try again
            </Button>
          </AlertAction>
        </Alert>
      </>,
    );

    expect(screen.getByText('No offerings yet')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create offering' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Weight validation failed',
    );
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
  });

  it('enforces varied radii tokens across inputs, buttons, and cards without transition-all', () => {
    const { container } = render(
      <>
        <Button>Save</Button>
        <Input aria-label="Course code" />
        <Card>Body</Card>
      </>,
    );

    const button = screen.getByRole('button', { name: 'Save' });
    const input = screen.getByLabelText('Course code');
    const card = container.querySelector('[data-slot="card"]');

    expect(button.className).toContain('--radius-input');
    expect(button.className).not.toContain('transition-all');
    expect(input.className).toContain('--radius-input');
    expect(card?.className).toContain('--radius-card');
    expect(DialogContent).toBeDefined();
  });
});

describe('Institutional Navy & Gold design tokens contract', () => {
  const globalsCss = readFileSync(
    resolve(process.cwd(), '../../../apps/web/app/globals.css'),
    'utf8',
  );
  const tokensCss = readFileSync(
    resolve(process.cwd(), 'src/styles/tokens.css'),
    'utf8',
  );

  it('registers Tailwind @source for ui/core and all domain modules in globals.css', () => {
    expect(globalsCss).toContain("@source '../../../libs/ui/core/src';");
    expect(globalsCss).toContain(
      "@source '../../../libs/ui/modules/access/src';",
    );
    expect(globalsCss).toContain(
      "@source '../../../libs/ui/modules/academic/src';",
    );
    expect(globalsCss).toContain(
      "@source '../../../libs/ui/modules/reports/src';",
    );
    expect(globalsCss).toContain(
      "@source '../../../libs/ui/modules/system/src';",
    );
  });

  it('uses OKLCH hue 254 navy + hue 78 gold tokens, P3 step-up, and avoids forbidden anti-patterns', () => {
    expect(tokensCss).toContain('oklch(97.8% 0.006 254)');
    expect(tokensCss).toContain('oklch(14.5% 0.022 254)');
    expect(tokensCss).toContain('oklch(74.5% 0.145 78)');
    expect(tokensCss).toContain('@media (color-gamut: p3)');
    expect(tokensCss).toContain('Plus Jakarta Sans');
    expect(tokensCss).toContain('IBM Plex Mono');
    expect(tokensCss).not.toMatch(/Arial/i);
    expect(tokensCss).not.toMatch(/transition:\s*all/i);
    expect(tokensCss).not.toMatch(/text-transform:\s*uppercase/i);
  });
});
