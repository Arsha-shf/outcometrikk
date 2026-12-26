'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from '@outcometrik/ui';
import type { ApprovedAssessment, GradeRecord } from '../../gradebook/api';
import type { InstructorOffering } from '../api';
import { RosterCsvImportDialog } from '../roster-import';
import { summarizeGrades } from './course-data';

const FILTERS = ['all', 'enrolled', 'exempt', 'withdrawn'] as const;

export function StudentsTab({ offering, assessments, grades }: {
  offering: InstructorOffering;
  assessments: ApprovedAssessment[];
  grades: GradeRecord[];
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [selectedId, setSelectedId] = useState(useSearchParams().get('student'));

  const rows = offering.roster.map((s) => {
    const own = grades.filter((g) => g.enrollment === s.enrollment_id);
    const summary = summarizeGrades(own);
    const eligibility =
      s.status === 'withdrawn' ? 'withdrawn' : summary.exempt ? 'exempt' : s.status;
    return { ...s, own, summary, eligibility };
  });
  const needle = search.trim().toLocaleLowerCase('tr');
  const visible = rows.filter(
    (r) =>
      (filter === 'all' || r.eligibility === filter) &&
      `${r.name} ${r.student_number ?? ''}`.toLocaleLowerCase('tr').includes(needle),
  );
  const selected = rows.find((r) => r.enrollment_id === selectedId);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search by name or ID"
          placeholder="Search by name or ID"
          className="rounded-md border bg-background px-3 py-1 text-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Eligibility"
          className="rounded-md border bg-background p-1 text-sm capitalize"
          value={filter}
          onChange={(e) => setFilter(e.target.value as (typeof FILTERS)[number])}
        >
          {FILTERS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <RosterCsvImportDialog offeringId={offering.id} offeringLabel={offering.label} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {['Student', 'Eligibility', 'Graded', 'Completeness', 'Action'].map((h) => (
                <th key={h} className="p-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const blocked = r.summary.absent + r.summary.incomplete;
              const open = assessments.length - r.summary.scored - r.summary.exempt;
              return (
                <tr key={r.enrollment_id} className="border-t">
                  <td className="p-2">{r.name}<br /><span className="text-muted-foreground">{r.student_number}</span></td>
                  <td className="p-2 capitalize">
                    <span aria-hidden className={`mr-2 inline-block size-2 rounded-full ${r.eligibility === 'enrolled' ? 'bg-primary' : 'bg-muted-foreground'}`} />
                    {r.eligibility}
                  </td>
                  <td className="p-2">{r.summary.scored} of {assessments.length}</td>
                  <td className="p-2">
                    {r.eligibility === 'withdrawn' ? 'Not counted' : blocked ? `Blocked (${blocked})` : open > 0 ? `${open} ungraded` : 'Complete'}
                  </td>
                  <td className="p-2">
                    <Button size="sm" variant="outline" onClick={() => setSelectedId(r.enrollment_id)}>Details</Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && <p className="p-2 text-sm">No students match this search and filter.</p>}
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm capitalize">Status: {selected?.eligibility}</p>
          <ul className="divide-y text-sm">
            {assessments.map((a) => {
              const grade = selected?.own.find((g) => g.assessment === a.id);
              return (
                <li key={a.id} className="flex justify-between gap-2 py-2">
                  <span>{a.title}</span>
                  <span>
                    {!grade ? 'Not graded' : grade.state === 'scored' ? `${grade.points_earned} of ${a.points_possible}` : grade.state === 'missing' ? 'Absent' : grade.state}
                  </span>
                </li>
              );
            })}
          </ul>
          <Link className="text-sm underline" href="?tab=gradebook">Edit in Gradebook</Link>
        </DialogContent>
      </Dialog>
    </div>
  );
}
