'use client';

import { Building2Icon, CheckIcon, ChevronDownIcon } from 'lucide-react';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@outcometrik/ui';
import { useInstitutionsStore, useSelectedInstitution } from '../institutions';

export function InstitutionWorkspaceSwitcher({
  compact,
}: {
  compact: boolean;
}) {
  const institution = useSelectedInstitution();
  const institutions = useInstitutionsStore((state) => state.institutions);
  const selectInstitution = useInstitutionsStore(
    (state) => state.selectInstitution,
  );
  const initials = institution.label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`Switch institution. Current institution: ${institution.label}`}
          title={compact ? institution.label : undefined}
          className={
            compact
              ? 'relative size-9 rounded-md p-0'
              : 'h-11 w-full justify-start gap-2.5 px-2'
          }
        >
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded bg-primary text-[10px] font-semibold text-primary-foreground"
          >
            {initials || <Building2Icon className="size-3.5" />}
          </span>
          {!compact && (
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className="block text-[11px] text-muted-foreground">
                Workspace
              </span>
              <span className="block truncate text-xs font-semibold">
                {institution.label}
              </span>
            </span>
          )}
          <ChevronDownIcon
            className={
              compact
                ? 'absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-sidebar'
                : 'size-3.5 shrink-0 text-muted-foreground'
            }
            aria-hidden="true"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side={compact ? 'right' : 'bottom'}
        align="start"
        className="w-64 p-2"
      >
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
          Switch institution
        </p>
        <div className="flex flex-col gap-0.5">
          {institutions.map((item) => {
            const selected = item.id === institution.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={selected ? 'true' : undefined}
                onClick={() => selectInstitution(item.id)}
                className="flex items-center justify-between gap-3 rounded px-2 py-2 text-left text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate">{item.label}</span>
                {selected && (
                  <CheckIcon className="size-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
