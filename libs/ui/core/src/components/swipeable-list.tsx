'use client';

import * as React from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { EllipsisIcon } from 'lucide-react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type PanInfo,
} from 'motion/react';
import { useControllableState } from '../hooks/use-controllable-state';
import { cn } from '../utils/cn';

export const swipeableListMessages = {
  actionsFor: 'Actions for {title}',
  showActions: 'Show actions',
};

export type SwipeableListMessages = typeof swipeableListMessages;
export type SwipeSide = 'left' | 'right';

export interface SwipeableListValue {
  id: string;
  side: SwipeSide;
}

export type SwipeActionTone =
  'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export interface SwipeAction {
  id: string;
  label: ReactNode;
  icon: ReactNode;
  tone?: SwipeActionTone;
  disabled?: boolean;
  onClick?: (item: SwipeableListItem) => void;
}

export interface SwipeableListItem {
  id: string;
  title?: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  leading?: ReactNode;
  content?: ReactNode;
  leftActions?: SwipeAction[];
  rightActions?: SwipeAction[];
  selected?: boolean;
  disabled?: boolean;
  onSelect?: (item: SwipeableListItem) => void;
}

export interface SwipeableListClassNames {
  root?: string;
  item?: string;
  rail?: string;
  action?: string;
  surface?: string;
  leading?: string;
  content?: string;
  title?: string;
  description?: string;
  meta?: string;
}

export interface SwipeableListProps {
  items: SwipeableListItem[];
  value?: SwipeableListValue | null;
  defaultValue?: SwipeableListValue | null;
  onValueChange?: (value: SwipeableListValue | null) => void;
  onAction?: (payload: {
    item: SwipeableListItem;
    action: SwipeAction;
    side: SwipeSide;
  }) => void;
  actionWidth?: number;
  revealThreshold?: number;
  closeOnAction?: boolean;
  className?: string;
  classNames?: SwipeableListClassNames;
  renderItem?: (item: SwipeableListItem) => ReactNode;
  labels?: Partial<SwipeableListMessages>;
}

const ROW_SETTLE = {
  type: 'spring',
  stiffness: 560,
  damping: 48,
  mass: 0.82,
  restDelta: 0.5,
  restSpeed: 8,
} as const;
const OPEN_DISTANCE_RATIO = 0.46;
const CLOSE_DISTANCE_RATIO = 0.72;
const OPEN_VELOCITY = 720;
const CLOSE_VELOCITY = 320;
const FLING_DISTANCE = 14;
const RELEASE_VELOCITY_LIMIT = 1500;

const ACTION_TONE_CLASS: Record<SwipeActionTone, string> = {
  neutral: 'text-muted-foreground group-hover:text-foreground',
  primary: 'text-[var(--accent-primary)]',
  success: 'text-[var(--status-success-fg)]',
  warning: 'text-[var(--status-warn-fg)]',
  danger: 'text-destructive',
};

function isActionableSide(value: number, sideWidth: number) {
  return sideWidth > 0 && Math.abs(value) > 0;
}

function clampReleaseVelocity(velocity: number) {
  return Math.max(
    -RELEASE_VELOCITY_LIMIT,
    Math.min(RELEASE_VELOCITY_LIMIT, velocity),
  );
}

function formatMessage(
  template: string,
  values: Record<string, string>,
): string {
  return Object.entries(values).reduce(
    (acc, [key, val]) => acc.replaceAll(`{${key}}`, val),
    template,
  );
}

function SwipeActionButton({
  action,
  actionWidth,
  side,
  focusable,
  onAction,
  className,
}: {
  action: SwipeAction;
  actionWidth: number;
  side: SwipeSide;
  focusable: boolean;
  onAction: (action: SwipeAction, side: SwipeSide) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={action.disabled}
      tabIndex={focusable ? 0 : -1}
      aria-label={typeof action.label === 'string' ? action.label : undefined}
      onClick={() => onAction(action, side)}
      className={cn(
        'group flex h-full shrink-0 items-center justify-center outline-none',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      style={{ width: actionWidth }}
    >
      <span
        className={cn(
          'grid size-8 place-items-center rounded-full transition-[background-color,color,transform] duration-150 group-hover:bg-[var(--surface-panel,var(--card))] group-active:scale-95',
          ACTION_TONE_CLASS[action.tone ?? 'neutral'],
        )}
      >
        {action.icon}
      </span>
      <span className="sr-only">{action.label}</span>
    </button>
  );
}

function SwipeableListRow({
  item,
  actionWidth,
  revealThreshold,
  openValue,
  setOpenValue,
  closeOnAction,
  onAction,
  classNames,
  renderItem,
  labels,
}: {
  item: SwipeableListItem;
  actionWidth: number;
  revealThreshold: number;
  openValue: SwipeableListValue | null;
  setOpenValue: (value: SwipeableListValue | null) => void;
  closeOnAction: boolean;
  onAction?: SwipeableListProps['onAction'];
  classNames?: SwipeableListClassNames;
  renderItem?: (item: SwipeableListItem) => ReactNode;
  labels?: Partial<SwipeableListMessages>;
}) {
  const messages = { ...swipeableListMessages, ...labels };
  const reduce = useReducedMotion();
  const railId = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const focusActions = useRef(false);
  const draggedRef = useRef(false);
  const x = useMotionValue(0);
  const animationRef = useRef<{ stop: () => void } | null>(null);
  const commandedTargetRef = useRef(0);
  const leftActions = item.leftActions ?? [];
  const rightActions = item.rightActions ?? [];
  const leftWidth = leftActions.length * actionWidth;
  const rightWidth = rightActions.length * actionWidth;
  const openSide = openValue?.id === item.id ? openValue.side : null;
  const targetX =
    openSide === 'left' ? leftWidth : openSide === 'right' ? -rightWidth : 0;

  const settleX = useCallback(
    (nextX: number, velocity = 0) => {
      commandedTargetRef.current = nextX;
      animationRef.current?.stop();

      if (reduce) {
        x.set(nextX);
        return;
      }

      animationRef.current = animate(x, nextX, {
        ...ROW_SETTLE,
        velocity: clampReleaseVelocity(velocity),
        onComplete: () => x.set(nextX),
      });
    },
    [reduce, x],
  );

  useEffect(() => () => animationRef.current?.stop(), []);

  useEffect(() => {
    if (commandedTargetRef.current === targetX) return;
    settleX(targetX);
  }, [settleX, targetX]);

  const getTargetX = useCallback(
    (side: SwipeSide | null) =>
      side === 'left' ? leftWidth : side === 'right' ? -rightWidth : 0,
    [leftWidth, rightWidth],
  );

  const snapTo = useCallback(
    (side: SwipeSide | null, velocity = 0) => {
      setOpenValue(side ? { id: item.id, side } : null);
      settleX(getTargetX(side), velocity);
    },
    [getTargetX, item.id, setOpenValue, settleX],
  );

  const onDragStart = useCallback(() => {
    draggedRef.current = true;
    animationRef.current?.stop();
    if (openValue && openValue.id !== item.id) {
      setOpenValue(null);
    }
  }, [item.id, openValue, setOpenValue]);

  const onDragEnd = useCallback(
    (_: PointerEvent, info: PanInfo) => {
      setTimeout(() => {
        draggedRef.current = false;
      }, 0);
      const velocity = info.velocity.x;
      const latest = x.get();
      const leftOpenThreshold = Math.max(
        revealThreshold,
        leftWidth * OPEN_DISTANCE_RATIO,
      );
      const rightOpenThreshold = Math.max(
        revealThreshold,
        rightWidth * OPEN_DISTANCE_RATIO,
      );

      if (openSide === 'left') {
        if (
          latest < leftWidth * CLOSE_DISTANCE_RATIO ||
          velocity < -CLOSE_VELOCITY
        ) {
          snapTo(null, velocity);
          return;
        }
        snapTo('left', velocity);
        return;
      }

      if (openSide === 'right') {
        if (
          Math.abs(latest) < rightWidth * CLOSE_DISTANCE_RATIO ||
          velocity > CLOSE_VELOCITY
        ) {
          snapTo(null, velocity);
          return;
        }
        snapTo('right', velocity);
        return;
      }

      if (
        isActionableSide(latest, leftWidth) &&
        (latest > leftOpenThreshold ||
          (velocity > OPEN_VELOCITY && latest > FLING_DISTANCE))
      ) {
        snapTo('left', velocity);
        return;
      }

      if (
        isActionableSide(latest, rightWidth) &&
        (latest < -rightOpenThreshold ||
          (velocity < -OPEN_VELOCITY && latest < -FLING_DISTANCE))
      ) {
        snapTo('right', velocity);
        return;
      }

      snapTo(null, velocity);
    },
    [leftWidth, openSide, revealThreshold, rightWidth, snapTo, x],
  );

  const handleAction = useCallback(
    (action: SwipeAction, side: SwipeSide) => {
      action.onClick?.(item);
      onAction?.({ item, action, side });

      if (closeOnAction) {
        if (railRef.current?.contains(document.activeElement)) {
          toggleRef.current?.focus();
        }
        snapTo(null);
      }
    },
    [closeOnAction, item, onAction, snapTo],
  );

  useEffect(() => {
    if (!openSide || !focusActions.current) return;
    focusActions.current = false;
    railRef.current
      ?.querySelector<HTMLButtonElement>(
        `[data-side="${openSide}"] button:not(:disabled)`,
      )
      ?.focus();
  }, [openSide]);

  const hasActions = leftWidth > 0 || rightWidth > 0;
  const openFromKeyboard = (side: SwipeSide) => {
    if ((side === 'left' ? leftWidth : rightWidth) === 0) return;
    focusActions.current = true;
    snapTo(side);
  };

  const onToggleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (openSide === 'left') snapTo(null);
      else openFromKeyboard('right');
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (openSide === 'right') snapTo(null);
      else openFromKeyboard('left');
    } else if (event.key === 'Escape' && openSide) {
      event.preventDefault();
      snapTo(null);
    }
  };

  const onRailKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    toggleRef.current?.focus();
    snapTo(null);
  };

  const defaultContent = (
    <div className="flex min-w-0 items-center gap-3">
      {item.leading ? (
        <div className={cn('shrink-0', classNames?.leading)}>
          {item.leading}
        </div>
      ) : null}
      <div className={cn('min-w-0 flex-1', classNames?.content)}>
        {item.title ? (
          <div
            className={cn(
              'truncate text-sm font-medium text-foreground',
              classNames?.title,
            )}
          >
            {item.title}
          </div>
        ) : null}
        {item.description ? (
          <div
            className={cn(
              'mt-0.5 truncate text-xs text-muted-foreground',
              classNames?.description,
            )}
          >
            {item.description}
          </div>
        ) : null}
      </div>
      {item.meta ? (
        <div
          className={cn(
            'shrink-0 text-xs font-medium text-muted-foreground',
            classNames?.meta,
          )}
        >
          {item.meta}
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      data-slot="swipeable-list-item"
      data-selected={item.selected ? 'true' : undefined}
      className={cn(
        'relative isolate overflow-hidden rounded-[var(--radius-card,10px)] bg-[var(--surface-tray,var(--muted))]',
        item.disabled && 'opacity-60',
        classNames?.item,
      )}
    >
      <div
        ref={railRef}
        id={railId}
        aria-hidden={!openSide}
        inert={!openSide}
        onKeyDown={onRailKeyDown}
        className={cn(
          'absolute inset-0 z-0 flex overflow-hidden rounded-[var(--radius-card,10px)]',
          classNames?.rail,
        )}
      >
        <div
          data-side="left"
          className="flex h-full overflow-hidden rounded-l-[var(--radius-card,10px)]"
        >
          {leftActions.map((action) => (
            <SwipeActionButton
              key={action.id}
              action={action}
              actionWidth={actionWidth}
              className={classNames?.action}
              focusable={openSide === 'left'}
              onAction={handleAction}
              side="left"
            />
          ))}
        </div>
        <div
          data-side="right"
          className="ml-auto flex h-full overflow-hidden rounded-r-[var(--radius-card,10px)]"
        >
          {rightActions.map((action) => (
            <SwipeActionButton
              key={action.id}
              action={action}
              actionWidth={actionWidth}
              className={classNames?.action}
              focusable={openSide === 'right'}
              onAction={handleAction}
              side="right"
            />
          ))}
        </div>
      </div>

      <motion.div
        drag={item.disabled || !hasActions ? false : 'x'}
        dragConstraints={{ left: -rightWidth, right: leftWidth }}
        dragElastic={0.04}
        dragMomentum={false}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onClick={() => {
          if (draggedRef.current || openSide || !item.onSelect || item.disabled)
            return;
          item.onSelect(item);
        }}
        style={{ x }}
        className={cn(
          'relative z-10 min-h-[60px] touch-pan-y rounded-[var(--radius-card,10px)] border px-3.5 py-3 shadow-[var(--elevation-raised)] transition-colors duration-150',
          hasActions && !item.disabled && 'cursor-grab active:cursor-grabbing',
          item.onSelect && !hasActions && 'cursor-pointer',
          item.selected
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
            : 'border-[var(--hairline,var(--border))] bg-[var(--surface-panel,var(--card))] hover:bg-[var(--surface-hover)]',
          classNames?.surface,
        )}
      >
        {renderItem ? renderItem(item) : (item.content ?? defaultContent)}
        {hasActions && !item.disabled ? (
          <button
            ref={toggleRef}
            type="button"
            aria-label={
              typeof item.title === 'string'
                ? formatMessage(messages.actionsFor, { title: item.title })
                : messages.showActions
            }
            aria-expanded={openSide !== null}
            aria-controls={railId}
            onClick={(event) => {
              event.stopPropagation();
              if (openSide) snapTo(null);
              else openFromKeyboard(rightWidth > 0 ? 'right' : 'left');
            }}
            onKeyDown={onToggleKeyDown}
            className={cn(
              'sr-only grid place-items-center rounded-full bg-[var(--surface-tray)] text-muted-foreground outline-none',
              'focus-visible:not-sr-only focus-visible:absolute focus-visible:top-1/2 focus-visible:right-3 focus-visible:size-7 focus-visible:-translate-y-1/2 focus-visible:ring-2 focus-visible:ring-ring',
            )}
          >
            <EllipsisIcon aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </motion.div>
    </div>
  );
}

/**
 * beUI-inspired gesture-driven and keyboard-accessible swipeable list with
 * spring settle physics, bilateral action rails, and SevenUI surface elevation.
 */
export function SwipeableList({
  items,
  value: valueProp,
  defaultValue = null,
  onValueChange,
  onAction,
  actionWidth = 56,
  revealThreshold = 34,
  closeOnAction = true,
  className,
  classNames,
  renderItem,
  labels,
}: SwipeableListProps) {
  const [openValue, setOpenValue] =
    useControllableState<SwipeableListValue | null>({
      prop: valueProp,
      defaultProp: defaultValue,
      onChange: onValueChange,
    });

  return (
    <div
      data-slot="swipeable-list"
      className={cn('flex w-full flex-col gap-2', className, classNames?.root)}
    >
      {items.map((item) => (
        <SwipeableListRow
          key={item.id}
          item={item}
          actionWidth={actionWidth}
          revealThreshold={revealThreshold}
          openValue={openValue}
          setOpenValue={setOpenValue}
          closeOnAction={closeOnAction}
          onAction={onAction}
          classNames={classNames}
          renderItem={renderItem}
          labels={labels}
        />
      ))}
    </div>
  );
}
