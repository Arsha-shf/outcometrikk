'use client';

import * as React from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { ArrowDownIcon, RefreshCwIcon } from 'lucide-react';
import { cn } from '../utils/cn';

export type PullToRefreshStatus = 'idle' | 'pulling' | 'ready' | 'refreshing';

export interface PullToRefreshProps {
  /** Runs after the user pulls beyond the threshold and releases. */
  onRefresh: () => void | Promise<void>;
  children: React.ReactNode;
  /** Keeps the indicator active while an externally managed refresh runs. */
  refreshing?: boolean;
  /** Disables the pull gesture. */
  disabled?: boolean;
  /** Resisted pull distance in pixels required to trigger refresh. */
  threshold?: number;
  /** Maximum resisted pull distance in pixels. */
  maxPull?: number;
  /** Content offset in pixels while refreshing. */
  holdDistance?: number;
  /** Indicator text while pulling below threshold. */
  pullingLabel?: React.ReactNode;
  /** Indicator text once past threshold. */
  releaseLabel?: React.ReactNode;
  /** Indicator text while refreshing. */
  refreshingLabel?: React.ReactNode;
  /** Accessible name for the scrollable region. */
  ariaLabel?: string;
  /** Classes merged onto the scroll container. */
  className?: string;
  /** Classes merged onto the moving content wrapper. */
  contentClassName?: string;
  /** Classes merged onto the top indicator bar. */
  indicatorClassName?: string;
}

const SPRING_PANEL = { type: 'spring', stiffness: 420, damping: 36 } as const;

function resistedDistance(distance: number, maxPull: number) {
  return maxPull * (1 - Math.exp(-Math.max(0, distance) / maxPull));
}

/**
 * beUI-inspired pull-to-refresh container with exponential drag resistance,
 * threshold feedback, spring-back physics, and async refresh state handling.
 */
export function PullToRefresh({
  onRefresh,
  children,
  refreshing: refreshingProp = false,
  disabled = false,
  threshold = 56,
  maxPull = 96,
  holdDistance = 44,
  pullingLabel = 'Pull to refresh',
  releaseLabel = 'Release to refresh',
  refreshingLabel = 'Refreshing…',
  ariaLabel = 'Refreshable content',
  className,
  contentClassName,
  indicatorClassName,
}: PullToRefreshProps) {
  const prefersReducedMotion = useReducedMotion();
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const gestureRef = React.useRef<{
    active: boolean;
    engaged: boolean;
    startX: number;
    startY: number;
    pointerId: number | null;
  }>({ active: false, engaged: false, startX: 0, startY: 0, pointerId: null });

  const [internalRefreshing, setInternalRefreshing] = React.useState(false);
  const [status, setStatus] = React.useState<PullToRefreshStatus>('idle');
  const isRefreshing = refreshingProp || internalRefreshing;

  const y = useMotionValue(0);
  const indicatorOpacity = useTransform(y, [0, 14, threshold], [0, 0.7, 1]);
  const arrowRotate = useTransform(y, [0, threshold], [0, 180]);

  const settleTo = React.useCallback(
    (target: number) => {
      if (prefersReducedMotion) {
        y.set(target);
        return;
      }
      animate(y, target, SPRING_PANEL);
    },
    [prefersReducedMotion, y],
  );

  React.useEffect(() => {
    if (isRefreshing) {
      setStatus('refreshing');
      settleTo(holdDistance);
    } else if (!gestureRef.current.engaged) {
      setStatus('idle');
      settleTo(0);
    }
  }, [holdDistance, isRefreshing, settleTo]);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled || isRefreshing || event.button !== 0) return;
    const container = scrollRef.current;
    if (!container || container.scrollTop > 0) return;

    gestureRef.current = {
      active: true,
      engaged: false,
      startX: event.clientX,
      startY: event.clientY,
      pointerId: event.pointerId,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture.active || disabled || isRefreshing) return;

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;

    if (!gesture.engaged) {
      if (dy < 6) return;
      if (Math.abs(dx) > dy) {
        gesture.active = false;
        return;
      }
      const container = scrollRef.current;
      if (!container || container.scrollTop > 0) {
        gesture.active = false;
        return;
      }
      gesture.engaged = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture errors in synthetic/test environments.
      }
    }

    const pull = resistedDistance(dy, maxPull);
    y.set(pull);
    setStatus(pull >= threshold ? 'ready' : 'pulling');
  }

  async function finishGesture(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture.active) return;

    const wasEngaged = gesture.engaged;
    gestureRef.current = {
      active: false,
      engaged: false,
      startX: 0,
      startY: 0,
      pointerId: null,
    };

    if (wasEngaged) {
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore release errors in synthetic/test environments.
      }
    }

    if (!wasEngaged) return;

    if (y.get() >= threshold && !isRefreshing) {
      setInternalRefreshing(true);
      setStatus('refreshing');
      settleTo(holdDistance);
      try {
        await onRefresh();
      } finally {
        setInternalRefreshing(false);
      }
      return;
    }

    setStatus('idle');
    settleTo(0);
  }

  const label =
    status === 'refreshing'
      ? refreshingLabel
      : status === 'ready'
        ? releaseLabel
        : pullingLabel;

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label={ariaLabel}
      data-slot="pull-to-refresh"
      data-status={status}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishGesture}
      onPointerCancel={finishGesture}
      className={cn(
        'relative overflow-y-auto overscroll-y-contain select-none',
        className,
      )}
    >
      <motion.div
        aria-live="polite"
        style={{ opacity: indicatorOpacity }}
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 z-10 flex h-11 items-center justify-center gap-1.5 text-[11px] font-medium text-muted-foreground',
          status === 'ready' && 'text-[var(--accent-primary)]',
          indicatorClassName,
        )}
      >
        {status === 'refreshing' ? (
          <RefreshCwIcon
            className="size-3.5 animate-spin text-[var(--accent-primary)]"
            aria-hidden="true"
          />
        ) : (
          <motion.span
            style={{ rotate: prefersReducedMotion ? 0 : arrowRotate }}
            className="inline-flex"
          >
            <ArrowDownIcon className="size-3.5" aria-hidden="true" />
          </motion.span>
        )}
        <span>{label}</span>
      </motion.div>

      <motion.div
        style={{ y }}
        className={cn('relative select-text', contentClassName)}
      >
        {children}
      </motion.div>
    </div>
  );
}
