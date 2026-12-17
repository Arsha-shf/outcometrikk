import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-[var(--control-gap,0.375rem)] overflow-hidden rounded-[var(--radius-input,6px)] border border-transparent bg-clip-padding text-[length:var(--control-text,0.8125rem)] font-medium whitespace-nowrap transition-[transform,translate,scale,background-color,border-color,color,box-shadow] duration-100 ease-snappy select-none outline-none active:not-aria-[haspopup]:translate-y-px active:not-aria-[haspopup]:scale-[0.985] motion-reduce:transform-none motion-reduce:transition-none motion-reduce:active:not-aria-[haspopup]:translate-none motion-reduce:active:not-aria-[haspopup]:scale-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[var(--elevation-raised)] hover:bg-[var(--accent-hover)]',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[var(--elevation-raised)] hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
        outline:
          'border-[var(--hairline-strong,var(--border-strong))] bg-[var(--surface-panel,var(--card))] shadow-[var(--elevation-raised)] hover:bg-[var(--surface-subtle)] hover:text-foreground dark:bg-transparent dark:hover:bg-[var(--surface-hover)]',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]',
        ghost:
          'text-muted-foreground hover:bg-[var(--surface-subtle)] hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline active:scale-100 active:translate-y-0',
      },
      size: {
        default:
          'h-[var(--control-h,2rem)] px-[var(--control-px,0.75rem)] py-1.5 has-[>svg]:px-2.5',
        xs: "h-6 gap-1 rounded-[var(--radius-input,6px)] px-2 text-[11.5px] has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[var(--radius-input,6px)] px-2.5 text-xs has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 rounded-[var(--radius-input,6px)] px-4 has-[>svg]:px-3.5',
        icon: 'size-[var(--control-h,2rem)]',
        'icon-xs':
          "size-6 rounded-[var(--radius-input,6px)] [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-7',
        'icon-lg': 'size-9',
      },
      effect: {
        none: '',
        shine:
          'after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:w-1/2 after:-translate-x-full after:bg-gradient-to-r after:from-transparent after:via-white/20 after:to-transparent hover:after:animate-[ot-sheen_700ms_ease-out] motion-reduce:after:hidden',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
      effect: 'none',
    },
  },
);

export const buttonGroupVariants = cva('inline-flex items-center', {
  variants: {
    orientation: {
      horizontal:
        'flex-row [&>*:not(:first-child)]:rounded-l-none [&>*:not(:last-child)]:rounded-r-none [&>*:not(:first-child)]:-ml-px',
      vertical:
        'flex-col items-stretch [&>*:not(:first-child)]:rounded-t-none [&>*:not(:last-child)]:rounded-b-none [&>*:not(:first-child)]:-mt-px',
    },
  },
  defaultVariants: {
    orientation: 'horizontal',
  },
});
