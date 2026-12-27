'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { errorMessage } from '@outcometrik/access';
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
  Field,
  FieldLabel,
  Input,
  RecordDataTable,
  DataTableRowActions,
  RecordStateBadge,
} from '@outcometrik/ui';
import { RosterCsvImportPanel } from '../workspace/roster-import';
import {
  createCatalogRecord,
  updateCatalogRecord,
  type CatalogRow,
} from './api';
import type { CatalogData } from './catalog-schema';

export function OfferingRoster({
  offering,
  label,
  data,
  onClose,
}: {
  offering: CatalogRow;
  label: string;
  data: CatalogData;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['academic-catalog'] });
  const enroll = useMutation({
    mutationFn: (student: number) =>
      createCatalogRecord('enrollments', {
        offering: offering.id,
        student,
        status: 'enrolled',
        attempt_number: 1,
      }),
    onSuccess: refresh,
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      updateCatalogRecord('enrollments', id, { status }),
    onSuccess: refresh,
  });
  const rows = data.enrollments.filter(
    (row) => String(row.offering) === offering.id,
  );
  const error = enroll.error ?? setStatus.error;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        variant="drawer-right"
        className="max-h-dvh overflow-y-auto sm:max-w-3xl"
      >
        <DialogHeader>
          <DialogTitle>Roster · {label}</DialogTitle>
          <DialogDescription>
            Enroll or withdraw students, or import a CSV roster.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (enroll.isPending) return;
            setStatus.reset();
            const form = event.currentTarget;
            enroll.mutate(Number(new FormData(form).get('student')), {
              onSuccess: () => form.reset(),
            });
          }}
        >
          <Field>
            <FieldLabel htmlFor="roster-student">Student account ID</FieldLabel>
            <Input
              id="roster-student"
              name="student"
              type="number"
              min={1}
              required
            />
          </Field>
          <Button type="submit" disabled={enroll.isPending}>
            Enroll
          </Button>
        </form>
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Unable to update roster</AlertTitle>
            <AlertDescription>{errorMessage(error)}</AlertDescription>
          </Alert>
        )}
        <RecordDataTable
          rows={rows}
          caption={`Roster for ${label}`}
          itemLabel="students"
          emptyMessage={
            rows.length ? 'No matching students.' : 'No students enrolled yet.'
          }
          getRowId={(row) => row.id}
          getSearchText={(row) => [row.student, row.status].join(' ')}
          filters={[
            {
              key: 'status',
              label: 'Status',
              value: (row) => String(row.status),
            },
          ]}
          columns={[
            {
              key: 'student',
              header: 'Account ID',
              value: (row) => Number(row.student),
              cell: (row) => String(row.student),
              rowHeader: true,
            },
            {
              key: 'status',
              header: 'Status',
              value: (row) => String(row.status),
              cell: (row) =>
                row.status === 'withdrawn' ? (
                  <RecordStateBadge state="withdrawn" />
                ) : (
                  String(row.status)
                ),
            },
            {
              key: 'actions',
              header: 'Actions',
              cell: (row) => {
                const withdrawn = row.status === 'withdrawn';
                if (!withdrawn && row.status !== 'enrolled') return null;
                const action = withdrawn ? 'Re-enroll' : 'Withdraw';
                return (
                  <DataTableRowActions
                    label={`Actions for student ${String(row.student)}`}
                    actions={[
                      {
                        label: action,
                        disabled: setStatus.isPending,
                        onSelect: () => {
                          enroll.reset();
                          setStatus.mutate({
                            id: row.id,
                            status: withdrawn ? 'enrolled' : 'withdrawn',
                          });
                        },
                      },
                    ]}
                  />
                );
              },
            },
          ]}
        />
        <RosterCsvImportPanel
          offeringId={offering.id}
          offeringLabel={label}
          onImported={() => {
            enroll.reset();
            setStatus.reset();
            void refresh();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
