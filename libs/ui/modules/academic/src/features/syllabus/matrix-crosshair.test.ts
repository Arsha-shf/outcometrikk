import { expect, it } from 'vitest';
import { paintCrosshair } from './matrix-crosshair';

function cell(dataset: { row?: string; col?: string }) {
  const item = {
    dataset,
    marked: false,
    toggleAttribute(_: string, value: boolean) {
      item.marked = value;
    },
  };
  return item;
}

it('marks the active row and column, then clears them', () => {
  const cells = [
    cell({ col: '1' }),
    cell({ row: '0' }),
    cell({ row: '0', col: '0' }),
    cell({ row: '1', col: '1' }),
    cell({ row: '1', col: '0' }),
  ];
  const table = { querySelectorAll: () => cells } as unknown as ParentNode;

  paintCrosshair(table, { row: '0', col: '1' });
  expect(cells.map((item) => item.marked)).toEqual([
    true,
    true,
    true,
    true,
    false,
  ]);

  paintCrosshair(table, null);
  expect(cells.some((item) => item.marked)).toBe(false);
});
