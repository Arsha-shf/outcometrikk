'use client';
import { memo } from 'react';
import {
  Badge,
  Skeleton,
  DataTable,
  DataTableContainer,
  DataTableContent,
  DataTablePagination,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from '@outcometrik/ui';
import type { AuditEntry, AuditFeedPage } from './audit-api';
import { formatAuditAction, formatProvenance } from './audit-format';

const sortKeys = ['occurred', 'event', 'actor', 'subject', 'scope'];
const columns = ['Occurred', 'Event', 'Actor', 'Subject', 'Target scope'];

export const AuditTableSkeleton = memo(function AuditTableSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Loading audit events…</span>
      <DataTable density="compact">
        <DataTableContainer>
          <DataTableContent aria-hidden="true">
            <DataTableHeader>
              <DataTableRow>
                {columns.map((name) => (
                  <DataTableHead key={name}>{name}</DataTableHead>
                ))}
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {Array.from({ length: 8 }, (_, row) => (
                <DataTableRow key={row}>
                  <DataTableCell>
                    <Skeleton className="h-4 w-36" />
                  </DataTableCell>
                  <DataTableCell>
                    <Skeleton className="h-4 w-28" />
                  </DataTableCell>
                  <DataTableCell>
                    <Skeleton className="h-4 w-20" />
                  </DataTableCell>
                  <DataTableCell>
                    <Skeleton className="h-4 w-20" />
                  </DataTableCell>
                  <DataTableCell>
                    <Skeleton className="h-4 w-32" />
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTableContent>
        </DataTableContainer>
      </DataTable>
    </div>
  );
});

const AuditRow = memo(function AuditRow({ entry }: { entry: AuditEntry }) {
  return (
    <DataTableRow>
      <DataTableCell className="whitespace-nowrap">
        <time dateTime={entry.occurred_at} title={entry.occurred_at}>
          {formatProvenance(entry.occurred_at)}
        </time>
      </DataTableCell>
      <DataTableCell>
        <span className="block">{formatAuditAction(entry.action)}</span>
        <code className="font-mono text-xs text-muted-foreground">
          {entry.action}
        </code>
      </DataTableCell>
      <DataTableCell>{entry.actor}</DataTableCell>
      <DataTableCell>
        {entry.subject ?? (
          <span className="text-muted-foreground">No subject</span>
        )}
      </DataTableCell>
      <DataTableCell>
        <div className="flex flex-wrap items-center gap-2">
          <span>{entry.scope.label}</span>
          <Badge variant="outline">{entry.scope.kind}</Badge>
        </div>
      </DataTableCell>
    </DataTableRow>
  );
});

export const AuditTable = memo(function AuditTable({
  feed,
  busy,
}: {
  feed: AuditFeedPage;
  busy: boolean;
}) {
  return (
    <div className="flex flex-col gap-4" aria-busy={busy}>
      <DataTableContainer>
        <DataTableContent>
          <DataTableHeader>
            <DataTableRow>
              {columns.map((name, index) => (
                <DataTableHead key={name} scope="col" sortKey={sortKeys[index]}>
                  {name}
                </DataTableHead>
              ))}
            </DataTableRow>
          </DataTableHeader>
          <DataTableBody>
            {feed.results.map((entry) => (
              <AuditRow key={entry.id} entry={entry} />
            ))}
          </DataTableBody>
        </DataTableContent>
      </DataTableContainer>
      <fieldset disabled={busy}>
        <DataTablePagination itemLabel="events" />
      </fieldset>
    </div>
  );
});
