'use client';
import { ArrowRightIcon } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmailField,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FirstNameField,
  LastNameField,
  MultiSelectCombobox,
  NativeSelect,
  NativeSelectOption,
  NewPasswordField,
  Separator,
  UsernameField,
} from '@outcometrik/ui';
import { RoleField } from '../forms';
import { errorMessage } from '../session/api';
import {
  assignAccess,
  activateAccount,
  createAccount,
  revokeAccess,
} from './api';
import type { Dashboard, Person } from './types';

export function FormError({ error }: { error: unknown }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Unable to save changes</AlertTitle>
      <AlertDescription>{errorMessage(error)}</AlertDescription>
    </Alert>
  );
}
export function Modal({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={`max-h-[85vh] overflow-y-auto${wide ? ' max-w-3xl' : ''}`}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Manage accounts and access within your institution.
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function AccountForm({
  data,
  onSaved,
}: {
  data: Dashboard;
  onSaved: (created: { id: number; username: string }) => void;
}) {
  const [scopeId, setScopeId] = useState(
    data.scopes.find((s) => s.kind === 'offering')?.id ?? data.scope_id,
  );
  const [role, setRole] = useState('student');
  const scope = data.scopes.find((s) => s.id === scopeId);
  const roles = data.roles.filter((r) => r.scope_kind === scope?.kind);
  const selectedRole =
    roles.find((r) => r.slug === role)?.slug ?? roles[0]?.slug ?? '';
  const create = useMutation({ mutationFn: createAccount, onSuccess: onSaved });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    create.mutate({
      username: String(form.get('username')),
      email: String(form.get('email')),
      first_name: String(form.get('first_name')),
      last_name: String(form.get('last_name')),
      password: String(form.get('password')),
      scope: scopeId,
      role: selectedRole,
    });
  }
  return (
    <form onSubmit={submit}>
      <FieldGroup>
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <FirstNameField id="first-name" />
          <LastNameField id="last-name" />
        </FieldGroup>
        <EmailField
          id="account-email"
          label="Institution email"
          autoComplete="off"
        />
        <UsernameField id="account-username" autoComplete="off" />
        <NewPasswordField
          id="account-password"
          label="Initial password"
          aria-describedby="password-guidance"
        >
          <FieldDescription id="password-guidance">
            Use a strong, unique password of at least 8 characters. Share it
            through your institution’s secure channel.
          </FieldDescription>
        </NewPasswordField>
        <Field>
          <FieldLabel htmlFor="account-scope">Assign to</FieldLabel>
          <NativeSelect
            id="account-scope"
            value={scopeId}
            onChange={(e) => setScopeId(e.target.value)}
          >
            {data.scopes.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {s.label} · {s.kind}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <RoleField
          id="account-role"
          label="Initial role"
          roles={roles}
          value={selectedRole}
          onValueChange={setRole}
        />
        {!data.scopes.some((s) => s.kind === 'offering') && (
          <Alert>
            <AlertTitle>Set up a course offering first</AlertTitle>
            <AlertDescription>
              Student and instructor accounts need an academic offering. Create
              academic records through `/api/v1`; their access scopes will
              appear here automatically.
            </AlertDescription>
          </Alert>
        )}
        {create.isError && <FormError error={create.error} />}
        <Button type="submit" disabled={create.isPending || !selectedRole}>
          {create.isPending ? 'Creating account…' : 'Create account'}
        </Button>
      </FieldGroup>
    </form>
  );
}
export function resolveScopeForRole(
  scopes: Dashboard['scopes'],
  currentScopeId: string,
  role: Dashboard['roles'][number] | undefined,
) {
  if (!role) return currentScopeId;
  const currentScope = scopes.find((item) => item.id === currentScopeId);
  if (currentScope?.kind === role.scope_kind) return currentScopeId;
  return (
    scopes.find((item) => item.kind === role.scope_kind)?.id ?? currentScopeId
  );
}

export function resolveRoleForScope(
  roles: Dashboard['roles'],
  currentRoleSlug: string,
  nextScope: Dashboard['scopes'][number] | undefined,
) {
  if (!nextScope) return currentRoleSlug;
  const currentRole = roles.find((item) => item.slug === currentRoleSlug);
  if (currentRole?.scope_kind === nextScope.kind) return currentRoleSlug;
  return (
    roles.find((item) => item.scope_kind === nextScope.kind)?.slug ??
    currentRoleSlug
  );
}

export function AccessForm({
  data,
  person,
  initialKind = 'role',
  onSaved,
  onCancel,
}: {
  data: Dashboard;
  person: Person;
  initialKind?: 'role' | 'capability';
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [scopeId, setScopeId] = useState(
    data.scopes.find((s) => s.kind === 'offering')?.id ?? data.scope_id,
  );
  const [kind, setKind] = useState<string>(initialKind);
  const [selection, setSelection] = useState('');
  const [selectedCapabilities, setSelectedCapabilities] = useState<string[]>(
    [],
  );
  const scope = data.scopes.find((s) => s.id === scopeId);
  const options = data.roles.map((r) => ({ id: r.slug, label: r.name }));
  const selected =
    options.find((o) => o.id === selection)?.id ??
    data.roles.find((role) => role.scope_kind === scope?.kind)?.slug ??
    options[0]?.id ??
    '';
  const selectedRole = data.roles.find((role) => role.slug === selected);
  const roleForAssignment = data.roles.find((role) => role.slug === selected);
  const canAssign =
    kind === 'capability'
      ? selectedCapabilities.length > 0
      : roleForAssignment?.scope_kind === scope?.kind;
  const add = useMutation({ mutationFn: assignAccess, onSuccess: onSaved });
  const revoke = useMutation({
    mutationFn: ({ kind, id }: { kind: 'roles' | 'grants'; id: string }) =>
      revokeAccess(kind, id),
    onSuccess: onSaved,
  });
  const pending = add.isPending || revoke.isPending;
  const activate = useMutation({
    mutationFn: (password: string) => activateAccount(person.id, password),
    onSuccess: onSaved,
  });
  return (
    <div className="flex flex-col gap-6">
      {!person.is_active && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const password = new FormData(event.currentTarget).get(
              'activation-password',
            );
            if (typeof password === 'string') activate.mutate(password);
          }}
        >
          <FieldGroup>
            <NewPasswordField
              id="activation-password"
              label="Set password and activate"
              name="activation-password"
            />
            {activate.isError && <FormError error={activate.error} />}
            <Button disabled={activate.isPending}>
              {activate.isPending ? 'Activating…' : 'Activate account'}
            </Button>
          </FieldGroup>
        </form>
      )}
      <section
        className="flex flex-col gap-3"
        aria-labelledby="current-access-title"
      >
        <h3 id="current-access-title" className="font-medium">
          Current access
        </h3>
        {!person.roles.length && !person.grants.length && (
          <p className="text-sm text-muted-foreground">
            No access assigned. Add a role or capability below.
          </p>
        )}
        {[...person.roles, ...person.grants].map((a) => (
          <div className="flex items-center justify-between gap-4" key={a.id}>
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">
                {a.role_id
                  ? data.roles.find((r) => r.slug === a.role_id)?.name
                  : a.capability_id}
              </p>
              <p className="text-xs text-muted-foreground">
                {data.scopes.find((s) => s.id === a.scope_id)?.label} ·{' '}
                {a.role_id ? 'Role' : 'Direct grant'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                revoke.mutate({
                  kind: a.role_id ? 'roles' : 'grants',
                  id: a.id,
                })
              }
              aria-label={`Revoke ${a.role_id ?? a.capability_id} in ${data.scopes.find((s) => s.id === a.scope_id)?.label}`}
            >
              Revoke
            </Button>
          </div>
        ))}
      </section>
      <Separator />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (kind === 'role') {
            add.mutate({ user: person.id, scope: scopeId, role: selected });
          } else {
            add.mutate({
              user: person.id,
              scope: scopeId,
              capabilities: selectedCapabilities,
            });
          }
        }}
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="access-scope">Scope</FieldLabel>
            <NativeSelect
              id="access-scope"
              value={scopeId}
              onChange={(e) => {
                const nextScopeId = e.target.value;
                setScopeId(nextScopeId);
                if (kind === 'role') {
                  const nextScope = data.scopes.find(
                    (item) => item.id === nextScopeId,
                  );
                  setSelection(
                    resolveRoleForScope(data.roles, selected, nextScope),
                  );
                }
              }}
            >
              {data.scopes.map((s) => (
                <NativeSelectOption key={s.id} value={s.id}>
                  {s.label} · {s.kind}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="access-type">Access type</FieldLabel>
            <NativeSelect
              id="access-type"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <NativeSelectOption value="role">Role</NativeSelectOption>
              <NativeSelectOption value="capability">
                Direct capability
              </NativeSelectOption>
            </NativeSelect>
          </Field>
          {kind === 'role' ? (
            <RoleField
              id="access-selection"
              roles={data.roles}
              value={selected}
              onValueChange={(value) => {
                setSelection(value);
                const role = data.roles.find((item) => item.slug === value);
                setScopeId((current) =>
                  resolveScopeForRole(data.scopes, current, role),
                );
              }}
            >
              {selectedRole && scope && !canAssign && (
                <FieldDescription>
                  {selectedRole.name} must be assigned to a{' '}
                  {selectedRole.scope_kind} scope. Choose a matching scope.
                </FieldDescription>
              )}
            </RoleField>
          ) : (
            <Field>
              <FieldLabel htmlFor="access-selection">Capability</FieldLabel>
              <MultiSelectCombobox
                id="access-selection"
                label="Capabilities"
                placeholder="Choose one or more capabilities…"
                searchPlaceholder="Search capabilities…"
                options={data.capabilities.map((capability) => ({
                  value: capability,
                  label: capability,
                }))}
                value={selectedCapabilities}
                onChange={setSelectedCapabilities}
              />
              <FieldDescription>
                Each selected capability is granted only in this exact scope.
                You can assign more than one capability at a time.
              </FieldDescription>
            </Field>
          )}
          {(add.isError || revoke.isError) && (
            <FormError error={add.error ?? revoke.error} />
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button type="submit" disabled={pending || !selected || !canAssign}>
              {pending ? 'Updating access…' : 'Assign access'}
              {!pending && <ArrowRightIcon aria-hidden="true" />}
            </Button>
          </div>
        </FieldGroup>
      </form>
    </div>
  );
}
