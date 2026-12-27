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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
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
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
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
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account ID</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={3}>No students enrolled yet.</TableCell>
              </TableRow>
            )}
            {rows.map((row) => {
              const withdrawn = row.status === 'withdrawn';
              const canToggle = row.status === 'enrolled' || withdrawn;
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs">
                    {String(row.student)}
                  </TableCell>
                  <TableCell>
                    {withdrawn ? (
                      <RecordStateBadge state="withdrawn" />
                    ) : (
                      String(row.status)
                    )}
                  </TableCell>
                  <TableCell>
                    {canToggle && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={setStatus.isPending}
                        aria-label={`${withdrawn ? 'Re-enroll' : 'Withdraw'} student ${String(row.student)}`}
                        onClick={() => {
                          enroll.reset();
                          setStatus.mutate({
                            id: row.id,
                            status: withdrawn ? 'enrolled' : 'withdrawn',
                          });
                        }}
                      >
                        {withdrawn ? 'Re-enroll' : 'Withdraw'}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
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
