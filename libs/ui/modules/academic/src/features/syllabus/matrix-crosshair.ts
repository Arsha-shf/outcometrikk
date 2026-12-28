import { useRef, type FocusEvent, type PointerEvent } from 'react';

export interface MatrixPosition {
  row?: string;
  col?: string;
}

const CELLS = '[data-row], [data-col]';
const TINT =
  'data-[crosshair]:[background-image:linear-gradient(var(--accent-soft),var(--accent-soft))]';
const STICKY = 'sticky left-0 border-r border-border';

export const MATRIX_CELL_CLASS = TINT;
export const MATRIX_ROW_HEADER_CLASS = `${STICKY} z-[5] bg-[var(--surface-panel,var(--card))] ${TINT}`;
export const MATRIX_CORNER_CLASS = `${STICKY} z-[5] bg-[var(--surface-tray,var(--surface-subtle))]`;
/** Bounds the scroll area so the column headers can stick. */
export const MATRIX_SCROLL_CLASS = 'max-h-[70svh] overflow-auto';

/** Marks every cell sharing the active row or column. */
export function paintCrosshair(
  table: ParentNode,
  active: MatrixPosition | null,
) {
  table.querySelectorAll<HTMLElement>(CELLS).forEach((cell) => {
    const { row, col } = cell.dataset;
    cell.toggleAttribute(
      'data-crosshair',
      (row !== undefined && row === active?.row) ||
        (col !== undefined && col === active?.col),
    );
  });
}

function positionOf(target: EventTarget): MatrixPosition | null {
  const cell = (target as Element).closest<HTMLElement>(CELLS);
  return cell && { row: cell.dataset.row, col: cell.dataset.col };
}

/**
 * Table event handlers for row and column highlighting. Cells declare
 * `data-row` / `data-col`. The pointer wins while it is over the table, then
 * the highlight returns to the focused cell. It writes attributes directly so
 * that hovering does not re-render every input in the matrix.
 */
export function useMatrixCrosshair() {
  const hover = useRef<MatrixPosition | null>(null);
  const focus = useRef<MatrixPosition | null>(null);
  const paint = (table: Element) =>
    paintCrosshair(table, hover.current ?? focus.current);

  return {
    onPointerOver(event: PointerEvent<HTMLTableElement>) {
      hover.current = positionOf(event.target);
      paint(event.currentTarget);
    },
    onPointerLeave(event: PointerEvent<HTMLTableElement>) {
      hover.current = null;
      paint(event.currentTarget);
    },
    onFocus(event: FocusEvent<HTMLTableElement>) {
      focus.current = positionOf(event.target);
      paint(event.currentTarget);
    },
    onBlur(event: FocusEvent<HTMLTableElement>) {
      if (event.currentTarget.contains(event.relatedTarget)) return;
      focus.current = null;
      paint(event.currentTarget);
    },
  };
}
