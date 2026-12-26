'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  MultiSelectCombobox,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import {
  createCatalogRecord,
  updateCatalogRecord,
  type CatalogResource,
  type CatalogRow,
} from './api';
import { linkedProgramIds, syncProgramLinks } from './program-links';
import {
  CATALOG_RESOURCES,
  CATALOG_SELECT_VALUES,
  defaultFor,
  fieldsFor,
  immutableFieldsFor,
  optionsFor,
  type CatalogData,
} from './catalog-schema';

/**
 * Dynamic create and edit form for institution academic catalog resources.
 */
export function CatalogRecordForm({
  resource,
  institutionId,
  data,
  onSaved,
  record,
  onPendingChange,
}: {
  resource: CatalogResource;
  institutionId: string;
  data: CatalogData;
  onSaved: () => void;
  record?: CatalogRow;
  onPendingChange?: (pending: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [programs, setPrograms] = useState(() =>
    record ? linkedProgramIds(data['program-courses'], record.id) : [],
  );
  // Remembers a course that saved while its links failed, so a retry
  // updates it instead of creating a duplicate.
  const [savedId, setSavedId] = useState(record?.id);
  const isEditing = Boolean(record || savedId);
  const save = useMutation({
    mutationFn: async (body: Record<string, string | number>) => {
      const saved = savedId
        ? await updateCatalogRecord(resource, savedId, body)
        : await createCatalogRecord(resource, body);
      const nextId = String(saved.id);
      setSavedId(nextId);
      if (resource === 'courses') {
        await syncProgramLinks(nextId, programs);
      }
    },
    onMutate: () => onPendingChange?.(true),
    onSuccess: onSaved,
    onSettled: () => {
      onPendingChange?.(false);
      void queryClient.invalidateQueries({ queryKey: ['academic-catalog'] });
    },
  });
  // The API rejects changes to these after creation.
  const locked = isEditing ? immutableFieldsFor(resource) : [];
  const optionFields = optionsFor(resource, data).filter(
    (field) => !locked.includes(field.name),
  );
  const fields = fieldsFor(resource);
  const initialValue = (name: string) =>
    record
      ? String(record[name] ?? '').slice(
          0,
          name.endsWith('_at') ? 10 : undefined,
        )
      : defaultFor(resource, name);
  const selected = CATALOG_RESOURCES.find((item) => item.id === resource);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = new FormData(event.currentTarget);
    const body: Record<string, string | number> = {};
    for (const [name, value] of form.entries()) {
      if (typeof value !== 'string' || value === '' || locked.includes(name)) {
        continue;
      }
      body[name] = [
        'year',
        'ects',
        'credits',
        'user',
        'attempt_number',
      ].includes(name)
        ? Number(value)
        : value;
    }
    if (!isEditing && ['departments', 'terms'].includes(resource)) {
      body.institution = institutionId;
    }
    save.mutate(body);
  }

  return (
    <form onSubmit={submit}>
      <FieldGroup>
        <p className="text-sm text-muted-foreground">{selected?.description}</p>
        {optionFields.map((field) => (
          <Field key={field.name}>
            <FieldLabel htmlFor={`catalog-${field.name}`}>
              {field.label}
            </FieldLabel>
            {field.options.length === 0 &&
            ['institution'].includes(field.name) ? (
              <Input
                id={`catalog-${field.name}`}
                value={institutionId}
                readOnly
              />
            ) : (
              <NativeSelect
                id={`catalog-${field.name}`}
                name={field.name}
                required={!(field as { optional?: boolean }).optional}
                defaultValue=""
              >
                <NativeSelectOption value="">
                  Choose {field.label.toLowerCase()}
                </NativeSelectOption>
                {field.options.map((option) => (
                  <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>
        ))}
        {fields.map(([name, label, type]) => {
          const isSelect = type.startsWith('select:');
          const selectKey = type.split(':')[1];
          const isLocked = locked.includes(name);
          return (
            <Field key={name}>
              <FieldLabel htmlFor={`catalog-${name}`}>{label}</FieldLabel>
              {isSelect ? (
                <NativeSelect
                  id={`catalog-${name}`}
                  name={name}
                  required
                  disabled={isLocked}
                  defaultValue={initialValue(name)}
                >
                  {CATALOG_SELECT_VALUES[selectKey].map((option) => (
                    <NativeSelectOption key={option.value} value={option.value}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  id={`catalog-${name}`}
                  name={name}
                  defaultValue={initialValue(name)}
                  type={type.replace(':optional', '')}
                  min={type === 'number' ? 1 : undefined}
                  required={!type.endsWith(':optional')}
                  disabled={isLocked}
                />
              )}
              {(name === 'user' || name === 'student') && (
                <FieldDescription>
                  Use the account ID shown by the account creation response.
                </FieldDescription>
              )}
            </Field>
          );
        })}
        {resource === 'courses' && (
          <Field>
            <FieldLabel htmlFor="catalog-programs">Programs</FieldLabel>
            <MultiSelectCombobox
              id="catalog-programs"
              label="Programs"
              placeholder="Choose programs"
              options={data.programs.map((program) => ({
                value: program.id,
                label: `${program.code} · ${program.title}`,
              }))}
              value={programs}
              onChange={setPrograms}
            />
          </Field>
        )}
        {save.isError && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to save record</AlertTitle>
            <AlertDescription>{errorMessage(save.error)}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending
            ? 'Saving…'
            : record
              ? 'Save changes'
              : `Create ${selected?.label.toLowerCase()}`}
        </Button>
      </FieldGroup>
    </form>
  );
}
