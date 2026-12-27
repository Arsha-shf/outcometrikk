import type { ComponentProps } from 'react';
import {
  CircleDashedIcon,
  CircleDotIcon,
  ClockIcon,
  LogOutIcon,
  ShieldCheckIcon,
  UserXIcon,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { StatusBadge } from './status';

/** Each state differs by icon and word, so it stays readable without color. */
const STATES = {
  zero: {
    label: 'Recorded zero',
    icon: CircleDotIcon,
    variant: 'contrast',
    borderStyle: 'solid',
  },
  absent: {
    label: 'Absent',
    icon: UserXIcon,
    variant: 'danger',
    borderStyle: 'solid',
  },
  exempt: {
    label: 'Exempt',
    icon: ShieldCheckIcon,
    variant: 'info',
    borderStyle: 'solid',
  },
  withdrawn: {
    label: 'Withdrawn',
    icon: LogOutIcon,
    variant: 'neutral',
    borderStyle: 'dotted',
  },
  stale: {
    label: 'Stale',
    icon: ClockIcon,
    variant: 'warning',
    borderStyle: 'solid',
  },
  'not-assessed': {
    label: 'Not assessed',
    icon: CircleDashedIcon,
    variant: 'neutral',
    borderStyle: 'dashed',
  },
} as const;

export type RecordState = keyof typeof STATES;

export interface RecordStateBadgeProps extends ComponentProps<'span'> {
  state: RecordState;
  /** Overrides the default word, for example a measured value of "0.0". */
  label?: string;
}

export function RecordStateBadge({
  state,
  label,
  className,
  ...props
}: RecordStateBadgeProps) {
  const { icon: Icon, variant, borderStyle, label: fallback } = STATES[state];
  return (
    <StatusBadge
      variant={variant}
      borderStyle={borderStyle}
      data-state-kind={state === 'zero' ? 'measured-zero' : state}
      className={cn(className)}
      {...props}
    >
      <Icon aria-hidden="true" />
      <span>{label ?? fallback}</span>
    </StatusBadge>
  );
}
