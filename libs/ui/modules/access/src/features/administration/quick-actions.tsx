'use client';
import { useState, type ReactNode } from 'react';
import { FileUpIcon, KeyRoundIcon, PlusIcon, UserPlusIcon } from 'lucide-react';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import type { Dashboard } from './types';
import { Modal } from './forms';

export interface OfferingRef {
  id: string;
  label: string;
}
interface QuickActionHandlers {
  onCreateAccount: () => void;
  onGrant: () => void;
  onImportRoster?: () => void;
  createOfferingHref: string;
}

export function QuickActionBar({
  onCreateAccount,
  onGrant,
  onImportRoster,
  createOfferingHref,
}: QuickActionHandlers) {
  return (
    <nav
      aria-label="Quick actions"
      className="flex flex-wrap items-center gap-2"
    >
      <Button size="sm" onClick={onCreateAccount}>
        <UserPlusIcon data-icon="inline-start" />
        Create account
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={onGrant}>
        <KeyRoundIcon data-icon="inline-start" />
        Grant direct capability
      </Button>
      {onImportRoster && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onImportRoster}
        >
          <FileUpIcon data-icon="inline-start" />
          Import roster CSV
        </Button>
      )}
      <Button asChild size="sm" variant="outline">
        <a href={createOfferingHref}>
          <PlusIcon data-icon="inline-start" />
          Create offering
        </a>
      </Button>
    </nav>
  );
}

export function RosterImportDialog({
  data,
  renderImport,
  onClose,
}: {
  data: Dashboard;
  renderImport: (offering: OfferingRef) => ReactNode;
  onClose: () => void;
}) {
  const offerings = data.scopes.filter((scope) => scope.kind === 'offering');
  const [offeringId, setOfferingId] = useState(offerings[0]?.id ?? '');
  const offering = offerings.find((scope) => scope.id === offeringId);
  return (
    <Modal title="Import roster CSV" onClose={onClose} wide>
      {offering ? (
        <div className="flex flex-col gap-6">
          <Field>
            <FieldLabel htmlFor="roster-offering">Course offering</FieldLabel>
            <NativeSelect
              id="roster-offering"
              value={offering.id}
              onChange={(e) => setOfferingId(e.target.value)}
            >
              {offerings.map((scope) => (
                <NativeSelectOption key={scope.id} value={scope.id}>
                  {scope.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          {renderImport({ id: offering.id, label: offering.label })}
        </div>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No course offerings yet</EmptyTitle>
            <EmptyDescription>
              Create an offering first, then import its roster.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </Modal>
  );
}
