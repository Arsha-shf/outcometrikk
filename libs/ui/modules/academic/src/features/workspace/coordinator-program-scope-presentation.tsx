import { useId, type ReactNode } from 'react';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import type { CoordinatorWorkspace } from './api';

type CoordinatorProgram = CoordinatorWorkspace['programs'][number];

export function CoordinatorProgramsEmptyState({
  description,
}: {
  description: string;
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>No authorized programs</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function CoordinatorProgramScopeToolbar({
  programs,
  activeProgramId,
  onProgramChange,
  children,
}: {
  programs: CoordinatorProgram[];
  activeProgramId: string;
  onProgramChange: (programId: string) => void;
  children: ReactNode;
}) {
  const programSelectId = useId();

  return (
    <div className="flex flex-wrap items-end justify-between gap-4 rounded-[var(--radius-card,10px)] border border-border bg-card p-4 shadow-[var(--shadow-sm)]">
      <Field className="min-w-[260px] max-w-md flex-1">
        <FieldLabel htmlFor={programSelectId}>Program scope</FieldLabel>
        <NativeSelect
          id={programSelectId}
          value={activeProgramId}
          onChange={(event) => onProgramChange(event.currentTarget.value)}
        >
          {programs.map((program) => (
            <NativeSelectOption key={program.id} value={program.id}>
              {program.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      {children}
    </div>
  );
}
