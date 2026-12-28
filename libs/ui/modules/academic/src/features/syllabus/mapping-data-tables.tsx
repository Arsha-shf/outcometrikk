'use client';

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@outcometrik/ui';
import type { Syllabus } from './api';

const cell = (value: string | undefined) =>
  value && value.trim() !== '' ? value : '—';

/**
 * Read-only table view of both mapping matrices for screen-reader and
 * keyboard users who prefer a plain data table over the editable grid. It
 * reflects the current draft values, including unsaved edits.
 */
export function MappingDataTables({
  version,
  programOutcomes,
  aLoDraft,
  loPoDraft,
}: {
  version: Syllabus;
  programOutcomes: ReadonlyArray<{ id: string; code: string }>;
  aLoDraft: Record<string, string>;
  loPoDraft: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-6" aria-label="Mapping data tables">
      <Table>
        <TableCaption>
          Assessment to learning outcome relative weights (— means unmapped)
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Assessment</TableHead>
            {version.learning_outcomes.map((lo) => (
              <TableHead key={lo.id} scope="col" className="tabular-nums">
                {lo.code}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {version.assessments.map((assessment) => (
            <TableRow key={assessment.id}>
              <TableHead scope="row">{assessment.code}</TableHead>
              {version.learning_outcomes.map((lo) => (
                <TableCell key={lo.id} className="tabular-nums">
                  {cell(aLoDraft[`${assessment.id}:${lo.id}`])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Table>
        <TableCaption>
          Learning outcome to program outcome weights, 1 to 5 (— means unmapped)
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Learning outcome</TableHead>
            {programOutcomes.map((po) => (
              <TableHead key={po.id} scope="col" className="tabular-nums">
                {po.code}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {version.learning_outcomes.map((lo) => (
            <TableRow key={lo.id}>
              <TableHead scope="row">{lo.code}</TableHead>
              {programOutcomes.map((po) => (
                <TableCell key={po.id} className="tabular-nums">
                  {cell(loPoDraft[`${lo.id}:${po.id}`])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
