'use client';

import { memo, useState, type FormEvent } from 'react';
import { errorMessage } from '@outcometrik/access';
import {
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
} from '@outcometrik/ui';
import type { GradeBatch } from './api';

export interface GradeBatchCardProps {
  batches: readonly GradeBatch[];
  selectedBatch: GradeBatch | undefined;
  writesPending: boolean;
  releasePending: boolean;
  releaseError: unknown;
  addBatchPending: boolean;
  addBatchError: unknown;
  onSelectBatch: (batchId: string) => void;
  onCreateBatch: (name: string) => Promise<unknown>;
  onReleaseBatch: (batchId: string) => Promise<unknown>;
}

export const GradeBatchCard = memo(function GradeBatchCard({
  batches,
  selectedBatch,
  writesPending,
  releasePending,
  releaseError,
  addBatchPending,
  addBatchError,
  onSelectBatch,
  onCreateBatch,
  onReleaseBatch,
}: GradeBatchCardProps) {
  const [batchName, setBatchName] = useState('');
  const [confirmRelease, setConfirmRelease] = useState(false);

  function createBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = batchName.trim();
    if (!trimmed) return;
    void onCreateBatch(trimmed).then(() => {
      setBatchName('');
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Grade batch</CardTitle>
        <CardDescription>
          Grades are grouped into batches. Releasing a batch makes its grades
          visible to students; corrections to released grades require a reason.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field className="min-w-64 flex-1">
            <FieldLabel htmlFor="gradebook-batch">Grade batch</FieldLabel>
            <NativeSelect
              id="gradebook-batch"
              value={selectedBatch?.id ?? ''}
              onChange={(event) => {
                setConfirmRelease(false);
                onSelectBatch(event.target.value);
              }}
              disabled={!batches.length || writesPending}
            >
              {batches.length > 0 ? (
                batches.map((batch) => (
                  <NativeSelectOption key={batch.id} value={batch.id}>
                    {batch.name}
                    {batch.released_at
                      ? ' · Released'
                      : ' · Unreleased (draft)'}
                  </NativeSelectOption>
                ))
              ) : (
                <NativeSelectOption value="">
                  Create a batch to begin
                </NativeSelectOption>
              )}
            </NativeSelect>
          </Field>
          {selectedBatch && (
            <Badge variant={selectedBatch.released_at ? 'default' : 'outline'}>
              {selectedBatch.released_at
                ? 'Released batch'
                : 'Unreleased (draft) batch'}
            </Badge>
          )}
          {selectedBatch && !selectedBatch.released_at && (
            <Button
              variant="outline"
              onClick={() => setConfirmRelease((current) => !current)}
              disabled={releasePending}
            >
              Release {selectedBatch.name}
            </Button>
          )}
        </div>

        {confirmRelease && selectedBatch && (
          <div
            className="rounded-md border p-4"
            aria-labelledby="release-warning"
          >
            <p id="release-warning" className="font-medium">
              Students will be able to see released grades in this batch.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  void onReleaseBatch(selectedBatch.id).then(() => {
                    setConfirmRelease(false);
                  });
                }}
                disabled={writesPending}
              >
                {releasePending ? 'Releasing…' : 'Confirm release'}
              </Button>
              <Button
                variant="outline"
                onClick={() => setConfirmRelease(false)}
                disabled={writesPending}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {Boolean(releaseError) && (
          <p role="alert">{errorMessage(releaseError)}</p>
        )}

        <form onSubmit={createBatch} className="flex flex-wrap items-end gap-3">
          <Field className="min-w-64 flex-1">
            <FieldLabel htmlFor="new-grade-batch">New batch name</FieldLabel>
            <Input
              id="new-grade-batch"
              value={batchName}
              onChange={(event) => setBatchName(event.target.value)}
              maxLength={120}
              required
              disabled={writesPending}
            />
          </Field>
          <Button
            type="submit"
            variant="outline"
            disabled={writesPending || !batchName.trim()}
          >
            {addBatchPending ? 'Creating…' : 'Create batch'}
          </Button>
        </form>

        {Boolean(addBatchError) && (
          <p role="alert">{errorMessage(addBatchError)}</p>
        )}
      </CardContent>
    </Card>
  );
});
