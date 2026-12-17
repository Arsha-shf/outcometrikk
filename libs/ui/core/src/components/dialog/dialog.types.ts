import type * as React from 'react';
import type { VariantProps } from 'class-variance-authority';
import type { Dialog as DialogPrimitive } from 'radix-ui';
import type { dialogContentVariants } from './dialog.variants';

export interface DialogContextValue {
  open: boolean;
  close: () => void;
}

export type DialogProps = React.ComponentProps<typeof DialogPrimitive.Root>;

export type DialogTriggerProps = React.ComponentProps<
  typeof DialogPrimitive.Trigger
>;

export type DialogPortalProps = React.ComponentProps<
  typeof DialogPrimitive.Portal
>;

export type DialogCloseProps = React.ComponentProps<
  typeof DialogPrimitive.Close
>;

export type DialogOverlayProps = React.ComponentProps<
  typeof DialogPrimitive.Overlay
>;

export interface DialogContentProps
  extends
    React.ComponentProps<typeof DialogPrimitive.Content>,
    VariantProps<typeof dialogContentVariants> {
  showCloseButton?: boolean;
  closeLabel?: string;
}

export type DialogHeaderProps = React.ComponentProps<'div'>;

export interface DialogFooterProps extends React.ComponentProps<'div'> {
  showCloseButton?: boolean;
  closeLabel?: string;
}

export type DialogTitleProps = React.ComponentProps<
  typeof DialogPrimitive.Title
>;

export type DialogDescriptionProps = React.ComponentProps<
  typeof DialogPrimitive.Description
>;
