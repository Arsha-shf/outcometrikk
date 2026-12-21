'use client';
import { memo } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import {
  Badge,
  Button,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@outcometrik/ui';
import type { AuditEntry, AuditFeedPage } from './audit-api';
import { auditRange, formatProvenance } from './audit-format';

const columns = ['Occurred', 'Event', 'Actor', 'Subject', 'Target scope'];

export const AuditTableSkeleton = memo(function AuditTableSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Loading audit events…</span>
      <Table aria-hidden="true">
        <TableHeader>
          <TableRow>
            {columns.map((name) => (
              <TableHead key={name}>{name}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 8 }, (_, row) => (
            <TableRow key={row}>
              <TableCell>
                <Skeleton className="h-4 w-36" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-28" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-20" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-20" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-32" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
});

const AuditRow = memo(function AuditRow({ entry }: { entry: AuditEntry }) {
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">
        <time dateTime={entry.occurred_at} title={entry.occurred_at}>
          {formatProvenance(entry.occurred_at)}
        </time>
      </TableCell>
      <TableCell>
        <code className="font-mono text-xs">{entry.action}</code>
      </TableCell>
      <TableCell>{entry.actor}</TableCell>
      <TableCell>
        {entry.subject ?? (
          <span className="text-muted-foreground">No subject</span>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          <span>{entry.scope.label}</span>
          <Badge variant="outline">{entry.scope.kind}</Badge>
        </div>
      </TableCell>
    </TableRow>
  );
});

export const AuditTable = memo(function AuditTable({
  feed,
  busy,
  onPage,
}: {
  feed: AuditFeedPage;
  busy: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-col gap-4" aria-busy={busy}>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((name) => (
              <TableHead key={name} scope="col">
                {name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {feed.results.map((entry) => (
            <AuditRow key={entry.id} entry={entry} />
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          {auditRange(feed.page, feed.page_size, feed.total)}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={feed.page === 1 || busy}
            onClick={() => onPage(feed.page - 1)}
          >
            <ChevronLeftIcon data-icon="inline-start" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={feed.page * feed.page_size >= feed.total || busy}
            onClick={() => onPage(feed.page + 1)}
          >
            Next
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </div>
  );
});
