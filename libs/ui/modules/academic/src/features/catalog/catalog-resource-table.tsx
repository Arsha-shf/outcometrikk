'use client';

import { useMemo, useState } from 'react';
import { ListFilterIcon } from 'lucide-react';
import {
  Badge,
  Button,
  RecordDataTable,
  type RecordTableColumn,
  DataTableRowActions,
  useDataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  NativeSelect,
  NativeSelectOption,
  RecordStateBadge,
} from '@outcometrik/ui';
import type { CatalogResource, CatalogRow } from './api';
import { CatalogRecordForm } from './catalog-record-form';
import {
  CATALOG_RESOURCE_COLUMNS,
  CATALOG_RESOURCES,
  recordLabel,
  type CatalogData,
} from './catalog-schema';
import { OfferingRoster } from './offering-roster';
import { linkedProgramIds, termPeriod } from './program-links';

function statusTone(value: string) {
  if (['active', 'approved', 'completed', 'enrolled'].includes(value)) {
    return 'bg-[var(--status-success-fg)]';
  }
  if (['proposed', 'pending'].includes(value)) {
    return 'bg-[var(--status-warn-fg)]';
  }
  if (['withdrawn', 'incomplete', 'inactive'].includes(value)) {
    return 'bg-[var(--status-danger-fg)]';
  }
  return 'bg-muted-foreground';
}

type ProgramTag = { id: string; code: string };

function buildCourseProgramsMap(data: CatalogData) {
  const byId = new Map<string, ProgramTag>(
    data.programs.map((program) => [
      program.id,
      { id: program.id, code: String(program.code) },
    ]),
  );
  const courseIds = new Set(
    data['program-courses'].map((link) => String(link.course)),
  );
  const result = new Map<string, ProgramTag[]>();
  for (const courseId of courseIds) {
    const tags = linkedProgramIds(data['program-courses'], courseId)
      .map((programId) => byId.get(programId))
      .filter((tag): tag is ProgramTag => Boolean(tag));
    if (tags.length > 0) result.set(courseId, tags);
  }
  return result;
}

function cellText(
  resource: CatalogResource,
  key: string,
  row: CatalogRow,
  data: CatalogData,
  coursePrograms: Map<string, ProgramTag[]>,
) {
  if (key === 'period') return termPeriod(row);
  if (key === 'programs') {
    const courseId = resource === 'offerings' ? String(row.course) : row.id;
    const tags = coursePrograms.get(courseId) ?? [];
    return tags.map((tag) => tag.code).join(', ') || '—';
  }
  const value = row[key];
  if (value === undefined || value === null || value === '') return '—';
  if (key === 'active') return value ? 'Active' : 'Inactive';

  if (key === 'program' || key === 'course') {
    const relatedResource = key === 'program' ? 'programs' : 'courses';
    const related = data[relatedResource].find(
      (record) => record.id === String(value),
    );
    return related
      ? recordLabel(relatedResource, related, data)
      : String(value);
  }

  if (key === 'term' || key === 'admitted_term') {
    const term = data.terms.find((record) => record.id === String(value));
    return term
      ? [term.year, term.season].filter(Boolean).join(' · ')
      : String(value);
  }

  if (key === 'offering') {
    const offering = data.offerings.find(
      (record) => record.id === String(value),
    );
    return offering ? recordLabel('offerings', offering, data) : String(value);
  }

  if (key === 'effective_from' || key === 'effective_to') {
    return String(value).slice(0, 10);
  }

  if (key === 'status' || key === 'season') {
    const text = String(value);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  return String(value);
}

export function CatalogResourceTable({
  resource,
  data,
  institutionId,
  onSaved,
}: {
  resource: CatalogResource;
  data: CatalogData;
  institutionId: string;
  onSaved: (resource: CatalogResource) => void;
}) {
  const [pageSize, setPageSize] = useState(25);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogRow>();
  const [saving, setSaving] = useState(false);
  const [roster, setRoster] = useState<CatalogRow>();
  const editable = ['programs', 'terms', 'courses', 'offerings'].includes(
    resource,
  );
  const rows = data[resource];
  const columns = CATALOG_RESOURCE_COLUMNS[resource];
  const definition = CATALOG_RESOURCES.find((item) => item.id === resource);
  const coursePrograms = useMemo(() => buildCourseProgramsMap(data), [data]);
  const getText = (key: string, row: CatalogRow) =>
    cellText(resource, key, row, data, coursePrograms);
  const filteredRows = rows.filter((row) =>
    Object.entries(filters).every(([key, filter]) =>
      getText(key, row)
        .toLocaleLowerCase()
        .includes(filter.trim().toLocaleLowerCase()),
    ),
  );
  const tableColumns: RecordTableColumn<CatalogRow>[] = columns.map(
    (column) => ({
      key: column.key,
      header: column.label,
      numeric: column.numeric,
      value: (row) => {
        const value = getText(column.key, row);
        return column.numeric && Number.isFinite(Number(value))
          ? Number(value)
          : value;
      },
      cell: (row) => {
        const value = getText(column.key, row);
        if (column.key === 'status' && value.toLowerCase() === 'withdrawn')
          return <RecordStateBadge state="withdrawn" />;
        if (column.key === 'status' || column.key === 'active')
          return (
            <span className="inline-flex items-center gap-2 text-xs">
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${statusTone(value.toLowerCase())}`}
              />
              {value}
            </span>
          );
        if (column.key === 'programs') {
          const tags = coursePrograms.get(
            resource === 'offerings' ? String(row.course) : row.id,
          );
          if (tags?.length)
            return (
              <span className="flex flex-wrap gap-1">
                {tags.map((tag) => (
                  <Badge key={tag.id} variant="outline">
                    {tag.code}
                  </Badge>
                ))}
              </span>
            );
        }
        return (
          <span
            className={
              column.monospace ? 'font-mono text-xs tabular-nums' : undefined
            }
          >
            {value}
          </span>
        );
      },
    }),
  );
  if (editable)
    tableColumns.push({
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <DataTableRowActions
          label={`Actions for ${recordLabel(resource, row, data)}`}
          actions={[
            { label: 'Edit record', onSelect: () => setEditing(row) },
            ...(resource === 'offerings'
              ? [{ label: 'View roster', onSelect: () => setRoster(row) }]
              : []),
          ]}
        />
      ),
    });
  return (
    <>
      <RecordDataTable
        key={resource}
        rows={filteredRows}
        columns={tableColumns}
        getRowId={(row) => row.id}
        getSearchText={(row) =>
          columns.map((col) => getText(col.key, row)).join(' ')
        }
        caption={`${definition?.label} records`}
        itemLabel="records"
        searchLabel={`Search ${definition?.label.toLowerCase()} records`}
        pageSize={pageSize}
        emptyMessage={
          rows.length === 0
            ? `No ${definition?.label.toLowerCase()} records yet.`
            : 'No records match your search and filters.'
        }
        toolbar={
          <CatalogTableControls
            columns={columns}
            filters={filters}
            onFiltersChange={setFilters}
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            onCreate={() => setCreateOpen(true)}
          />
        }
      />

      <Dialog
        open={createOpen || Boolean(editing)}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setCreateOpen(false);
            setEditing(undefined);
          }
        }}
      >
        <DialogContent
          variant="drawer-right"
          className="max-h-dvh overflow-y-auto sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit' : 'Add'} {definition?.label.toLowerCase()}
            </DialogTitle>
            <DialogDescription>{definition?.description}</DialogDescription>
          </DialogHeader>
          <CatalogRecordForm
            key={`${institutionId}-${resource}-${editing?.id ?? 'new'}`}
            record={editing}
            resource={resource}
            institutionId={institutionId}
            data={data}
            onPendingChange={setSaving}
            onSaved={() => {
              onSaved(resource);
              setCreateOpen(false);
              setEditing(undefined);
            }}
          />
        </DialogContent>
      </Dialog>
      {roster && (
        <OfferingRoster
          offering={roster}
          label={recordLabel('offerings', roster, data)}
          data={data}
          onClose={() => setRoster(undefined)}
        />
      )}
    </>
  );
}

function CatalogTableControls({
  columns,
  filters,
  onFiltersChange,
  open,
  onOpenChange,
  pageSize,
  onPageSizeChange,
  onCreate,
}: {
  columns: readonly { key: string; label: string }[];
  filters: Record<string, string>;
  onFiltersChange: (next: Record<string, string>) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  onCreate: () => void;
}) {
  const { setPage } = useDataTable();
  const count = Object.values(filters).filter(Boolean).length;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <ListFilterIcon aria-hidden="true" />
        Filter{count > 0 && ` (${count})`}
      </Button>
      <NativeSelect
        aria-label="Rows per page"
        size="sm"
        value={pageSize}
        onChange={(e) => {
          onPageSizeChange(Number(e.target.value));
          setPage(1);
        }}
      >
        {[10, 25, 50, 100].map((n) => (
          <NativeSelectOption value={n} key={n}>
            {n} rows
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button size="sm" onClick={onCreate}>
        Add new
      </Button>
      {open && (
        <div className="grid w-full gap-2 rounded-md border bg-muted/25 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {columns.map((column) => (
            <label className="grid gap-1 text-xs" key={column.key}>
              Filter {column.label.toLowerCase()}
              <Input
                aria-label={`Filter by ${column.label}`}
                value={filters[column.key] ?? ''}
                placeholder={`Any ${column.label.toLowerCase()}`}
                onChange={(e) => {
                  onFiltersChange({ ...filters, [column.key]: e.target.value });
                  setPage(1);
                }}
              />
            </label>
          ))}
          {count > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onFiltersChange({});
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}
    </>
  );
}
