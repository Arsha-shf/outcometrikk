'use client';

import * as React from 'react';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useControllableState } from '../../hooks/use-controllable-state';
import {
  RovingFocusGroup,
  RovingFocusItem,
} from '../../primitives/roving-focus';
import { cn } from '../../utils/cn';
import { Button } from '../button';

export interface ComboboxOptionItem {
  value: string;
  label: string;
}

export type MultiSelectOption = ComboboxOptionItem;

interface ComboboxContextValue {
  id: string;
  label: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  value: string[];
  toggleValue: (optionValue: string) => void;
  clearValues: () => void;
  search: string;
  setSearch: (search: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

const ComboboxContext = React.createContext<ComboboxContextValue | null>(null);

function useComboboxContext(): ComboboxContextValue {
  const ctx = React.useContext(ComboboxContext);
  if (!ctx) {
    throw new Error(
      'Combobox compound components must be rendered inside <Combobox>.',
    );
  }
  return ctx;
}

export interface ComboboxProps {
  id?: string;
  label: string;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

export function Combobox({
  id: idProp,
  label,
  value: valueProp,
  defaultValue = [],
  onValueChange,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
}: ComboboxProps) {
  const generatedId = React.useId();
  const id = idProp ?? generatedId;
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = React.useState('');

  const [value, setValue] = useControllableState<string[]>({
    prop: valueProp,
    defaultProp: defaultValue,
    onChange: onValueChange,
  });

  const [open, setOpenState] = useControllableState<boolean>({
    prop: openProp,
    defaultProp: defaultOpen,
    onChange: onOpenChange,
  });

  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      setOpenState(nextOpen);
      if (!nextOpen) setSearch('');
    },
    [setOpenState],
  );

  const toggleValue = React.useCallback(
    (optionValue: string) => {
      setValue((prev) =>
        prev.includes(optionValue)
          ? prev.filter((item) => item !== optionValue)
          : [...prev, optionValue],
      );
    },
    [setValue],
  );

  const clearValues = React.useCallback(() => {
    setValue([]);
  }, [setValue]);

  const ctx = React.useMemo<ComboboxContextValue>(
    () => ({
      id,
      label,
      open,
      setOpen,
      value,
      toggleValue,
      clearValues,
      search,
      setSearch,
      searchInputRef,
    }),
    [id, label, open, setOpen, value, toggleValue, clearValues, search],
  );

  return (
    <ComboboxContext.Provider value={ctx}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        {children}
      </Popover.Root>
    </ComboboxContext.Provider>
  );
}

export interface ComboboxTriggerProps extends Omit<
  React.ComponentProps<typeof Button>,
  'id'
> {
  placeholder?: string;
  displayValue?: string;
}

export function ComboboxTrigger({
  className,
  placeholder = 'Select options…',
  displayValue,
  children,
  ...props
}: ComboboxTriggerProps) {
  const { id, label, open } = useComboboxContext();

  return (
    <Popover.Trigger asChild>
      <Button
        id={id}
        type="button"
        variant="outline"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-options`}
        className={cn('w-full justify-between font-normal', className)}
        {...props}
      >
        <span className="truncate text-left">
          {children ?? (displayValue || placeholder)}
        </span>
        <ChevronsUpDownIcon
          className="size-4 shrink-0 opacity-50"
          aria-hidden="true"
        />
      </Button>
    </Popover.Trigger>
  );
}

export type ComboboxContentProps = React.ComponentProps<typeof Popover.Content>;

export function ComboboxContent({
  className,
  align = 'start',
  sideOffset = 4,
  onOpenAutoFocus,
  children,
  ...props
}: ComboboxContentProps) {
  const { searchInputRef } = useComboboxContext();

  return (
    <Popover.Portal>
      <Popover.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 w-[var(--radix-popover-trigger-width)] min-w-[200px] origin-(--radix-popover-content-transform-origin) rounded-[var(--radius-xl,14px)] border border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--popover))] p-1.5 text-popover-foreground shadow-[var(--elevation-floating)] outline-none',
          'data-[state=open]:animate-in data-[state=open]:duration-150 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97]',
          'data-[state=closed]:animate-out data-[state=closed]:duration-100 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97]',
          className,
        )}
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event);
          if (!event.defaultPrevented && searchInputRef.current) {
            event.preventDefault();
            searchInputRef.current.focus();
          }
        }}
        {...props}
      >
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}

export interface ComboboxSearchProps extends Omit<
  React.ComponentProps<'input'>,
  'value' | 'onChange'
> {
  placeholder?: string;
}

export function ComboboxSearch({
  className,
  placeholder = 'Search options…',
  ...props
}: ComboboxSearchProps) {
  const { id, label, search, setSearch, searchInputRef } = useComboboxContext();

  return (
    <input
      ref={searchInputRef}
      id={`${id}-search`}
      type="search"
      value={search}
      onChange={(event) => setSearch(event.target.value)}
      placeholder={placeholder}
      aria-label={`${label} search`}
      className={cn(
        'mb-2 h-9 w-full rounded-[var(--radius-input,6px)] border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
        className,
      )}
      {...props}
    />
  );
}

export function ComboboxList({
  className,
  children,
  ...props
}: React.ComponentProps<'div'>) {
  const { id, label } = useComboboxContext();

  return (
    <RovingFocusGroup
      id={`${id}-options`}
      role="listbox"
      aria-label={label}
      aria-multiselectable="true"
      orientation="vertical"
      className={cn('max-h-56 overflow-y-auto', className)}
      {...props}
    >
      {children}
    </RovingFocusGroup>
  );
}

export interface ComboboxOptionProps extends Omit<
  React.ComponentProps<'button'>,
  'value'
> {
  value: string;
}

export function ComboboxOption({
  value: optionValue,
  className,
  children,
  onClick,
  ...props
}: ComboboxOptionProps) {
  const { value, toggleValue } = useComboboxContext();
  const selected = value.includes(optionValue);

  return (
    <RovingFocusItem
      type="button"
      role="option"
      aria-selected={selected}
      className={cn(
        'flex min-h-9 w-full items-center gap-2 rounded-sm px-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground',
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          toggleValue(optionValue);
        }
      }}
      {...props}
    >
      <span className="flex size-4 shrink-0 items-center justify-center rounded border border-primary">
        {selected && <CheckIcon className="size-3" aria-hidden="true" />}
      </span>
      <span className="truncate">{children}</span>
    </RovingFocusItem>
  );
}

export function ComboboxEmpty({
  className,
  children = 'No matching options.',
  ...props
}: React.ComponentProps<'p'>) {
  return (
    <p
      className={cn('px-2 py-3 text-sm text-muted-foreground', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function ComboboxFooter({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const { value, clearValues, setOpen } = useComboboxContext();

  return (
    <div
      className={cn('mt-2 flex justify-between border-t pt-2', className)}
      {...props}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={value.length === 0}
        onClick={clearValues}
      >
        Clear
      </Button>
      <Button type="button" size="sm" onClick={() => setOpen(false)}>
        Done
      </Button>
    </div>
  );
}

/**
 * Convenience composition wrapper supporting both controlled (`value` + `onChange`)
 * and uncontrolled (`defaultValue`) multi-select usage.
 */
export function MultiSelectCombobox({
  id,
  label,
  options,
  value,
  defaultValue = [],
  onChange,
  placeholder = 'Select options…',
  searchPlaceholder = 'Search options…',
}: {
  id?: string;
  label: string;
  options: ComboboxOptionItem[];
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
}) {
  const [internalValue, setInternalValue] = useControllableState({
    prop: value,
    defaultProp: defaultValue,
    onChange,
  });

  return (
    <Combobox
      id={id}
      label={label}
      value={internalValue}
      onValueChange={setInternalValue}
    >
      <MultiSelectComboboxBody
        options={options}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder}
      />
    </Combobox>
  );
}

function MultiSelectComboboxBody({
  options,
  placeholder,
  searchPlaceholder,
}: {
  options: ComboboxOptionItem[];
  placeholder: string;
  searchPlaceholder: string;
}) {
  const { value, search } = useComboboxContext();
  const filtered = options.filter((option) =>
    option.label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selectedLabels = options
    .filter((option) => value.includes(option.value))
    .map((option) => option.label);

  return (
    <>
      <ComboboxTrigger
        placeholder={placeholder}
        displayValue={selectedLabels.join(', ')}
      />
      <ComboboxContent>
        <ComboboxSearch placeholder={searchPlaceholder} />
        <ComboboxList>
          {filtered.length > 0 ? (
            filtered.map((option) => (
              <ComboboxOption key={option.value} value={option.value}>
                {option.label}
              </ComboboxOption>
            ))
          ) : (
            <ComboboxEmpty />
          )}
        </ComboboxList>
        <ComboboxFooter />
      </ComboboxContent>
    </>
  );
}
