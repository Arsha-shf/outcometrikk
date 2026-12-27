'use client';

import { memo, useState, type ChangeEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError } from '@outcometrik/api';
import { errorMessage } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  RecordDataTable,
} from '@outcometrik/ui';
import {
  applyGradeImport,
  dryRunGradeImport,
  getGradeImportTemplate,
  type GradeBatch,
  type GradeImportApplyResult,
  type GradeImportDryRunReport,
} from './api';
import { canApplyCsvImport, makeIdempotencyKey } from './gradebook-math';

export const CsvGradeImportCard = memo(function CsvGradeImportCard({
  offeringId,
  batches,
  onImported,
  initialReport = null,
  initialCsvText = '',
  initialPreviewedCsvText = '',
}: {
  offeringId: string;
  batches: readonly GradeBatch[];
  onImported: () => Promise<void>;
  initialReport?: GradeImportDryRunReport | null;
  initialCsvText?: string;
  initialPreviewedCsvText?: string;
}) {
  const unreleasedBatches = batches.filter((item) => !item.released_at);
  const [csvText, setCsvText] = useState(initialCsvText);
  const [filename, setFilename] = useState('grades.csv');
  const [targetBatchId, setTargetBatchId] = useState('');
  const [newBatchName, setNewBatchName] = useState('');
  const [previewedCsvText, setPreviewedCsvText] = useState(
    initialPreviewedCsvText,
  );
  const [dryRunReport, setDryRunReport] =
    useState<GradeImportDryRunReport | null>(initialReport);
  const [applyResult, setApplyResult] = useState<GradeImportApplyResult | null>(
    null,
  );
  const [importIdempotencyKey, setImportIdempotencyKey] = useState('');
  const [conflictMessage, setConflictMessage] = useState('');

  const loadTemplate = useMutation({
    mutationFn: () => getGradeImportTemplate(offeringId),
    onSuccess: (template) => {
      setCsvText(template.sample_csv);
      setFilename('grades-template.csv');
      setDryRunReport(null);
      setPreviewedCsvText('');
      setApplyResult(null);
      setConflictMessage('');
    },
  });

  const dryRunMutation = useMutation({
    mutationFn: () =>
      dryRunGradeImport({
        offering: offeringId,
        csv_text: csvText,
        filename,
        ...(targetBatchId
          ? { batch: targetBatchId }
          : newBatchName.trim()
            ? { batch_name: newBatchName.trim() }
            : {}),
      }),
    onMutate: () => {
      setApplyResult(null);
      setConflictMessage('');
    },
    onSuccess: (report) => {
      setDryRunReport(report);
      setPreviewedCsvText(csvText);
      setImportIdempotencyKey(makeIdempotencyKey(offeringId));
    },
  });

  const applyMutation = useMutation({
    mutationFn: () => {
      if (!dryRunReport) {
        throw new Error('Run CSV dry-run validation before applying.');
      }
      const key = importIdempotencyKey || makeIdempotencyKey(offeringId);
      setImportIdempotencyKey(key);
      return applyGradeImport({
        offering: offeringId,
        csv_text: csvText,
        idempotency_key: key,
        file_checksum: dryRunReport.file_checksum,
        expected_input_revision: dryRunReport.expected_input_revision,
        filename,
        ...(targetBatchId
          ? { batch: targetBatchId }
          : newBatchName.trim()
            ? { batch_name: newBatchName.trim() }
            : {}),
      });
    },
    onMutate: () => {
      setConflictMessage('');
    },
    onSuccess: async (result) => {
      setApplyResult(result);
      await onImported();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.kind === 'conflict') {
        setConflictMessage(
          'CSV import conflict (HTTP 409): the offering revision changed since your dry-run preview, or this idempotency key was already used with a different CSV payload. Re-run dry-run validation before applying again.',
        );
      }
    },
  });

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    const text = await file.text();
    setCsvText(text);
    setDryRunReport(null);
    setPreviewedCsvText('');
    setApplyResult(null);
    setConflictMessage('');
  }

  const applyEnabled =
    canApplyCsvImport(dryRunReport, csvText, previewedCsvText) &&
    !dryRunMutation.isPending &&
    !applyMutation.isPending;

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-4 sm:flex-row">
        <div>
          <CardTitle>CSV Grade Import (Dry-Run &amp; Atomic Apply)</CardTitle>
          <CardDescription>
            Validate UTF-8 CSV grades (up to 5 MB / 10,000 rows) before writing.
            Dry-run never modifies grades; apply is all-or-nothing and defaults
            to an unreleased faculty-only batch.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => loadTemplate.mutate()}
          disabled={
            loadTemplate.isPending ||
            dryRunMutation.isPending ||
            applyMutation.isPending
          }
        >
          {loadTemplate.isPending
            ? 'Loading template…'
            : 'Load sample CSV template'}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="csv-import-file">
              Upload CSV file (.csv)
            </FieldLabel>
            <Input
              id="csv-import-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => void handleFileChange(event)}
              disabled={dryRunMutation.isPending || applyMutation.isPending}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="csv-import-batch">
              Target unreleased batch
            </FieldLabel>
            <NativeSelect
              id="csv-import-batch"
              value={targetBatchId}
              onChange={(event) => {
                setTargetBatchId(event.target.value);
                setDryRunReport(null);
                setPreviewedCsvText('');
              }}
              disabled={dryRunMutation.isPending || applyMutation.isPending}
            >
              <NativeSelectOption value="">
                Create new unreleased batch
              </NativeSelectOption>
              {unreleasedBatches.map((batch) => (
                <NativeSelectOption key={batch.id} value={batch.id}>
                  {batch.name} · Unreleased (draft)
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="csv-import-batch-name">
              New batch name (optional)
            </FieldLabel>
            <Input
              id="csv-import-batch-name"
              value={newBatchName}
              onChange={(event) => {
                setNewBatchName(event.target.value);
                setDryRunReport(null);
                setPreviewedCsvText('');
              }}
              placeholder="CSV Import (grades.csv)"
              maxLength={120}
              disabled={
                Boolean(targetBatchId) ||
                dryRunMutation.isPending ||
                applyMutation.isPending
              }
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="csv-import-text">
            CSV content (required columns: student_identifier, assessment,
            state, points_earned; optional: reason)
          </FieldLabel>
          <textarea
            id="csv-import-text"
            rows={6}
            value={csvText}
            onChange={(event) => {
              setCsvText(event.target.value);
              setApplyResult(null);
              setConflictMessage('');
            }}
            placeholder="student_identifier,assessment,state,points_earned,reason"
            className="flex min-h-32 w-full rounded-[var(--radius-input,6px)] border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            disabled={dryRunMutation.isPending || applyMutation.isPending}
          />
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => dryRunMutation.mutate()}
            disabled={
              !csvText.trim() ||
              dryRunMutation.isPending ||
              applyMutation.isPending
            }
          >
            {dryRunMutation.isPending
              ? 'Validating CSV…'
              : 'Validate CSV (Dry-run)'}
          </Button>
          <Button
            type="button"
            onClick={() => applyMutation.mutate()}
            disabled={!applyEnabled}
          >
            {applyMutation.isPending ? 'Applying import…' : 'Apply CSV Import'}
          </Button>
          {dryRunReport && csvText !== previewedCsvText && (
            <span className="text-xs text-muted-foreground">
              CSV was edited after preview. Re-run dry-run validation before
              applying.
            </span>
          )}
        </div>

        {loadTemplate.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(loadTemplate.error)}
          </p>
        )}

        {dryRunMutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(dryRunMutation.error)}
          </p>
        )}

        {conflictMessage && (
          <Alert variant="destructive">
            <AlertDescription>
              <p role="alert" className="font-medium">
                {conflictMessage}
              </p>
            </AlertDescription>
          </Alert>
        )}

        {applyMutation.isError && !conflictMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(applyMutation.error)}
          </p>
        )}

        {applyResult && (
          <Alert>
            <AlertDescription>
              <p role="status" aria-live="polite" className="font-medium">
                CSV import committed to {applyResult.batch_name} (
                {applyResult.batch_released ? 'Released' : 'Unreleased draft'}):{' '}
                {applyResult.created_count} created, {applyResult.updated_count}{' '}
                updated, {applyResult.unchanged_count} unchanged · resulting
                revision v{applyResult.resulting_input_revision}.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {dryRunReport && (
          <div className="flex flex-col gap-4 rounded-md border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium">
                  Dry-run preview: {dryRunReport.sanitized_filename}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  SHA-256: {dryRunReport.file_checksum} · revision v
                  {dryRunReport.expected_input_revision}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="outline">{dryRunReport.total_rows} total</Badge>
                <Badge variant="secondary">
                  {dryRunReport.create_count} create
                </Badge>
                <Badge variant="secondary">
                  {dryRunReport.update_count} update
                </Badge>
                <Badge variant="outline">
                  {dryRunReport.unchanged_count} unchanged
                </Badge>
                <Badge
                  variant={
                    dryRunReport.invalid_rows > 0 ? 'destructive' : 'default'
                  }
                >
                  {dryRunReport.invalid_rows} invalid
                </Badge>
              </div>
            </div>

            {dryRunReport.invalid_rows > 0 && (
              <Alert variant="destructive">
                <AlertDescription>
                  <div role="alert" className="flex flex-col gap-1">
                    <p className="font-medium">
                      {dryRunReport.errors.length} validation error
                      {dryRunReport.errors.length === 1 ? '' : 's'} found. Fix
                      all errors before applying (all-or-nothing import):
                    </p>
                    <ul className="list-disc pl-5 text-xs">
                      {dryRunReport.errors.map((err, idx) => (
                        <li
                          key={`${err.row_number}-${err.column}-${err.code}-${idx}`}
                        >
                          Row {err.row_number} · Column {err.column}:{' '}
                          {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            <div className="overflow-x-auto">
              <RecordDataTable
                rows={dryRunReport.rows}
                itemLabel="import rows"
                caption="CSV import preview"
                getRowId={(r) => r.row_number}
                getSearchText={(r) =>
                  [
                    r.row_number,
                    r.student_identifier,
                    r.assessment_identifier,
                    r.state,
                    r.points_earned,
                    r.action,
                  ].join(' ')
                }
                filters={[
                  { key: 'action', label: 'Action', value: (r) => r.action },
                ]}
                columns={[
                  {
                    key: 'row',
                    header: 'Row',
                    numeric: true,
                    value: (r) => r.row_number,
                    cell: (r) => r.row_number,
                  },
                  {
                    key: 'student',
                    header: 'Student',
                    value: (r) => r.student_identifier,
                    cell: (r) => r.student_identifier || '—',
                  },
                  {
                    key: 'assessment',
                    header: 'Assessment',
                    value: (r) => r.assessment_identifier,
                    cell: (r) => r.assessment_identifier || '—',
                  },
                  {
                    key: 'state',
                    header: 'State',
                    value: (r) => r.state,
                    cell: (r) => r.state || '—',
                  },
                  {
                    key: 'points',
                    header: 'Points',
                    numeric: true,
                    value: (r) =>
                      r.points_earned == null ? null : Number(r.points_earned),
                    cell: (r) => r.points_earned ?? '—',
                  },
                  {
                    key: 'action',
                    header: 'Action',
                    value: (r) => r.action,
                    cell: (r) => (
                      <Badge
                        variant={
                          r.action === 'invalid'
                            ? 'destructive'
                            : r.action === 'unchanged'
                              ? 'outline'
                              : 'secondary'
                        }
                      >
                        {r.action}
                      </Badge>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
