/**
 * The card's own picture of each view: the tiles of the editor's view picker, and the
 * icons of the header toolbar's view switcher.
 *
 * One drawing in two places, so the editor and the card always show the same picture for a
 * view. Shared by both bundles, and immutable, so the copy each bundle carries is inert.
 * Coordinates are kept as the strings they are written as, because the editor's data URIs
 * are built from them and must not change by a character.
 */

import { mdiClipboardCheck } from '@mdi/js';

import * as Types from '../config/types';

/** One rectangle: x, y, width, height and corner radius, then an opacity when not solid. */
export type PictogramRect = readonly [
  x: string,
  y: string,
  width: string,
  height: string,
  rx: string,
  opacity?: string,
];

/** The calendar layout pictograms' shared frame. */
export const VIEW_PICTOGRAM_VIEWBOX = '0 0 48 32';

/**
 * To-do: Material Design's checked clipboard, of the family Home Assistant uses for to-dos. A list
 * of any kind would read as Agenda beside Agenda's. Its ink spans 18 by 20 of the icon's 24 by 24,
 * centered on (12, 11); the frame is the layouts' 3 to 2 around it, 22 units tall, so at the
 * switcher's 24 by 16 its ink is 14.5px tall, a little taller than the layouts' 13px, which are
 * twice as wide.
 */
export const TODOS_PICTOGRAM = {
  viewBox: '-4.5 0 33 22',
  path: mdiClipboardCheck,
} as const;

export const VIEW_PICTOGRAMS: Readonly<Record<Types.EffectiveView, ReadonlyArray<PictogramRect>>> =
  {
    // A date, then the day's events beside it, three days stacked.
    list: [
      ['2', '3', '10', '7', '2'],
      ['15', '3', '31', '7', '2', '.4'],
      ['2', '12.5', '10', '7', '2'],
      ['15', '12.5', '31', '7', '2', '.4'],
      ['2', '22', '10', '7', '2'],
      ['15', '22', '31', '7', '2', '.4'],
    ],
    // Three day headers, each over its own column of events.
    column: [
      ['2', '3', '13', '5', '2'],
      ['17.5', '3', '13', '5', '2'],
      ['33', '3', '13', '5', '2'],
      ['2', '10.5', '13', '18.5', '2', '.4'],
      ['17.5', '10.5', '13', '18.5', '2', '.4'],
      ['33', '10.5', '13', '18.5', '2', '.4'],
    ],
    // Reads left to right as the grid's own structure: an hour axis, three day headers, an
    // all-day banner spanning two of them, then blocks whose differing heights are the whole
    // point of the view.
    grid: [
      ['9', '3', '11', '4', '1.5'],
      ['22', '3', '11', '4', '1.5'],
      ['35', '3', '11', '4', '1.5'],
      ['9', '9', '24', '3', '1.5', '.55'],
      ['2', '15.5', '5', '1.5', '.75', '.5'],
      ['2', '21', '5', '1.5', '.75', '.5'],
      ['2', '26.5', '5', '1.5', '.75', '.5'],
      ['9', '14.5', '11', '6', '1.5', '.4'],
      ['9', '23', '11', '5', '1.5', '.4'],
      ['22', '14.5', '11', '13.5', '1.5', '.4'],
      ['35', '19', '11', '7', '1.5', '.4'],
    ],
    // A row of weekdays over the weeks of a month, seven days to a week: an all-day bar
    // across three days of the second week, and today, solid, in the third.
    month: [
      ['2', '3', '44', '4', '1.5'],
      ['2', '9.5', '5', '4', '1', '.4'],
      ['8.5', '9.5', '5', '4', '1', '.4'],
      ['15', '9.5', '5', '4', '1', '.4'],
      ['21.5', '9.5', '5', '4', '1', '.4'],
      ['28', '9.5', '5', '4', '1', '.4'],
      ['34.5', '9.5', '5', '4', '1', '.4'],
      ['41', '9.5', '5', '4', '1', '.4'],
      ['2', '15', '5', '4', '1', '.4'],
      ['8.5', '15', '18', '4', '1', '.55'],
      ['28', '15', '5', '4', '1', '.4'],
      ['34.5', '15', '5', '4', '1', '.4'],
      ['41', '15', '5', '4', '1', '.4'],
      ['2', '20.5', '5', '4', '1', '.4'],
      ['8.5', '20.5', '5', '4', '1', '.4'],
      ['15', '20.5', '5', '4', '1', '.4'],
      ['21.5', '20.5', '5', '4', '1'],
      ['28', '20.5', '5', '4', '1', '.4'],
      ['34.5', '20.5', '5', '4', '1', '.4'],
      ['41', '20.5', '5', '4', '1', '.4'],
      ['2', '26', '5', '4', '1', '.4'],
      ['8.5', '26', '5', '4', '1', '.4'],
      ['15', '26', '5', '4', '1', '.4'],
      ['21.5', '26', '5', '4', '1', '.4'],
      ['28', '26', '5', '4', '1', '.4'],
      ['34.5', '26', '5', '4', '1', '.4'],
      ['41', '26', '5', '4', '1', '.4'],
    ],
    // Twelve small months, four across and three down, the first of them this one.
    year: [3, 12.25, 21.5].flatMap((y) =>
      [2, 13.5, 25, 36.5].map((x): PictogramRect =>
        x + y === 5
          ? [`${x}`, `${y}`, '9.5', '7.5', '1.5']
          : [`${x}`, `${y}`, '9.5', '7.5', '1.5', '.4'],
      ),
    ),
  };

/**
 * A view's rectangles as SVG markup, for a context that needs text rather than a template.
 *
 * @param view - The view to draw
 * @returns The pictogram's SVG elements, in drawing order
 */
export function pictogramMarkup(view: Types.SwitcherEntry): string {
  if (view === 'todos') {
    return `<path d="${TODOS_PICTOGRAM.path}"/>`;
  }
  return rectMarkup(VIEW_PICTOGRAMS[view]);
}

/**
 * A pictogram's rectangles as SVG markup, a mode's (`config/v8/modes.ts`) as a view's.
 *
 * @param rects - The rectangles
 * @returns The markup, without its frame
 */
export function rectMarkup(rects: ReadonlyArray<PictogramRect>): string {
  return rects
    .map(
      ([x, y, width, height, rx, opacity]) =>
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}"` +
        `${opacity === undefined ? '' : ` opacity="${opacity}"`}/>`,
    )
    .join('');
}
