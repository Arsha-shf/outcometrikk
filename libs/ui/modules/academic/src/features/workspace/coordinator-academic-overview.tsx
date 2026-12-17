'use client';

import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@outcometrik/ui';
import { useRoleAccess } from '../role-access';
import { ProgramOutcomeSets, SyllabusWorkspace } from '../syllabus/components';
import { getCoordinatorWorkspace, type CoordinatorWorkspace } from './api';
import { RosterCsvImportDialog } from './roster-import';

function CoordinatorProgramCard({
  program,
  offerings,
  students,
}: {
  program: CoordinatorWorkspace['programs'][number];
  offerings: CoordinatorWorkspace['offerings'];
  students: CoordinatorWorkspace['students'];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{program.label}</CardTitle>
        <CardDescription>{program.department}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ProgramOutcomeSets program={program.id} />
        <section>
          <h3 className="mb-2 font-medium">Offerings</h3>
          {offerings.length > 0 ? (
            <ul className="space-y-2">
              {offerings.map((offering) => (
                <li
                  key={offering.id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span>
                    {offering.label} · {offering.term}
                  </span>
                  <Badge variant="outline">{offering.enrolled} enrolled</Badge>
                  <div className="flex flex-wrap items-center gap-2">
                    <RosterCsvImportDialog
                      offeringId={offering.id}
                      offeringLabel={`${offering.label} · ${offering.term}`}
                    />
                    <SyllabusWorkspace
                      offering={offering.id}
                      programId={program.id}
                      canDraft
                      canApprove
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No offerings yet.</p>
          )}
        </section>
        <section>
          <h3 className="mb-2 font-medium">Students</h3>
          {students.length > 0 ? (
            <ul className="divide-y">
              {students.map((student) => (
                <li
                  key={`${student.id}-${student.program_id}`}
                  className="flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span>
                    {student.first_name || student.last_name
                      ? `${student.first_name} ${student.last_name}`.trim()
                      : student.username}{' '}
                    · {student.student_number}
                  </span>
                  <Badge variant="outline">{student.membership_status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No program members yet.
            </p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

/**
 * Program coordinator overview listing authorized programs, PO sets,
 * section offerings, roster imports, and enrolled students.
 */
export function CoordinatorAcademicOverview({
  children,
  embedded = false,
}: {
  children?: ReactNode;
  embedded?: boolean;
}) {
  const { allowed } = useRoleAccess('program-coordinator');
  const workspace = useQuery({
    queryKey: ['academic', 'coordinator'],
    queryFn: ({ signal }) => getCoordinatorWorkspace(signal),
    enabled: allowed,
  });

  if (!allowed) return null;
  if (workspace.isPending) {
    return (
      <p
        className={
          embedded ? 'text-sm text-muted-foreground' : 'mx-auto max-w-5xl p-8'
        }
        role="status"
      >
        Loading program roster…
      </p>
    );
  }
  if (workspace.isError) {
    return (
      <p
        className={
          embedded ? 'text-sm text-destructive' : 'mx-auto max-w-5xl p-8'
        }
        role="alert"
      >
        {errorMessage(workspace.error)}
      </p>
    );
  }

  return (
    <section
      className={
        embedded
          ? 'flex w-full flex-col gap-6'
          : 'mx-auto flex w-full max-w-5xl flex-col gap-4 px-8 pt-8'
      }
      aria-labelledby="program-roster-title"
    >
      {workspace.data.programs.length > 0 && (
        <>
          <h2
            id="program-roster-title"
            className="text-lg font-semibold tracking-tight"
          >
            Academic roster
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {workspace.data.programs.map((program) => (
              <CoordinatorProgramCard
                key={program.id}
                program={program}
                offerings={workspace.data.offerings.filter(
                  (offering) => offering.program_id === program.id,
                )}
                students={workspace.data.students.filter(
                  (student) => student.program_id === program.id,
                )}
              />
            ))}
          </div>
        </>
      )}
      {children}
    </section>
  );
}
