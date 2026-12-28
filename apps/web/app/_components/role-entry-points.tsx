import Link from 'next/link';
import {
  hasWorkspaceAccess,
  type WorkspaceRole,
  type Session,
} from '@outcometrik/access';

export const ROLES: readonly {
  role: WorkspaceRole;
  label: string;
  body: string;
}[] = [
  {
    role: 'student',
    label: 'Student',
    body: 'See your program outcomes and trace each one to your grades.',
  },
  {
    role: 'instructor',
    label: 'Instructor',
    body: 'Map assessments, enter grades and correct published scores.',
  },
  {
    role: 'coordinator',
    label: 'Program coordinator',
    body: 'Approve syllabi, publish results and review cohort attainment.',
  },
  {
    role: 'admin',
    label: 'Institution administrator',
    body: 'Manage people, roles, the academic catalog and the audit trail.',
  },
];

/** Signed out, each row signs in and returns to that workspace. */
export function RoleEntryPoints({
  session,
  pending,
}: {
  session: Session | undefined;
  pending: boolean;
}) {
  const signedIn = Boolean(session?.user);
  const entries = ROLES.map((entry) => ({
    ...entry,
    available: hasWorkspaceAccess(session, entry.role),
  })).sort((a, b) => Number(b.available) - Number(a.available));

  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {entries.map((entry) => {
        const href = entry.available
          ? `/${entry.role}`
          : `/login?next=%2F${entry.role}`;
        const open = !pending && (entry.available || !signedIn);
        const content = (
          <>
            <div className="min-w-0">
              <h3 className="text-base font-semibold">{entry.label}</h3>
              <p className="text-sm text-muted-foreground">{entry.body}</p>
            </div>
            {!pending && (
              <span
                className={`shrink-0 text-sm font-semibold ${
                  open ? 'text-primary' : 'font-normal text-muted-foreground'
                }`}
              >
                {entry.available
                  ? 'Open'
                  : signedIn
                    ? 'Not assigned'
                    : 'Sign in'}
              </span>
            )}
          </>
        );
        const layout = 'flex items-center justify-between gap-4 p-4 sm:px-5';
        return (
          <li key={entry.role}>
            {open ? (
              <Link
                href={href}
                className={`${layout} outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`}
              >
                {content}
              </Link>
            ) : (
              <div className={layout}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
