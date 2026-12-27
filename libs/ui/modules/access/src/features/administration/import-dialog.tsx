'use client';
import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { DownloadIcon } from 'lucide-react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  RecordDataTable,
} from '@outcometrik/ui';
import type { Dashboard } from './types';
import { FormError, Modal } from './forms';
import { IMPORT_TEMPLATE, credentialsCsv, downloadText } from './import-csv';
import { StatusDot } from './status-dot';
import { importUsers, type ImportReport } from './users-api';

function Preview({ report }: { report: ImportReport }) {
  const { summary } = report;
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm font-medium">
        {summary.total} {summary.total === 1 ? 'row' : 'rows'} · {summary.valid}{' '}
        valid · {summary.invalid} invalid
      </p>
      {summary.invalid > 0 && (
        <Alert variant="destructive">
          <AlertTitle>
            Fix {summary.invalid} invalid{' '}
            {summary.invalid === 1 ? 'row' : 'rows'} to import
          </AlertTitle>
          <AlertDescription>
            Nothing is created until every row is valid.
          </AlertDescription>
        </Alert>
      )}
      <RecordDataTable
        rows={report.rows}
        itemLabel="import rows"
        getRowId={(row) => row.row}
        getSearchText={(row) =>
          [row.row, row.username, row.email, row.role, ...row.errors].join(' ')
        }
        filters={[
          {
            key: 'result',
            label: 'Result',
            value: (row) => (row.errors.length ? 'Invalid' : 'Valid'),
          },
        ]}
        columns={[
          {
            key: 'row',
            header: 'Row',
            value: (row) => row.row,
            numeric: true,
            cell: (row) => row.row,
          },
          {
            key: 'username',
            header: 'Username',
            value: (row) => row.username,
            cell: (row) => row.username || '—',
          },
          {
            key: 'email',
            header: 'Email',
            value: (row) => row.email,
            cell: (row) => row.email || '—',
          },
          {
            key: 'role',
            header: 'Role',
            value: (row) => row.role,
            cell: (row) => (
              <code className="font-mono text-xs">{row.role || '—'}</code>
            ),
          },
          {
            key: 'result',
            header: 'Result',
            value: (row) => row.errors.length,
            cell: (row) =>
              row.errors.length ? (
                <div className="flex flex-col gap-1">
                  <StatusDot tone="invalid">Invalid</StatusDot>
                  <ul className="list-disc pl-5 text-xs text-muted-foreground">
                    {row.errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <StatusDot tone="active">Valid</StatusDot>
              ),
          },
        ]}
      />
    </div>
  );
}

export function ImportUsersDialog({
  data,
  onImported,
  onClose,
}: {
  data: Dashboard;
  onImported: () => void;
  onClose: () => void;
}) {
  const ids = { scope: useId(), file: useId(), csv: useId() };
  const [scopeId, setScopeId] = useState(
    data.scopes.find((scope) => scope.kind === 'offering')?.id ?? data.scope_id,
  );
  const [csv, setCsv] = useState('');
  const [previewed, setPreviewed] = useState<{
    key: string;
    report: ImportReport;
  } | null>(null);
  const key = `${scopeId}\n${csv}`;
  const preview = useMutation({
    mutationFn: () => importUsers(scopeId, csv, true),
    onSuccess: (report) => setPreviewed({ key, report }),
  });
  const apply = useMutation({
    mutationFn: () => importUsers(scopeId, csv, false),
    onSuccess: onImported,
  });
  const report = previewed?.key === key ? previewed.report : null;
  const canApply =
    !!report && report.summary.invalid === 0 && report.summary.valid > 0;
  const done = apply.data;
  const error = apply.error ?? preview.error;
  return (
    <Modal title="Import users from CSV" onClose={onClose} wide>
      {done ? (
        <div className="flex flex-col gap-4">
          <Alert>
            <AlertTitle>
              Imported {done.summary.total}{' '}
              {done.summary.total === 1 ? 'user' : 'users'}
            </AlertTitle>
            <AlertDescription>
              Temporary passwords are shown only in this file. Download it now
              and share each password securely.
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadText(
                  'imported-users-credentials.csv',
                  credentialsCsv(done.credentials ?? []),
                )
              }
            >
              <DownloadIcon data-icon="inline-start" />
              Download credentials CSV
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <Field>
            <FieldLabel htmlFor={ids.scope}>
              Assign imported users to
            </FieldLabel>
            <NativeSelect
              id={ids.scope}
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
            >
              {data.scopes.map((scope) => (
                <NativeSelectOption key={scope.id} value={scope.id}>
                  {scope.label} · {scope.kind}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>
              Every row&apos;s role must fit this scope. Columns: username,
              email, first_name, last_name, role.
            </FieldDescription>
          </Field>
          <div className="flex flex-wrap items-end gap-3">
            <Field className="max-w-xs">
              <FieldLabel htmlFor={ids.file}>CSV file</FieldLabel>
              <Input
                id={ids.file}
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void file.text().then(setCsv);
                }}
              />
            </Field>
            <Button
              variant="outline"
              onClick={() =>
                downloadText('users-template.csv', IMPORT_TEMPLATE)
              }
            >
              <DownloadIcon data-icon="inline-start" />
              Download template
            </Button>
          </div>
          <Field>
            <FieldLabel htmlFor={ids.csv}>CSV content</FieldLabel>
            <textarea
              id={ids.csv}
              className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={csv}
              onChange={(event) => setCsv(event.target.value)}
              placeholder={IMPORT_TEMPLATE}
              spellCheck={false}
            />
          </Field>
          {error && <FormError error={error} />}
          {report && <Preview report={report} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="outline"
              disabled={!csv.trim() || preview.isPending || apply.isPending}
              onClick={() => preview.mutate()}
            >
              {preview.isPending ? 'Checking…' : 'Preview import'}
            </Button>
            <Button
              disabled={!canApply || apply.isPending}
              onClick={() => apply.mutate()}
            >
              {apply.isPending
                ? 'Importing…'
                : `Import ${report?.summary.valid ?? 0} users`}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
