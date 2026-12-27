import { cva } from 'class-variance-authority';

export const dialogOverlayVariants = cva(
  'fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] data-[state=open]:animate-[ot-fade-in_180ms_ease-out] data-[state=closed]:animate-[ot-fade-out_150ms_ease-in] motion-reduce:animate-none',
);

export const dialogContentVariants = cva(
  'fixed z-50 grid bg-card text-card-foreground border-[var(--border-strong)] shadow-[var(--shadow-lg)] outline-none motion-reduce:animate-none',
  {
    variants: {
      variant: {
        modal:
          'top-1/2 left-1/2 w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-[var(--radius-modal,14px)] border p-6 data-[state=open]:animate-[ot-dialog-in_180ms_ease-out] data-[state=closed]:animate-[ot-dialog-out_150ms_ease-in]',
        'drawer-left':
          'content-start overflow-y-auto [&_[data-slot=dialog-header]]:pr-8 [&_[data-slot=dialog-header]]:text-left [&_[data-slot=dialog-header]]:border-b [&_[data-slot=dialog-header]]:pb-3 inset-y-0 left-0 h-full w-[280px] max-w-[85vw] gap-4 border-r p-5 data-[state=open]:animate-[ot-drawer-left-in_200ms_ease-out] data-[state=closed]:animate-[ot-drawer-left-out_160ms_ease-in]',
        'drawer-right':
          'content-start overflow-y-auto [&_[data-slot=dialog-header]]:pr-8 [&_[data-slot=dialog-header]]:text-left [&_[data-slot=dialog-header]]:border-b [&_[data-slot=dialog-header]]:pb-3 inset-y-0 right-0 h-full w-[320px] max-w-[85vw] gap-4 border-l p-5 data-[state=open]:animate-[ot-drawer-right-in_200ms_ease-out] data-[state=closed]:animate-[ot-drawer-right-out_160ms_ease-in]',
      },
      size: {
        sm: '',
        md: '',
        lg: '',
        xl: '',
        full: '',
      },
    },
    compoundVariants: [
      { variant: 'modal', size: 'sm', class: 'sm:max-w-sm' },
      { variant: 'modal', size: 'md', class: 'sm:max-w-lg' },
      { variant: 'modal', size: 'lg', class: 'sm:max-w-2xl' },
      { variant: 'modal', size: 'xl', class: 'sm:max-w-4xl' },
      {
        variant: 'modal',
        size: 'full',
        class: 'h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]',
      },
    ],
    defaultVariants: {
      variant: 'modal',
      size: 'md',
    },
  },
);
