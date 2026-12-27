/**
 * The modes viewers can pick today, in one table: what the menu beside the date says and draws for
 * each, how it is counted, and when it is offered.
 *
 * **A new mode joins by a row here.** It needs its strings, its pictogram and, in `layouts.ts`, the
 * view that draws it; the menu, the button, the count, what is remembered and what is loaded follow
 * from the row. A mode without a row is read and kept, and offered to nobody. The rows stand here as
 * the menu lists them, but the order is `LAYOUTS`'s, which the editor goes by as well.
 */

import { LAYOUT_NAMES, modesOf, viewOf } from './layouts';
import { type Raw, layoutModes } from './resolve';
import type { Layout, Mode } from './types';
import type { PictogramRect } from '../../rendering/view-pictograms';
import type * as Types from '../types';
import { DRAWN_VIEWS } from '../views';

/** A card string by its key. */
type Word = keyof Types.Translations;

/** How a mode's number is counted: in days or months across, or in weeks down. */
export interface ModeCount {
  /** The number's line in the menu, and what its two buttons are called. */
  readonly words: { readonly name: Word; readonly fewer: Word; readonly more: Word };
  readonly least: number;
  /** The most there can be; where absent, as many as fit the width. */
  readonly most?: number;
}

/** One mode as the menu has it. */
export interface ModeRow {
  readonly layout: Layout;
  readonly name: Word;
  /** What it shows, in a line under its name. */
  readonly line: Word;
  /** Its name with its number, where it is called by one: "5 Days". */
  readonly counted?: Word;
  readonly count?: ModeCount;
  readonly pictogram: ReadonlyArray<PictogramRect>;
  /** The same with a lane for each person. */
  readonly lanes?: ReadonlyArray<PictogramRect>;
}

const DAYS = { name: 'days', fewer: 'fewerDays', more: 'moreDays' } as const;
const MONTHS = { name: 'modeMonths', fewer: 'fewerMonths', more: 'moreMonths' } as const;
const WEEKS = { name: 'modeWeeks', fewer: 'fewerWeeks', more: 'moreWeeks' } as const;

/** Seven days a row, a title in each. */
const TITLES = [3, 10.5, 18, 25.5].flatMap((y) =>
  [2, 11.25, 20.5, 29.75, 39].flatMap((x): PictogramRect[] => [
    [`${x}`, `${y}`, '7', '2', '1'],
    [`${x}`, `${y + 3}`, '7', '2', '1', '.4'],
  ]),
);

export const MODES = {
  list: {
    layout: 'agenda',
    name: 'viewList',
    line: 'lineList',
    // Bars as long as their events' names, with no dates beside them.
    pictogram: [
      ['2', '3', '44', '4.5', '2'],
      ['2', '10.25', '29', '4.5', '2', '.4'],
      ['2', '17.5', '38', '4.5', '2', '.4'],
      ['2', '24.75', '22', '4.5', '2', '.4'],
    ],
  },
  day_cards: {
    layout: 'agenda',
    name: 'modeDayCards',
    line: 'lineDayCards',
    count: { words: DAYS, least: 1 },
    pictogram: [
      ['2', '3', '13', '5', '2'],
      ['17.5', '3', '13', '5', '2'],
      ['33', '3', '13', '5', '2'],
      ['2', '10.5', '13', '18.5', '2', '.4'],
      ['17.5', '10.5', '13', '18.5', '2', '.4'],
      ['33', '10.5', '13', '18.5', '2', '.4'],
    ],
  },
  summary: {
    layout: 'agenda',
    name: 'modeSummary',
    line: 'lineSummary',
    // A few short names to a row, with no dates beside them either.
    pictogram: [
      ['2', '3', '16', '4.5', '2'],
      ['21', '3', '20', '4.5', '2'],
      ['2', '10.25', '23', '4.5', '2'],
      ['28', '10.25', '9', '4.5', '2'],
      ['2', '17.5', '11', '4.5', '2'],
      ['16', '17.5', '15', '4.5', '2'],
      ['34', '17.5', '12', '4.5', '2'],
      ['2', '24.75', '19', '4.5', '2'],
      ['24', '24.75', '15', '4.5', '2'],
    ],
  },
  day: {
    layout: 'time_grid',
    name: 'modeDay',
    line: 'lineDay',
    // One day's head over its events, as wide as the day.
    pictogram: [
      ['2', '3', '44', '4', '1.5'],
      ['2', '10', '44', '8', '1.5', '.4'],
      ['2', '22', '44', '7', '1.5', '.4'],
    ],
    lanes: [
      ['2', '3', '44', '4', '1.5'],
      ['16', '9.5', '1', '19.5', '0'],
      ['31', '9.5', '1', '19.5', '0'],
      ['2', '10', '12', '8', '1.5', '.4'],
      ['19', '14', '10', '11', '1.5', '.4'],
      ['34', '18', '12', '9', '1.5', '.4'],
    ],
  },
  days: {
    layout: 'time_grid',
    name: 'modeSeveral',
    line: 'lineDays',
    counted: 'modeDays',
    count: { words: DAYS, least: 2 },
    // One band of heads over days whose events stand at their hours.
    pictogram: [
      ['2', '3', '44', '4', '1.5'],
      ['2', '10', '7.5', '7', '1.5', '.4'],
      ['11', '15', '7.5', '9', '1.5', '.4'],
      ['20.25', '10', '7.5', '5', '1.5', '.4'],
      ['20.25', '21', '7.5', '8', '1.5', '.4'],
      ['29.5', '17', '7.5', '7', '1.5', '.4'],
      ['38.5', '11', '7.5', '12', '1.5', '.4'],
    ],
    lanes: [
      ['2', '3', '20', '4', '1.5'],
      ['26', '3', '20', '4', '1.5'],
      ['23.25', '3', '1.5', '26', '0'],
      ['11.5', '10', '1', '19', '0', '.6'],
      ['35.5', '10', '1', '19', '0', '.6'],
      ['2', '10', '7.5', '9', '1.5', '.4'],
      ['14.5', '16', '7.5', '10', '1.5', '.4'],
      ['26', '19', '7.5', '10', '1.5', '.4'],
      ['38.5', '10', '7.5', '8', '1.5', '.4'],
    ],
  },
  full_month: {
    layout: 'month',
    name: 'modeFullMonth',
    line: 'lineFullMonth',
    pictogram: TITLES,
  },
  weeks: {
    layout: 'month',
    name: 'modeWeeks',
    line: 'lineWeeks',
    counted: 'modeWeekCount',
    count: { words: WEEKS, least: 1, most: 6 },
    // Two tall weeks, their titles running across the days.
    pictogram: [
      ['2', '3', '44', '12', '2', '.4'],
      ['2', '17', '44', '12', '2', '.4'],
      ['5', '7.25', '23', '3.5', '1.5'],
      ['19', '21.25', '24', '3.5', '1.5'],
    ],
  },
  day_list: {
    layout: 'month',
    name: 'modeDayList',
    line: 'lineDayList',
    // A small month's days, beside the rows of one of them.
    pictogram: [
      ...[3, 10.5, 18, 25.5].flatMap((y) =>
        [2, 8.5, 15].map((x): PictogramRect => [`${x}`, `${y}`, '4', '3.5', '1', '.4']),
      ),
      ['23', '3', '23', '4.5', '2'],
      ['23', '10.25', '16', '4.5', '2', '.4'],
      ['23', '17.5', '20', '4.5', '2', '.4'],
      ['23', '24.75', '12', '4.5', '2', '.4'],
    ],
  },
  planner: {
    layout: 'year',
    name: 'modePlanner',
    line: 'linePlanner',
    // A year's months one under another, a trip or two on their days.
    pictogram: [
      ...[3, 10.25, 17.5, 24.75].map((y): PictogramRect => ['2', `${y}`, '6', '4.5', '1.5']),
      ...[3, 10.25, 17.5, 24.75].map((y): PictogramRect => ['11', `${y}`, '35', '4.5', '1', '.2']),
      ['17', '3', '12', '4.5', '1.5', '.7'],
      ['30', '10.25', '16', '4.5', '1.5', '.7'],
      ['13', '24.75', '9', '4.5', '1.5', '.7'],
    ],
  },
  month_columns: {
    layout: 'year',
    name: 'modeMonthColumns',
    line: 'lineMonthColumns',
    counted: 'modeMonthCount',
    count: { words: MONTHS, least: 1, most: 12 },
    // Months side by side, their days one under another, with a trip upright in two of them.
    pictogram: [
      ...[2, 17.5, 33].flatMap((x): PictogramRect[] => [
        [`${x}`, '3', '13', '3.5', '1.5'],
        [`${x}`, '9', '13', '20', '1', '.2'],
      ]),
      ['11', '12', '3', '9', '1.5', '.7'],
      ['26.5', '17', '3', '12', '1.5', '.7'],
    ],
  },
  dates: {
    layout: 'year',
    name: 'modeDates',
    line: 'lineDates',
    // A month's name over rows, each with its face before it.
    pictogram: [
      ['2', '3', '20', '4.5', '2'],
      ...[10.25, 17.5, 24.75].flatMap((y, at): PictogramRect[] => [
        ['2', `${y}`, '5', '4.5', '2.25', '.7'],
        ['10', `${y}`, ['30', '22', '34'][at], '4.5', '2', '.4'],
      ]),
    ],
  },
} as const satisfies Partial<Record<Mode, ModeRow>>;

/** A mode with a row. */
export type PickableMode = keyof typeof MODES;

/** The modes with a row, in the menu's order. */
export const PICKABLE = LAYOUT_NAMES.flatMap(modesOf).filter(
  (mode): mode is PickableMode => mode in MODES,
);

/** A mode's row. */
export const modeRow = (mode: PickableMode): ModeRow => MODES[mode];

/** List's days in columns: a row of the menu under List's, and no mode, since List is what draws it. */
const LIST_COLUMNS: ModeRow = {
  layout: 'agenda',
  name: 'listColumns',
  line: 'lineListColumns',
  // List's bars, half as long and twice as many.
  pictogram: [
    ['2', '3', '20', '4.5', '2'],
    ['26', '3', '20', '4.5', '2'],
    ['2', '10.25', '17', '4.5', '2', '.4'],
    ['26', '10.25', '20', '4.5', '2', '.4'],
    ['2', '17.5', '20', '4.5', '2', '.4'],
    ['26', '17.5', '13', '4.5', '2', '.4'],
    ['2', '24.75', '13', '4.5', '2', '.4'],
    ['26', '24.75', '17', '4.5', '2', '.4'],
  ],
};

/** What the menu has a row for. */
export type MenuChoice = PickableMode | 'list_columns';

/** A choice's row. */
export const choiceRow = (choice: MenuChoice): ModeRow =>
  choice === 'list_columns' ? LIST_COLUMNS : MODES[choice];

/**
 * The layout each view is part of, and the mode it is there where a view is one of its
 * own. The list draws Agenda's Summary as well, where the configuration says so
 * (`ViewConfig.summaryLines`).
 */
export const LAYOUT_OF: Readonly<
  Record<Types.EffectiveView, { readonly layout: Layout; readonly mode?: 'list' | 'day_cards' }>
> = {
  list: { layout: 'agenda', mode: 'list' },
  column: { layout: 'agenda', mode: 'day_cards' },
  grid: { layout: 'time_grid' },
  month: { layout: 'month' },
  year: { layout: 'year' },
};

/**
 * The modes a card offers viewers in a layout: those its `modes` leaves, less what nothing draws
 * yet.
 *
 * @param config - A configuration in v8's shape
 * @param layout - The layout
 * @returns The modes, in the menu's order
 */
export function offeredModes(config: Raw, layout: Layout): ReadonlyArray<PickableMode> {
  const { offered } = layoutModes(config, layout);
  return PICKABLE.filter((mode) => {
    const row = modeRow(mode);
    return (
      row.layout === layout && offered.includes(mode) && viewOf({ layout, mode }) !== undefined
    );
  });
}

/**
 * The mode a layout opens in, as far as something draws it.
 *
 * @param config - A configuration in v8's shape
 * @param layout - The layout
 * @returns The mode, or undefined for a layout nothing draws yet
 */
export function openingMode(config: Raw, layout: Layout): PickableMode | undefined {
  const { opens } = layoutModes(config, layout);
  const offered = offeredModes(config, layout);
  return (
    offered.find((mode) => mode === opens) ??
    offered[0] ??
    PICKABLE.find((mode) => modeRow(mode).layout === layout)
  );
}

/** The views, in the switcher's order, that a layout's offered modes are drawn by. */
export function viewsOfModes(config: Raw, layout: Layout): ReadonlyArray<Types.EffectiveView> {
  const modes = offeredModes(config, layout);
  return DRAWN_VIEWS.filter((view) => modes.some((mode) => viewOf({ layout, mode }) === view));
}
