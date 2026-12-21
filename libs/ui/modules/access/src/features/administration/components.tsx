'use client';

import { useState, type ReactNode } from 'react';
import { PlusIcon } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@outcometrik/ui';
import { institutionDashboardKey } from '../stats';
import type { Dashboard } from './types';
import { AccessForm, AccountForm, Modal } from './forms';
import { GrantCapabilityDialog } from './grant-dialog';
import { AuditFeed } from './audit-feed';
import { AdminOverviewSections } from './overview-sections';
import {
  QuickActionBar,
  RosterImportDialog,
  type OfferingRef,
} from './quick-actions';
import { PeoplePanel, StructurePanel } from './panels';
import { SavedNotice } from './saved-notice';
import { InstitutionWorkspace } from './workspace';
import { useSelectedInstitution } from '../institutions';

export interface AdminOverviewProps {
  renderRosterImport?: (offering: OfferingRef) => ReactNode;
}
/** `/admin` — quick actions and the live audit feed. */
export function AdminOverview({ renderRosterImport }: AdminOverviewProps) {
  const institution = useSelectedInstitution();
  const client = useQueryClient();
  const [dialog, setDialog] = useState<'account' | 'grant' | 'import' | null>(
    null,
  );
  const [notice, setNotice] = useState('');

  async function saved(message: string) {
    setDialog(null);
    setNotice(message);
    await Promise.all(
      [
        [institutionDashboardKey],
        ['institution-admin'],
        ['institution-grants'],
        ['institution-audit'],
        ['session'],
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
  }

  return (
    <InstitutionWorkspace
      title="Overview"
      description="Quick access to administration actions and recent security activity."
      actions={() => (
        <QuickActionBar
          onCreateAccount={() => setDialog('account')}
          onGrant={() => setDialog('grant')}
          onImportRoster={
            renderRosterImport ? () => setDialog('import') : undefined
          }
          createOfferingHref="/admin/academic?record=offerings"
        />
      )}
    >
      {(data) => (
        <>
          <SavedNotice message={notice} />
          <AdminOverviewSections data={data} />
          <AuditFeed institution={institution} />
          {dialog === 'account' && (
            <Modal title="Create account" onClose={() => setDialog(null)}>
              <AccountForm
                data={data}
                onSaved={(created) =>
                  void saved(`Account ${created.username} created.`)
                }
              />
            </Modal>
          )}
          {dialog === 'grant' && (
            <GrantCapabilityDialog
              data={data}
              onClose={() => setDialog(null)}
              onSaved={() => void saved('Direct capability granted.')}
            />
          )}
          {dialog === 'import' && renderRosterImport && (
            <RosterImportDialog
              data={data}
              renderImport={renderRosterImport}
              onClose={() => setDialog(null)}
            />
          )}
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
      client.invalidateQueries({ queryKey: ['institution-audit'] }),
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

/** `/admin/audit` — searchable and filterable institution security history. */
export function AdminAuditLog() {
  const institution = useSelectedInstitution();
  return (
    <InstitutionWorkspace
      title="Audit log"
      description="Review account, access, publication, and other sensitive changes."
    >
      {() => <AuditFeed institution={institution} />}
    </InstitutionWorkspace>
  );
}
