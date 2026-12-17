import { cva } from 'class-variance-authority';

export const dataTableVariants = cva('flex w-full flex-col gap-2.5', {
  variants: {
    density: {
      compact: '[&_td]:py-1.5 [&_th]:h-9',
      default: '[&_td]:py-2.5 [&_th]:h-10',
      comfortable: '[&_td]:py-3.5 [&_th]:h-11',
    },
  },
  defaultVariants: {
    density: 'default',
  },
});

export const dataTableRowVariants = cva(
  'group/row border-b border-[var(--hairline,var(--border))] transition-colors duration-150 ease-out motion-reduce:transition-none has-aria-expanded:bg-[var(--surface-tray,var(--surface-hover))]/65 data-[state=selected]:bg-[var(--accent-soft)]/45',
  {
    variants: {
      interactive: {
        true: 'hover:bg-[var(--surface-tray,var(--surface-hover))]/60',
        false: '',
      },
    },
    defaultVariants: {
      interactive: true,
    },
  },
);

export const dataTableHeadVariants = cva(
  'px-3.5 text-left align-middle text-[11px] font-semibold tracking-wide whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[1px]',
  {
    variants: {
      numeric: {
        true: 'text-right font-mono [font-variant-numeric:tabular-nums_slashed-zero]',
        false: '',
      },
    },
    defaultVariants: {
      numeric: false,
    },
  },
);
