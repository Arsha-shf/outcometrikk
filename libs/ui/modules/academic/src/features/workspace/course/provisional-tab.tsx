'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EyeIcon, RefreshCwIcon } from 'lucide-react';
import { errorMessage } from '@outcometrik/access';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@outcometrik/ui';
import type { InstructorOffering } from '../api';
import { getProvisionalScores } from './provisional-api';
import {
  buildProvisionalTable,
  type ProvisionalCell,
} from './provisional-rows';

function Cell({ cell }: { cell: ProvisionalCell | undefined }) {
  if (!cell) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-col gap-0.5">
      <span
        className={
          cell.tone === 'value'
            ? 'font-mono tabular-nums'
            : cell.tone === 'blocked'
              ? 'font-medium text-destructive'
              : 'text-muted-foreground'
        }
      >
        {cell.text}
      </span>
      {cell.note && (
        <span className="text-xs text-muted-foreground">{cell.note}</span>
      )}
    </div>
  );
}

export function ProvisionalOutcomesTab({
  offering,
}: {
  offering: InstructorOffering;
}) {
  const scores = useQuery({
    queryKey: ['academic', 'provisional', offering.id],
    queryFn: ({ signal }) => getProvisionalScores(offering.id, signal),
    staleTime: 0,
  });
  const table = useMemo(
    () => buildProvisionalTable(offering.roster, scores.data ?? []),
    [offering.roster, scores.data],
  );
  const empty = table.loCodes.length + table.poCodes.length === 0;

  return (
    <section className="flex flex-col gap-4" aria-label="Provisional outcomes">
      <Alert role="note" className="border-primary/40">
        <EyeIcon aria-hidden="true" />
        <AlertTitle>
          Provisional faculty preview — Not published to students
        </AlertTitle>
        <AlertDescription>
          Calculated from the current grades with exact decimals. Absent grades
          block an outcome; exempt work is left out and the remaining weights
          are renormalized. Only a coordinator publication reaches students.
        </AlertDescription>
      </Alert>
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          disabled={scores.isFetching}
          onClick={() => void scores.refetch()}
        >
          <RefreshCwIcon data-icon="inline-start" />
          {scores.isFetching ? 'Calculating…' : 'Recalculate'}
        </Button>
      </div>
      {scores.isPending && (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">Calculating provisional outcomes…</span>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      )}
      {scores.isError && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Outcomes could not be calculated</AlertTitle>
          <AlertDescription>{errorMessage(scores.error)}</AlertDescription>
        </Alert>
      )}
      {scores.isSuccess && empty && (
        <p className="text-sm text-muted-foreground">
          No outcomes to preview yet. Approve a syllabus, bind a PO set and map
          assessments to outcomes first.
        </p>
      )}
      {scores.isSuccess && !empty && (
        <Card className="gap-0 overflow-hidden">
          <CardHeader className="border-b border-border/70 bg-muted/25 py-4">
            <CardTitle className="text-base">
              Provisional outcome preview
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableCaption>
                Learning outcomes (LO) and course program outcomes (PO) per
                student
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Student</TableHead>
                  {table.loCodes.map((code) => (
                    <TableHead key={code} scope="col" className="tabular-nums">
                      {code}
                    </TableHead>
                  ))}
                  {table.poCodes.map((code) => (
                    <TableHead key={code} scope="col" className="tabular-nums">
                      {code}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row) => (
                  <TableRow key={row.enrollmentId}>
                    <TableHead scope="row" className="font-medium">
                      {row.name}
                      {row.studentNumber && (
                        <span className="block font-mono text-xs font-normal text-muted-foreground tabular-nums">
                          {row.studentNumber}
                        </span>
                      )}
                    </TableHead>
                    {table.loCodes.map((code) => (
                      <TableCell key={code}>
                        <Cell cell={row.cells[`lo:${code}`]} />
                      </TableCell>
                    ))}
                    {table.poCodes.map((code) => (
                      <TableCell key={code}>
                        <Cell cell={row.cells[`course_po:${code}`]} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
