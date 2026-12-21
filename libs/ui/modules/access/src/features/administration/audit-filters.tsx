'use client';
import { memo } from 'react';
import {
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
} from '@outcometrik/ui';
import {
  hasActiveAuditFilters,
  type AuditCategory,
  type AuditFilters,
} from './audit-api';

export const AuditFilterBar = memo(function AuditFilterBar({
  filters,
  categories,
  onChange,
  onReset,
}: {
  filters: AuditFilters;
  categories: AuditCategory[];
  onChange: (next: Partial<AuditFilters>) => void;
  onReset: () => void;
}) {
  return (
    <form
      role="search"
      aria-label="Filter audit events"
      onSubmit={(event) => event.preventDefault()}
    >
      <FieldGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto] xl:items-end">
        <Field>
          <FieldLabel htmlFor="audit-actor">Actor</FieldLabel>
          <Input
            id="audit-actor"
            placeholder="Username"
            autoComplete="off"
            maxLength={150}
            value={filters.actor}
            onChange={(e) => onChange({ actor: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="audit-category">Action category</FieldLabel>
          <NativeSelect
            id="audit-category"
            value={filters.category}
            disabled={categories.length === 0}
            onChange={(e) => onChange({ category: e.target.value })}
          >
            <NativeSelectOption value="">All categories</NativeSelectOption>
            {categories.map((category) => (
              <NativeSelectOption key={category.slug} value={category.slug}>
                {category.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="audit-from">From</FieldLabel>
          <Input
            id="audit-from"
            type="date"
            value={filters.dateFrom}
            max={filters.dateTo || undefined}
            onChange={(e) => onChange({ dateFrom: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="audit-to">To</FieldLabel>
          <Input
            id="audit-to"
            type="date"
            value={filters.dateTo}
            min={filters.dateFrom || undefined}
            onChange={(e) => onChange({ dateTo: e.target.value })}
          />
        </Field>
        {hasActiveAuditFilters(filters) && (
          <Button type="button" variant="ghost" onClick={onReset}>
            Reset filters
          </Button>
        )}
      </FieldGroup>
    </form>
  );
});
