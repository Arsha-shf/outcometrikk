'use client';

import Link from 'next/link';
import { defaultDashboard, SessionMenu, useSession } from '@outcometrik/access';
import { BrandCrest, Button } from '@outcometrik/ui';
import { GradeTraceStory } from './_components/grade-trace-story';
import { ROLES, RoleEntryPoints } from './_components/role-entry-points';

export default function Home() {
  const session = useSession();
  const user = session.data?.user;
  const home = session.data ? defaultDashboard(session.data) : '/';
  const homeRole = ROLES.find((entry) => `/${entry.role}` === home);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 pt-6 pb-20 outline-none sm:px-6"
      >
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <BrandCrest linkComponent={Link} />
          <SessionMenu />
        </header>

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="flex min-w-0 flex-col gap-10">
            <section aria-labelledby="page-title" className="pt-2 sm:pt-8">
              <h1
                id="page-title"
                className="text-4xl font-semibold tracking-tight sm:text-5xl"
              >
                Outcometrik
              </h1>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground">
                See how course grades add up to program outcomes, with the
                evidence behind every number.
              </p>
              <div className="mt-6 min-h-9">
                {!session.isPending && (
                  <Button asChild>
                    <Link href={user ? home : '/login'}>
                      {!user
                        ? 'Sign in'
                        : homeRole
                          ? `Open ${homeRole.label.toLowerCase()} workspace`
                          : 'Switch account'}
                    </Link>
                  </Button>
                )}
              </div>
            </section>

            <section
              id="roles"
              aria-labelledby="roles-title"
              className="space-y-3"
            >
              <div>
                <h2
                  id="roles-title"
                  className="text-xl font-semibold tracking-tight"
                >
                  {user
                    ? `Welcome, ${user.first_name || user.username}`
                    : 'Choose your role'}
                </h2>
                <p role="status" className="text-sm text-muted-foreground">
                  {session.isPending
                    ? 'Checking your sign-in…'
                    : session.isError
                      ? 'We could not check your sign-in. You can still sign in below.'
                      : !user
                        ? 'Pick where you work. You will sign in first.'
                        : homeRole
                          ? 'These are the workspaces for your account.'
                          : 'No workspace is assigned yet. Ask your institution administrator.'}
                </p>
              </div>
              <RoleEntryPoints
                session={session.data}
                pending={session.isPending}
              />
            </section>
          </div>
          <GradeTraceStory />
        </div>
      </main>
    </>
  );
}
