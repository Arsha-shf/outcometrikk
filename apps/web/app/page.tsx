'use client';

import Link from 'next/link';
import { defaultDashboard, SessionMenu, useSession } from '@outcometrik/access';
import { useHealthQuery } from '@outcometrik/system';
import {
  Badge,
  BrandCrest,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusDot,
} from '@outcometrik/ui';

export default function Home() {
  const health = useHealthQuery();
  const session = useSession();
  const roles = new Set(
    session.data?.roles.map((assignment) => assignment.role),
  );
  const dashboards = [
    ...(session.data?.scopes.some((scope) => scope.kind === 'institution')
      ? [{ label: 'Institution administrator', href: '/admin' }]
      : []),
    ...(roles.has('program-coordinator')
      ? [{ label: 'Program coordinator', href: '/coordinator' }]
      : []),
    ...(roles.has('instructor')
      ? [{ label: 'Instructor', href: '/instructor' }]
      : []),
    ...(roles.has('student') ? [{ label: 'Student', href: '/student' }] : []),
  ];

  const healthVariant = health.isFetching
    ? 'info'
    : health.isError
      ? 'danger'
      : 'success';

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-6 pb-20 outline-none sm:px-6"
      >
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <BrandCrest linkComponent={Link} />
          <nav
            aria-label="Primary navigation"
            className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground"
          >
            <a
              href="#status"
              className="transition-colors hover:text-foreground"
            >
              System status
            </a>
            <SessionMenu />
          </nav>
        </header>

        <section
          className="max-w-2xl py-8 sm:py-14"
          aria-labelledby="page-title"
        >
          <p className="text-xs font-semibold tracking-wide text-primary">
            Outcome measurement workspace
          </p>
          <h1
            id="page-title"
            className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-5xl"
          >
            Outcometrik
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            A role-aware workspace for your institution, courses, and learning
            outcomes.
          </p>
        </section>

        <Card id="status" aria-labelledby="status-title">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-primary">Connection</p>
              <CardTitle id="status-title" className="text-xl">
                API availability
              </CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <StatusDot
                  variant={healthVariant}
                  label=""
                  aria-hidden="true"
                />
                <p
                  role="status"
                  aria-live="polite"
                  aria-busy={health.isFetching}
                  className="text-sm font-medium text-foreground"
                >
                  {health.message}
                </p>
              </div>
              <Button
                onClick={() => void health.refetch()}
                disabled={health.isFetching}
              >
                {health.isFetching ? 'Checking…' : 'Check again'}
              </Button>
            </div>
          </CardHeader>
        </Card>

        <Card id="workspace" aria-labelledby="workspace-title">
          <CardHeader>
            <p className="text-xs font-semibold text-primary">Your workspace</p>
            <h2
              id="workspace-title"
              className="text-xl leading-snug font-semibold tracking-tight text-card-foreground"
            >
              {session.data?.user
                ? `Welcome, ${session.data.user.first_name || session.data.user.username}.`
                : 'Choose a dashboard to get started.'}
            </h2>
            <CardDescription>
              {session.data?.user
                ? 'Select an assigned role workspace below.'
                : 'Sign in to access institution, coordinator, instructor, or student tools.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {session.isPending ? (
              <p role="status" className="text-sm text-muted-foreground">
                Loading your roles…
              </p>
            ) : dashboards.length > 0 ? (
              <nav
                aria-label="Available dashboards"
                className="flex flex-wrap gap-3"
              >
                {dashboards.map((dashboard) => (
                  <Button asChild key={dashboard.href}>
                    <Link href={dashboard.href}>{dashboard.label}</Link>
                  </Button>
                ))}
              </nav>
            ) : (
              <p className="text-sm text-muted-foreground">
                {session.data?.user
                  ? 'No dashboard is assigned to this account yet. Contact your institution administrator.'
                  : 'Sign in to see the dashboards assigned to your account.'}
              </p>
            )}
            {session.data?.user && (
              <div className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
                <span>Default view:</span>
                <Badge variant="secondary">
                  {defaultDashboard(session.data)}
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
