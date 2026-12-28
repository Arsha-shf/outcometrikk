'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowRightIcon,
  BookOpenIcon,
  Building2Icon,
  CalendarDaysIcon,
  ClipboardCheckIcon,
  GraduationCapIcon,
  ListChecksIcon,
  PanelsTopLeftIcon,
  UserRoundCogIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import type { CatalogResource } from './api';
import { CatalogRecordForm } from './catalog-record-form';
import {
  CATALOG_RESOURCES,
  recordLabel,
  type CatalogData,
} from './catalog-schema';

const RESOURCE_ICONS: Record<CatalogResource, LucideIcon> = {
  departments: Building2Icon,
  programs: GraduationCapIcon,
  terms: CalendarDaysIcon,
  courses: BookOpenIcon,
  'program-courses': ListChecksIcon,
  offerings: PanelsTopLeftIcon,
  'program-memberships': UsersIcon,
  'instructor-assignments': UserRoundCogIcon,
  enrollments: ClipboardCheckIcon,
};

/** Responsive entity gallery with a focused create dialog for each resource. */
export function CatalogResourceGallery({
  data,
  institutionId,
  initialResource,
  onSaved,
}: {
  data: CatalogData;
  institutionId: string;
  initialResource?: CatalogResource;
  onSaved: (resource: CatalogResource) => void;
}) {
  const [filter, setFilter] = useState<CatalogResource | 'all'>('all');
  const [activeResource, setActiveResource] = useState<CatalogResource | null>(
    initialResource ?? null,
  );
  const resources =
    filter === 'all'
      ? CATALOG_RESOURCES
      : CATALOG_RESOURCES.filter((item) => item.id === filter);
  const activeDefinition = CATALOG_RESOURCES.find(
    (item) => item.id === activeResource,
  );

  function openCreate(resource: CatalogResource) {
    setActiveResource(resource);
  }

  return (
    <Dialog
      open={activeResource !== null}
      onOpenChange={(open) => {
        if (!open) setActiveResource(null);
      }}
    >
      <section
        aria-labelledby="catalog-record-types-title"
        className="flex flex-col gap-4"
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="catalog-record-types-title"
              className="text-sm font-semibold tracking-tight"
            >
              Record types
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Choose a record type to add a scoped catalog entry.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <NativeSelect
              aria-label="Filter academic catalog"
              className="h-8 w-auto min-w-20 rounded-full px-3 text-xs"
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as CatalogResource | 'all')
              }
            >
              <NativeSelectOption value="all">All</NativeSelectOption>
              {CATALOG_RESOURCES.map((item) => (
                <NativeSelectOption key={item.id} value={item.id}>
                  {item.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button
              size="sm"
              className="rounded-full px-4"
              onClick={() =>
                openCreate(filter === 'all' ? 'departments' : filter)
              }
            >
              Add new
            </Button>
          </div>
        </header>
        <ul className="grid gap-3 sm:grid-cols-2">
          {resources.map((item) => {
            const rows = data[item.id];
            const firstRecord = rows[0];
            const Icon = RESOURCE_ICONS[item.id];

            return (
              <li key={item.id}>
                <Link
                  href={`/admin/academic/${item.id}`}
                  className="group flex h-full w-full items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-card p-3 text-left transition-[border-color,background-color] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
                >
                  <span className="flex min-h-[3.75rem] min-w-14 flex-col items-center justify-center rounded-lg bg-muted/70 px-2 text-center group-hover:bg-accent/50">
                    <span className="font-mono text-lg font-semibold tabular-nums leading-none">
                      {rows.length}
                    </span>
                    <span className="mt-1 text-[10px] text-muted-foreground">
                      {rows.length === 1 ? 'record' : 'records'}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 self-center">
                    <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium">
                        <Icon
                          className="size-4 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        {item.label}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {rows.length > 0 ? 'In catalog' : 'Needs setup'}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">
                      {firstRecord
                        ? `${recordLabel(item.id, firstRecord, data)}${rows.length > 1 ? ` · +${rows.length - 1} more` : ''}`
                        : item.description}
                    </span>
                    <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)]">
                      View records
                      <ArrowRightIcon className="size-3" aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        {activeResource && activeDefinition && (
          <>
            <DialogHeader>
              <DialogTitle>
                Add {activeDefinition.label.toLowerCase()}
              </DialogTitle>
              <DialogDescription>
                {activeDefinition.description}
              </DialogDescription>
            </DialogHeader>
            <CatalogRecordForm
              key={`${institutionId}-${activeResource}`}
              resource={activeResource}
              institutionId={institutionId}
              data={data}
              onSaved={() => {
                onSaved(activeResource);
                setActiveResource(null);
              }}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
