'use client';

import { useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@outcometrik/ui';
import { institutionDashboardKey } from '../stats';
import type { Dashboard } from './api';
import { AccessForm, AccountForm, Modal } from './forms';
import { OverviewAnalytics } from './overview';
import { ActivityPanel, PeoplePanel, StructurePanel } from './panels';
import { InstitutionWorkspace, SavedNotice } from './workspace';

/** `/admin` — institution metrics and the latest activity. */
export function AdminOverview() {
  return (
    <InstitutionWorkspace
      title="Overview"
      description="Your people, programs, and access in one place."
    >
      {(data) => (
        <>
          <OverviewAnalytics data={data} />
          <ActivityPanel data={data} viewAllHref="/admin/activity" />
        </>
      )}
    </InstitutionWorkspace>
  );
}

/** `/admin/access` — accounts, search, and access management dialogs. */
export function AdminPeopleAccess() {
  const [dialog, setDialog] = useState<'account' | number | null>(null);
  const [notice, setNotice] = useState('');
  const client = useQueryClient();

  function openCreate() {
    setDialog('account');
    setNotice('');
  }

  async function saved(message: string) {
    setDialog(null);
    setNotice(message);
    await Promise.all([
      client.invalidateQueries({ queryKey: [institutionDashboardKey] }),
      client.invalidateQueries({ queryKey: ['session'] }),
    ]);
  }

  return (
    <InstitutionWorkspace
      title="People & access"
      description="Create accounts and give each person the access they need."
      actions={() => (
        <Button onClick={openCreate}>
          <PlusIcon data-icon="inline-start" />
          Create account
        </Button>
      )}
    >
      {(data, busy) => (
        <>
          <SavedNotice message={notice} />
          <PeoplePanel
            data={data}
            busy={busy}
            onCreate={openCreate}
            onManage={setDialog}
          />
          <AccessDialogs
            data={data}
            dialog={dialog}
            onClose={() => setDialog(null)}
            onSaved={(message) => void saved(message)}
          />
        </>
      )}
    </InstitutionWorkspace>
  );
}

function AccessDialogs({
  data,
  dialog,
  onClose,
  onSaved,
}: {
  data: Dashboard;
  dialog: 'account' | number | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const person =
    typeof dialog === 'number'
      ? data.users.find((u) => u.id === dialog)
      : undefined;
  return (
    <>
      {dialog === 'account' && (
        <Modal title="Create an account" onClose={onClose}>
          <AccountForm
            data={data}
            onSaved={(created) =>
              onSaved(
                `Account ${created.username} created (ID ${created.id}) and initial role assigned.`,
              )
            }
          />
        </Modal>
      )}
      {person && (
        <Modal title={`Manage access · ${person.username}`} onClose={onClose}>
          <AccessForm
            data={data}
            person={person}
            onSaved={() => onSaved('Access updated.')}
          />
        </Modal>
      )}
    </>
  );
}

/** `/admin/offerings` — programs and offerings derived from academic records. */
export function AdminOfferings() {
  return (
    <InstitutionWorkspace
      title="Programs & offerings"
      description="Academic records define programs and offerings; their access scopes appear here automatically."
    >
      {(data) => <StructurePanel data={data} />}
    </InstitutionWorkspace>
  );
}

/** `/admin/activity` — account creation and access change log. */
export function AdminActivity() {
  return (
    <InstitutionWorkspace
      title="Activity log"
      description="Account creation and access changes across your institution."
    >
      {(data) => <ActivityPanel data={data} />}
    </InstitutionWorkspace>
  );
}
