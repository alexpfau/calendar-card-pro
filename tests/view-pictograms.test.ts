/**
 * The card's view pictograms, now drawn from one table in two places.
 *
 * The editor's view picker built its tiles from three inline SVG strings until the toolbar's
 * view switcher needed the same pictures. Both now draw from `rendering/view-pictograms.ts`,
 * and the picker's tiles must not have moved by a character: the strings below are the
 * originals, copied verbatim from before the move, so this pins the refactor rather than
 * restating its output.
 */

import { describe, expect, it } from 'vitest';

import type { SelectorSchema } from '../src/rendering/editor/ha-form';
import { buildDisplayViewSchema } from '../src/rendering/editor/schemas/layout';
import {
  TODOS_PICTOGRAM,
  VIEW_PICTOGRAMS,
  VIEW_PICTOGRAM_VIEWBOX,
  pictogramMarkup,
} from '../src/rendering/view-pictograms';

const ORIGINAL_ARTWORK = {
  list:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32"><g fill="#8b8b8b">' +
    '<rect x="2" y="3" width="10" height="7" rx="2"/>' +
    '<rect x="15" y="3" width="31" height="7" rx="2" opacity=".4"/>' +
    '<rect x="2" y="12.5" width="10" height="7" rx="2"/>' +
    '<rect x="15" y="12.5" width="31" height="7" rx="2" opacity=".4"/>' +
    '<rect x="2" y="22" width="10" height="7" rx="2"/>' +
    '<rect x="15" y="22" width="31" height="7" rx="2" opacity=".4"/></g></svg>',
  column:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32"><g fill="#8b8b8b">' +
    '<rect x="2" y="3" width="13" height="5" rx="2"/>' +
    '<rect x="17.5" y="3" width="13" height="5" rx="2"/>' +
    '<rect x="33" y="3" width="13" height="5" rx="2"/>' +
    '<rect x="2" y="10.5" width="13" height="18.5" rx="2" opacity=".4"/>' +
    '<rect x="17.5" y="10.5" width="13" height="18.5" rx="2" opacity=".4"/>' +
    '<rect x="33" y="10.5" width="13" height="18.5" rx="2" opacity=".4"/></g></svg>',
  grid:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32"><g fill="#8b8b8b">' +
    '<rect x="9" y="3" width="11" height="4" rx="1.5"/>' +
    '<rect x="22" y="3" width="11" height="4" rx="1.5"/>' +
    '<rect x="35" y="3" width="11" height="4" rx="1.5"/>' +
    '<rect x="9" y="9" width="24" height="3" rx="1.5" opacity=".55"/>' +
    '<rect x="2" y="15.5" width="5" height="1.5" rx=".75" opacity=".5"/>' +
    '<rect x="2" y="21" width="5" height="1.5" rx=".75" opacity=".5"/>' +
    '<rect x="2" y="26.5" width="5" height="1.5" rx=".75" opacity=".5"/>' +
    '<rect x="9" y="14.5" width="11" height="6" rx="1.5" opacity=".4"/>' +
    '<rect x="9" y="23" width="11" height="5" rx="1.5" opacity=".4"/>' +
    '<rect x="22" y="14.5" width="11" height="13.5" rx="1.5" opacity=".4"/>' +
    '<rect x="35" y="19" width="11" height="7" rx="1.5" opacity=".4"/></g></svg>',
} as const;

describe('the view pictograms', () => {
  it("leave the editor's view picker exactly as it was", () => {
    const [node] = buildDisplayViewSchema('en') as SelectorSchema[];
    const options = (
      node.selector as unknown as { select: { options: Array<{ value: string; image?: string }> } }
    ).select.options;

    // Month is new, so it has no original to keep; its tile is drawn from the same table.
    expect(options.map((option) => option.value)).toEqual(['list', 'column', 'grid', 'month']);
    for (const option of options) {
      if (option.value === 'month') {
        expect(decodeURIComponent(option.image!)).toContain(pictogramMarkup('month'));
        continue;
      }
      const original = ORIGINAL_ARTWORK[option.value as keyof typeof ORIGINAL_ARTWORK];
      expect(option.image, option.value).toBe(`data:image/svg+xml,${encodeURIComponent(original)}`);
    }
  });

  it('draw one picture per view, and nothing else', () => {
    expect(Object.keys(VIEW_PICTOGRAMS)).toEqual(['list', 'column', 'grid', 'month']);
    expect(
      Object.fromEntries(
        Object.entries(VIEW_PICTOGRAMS).map(([view, rects]) => [view, rects.length]),
      ),
    ).toEqual({ list: 6, column: 6, grid: 11, month: 27 });
  });

  /**
   * Backlog item 717: To-dos is Material Design's order-bool-descending, in the editor's Starting
   * Layout tile as in the switcher.
   */
  it('draw To-dos as order-bool-descending, in the editor as in the switcher', () => {
    const ORDER_BOOL_DESCENDING =
      'M6 13C3.79 13 2 14.79 2 17S3.79 21 6 21 10 19.21 10 17 8.21 13 6 13M6 19C4.9 19 4 18.1 4 ' +
      '17S4.9 15 6 15 8 15.9 8 17 7.1 19 6 19M6 3C3.79 3 2 4.79 2 7S3.79 11 6 11 10 9.21 10 7 8.21 ' +
      '3 6 3M12 5H22V7H12V5M12 19V17H22V19H12M12 11H22V13H12V11Z';
    expect(TODOS_PICTOGRAM).toEqual({ viewBox: '-3 2 30 20', path: ORDER_BOOL_DESCENDING });
    const [node] = buildDisplayViewSchema('en', true) as SelectorSchema[];
    const options = (
      node.selector as unknown as { select: { options: Array<{ value: string; image?: string }> } }
    ).select.options;
    const todos = options.find((option) => option.value === 'todos');
    expect(decodeURIComponent(todos!.image!)).toBe(
      'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 2 30 20"><g fill="#8b8b8b">' +
        `<path d="${ORDER_BOOL_DESCENDING}"/></g></svg>`,
    );
  });

  it('frame To-dos as the layouts are, centered on its ink, and a little taller than theirs', () => {
    // Every coordinate pair of the path, absolute commands only, as Material Design writes them;
    // its circles' control points sit on their bounding squares, so these bound the ink.
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [, command, args] of TODOS_PICTOGRAM.path.matchAll(/([MCSHVZ])([^MCSHVZ]*)/g)) {
      expect(command).toBe(command.toUpperCase());
      const values = args
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      if (command === 'H') xs.push(...values);
      else if (command === 'V') ys.push(...values);
      else values.forEach((value, i) => (i % 2 === 0 ? xs : ys).push(value));
    }
    const [x, y, width, height] = TODOS_PICTOGRAM.viewBox.split(' ').map(Number);
    const [, , layoutWidth, layoutHeight] = VIEW_PICTOGRAM_VIEWBOX.split(' ').map(Number);
    // The layouts' 3 to 2, so the switcher's 24 by 16 box draws it without letterboxing.
    expect(width / height).toBeCloseTo(layoutWidth / layoutHeight, 6);
    // Centered on its ink.
    expect(x + width / 2).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 6);
    expect(y + height / 2).toBeCloseTo((Math.min(...ys) + Math.max(...ys)) / 2, 6);
    // 14.4px of the switcher's 16, where List's ink is 13px: its 2-unit strokes are lighter than
    // the layouts' solid bars, so it stands a tenth taller to read as their size.
    const list = VIEW_PICTOGRAMS.list.map(([, top, , tall]) => [
      Number(top),
      Number(top) + Number(tall),
    ]);
    const listShare =
      (Math.max(...list.map(([, bottom]) => bottom)) - Math.min(...list.map(([top]) => top))) /
      layoutHeight;
    expect(listShare * 16).toBeCloseTo(13, 6);
    expect(((Math.max(...ys) - Math.min(...ys)) / height) * 16).toBeCloseTo(14.4, 6);
  });
});
