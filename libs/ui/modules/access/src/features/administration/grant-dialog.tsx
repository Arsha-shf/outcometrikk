'use client';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Button,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import { assignAccess, getDashboard } from './api';
import type { Dashboard } from './types';
import { FormError, Modal } from './forms';
import { useDebouncedValue } from './use-debounced-value';

const personName = (person: Dashboard['users'][number]) =>
  [person.first_name, person.last_name].filter(Boolean).join(' ') ||
  person.username;

/** Grants exactly one capability in one exact program or offering scope. */
export function GrantCapabilityDialog({
  data,
  onSaved,
  onClose,
}: {
  data: Dashboard;
  onSaved: () => void;
  onClose: () => void;
}) {
  const scopes = data.scopes.filter((scope) => scope.kind !== 'institution');
  const [search, setSearch] = useState('');
  const [personId, setPersonId] = useState('');
  const [capability, setCapability] = useState(data.capabilities[0] ?? '');
  const [scopeId, setScopeId] = useState(scopes[0]?.id ?? '');
  const query = useDebouncedValue(search.trim(), 300);
  const people = useQuery({
    queryKey: [
      'institution-admin',
      data.scope_id,
      query,
      1,
      '',
      'grant-picker',
    ],
    queryFn: ({ signal }) => getDashboard(data.scope_id, query, 1, signal),
    placeholderData: (previous) => previous,
  });
  const candidates = people.data?.users ?? data.users;
  const person = candidates.find((item) => String(item.id) === personId);
  const grant = useMutation({
    mutationFn: () =>
      assignAccess({ user: Number(personId), scope: scopeId, capability }),
    onSuccess: onSaved,
  });
  const ready = Boolean(person && capability && scopeId);
  return (
    <Modal title="Grant capability" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) grant.mutate();
        }}
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="grant-search">Find a person</FieldLabel>
            <Input
              id="grant-search"
              placeholder="Search by name, email or username…"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="grant-person">Person</FieldLabel>
            <NativeSelect
              id="grant-person"
              required
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
            >
              <NativeSelectOption value="">
                {candidates.length ? 'Choose a person…' : 'No matching people'}
              </NativeSelectOption>
              {candidates.map((item) => (
                <NativeSelectOption key={item.id} value={String(item.id)}>
                  {personName(item)} · {item.username}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="grant-capability">Capability</FieldLabel>
            <NativeSelect
              id="grant-capability"
              required
              value={capability}
              onChange={(e) => setCapability(e.target.value)}
            >
              {data.capabilities.map((code) => (
                <NativeSelectOption key={code} value={code}>
                  {code}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="grant-scope">Exact scope</FieldLabel>
            <NativeSelect
              id="grant-scope"
              required
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
            >
              {scopes.map((scope) => (
                <NativeSelectOption key={scope.id} value={scope.id}>
                  {scope.label} · {scope.kind}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>
              The capability applies only in this scope and does not change the
              person&apos;s role.
            </FieldDescription>
          </Field>
          {grant.isError && <FormError error={grant.error} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!ready || grant.isPending}>
              {grant.isPending ? 'Granting…' : 'Grant capability'}
            </Button>
          </div>
        </FieldGroup>
      </form>
    </Modal>
  );
}
