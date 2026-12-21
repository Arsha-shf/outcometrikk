'use client';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle, Button } from '@outcometrik/ui';
import { FormError, Modal } from './forms';
import type { Person } from './types';
import { resetPassword } from './users-api';

function displayName(person: Person) {
  return (
    [person.first_name, person.last_name].filter(Boolean).join(' ') ||
    person.username
  );
}

export function ResetPasswordDialog({
  person,
  institutionId,
  onReset,
  onClose,
}: {
  person: Person;
  institutionId: string;
  onReset: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const reset = useMutation({
    mutationFn: () => resetPassword(person.id, institutionId),
    onSuccess: onReset,
  });
  const result = reset.data;
  return (
    <Modal
      title={`Reset password for ${displayName(person)}`}
      onClose={onClose}
    >
      {result ? (
        <div className="flex flex-col gap-4">
          <Alert>
            <AlertTitle>Password reset</AlertTitle>
            <AlertDescription>
              Share this temporary password with {result.username} securely. It
              is shown only once and cannot be retrieved later.
            </AlertDescription>
          </Alert>
          <div className="flex items-center justify-between gap-3 rounded-md border bg-muted px-3 py-2">
            <code className="font-mono text-sm break-all select-all">
              {result.temporary_password}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void navigator.clipboard
                  .writeText(result.temporary_password)
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false))
              }
            >
              {copied ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <CopyIcon data-icon="inline-start" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            This replaces the password for {person.username} with a one-time
            temporary password and ends their current sessions. The reset is
            recorded in the audit log.
          </p>
          {reset.isError && <FormError error={reset.error} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={reset.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reset.isPending}
              onClick={() => reset.mutate()}
            >
              {reset.isPending ? 'Resetting…' : 'Reset password'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
