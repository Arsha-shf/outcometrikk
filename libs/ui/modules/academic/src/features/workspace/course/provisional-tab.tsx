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

function heatStyle(value: string) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return undefined;
  const opacity =
    numeric >= 85 ? 18 : numeric >= 70 ? 14 : numeric >= 55 ? 10 : 6;
  return {
    backgroundColor: `color-mix(in oklab, var(--chart-value) ${opacity}%, var(--surface-panel))`,
  };
}

function Cell({ cell }: { cell: ProvisionalCell | undefined }) {
  if (!cell) return <span className="text-muted-foreground">—</span>;
  const numericValue = Number(cell.text);
  const hasMeter = cell.tone === 'value' && Number.isFinite(numericValue);
  return (
    <div
      className={`relative flex min-h-9 min-w-16 flex-col justify-center overflow-hidden rounded-md border px-2 py-1 ${cell.tone === 'value' ? 'border-[var(--hairline)]' : cell.tone === 'blocked' ? 'border-[var(--status-danger-border)] bg-[color-mix(in_oklab,var(--status-danger-bg)_60%,var(--surface-panel))]' : 'border-dashed border-border/70 bg-muted/30'}`}
      style={cell.tone === 'value' ? heatStyle(cell.text) : undefined}
    >
      {hasMeter && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-[var(--chart-value)] opacity-60"
          style={{ width: `${Math.max(0, Math.min(100, numericValue))}%` }}
        />
      )}
      <span
        className={
          cell.tone === 'value'
            ? 'relative z-10 font-mono text-sm font-medium tabular-nums'
            : cell.tone === 'blocked'
              ? 'font-medium text-destructive'
              : 'text-xs text-muted-foreground'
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
            <Table
              className="min-w-[680px] table-fixed"
              containerClassName="max-h-[min(68vh,42rem)] overflow-auto"
            >
              <TableCaption>
                Learning outcomes (LO) and course program outcomes (PO) per
                student
              </TableCaption>
              <TableHeader>
                <TableRow className="border-0 hover:bg-transparent">
                  <TableHead
                    scope="col"
                    rowSpan={2}
                    className="w-52 align-bottom"
                  >
                    Student
                  </TableHead>
                  <TableHead
                    scope="col"
                    colSpan={table.loCodes.length}
                    className="border-l border-border/70 bg-[color-mix(in_oklab,var(--chart-value)_8%,var(--surface-tray))] text-center text-[10px] tracking-[0.12em] uppercase"
                  >
                    Learning outcomes
                  </TableHead>
                  {table.poCodes.length > 0 && (
                    <TableHead
                      scope="col"
                      colSpan={table.poCodes.length}
                      className="border-l border-border/70 bg-[color-mix(in_oklab,var(--brand-gold)_10%,var(--surface-tray))] text-center text-[10px] tracking-[0.12em] uppercase"
                    >
                      Program outcomes
                    </TableHead>
                  )}
                </TableRow>
                <TableRow>
                  {table.loCodes.map((code) => (
                    <TableHead
                      key={code}
                      scope="col"
                      className="border-l border-border/70 text-center tabular-nums"
                    >
                      {code}
                    </TableHead>
                  ))}
                  {table.poCodes.map((code) => (
                    <TableHead
                      key={code}
                      scope="col"
                      className="border-l border-border/70 text-center tabular-nums"
                    >
                      {code}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row) => (
                  <TableRow key={row.enrollmentId} className="align-top">
                    <TableHead scope="row" className="font-medium align-top">
                      {row.name}
                      {row.studentNumber && (
                        <span className="block font-mono text-xs font-normal text-muted-foreground tabular-nums">
                          {row.studentNumber}
                        </span>
                      )}
                    </TableHead>
                    {table.loCodes.map((code) => (
                      <TableCell
                        key={code}
                        className="border-l border-border/50"
                      >
                        <Cell cell={row.cells[`lo:${code}`]} />
                      </TableCell>
                    ))}
                    {table.poCodes.map((code) => (
                      <TableCell
                        key={code}
                        className="border-l border-border/50"
                      >
                        <Cell cell={row.cells[`course_po:${code}`]} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {table.poCodes.length === 0 && (
              <p className="border-t border-border/70 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                Program outcomes are hidden because no active student has a
                measured value yet. Not-assessed outcomes will appear once
                evidence exists.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
