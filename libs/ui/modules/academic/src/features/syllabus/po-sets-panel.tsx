'use client';

import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  NativeSelect,
  TableSkeleton,
  ErrorState,
} from '@outcometrik/ui';
import {
  changeProgramOutcomeSet,
  getProgramOutcomes,
  getProgramOutcomeSets,
  type ProgramOutcomeSet,
} from './api';

export function ProgramOutcomeSets({ program }: { program: string }) {
  const client = useQueryClient();
  const key = ['academic', 'po-sets', program];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getProgramOutcomeSets(program, signal),
  });
  const mutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: object }) =>
      changeProgramOutcomeSet(path, body),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    mutation.mutate({
      path: '',
      body: {
        program,
        version: Number(data.get('version')),
        effective_date: data.get('effective_date'),
        source_reference: data.get('source_reference'),
      },
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-medium">Program outcome sets</h3>
      {query.isPending && (
        <TableSkeleton label="Loading outcome sets…" columns={3} />
      )}
      {query.isError && (
        <ErrorState
          title="Unable to load outcomes"
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      )}
      {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
      {query.data?.length === 0 && (
        <p>
          No outcome sets yet. An active set is required to create a syllabus.
        </p>
      )}
      {query.data?.map((set) => (
        <OutcomeSetEditor
          key={set.id}
          set={set}
          onActivated={() => client.invalidateQueries({ queryKey: key })}
        />
      ))}
      <Card className="gap-0 overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
          <CardTitle>Register outcome set</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={create} className="flex flex-col gap-3">
            <FieldGroup>
              <Field>
                <FieldLabel>
                  Version
                  <Input name="version" type="number" min="1" required />
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel>
                  Effective date
                  <Input name="effective_date" type="date" required />
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel>
                  Source reference
                  <Input name="source_reference" required />
                </FieldLabel>
              </Field>
            </FieldGroup>
            <Button type="submit" disabled={mutation.isPending}>
              Register outcome set
            </Button>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}

function OutcomeSetEditor({
  set,
  onActivated,
}: {
  set: ProgramOutcomeSet;
  onActivated: () => void;
}) {
  const client = useQueryClient();
  const key = ['academic', 'po-set-outcomes', set.id];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getProgramOutcomes(set.id, signal),
  });
  const mutation = useMutation({
    mutationFn: ({
      path,
      body,
      method,
    }: {
      path: string;
      body?: object;
      method?: string;
    }) => changeProgramOutcomeSet(path, body, method),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: key });
      onActivated();
    },
  });
  const missing = Array.from({ length: 11 }, (_, i) => i + 1).filter(
    (number) => !query.data?.some((outcome) => outcome.code === `PO${number}`),
  );

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const order = Number(data.get('order'));
    mutation.mutate(
      {
        path: `${set.id}/outcomes/`,
        body: {
          code: `PO${order}`,
          order,
          label: data.get('label'),
          description: data.get('description'),
          source_reference: data.get('source_reference'),
        },
      },
      { onSuccess: () => form.reset() },
    );
  }

  return (
    <Card
      className="gap-0 overflow-hidden"
      aria-label={`Outcome set version ${set.version}`}
    >
      <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
        <CardTitle>
          Version {set.version} ·{' '}
          {set.active ? 'active' : set.activated_at ? 'retired' : 'draft'}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {set.effective_date} · {set.source_reference}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-5">
        {query.isPending && (
          <TableSkeleton label="Loading outcome definitions…" columns={3} />
        )}
        {query.isError && (
          <ErrorState
            title="Unable to load outcomes"
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        )}
        {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
        {query.data && (
          <>
            <p>{query.data.length} of 11 outcome definitions</p>
            <ul>
              {query.data.map((outcome) => (
                <li key={outcome.id}>
                  {set.activated_at ? (
                    <p>
                      {outcome.code}: {outcome.label} — {outcome.description} (
                      {outcome.source_reference})
                    </p>
                  ) : (
                    <form
                      className="flex flex-col gap-2 border-b py-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        mutation.mutate({
                          path: `${set.id}/outcomes/${outcome.id}/`,
                          method: 'PATCH',
                          body: {
                            label: data.get('label'),
                            description: data.get('description'),
                            source_reference: data.get('source_reference'),
                          },
                        });
                      }}
                    >
                      <h5 className="font-medium">Edit {outcome.code}</h5>
                      <FieldGroup>
                        <Field>
                          <FieldLabel>
                            Label
                            <Input
                              name="label"
                              defaultValue={outcome.label}
                              required
                            />
                          </FieldLabel>
                        </Field>
                        <Field>
                          <FieldLabel>
                            Description
                            <Input
                              name="description"
                              defaultValue={outcome.description}
                              required
                            />
                          </FieldLabel>
                        </Field>
                        <Field>
                          <FieldLabel>
                            Source reference
                            <Input
                              name="source_reference"
                              defaultValue={outcome.source_reference}
                              required
                            />
                          </FieldLabel>
                        </Field>
                      </FieldGroup>
                      <Button type="submit" disabled={mutation.isPending}>
                        Save {outcome.code}
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        {query.data && !set.activated_at && missing.length > 0 && (
          <form onSubmit={add} className="flex flex-col gap-3">
            <h5 className="font-medium">Add outcome definition</h5>
            <FieldGroup>
              <Field>
                <FieldLabel>
                  Outcome
                  <NativeSelect name="order">
                    {missing.map((number) => (
                      <option key={number} value={number}>
                        PO{number}
                      </option>
                    ))}
                  </NativeSelect>
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel>
                  Label
                  <Input name="label" required />
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel>
                  Description
                  <Input name="description" required />
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel>
                  Source reference
                  <Input name="source_reference" required />
                </FieldLabel>
              </Field>
            </FieldGroup>
            <Button type="submit" disabled={mutation.isPending}>
              Add definition
            </Button>
          </form>
        )}
        {query.data && !set.activated_at && missing.length === 0 && (
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate({ path: `${set.id}/activate/` })}
          >
            Activate version {set.version}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
