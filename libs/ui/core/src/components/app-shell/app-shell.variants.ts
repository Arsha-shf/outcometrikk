import { cva } from 'class-variance-authority';

export const appShellNavItemVariants = cva(
  'relative flex min-h-8 items-center rounded-[var(--radius-input)] text-[13.5px] transition-[background-color,color,transform] duration-100 ease-snappy active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none motion-reduce:active:scale-100',
  {
    variants: {
      variant: {
        sidebar: '',
        topbar: 'h-9 min-h-9 px-3 gap-2',
      },
      compact: {
        true: 'min-h-14 justify-center px-1 py-2',
        false: 'justify-between gap-2.5 px-2.5 py-1',
      },
      active: {
        true: 'bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)] shadow-[var(--elevation-highlight)]',
        false:
          'text-sidebar-foreground hover:bg-[var(--surface-hover)] hover:text-foreground',
      },
    },
    compoundVariants: [
      {
        variant: 'sidebar',
        active: true,
        class:
          'before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-[var(--brand-gold)] [&_svg]:text-[var(--accent-primary)]',
      },
      {
        variant: 'topbar',
        compact: false,
        class: 'justify-start py-0',
      },
      {
        variant: 'topbar',
        active: true,
        class:
          'bg-[var(--accent-soft)] text-[var(--accent-primary)] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--brand-gold)]',
      },
      {
        variant: 'topbar',
        active: false,
        class: 'text-muted-foreground',
      },
    ],
    defaultVariants: {
      variant: 'sidebar',
      compact: false,
      active: false,
    },
  },
);
