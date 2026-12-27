'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChartNoAxesColumnIcon, TableIcon } from 'lucide-react';
import { Button } from '../button';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../table';

export interface ChartTableData {
  caption: string;
  columns: readonly string[];
  /** First cell of each row is the row header. */
  rows: ReadonlyArray<{ id: string; cells: readonly ReactNode[] }>;
}

export function ChartTable({ caption, columns, rows }: ChartTableData) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <TableCaption className="px-3 pb-3 text-left">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column} scope="col">
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ id, cells: [head, ...rest] }) => (
            <TableRow key={id}>
              <th scope="row" className="p-2 text-left font-medium">
                {head}
              </th>
              {rest.map((cell, index) => (
                <TableCell key={columns[index + 1]} className="tabular-nums">
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Every chart sits in this frame, so each one has a table with the same numbers. */
export function ChartFrame({
  table,
  toolbar,
  children,
}: {
  /** Omit only when the screen already shows the same figures in its own table. */
  table?: ChartTableData;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const panelId = useId();
  return (
    <div className="flex flex-col gap-3">
      {(toolbar || table) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
          {table && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto"
              aria-controls={panelId}
              onClick={() => setAsTable((value) => !value)}
            >
              {asTable ? (
                <ChartNoAxesColumnIcon aria-hidden="true" />
              ) : (
                <TableIcon aria-hidden="true" />
              )}
              {asTable ? 'Show chart' : 'Show as table'}
            </Button>
          )}
        </div>
      )}
      <div id={panelId}>
        {asTable && table ? <ChartTable {...table} /> : children}
      </div>
    </div>
  );
}
