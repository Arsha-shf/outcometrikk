'use client';

import type { FormEvent } from 'react';
import {
  Button,
  Field,
  FieldLabel,
  Input,
  NativeSelect,
} from '@outcometrik/ui';
import type { Assessment, Outcome } from './api';

/** Compact inline form for adding or editing a course learning outcome. */
export function OutcomeForm({
  value,
  save,
  pending,
}: {
  value?: Outcome;
  save: (data: object) => void;
  pending: boolean;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({
      code: data.get('code'),
      title: data.get('title'),
      description: data.get('description'),
      order: Number(data.get('order')),
    });
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-2.5 rounded-[var(--radius-input,6px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--muted))]/40 p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h5 className="text-xs font-semibold text-foreground">
          {value ? `Edit ${value.code}` : 'Add learning outcome'}
        </h5>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {value ? 'Save outcome' : 'Add outcome'}
        </Button>
      </div>
      <label className="text-xs">Title <input name="title" maxLength={255} defaultValue={value?.title} className="rounded-md border bg-background px-2 py-1" /></label>

      <div className="grid gap-2 sm:grid-cols-12">
        <Field className="sm:col-span-3">
          <FieldLabel className="text-[11px]">
            Code
            <Input
              name="code"
              required
              maxLength={32}
              defaultValue={value?.code}
              className="h-7 text-xs"
            />
          </FieldLabel>
        </Field>
        <Field className="sm:col-span-7">
          <FieldLabel className="text-[11px]">
            Description
            <Input
              name="description"
              required
              defaultValue={value?.description}
              className="h-7 text-xs"
            />
          </FieldLabel>
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel className="text-[11px]">
            Order
            <Input
              name="order"
              type="number"
              min="0"
              required
              defaultValue={value?.order}
              className="tabular-mono h-7 text-xs"
            />
          </FieldLabel>
        </Field>
      </div>
    </form>
  );
}

const ASSESSMENT_KINDS = [
  'exam',
  'homework',
  'project',
  'quiz',
  'lab',
  'other',
] as const;

/** Compact inline form for adding or editing a graded assessment. */
export function AssessmentForm({
  value,
  save,
  pending,
}: {
  value?: Assessment;
  save: (data: object) => void;
  pending: boolean;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({
      code: data.get('code'),
      kind: data.get('kind'),
      name: data.get('name'),
      due_date: data.get('due_date') || null,
      is_released: data.has('is_released'),
      order: Number(data.get('order')),
      max_points: data.get('max_points'),
      is_required: data.has('is_required'),
      is_active: data.has('is_active'),
    });
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-2.5 rounded-[var(--radius-input,6px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-tray,var(--muted))]/40 p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h5 className="text-xs font-semibold text-foreground">
          {value ? `Edit ${value.code}` : 'Add assessment'}
        </h5>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {value ? 'Save assessment' : 'Add assessment'}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label>Name <input name="name" maxLength={255} defaultValue={value?.name} className="rounded-md border bg-background px-2 py-1" /></label>
        <label>Due date <input type="date" name="due_date" defaultValue={value?.due_date ?? ''} className="rounded-md border bg-background px-2 py-1" /></label>
        <label><input type="checkbox" name="is_released" defaultChecked={value?.is_released} /> Released</label>
      </div>

      <div className="grid gap-2 sm:grid-cols-12">
        <Field className="sm:col-span-3">
          <FieldLabel className="text-[11px]">
            Code
            <Input
              name="code"
              required
              maxLength={32}
              defaultValue={value?.code}
              className="h-7 text-xs"
            />
          </FieldLabel>
        </Field>
        <Field className="sm:col-span-3">
          <FieldLabel className="text-[11px]">
            Kind
            <NativeSelect
              name="kind"
              defaultValue={value?.kind ?? 'exam'}
              className="h-7 text-xs"
            >
              {ASSESSMENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {kind}
                </option>
              ))}
            </NativeSelect>
          </FieldLabel>
        </Field>
        <Field className="sm:col-span-3">
          <FieldLabel className="text-[11px]">
            Order
            <Input
              name="order"
              type="number"
              min="0"
              required
              defaultValue={value?.order}
              className="tabular-mono h-7 text-xs"
            />
          </FieldLabel>
        </Field>
        <Field className="sm:col-span-3">
          <FieldLabel className="text-[11px]">
            Maximum points
            <Input
              name="max_points"
              type="number"
              min="0.01"
              step="0.01"
              required
              defaultValue={value?.max_points}
              className="tabular-mono h-7 text-xs"
            />
          </FieldLabel>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            name="is_required"
            defaultChecked={value?.is_required ?? true}
            className="size-3.5 accent-primary"
          />
          Required
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={value?.is_active ?? true}
            className="size-3.5 accent-primary"
          />
          Active
        </label>
      </div>
    </form>
  );
}
