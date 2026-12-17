'use client';

import type { FormEvent } from 'react';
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
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import { createCatalogRecord, type CatalogResource } from './api';
import {
  CATALOG_RESOURCES,
  CATALOG_SELECT_VALUES,
  defaultFor,
  fieldsFor,
  optionsFor,
  type CatalogData,
} from './catalog-schema';

/**
 * Dynamic creation form for institution academic catalog resources.
 */
export function CatalogRecordForm({
  resource,
  institutionId,
  data,
  onSaved,
}: {
  resource: CatalogResource;
  institutionId: string;
  data: CatalogData;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (body: Record<string, string | number>) =>
      createCatalogRecord(resource, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['academic-catalog'] });
      onSaved();
    },
  });
  const optionFields = optionsFor(resource, data);
  const fields = fieldsFor(resource);
  const selected = CATALOG_RESOURCES.find((item) => item.id === resource);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, string | number> = {};
    for (const [name, value] of form.entries()) {
      if (typeof value !== 'string' || value === '') continue;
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
    if (['departments', 'terms'].includes(resource)) {
      body.institution = institutionId;
    }
    create.mutate(body);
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
          return (
            <Field key={name}>
              <FieldLabel htmlFor={`catalog-${name}`}>{label}</FieldLabel>
              {isSelect ? (
                <NativeSelect
                  id={`catalog-${name}`}
                  name={name}
                  required
                  defaultValue={defaultFor(resource, name)}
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
                  type={type.replace(':optional', '')}
                  min={type === 'number' ? 1 : undefined}
                  required={!type.endsWith(':optional')}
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
        {create.isError && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to create record</AlertTitle>
            <AlertDescription>{errorMessage(create.error)}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={create.isPending}>
          {create.isPending
            ? 'Saving…'
            : `Create ${selected?.label.toLowerCase()}`}
        </Button>
      </FieldGroup>
    </form>
  );
}
