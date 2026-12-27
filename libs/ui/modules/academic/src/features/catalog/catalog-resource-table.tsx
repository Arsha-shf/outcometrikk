'use client';

import { useMemo, useState } from 'react';
import { ListFilterIcon } from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableContainer,
  DataTableContent,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTablePagination,
  DataTableRow,
  DataTableSearch,
  DataTableToolbar,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  NativeSelect,
  NativeSelectOption,
  type DataTableSort,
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
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState<DataTableSort | null>(null);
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
  const columnCount = columns.length + (editable ? 1 : 0);
  const definition = CATALOG_RESOURCES.find((item) => item.id === resource);
  const coursePrograms = useMemo(() => buildCourseProgramsMap(data), [data]);
  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesSearch =
        !query ||
        columns.some((column) =>
          cellText(resource, column.key, row, data, coursePrograms)
            .toLowerCase()
            .includes(query),
        );
      const matchesFilters = Object.entries(filters).every(
        ([key, value]) =>
          !value ||
          cellText(resource, key, row, data, coursePrograms)
            .toLowerCase()
            .includes(value.trim().toLowerCase()),
      );
      return matchesSearch && matchesFilters;
    });
  }, [columns, coursePrograms, data, filters, resource, rows, search]);
  const sortedRows = useMemo(() => {
    if (!sort) return filteredRows;
    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...filteredRows].sort((left, right) => {
      const leftValue = cellText(
        resource,
        sort.key,
        left,
        data,
        coursePrograms,
      );
      const rightValue = cellText(
        resource,
        sort.key,
        right,
        data,
        coursePrograms,
      );
      const leftNumber = Number(leftValue);
      const rightNumber = Number(rightValue);
      const comparison =
        leftValue !== '' &&
        rightValue !== '' &&
        Number.isFinite(leftNumber) &&
        Number.isFinite(rightNumber)
          ? leftNumber - rightNumber
          : leftValue.localeCompare(rightValue, undefined, {
              numeric: true,
              sensitivity: 'base',
            });
      return comparison * direction;
    });
  }, [coursePrograms, data, filteredRows, resource, sort]);
  const pageRows = sortedRows.slice((page - 1) * pageSize, page * pageSize);
  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  return (
    <>
      <DataTable
        density="compact"
        sort={sort}
        onSortChange={(nextSort) => {
          setSort(nextSort);
          setPage(1);
        }}
        search={search}
        onSearchChange={setSearch}
        page={page}
        onPageChange={setPage}
        pageSize={pageSize}
        totalCount={filteredRows.length}
      >
        <DataTableToolbar>
          <p className="text-xs text-muted-foreground">
            {filteredRows.length}{' '}
            {filteredRows.length === 1 ? 'record' : 'records'}
            {search && ` matching “${search}”`}
          </p>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <DataTableSearch
              label={`Search ${definition?.label.toLowerCase()} records`}
              placeholder="Search records…"
            />
            <Button
              type="button"
              size="sm"
              variant={activeFilterCount > 0 ? 'outline' : 'secondary'}
              aria-expanded={filtersOpen}
              aria-controls={`catalog-${resource}-filters`}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <ListFilterIcon className="size-3.5" aria-hidden="true" />
              Filter
              {activeFilterCount > 0 && (
                <span className="ml-1 tabular-nums">{activeFilterCount}</span>
              )}
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              Add new
            </Button>
          </div>
        </DataTableToolbar>

        {filtersOpen && (
          <div
            id={`catalog-${resource}-filters`}
            className="grid gap-2 rounded-md border border-border bg-muted/25 p-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            {columns.map((column) => (
              <label key={column.key} className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">
                  Filter {column.label.toLowerCase()}
                </span>
                <Input
                  value={filters[column.key] ?? ''}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      [column.key]: event.target.value,
                    }));
                    setPage(1);
                  }}
                  placeholder={`Any ${column.label.toLowerCase()}`}
                  aria-label={`Filter by ${column.label}`}
                  className="h-8 text-xs"
                />
              </label>
            ))}
            {activeFilterCount > 0 && (
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFilters({});
                    setPage(1);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        )}

        <DataTableContainer>
          <DataTableContent aria-label={`${definition?.label} records`}>
            <DataTableHeader>
              <DataTableRow interactive={false}>
                {columns.map((column) => (
                  <DataTableHead
                    key={column.key}
                    numeric={column.numeric}
                    sortKey={column.key}
                  >
                    {column.label}
                  </DataTableHead>
                ))}
                {editable && <DataTableHead>Actions</DataTableHead>}
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {pageRows.length === 0 ? (
                <DataTableEmpty colSpan={columnCount}>
                  {rows.length === 0
                    ? `No ${definition?.label.toLowerCase()} records yet.`
                    : `No ${definition?.label.toLowerCase()} records match “${search}”.`}
                </DataTableEmpty>
              ) : (
                pageRows.map((row) => {
                  const rowLabel = recordLabel(resource, row, data);
                  const courseId =
                    resource === 'offerings' ? String(row.course) : row.id;
                  const programTags = coursePrograms.get(courseId) ?? [];
                  return (
                    <DataTableRow key={row.id} rowId={row.id}>
                      {columns.map((column) => {
                        const value = cellText(
                          resource,
                          column.key,
                          row,
                          data,
                          coursePrograms,
                        );
                        return (
                          <DataTableCell
                            key={column.key}
                            numeric={column.numeric}
                            className={
                              column.numeric || column.monospace
                                ? 'font-mono text-xs tabular-nums'
                                : undefined
                            }
                          >
                            {column.key === 'status' &&
                            value.toLowerCase() === 'withdrawn' ? (
                              <RecordStateBadge state="withdrawn" />
                            ) : column.key === 'status' ||
                              column.key === 'active' ? (
                              <span className="inline-flex items-center gap-2 text-xs">
                                <span
                                  aria-hidden="true"
                                  className={`size-1.5 rounded-full ${statusTone(value.toLowerCase())}`}
                                />
                                {value}
                              </span>
                            ) : column.key === 'programs' &&
                              programTags.length > 0 ? (
                              <span className="flex flex-wrap gap-1">
                                {programTags.map((tag) => (
                                  <Badge key={tag.id} variant="outline">
                                    {tag.code}
                                  </Badge>
                                ))}
                              </span>
                            ) : (
                              value
                            )}
                          </DataTableCell>
                        );
                      })}
                      {editable && (
                        <DataTableCell>
                          <span className="flex gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit ${rowLabel}`}
                              onClick={() => setEditing(row)}
                            >
                              Edit
                            </Button>
                            {resource === 'offerings' && (
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={`Roster for ${rowLabel}`}
                                onClick={() => setRoster(row)}
                              >
                                Roster
                              </Button>
                            )}
                          </span>
                        </DataTableCell>
                      )}
                    </DataTableRow>
                  );
                })
              )}
            </DataTableBody>
          </DataTableContent>
        </DataTableContainer>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Rows per page
            <NativeSelect
              size="sm"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              aria-label="Rows per page"
              className="h-7 w-17 px-2 pr-7 text-xs"
            >
              {[10, 25, 50, 100].map((size) => (
                <NativeSelectOption key={size} value={size}>
                  {size}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <DataTablePagination
            itemLabel={`${definition?.label.toLowerCase()} records`}
          />
        </div>
      </DataTable>

      <Dialog
        open={createOpen || Boolean(editing)}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setCreateOpen(false);
            setEditing(undefined);
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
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
