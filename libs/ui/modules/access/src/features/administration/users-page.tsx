'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUpIcon, PlusIcon } from 'lucide-react';
import { ApiError } from '@outcometrik/api';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
  PageHeader,
  type DataTableSort,
} from '@outcometrik/ui';
import { errorMessage } from '../session/api';
import { useSelectedInstitution } from '../institutions';
import { AdminSession } from './admin-session';
import { getDashboard } from './api';
import { AccessForm, AccountForm, Modal } from './forms';
import { GrantCapabilityDialog } from './grant-dialog';
import { GrantsPanel } from './grants-panel';
import { ImportUsersDialog } from './import-dialog';
import { ResetPasswordDialog } from './reset-password-dialog';
import { UsersPanel } from './users-panel';
import { useDebouncedValue } from './use-debounced-value';
import { SavedNotice } from './saved-notice';

type Dialog =
  | { kind: 'account' | 'grant' | 'import' }
  | { kind: 'manage' | 'reset'; id: number }
  | null;

export function UsersAccessAdmin({
  initialRole = '',
}: {
  initialRole?: string;
}) {
  return (
    <AdminSession>
      {() => <UsersWorkspace key={initialRole} initialRole={initialRole} />}
    </AdminSession>
  );
}

function UsersWorkspace({ initialRole }: { initialRole: string }) {
  const client = useQueryClient();
  const institution = useSelectedInstitution();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const [role, setRole] = useState(initialRole);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState('');
  const query = useDebouncedValue(search.trim(), 300);
  const dashboard = useQuery({
    queryKey: ['institution-admin', institution.id, query, page, role, sort],
    queryFn: ({ signal }) =>
      getDashboard(institution.id, query, page, signal, role, sort),
    staleTime: 0,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === institution.id ? previous : undefined,
  });
  const data = dashboard.data;
  const person = (id: number) => data?.users.find((user) => user.id === id);
  async function saved(message: string) {
    setDialog(null);
    setNotice(message);
    await Promise.all(
      [
        'institution-admin',
        'institution-grants',
        'institution-audit',
        'session',
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  }
  const managed = dialog?.kind === 'manage' ? person(dialog.id) : undefined;
  const resetting = dialog?.kind === 'reset' ? person(dialog.id) : undefined;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={
          initialRole
            ? `${initialRole[0].toUpperCase()}${initialRole.slice(1)} management`
            : 'People & access'
        }
        description={`Manage accounts, scoped roles, and access for ${institution.label}.`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDialog({ kind: 'import' })}
            >
              <FileUpIcon data-icon="inline-start" />
              Import users
            </Button>
            <Button size="sm" onClick={() => setDialog({ kind: 'account' })}>
              <PlusIcon data-icon="inline-start" />
              Create account
            </Button>
          </>
        }
      />
      <SavedNotice message={notice} />
      {dashboard.isPending ? (
        <div role="status" className="flex flex-col gap-4">
          <span className="sr-only">Loading users…</span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-[32rem] w-full" />
        </div>
      ) : dashboard.isError || !data ? (
        <Alert variant="destructive">
          <AlertTitle>
            {dashboard.error instanceof ApiError &&
            dashboard.error.kind === 'forbidden'
              ? 'Administrator access required'
              : 'Unable to load users'}
          </AlertTitle>
          <AlertDescription>
            {errorMessage(dashboard.error)}
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void dashboard.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <UsersPanel
          data={data}
          search={search}
          page={page}
          busy={dashboard.isFetching}
          roleFilter={role}
          roleLocked={Boolean(initialRole)}
          onSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
          onRoleFilter={(slug) => {
            setRole(slug);
            setPage(1);
          }}
          sort={sort}
          onSort={(next) => {
            setSort(next);
            setPage(1);
          }}
          onPage={setPage}
          onCreate={() => setDialog({ kind: 'account' })}
          onManage={(id) => setDialog({ kind: 'manage', id })}
          onResetPassword={(id) => setDialog({ kind: 'reset', id })}
        />
      )}
      {/* Below a list of unknown height, so it waits rather than being pushed down. */}
      {!dashboard.isPending && (
        <GrantsPanel
          institution={institution}
          onGrant={() => setDialog({ kind: 'grant' })}
        />
      )}
      {data && dialog?.kind === 'account' && (
        <Modal title="Create account" onClose={() => setDialog(null)}>
          <AccountForm
            data={data}
            onSaved={(created) =>
              void saved(`Account ${created.username} created.`)
            }
          />
        </Modal>
      )}
      {data && dialog?.kind === 'grant' && (
        <GrantCapabilityDialog
          data={data}
          onClose={() => setDialog(null)}
          onSaved={() => void saved('Direct capability granted.')}
        />
      )}
      {data && dialog?.kind === 'import' && (
        <ImportUsersDialog
          data={data}
          onClose={() => setDialog(null)}
          onImported={() => {
            setNotice('Users imported.');
            void Promise.all(
              ['institution-admin', 'institution-audit'].map((key) =>
                client.invalidateQueries({ queryKey: [key] }),
              ),
            );
          }}
        />
      )}
      {data && managed && (
        <Modal
          title={`Manage access for ${managed.username}`}
          onClose={() => setDialog(null)}
        >
          <AccessForm
            data={data}
            person={managed}
            onSaved={() => void saved('Access updated.')}
            onCancel={() => setDialog(null)}
          />
        </Modal>
      )}
      {resetting && (
        <ResetPasswordDialog
          person={resetting}
          institutionId={institution.id}
          onClose={() => setDialog(null)}
          onReset={() => {
            setNotice(`Password reset for ${resetting.username}.`);
            void client.invalidateQueries({ queryKey: ['institution-audit'] });
          }}
        />
      )}
    </div>
  );
}
