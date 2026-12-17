'use client';

import * as React from 'react';
import { CheckIcon, ChevronsUpDownIcon, SearchIcon, XIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useControllableState } from '../../hooks/use-controllable-state';
import {
  RovingFocusGroup,
  RovingFocusItem,
} from '../../primitives/roving-focus';
import { cn } from '../../utils/cn';
import { Button } from '../button';

export interface SearchableDropdownOption {
  /** Option value passed to `onValueChange`. */
  value: string;
  /** Primary display label. */
  label: string;
  /** Optional secondary metadata shown below the label inside the menu. */
  description?: string;
  /** Optional compact trailing pill (e.g. "Released", "100 pts"). */
  badge?: string;
  /** Extra search terms matched alongside label and description. */
  keywords?: string;
  /** Prevents selection of this option. */
  disabled?: boolean;
}

export interface SearchableDropdownProps {
  /** Optional DOM id attached to the trigger button (works with `<label htmlFor>`). */
  id?: string;
  /** Accessible name for the combobox trigger and listbox. */
  'aria-label'?: string;
  /** ID of element labelling this dropdown. */
  'aria-labelledby'?: string;
  /** Static options list. */
  options: SearchableDropdownOption[];
  /** Controlled selected value. */
  value?: string;
  /** Uncontrolled initial selected value. */
  defaultValue?: string;
  /** Callback invoked when an option is selected. */
  onValueChange?: (value: string) => void;
  /** Placeholder shown when no option matches the current value. */
  placeholder?: string;
  /** Search input placeholder. */
  searchPlaceholder?: string;
  /** Message rendered when no options match the query. */
  emptyText?: string;
  /** Whether to show the inline search input (default: true). */
  searchable?: boolean;
  /** Disables the trigger button. */
  disabled?: boolean;
  /** Visual height scale matching compact toolbars (`sm`) or form fields (`default`). */
  size?: 'sm' | 'default';
  /** Alignment of the floating popover relative to the trigger. */
  align?: 'start' | 'center' | 'end';
  /** Classes merged onto the trigger button. */
  className?: string;
  /** Classes merged onto the floating menu content. */
  contentClassName?: string;
}

/**
 * SmoothUI-inspired animated single-select searchable dropdown built on Radix Popover
 * and roving keyboard focus. Replaces clunky native `<select>` controls in data table
 * toolbars and upper filter bars with fast type-to-filter search and micro-interactions.
 */
export function SearchableDropdown({
  id: idProp,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  options,
  value: valueProp,
  defaultValue = '',
  onValueChange,
  placeholder = 'Select an option…',
  searchPlaceholder = 'Search…',
  emptyText = 'No matching options.',
  searchable = true,
  disabled = false,
  size = 'default',
  align = 'start',
  className,
  contentClassName,
}: SearchableDropdownProps) {
  const generatedId = React.useId();
  const id = idProp ?? generatedId;
  const prefersReducedMotion = useReducedMotion();
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [value, setValue] = useControllableState<string>({
    prop: valueProp,
    defaultProp: defaultValue,
    onChange: onValueChange,
  });

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const filteredOptions = React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!searchable || !trimmed) return options;
    return options.filter((opt) => {
      const haystack =
        `${opt.label} ${opt.description ?? ''} ${opt.badge ?? ''} ${opt.keywords ?? ''}`.toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [options, query, searchable]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  }

  function selectOption(option: SearchableDropdownOption) {
    if (option.disabled) return;
    setValue(option.value);
    handleOpenChange(false);
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      const firstEnabled = filteredOptions.find((opt) => !opt.disabled);
      if (firstEnabled) {
        event.preventDefault();
        selectOption(firstEnabled);
      }
    }
  }

  const resolvedLabel = ariaLabel ?? placeholder;

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <PopoverPrimitive.Trigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          size={size === 'sm' ? 'sm' : 'default'}
          role="combobox"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          data-slot="searchable-dropdown-trigger"
          className={cn(
            'justify-between gap-2 border-[var(--hairline,var(--input))] bg-[var(--surface-panel,var(--card))] font-normal text-foreground shadow-[var(--elevation-raised)] hover:bg-[var(--surface-tray,var(--accent))]/55',
            size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs',
            !selectedOption && 'text-muted-foreground',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate text-left">
            <span className="truncate">
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.badge && (
              <span className="tabular-mono shrink-0 rounded bg-[var(--surface-tray,var(--muted))] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {selectedOption.badge}
              </span>
            )}
          </span>
          <ChevronsUpDownIcon
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
              open && 'text-foreground',
            )}
            aria-hidden="true"
          />
        </Button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align={align}
          sideOffset={6}
          data-slot="searchable-dropdown-content"
          onOpenAutoFocus={(event) => {
            if (searchable && searchInputRef.current) {
              event.preventDefault();
              searchInputRef.current.focus();
            }
          }}
          className={cn(
            'z-50 min-w-[max(var(--radix-popover-trigger-width),210px)] origin-(--radix-popover-content-transform-origin) overflow-hidden rounded-[var(--radius-xl,14px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--popover))] p-1.5 text-popover-foreground shadow-[var(--elevation-floating)] outline-none',
            'data-[state=open]:animate-in data-[state=open]:duration-150 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97]',
            'data-[state=closed]:animate-out data-[state=closed]:duration-100 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97]',
            'data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1',
            contentClassName,
          )}
        >
          {searchable && (
            <div className="relative mb-1.5 flex items-center">
              <SearchIcon
                className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id={`${id}-search`}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                aria-label={`${resolvedLabel} search`}
                className="h-8 w-full rounded-lg border border-[var(--hairline,var(--input))] bg-[var(--surface-tray,var(--muted))]/55 pr-7 pl-8 text-xs text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:bg-[var(--surface-panel,var(--card))] focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-1.5 rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <XIcon className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <RovingFocusGroup
            id={`${id}-listbox`}
            role="listbox"
            aria-label={resolvedLabel}
            orientation="vertical"
            className="max-h-60 space-y-0.5 overflow-y-auto"
          >
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => {
                const selected = option.value === value;
                return (
                  <RovingFocusItem
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    disabled={option.disabled}
                    onClick={() => selectOption(option)}
                    className={cn(
                      'group/opt flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors outline-none',
                      selected
                        ? 'bg-[var(--accent-soft)]/70 font-medium text-foreground'
                        : 'text-foreground/90 hover:bg-[var(--surface-tray,var(--accent))]/75 focus-visible:bg-[var(--surface-tray,var(--accent))]/75',
                      option.disabled && 'pointer-events-none opacity-45',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate leading-snug">{option.label}</p>
                      {option.description && (
                        <p className="truncate text-[11px] font-normal text-muted-foreground">
                          {option.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {option.badge && (
                        <span className="tabular-mono rounded bg-[var(--surface-tray,var(--muted))] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {option.badge}
                        </span>
                      )}
                      <span className="flex size-4 items-center justify-center">
                        {selected && (
                          <motion.span
                            initial={
                              prefersReducedMotion
                                ? false
                                : { scale: 0.6, opacity: 0 }
                            }
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.14 }}
                            className="inline-flex text-[var(--accent-primary,var(--primary))]"
                          >
                            <CheckIcon
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          </motion.span>
                        )}
                      </span>
                    </div>
                  </RovingFocusItem>
                );
              })
            ) : (
              <p className="px-2.5 py-4 text-center text-xs text-muted-foreground">
                {emptyText}
              </p>
            )}
          </RovingFocusGroup>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
