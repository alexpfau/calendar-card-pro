/**
 * Every form a day is drawn in, for the table of what a press on its date and one beside it do
 * (`tests/day-press-table.test.ts`). A layout's mode without a form here fails that test, and so
 * does one that draws lanes, or days in two rows, without a form that does.
 */
import type { Layout, Mode } from '../../src/config/v8/types';

export interface DayForm {
  readonly name: string;
  readonly layout: Layout;
  readonly mode: Mode;
  /** The card's width, in px. */
  readonly width: number;
  /** The mode's own block. */
  readonly block?: Readonly<Record<string, unknown>>;
  /** What the card says besides. */
  readonly card?: Readonly<Record<string, unknown>>;
  /** Whether each profile has a lane. */
  readonly lanes?: true;
  /** Whether the day is opened from the form, and pressed there. */
  readonly opened?: true;
  /** How many days it has room for, where that is fewer than it is set to. */
  readonly room?: 1;
  /**
   * What its day is to a press: named by its `date`, which stands apart where the rest of the day
   * adds an event; a `cell`, whose number does; the whole view, so it is `open` already, under its
   * date or in the card's `heading` or the week over it; or a day of a `year`, whose presses are its own.
   */
  readonly day: 'date' | 'cell' | 'open' | 'heading' | 'year';
}

const DAYS = { card: { days_to_show: 5 } } as const;

export const DAY_FORMS: ReadonlyArray<DayForm> = [
  { name: 'List', day: 'date', layout: 'agenda', mode: 'list', width: 390 },
  {
    name: 'Column List',
    day: 'date',
    layout: 'agenda',
    mode: 'column_list',
    width: 1000,
    block: { column_width: '440px' },
    card: { days_to_show: 6 },
  },
  {
    name: 'List, compact',
    day: 'date',
    layout: 'agenda',
    mode: 'list',
    width: 390,
    block: { compact_events_to_show: 4 },
  },
  {
    name: 'List, lanes side by side',
    day: 'date',
    layout: 'agenda',
    mode: 'list',
    width: 800,
    lanes: true,
  },
  {
    name: 'List, lanes that scroll',
    day: 'date',
    layout: 'agenda',
    mode: 'list',
    width: 390,
    lanes: true,
  },
  {
    name: 'Day Cards, one row',
    day: 'date',
    layout: 'agenda',
    mode: 'day_cards',
    width: 900,
    ...DAYS,
  },
  {
    name: 'Day Cards, two rows',
    day: 'date',
    layout: 'agenda',
    mode: 'day_cards',
    width: 640,
    block: { arrange: 'two_rows' },
    ...DAYS,
  },
  {
    name: 'Day Cards, one row, lanes',
    day: 'date',
    layout: 'agenda',
    mode: 'day_cards',
    width: 900,
    lanes: true,
    ...DAYS,
  },
  {
    name: 'Day Cards, two rows, lanes',
    day: 'date',
    layout: 'agenda',
    mode: 'day_cards',
    width: 640,
    block: { arrange: 'two_rows' },
    lanes: true,
    ...DAYS,
  },
  {
    name: 'Day Cards on a phone, lanes named over the rows',
    day: 'date',
    layout: 'agenda',
    mode: 'day_cards',
    width: 366,
    lanes: true,
    ...DAYS,
  },
  {
    name: 'Day Cards on a phone, two rows, lanes named over the rows',
    day: 'date',
    layout: 'agenda',
    mode: 'day_cards',
    width: 366,
    block: { arrange: 'two_rows' },
    lanes: true,
    ...DAYS,
  },
  { name: 'Summary', day: 'date', layout: 'agenda', mode: 'summary', width: 390 },
  { name: 'Summary, wide', day: 'date', layout: 'agenda', mode: 'summary', width: 800 },
  {
    name: 'Grid, several days',
    day: 'date',
    layout: 'time_grid',
    mode: 'days',
    width: 900,
    ...DAYS,
  },
  {
    name: 'Grid, several days, lanes',
    day: 'date',
    layout: 'time_grid',
    mode: 'days',
    width: 1100,
    lanes: true,
    ...DAYS,
  },
  {
    name: 'Grid, several days, room for one',
    day: 'date',
    room: 1,
    layout: 'time_grid',
    mode: 'days',
    width: 260,
    ...DAYS,
  },
  {
    name: 'Grid, several days, lanes with room for one',
    day: 'date',
    room: 1,
    layout: 'time_grid',
    mode: 'days',
    width: 366,
    lanes: true,
    ...DAYS,
  },
  { name: 'Grid, one day', day: 'heading', layout: 'time_grid', mode: 'day', width: 390 },
  {
    name: 'Grid, one day, lanes',
    day: 'heading',
    layout: 'time_grid',
    mode: 'day',
    width: 600,
    lanes: true,
  },
  {
    name: 'Grid, one day, lanes that scroll',
    day: 'heading',
    layout: 'time_grid',
    mode: 'day',
    width: 300,
    lanes: true,
    block: { min_lane_width: 110 },
  },
  {
    name: 'An opened day',
    day: 'heading',
    layout: 'month',
    mode: 'full_month',
    width: 900,
    opened: true,
  },
  {
    name: 'An opened day, lanes',
    day: 'heading',
    layout: 'agenda',
    mode: 'list',
    width: 600,
    lanes: true,
    opened: true,
  },
  {
    name: 'An opened day without a heading row',
    day: 'open',
    layout: 'agenda',
    mode: 'list',
    width: 390,
    card: { toolbar: { show: false } },
    opened: true,
  },
  { name: 'Full Month', day: 'cell', layout: 'month', mode: 'full_month', width: 900 },
  { name: 'Weeks', day: 'cell', layout: 'month', mode: 'weeks', width: 900 },
  {
    name: 'Day List, beside the month',
    day: 'date',
    layout: 'month',
    mode: 'day_list',
    width: 1000,
  },
  { name: 'Day List, under the month', day: 'date', layout: 'month', mode: 'day_list', width: 390 },
  { name: 'Year, Planner', day: 'year', layout: 'year', mode: 'planner', width: 900 },
  { name: 'Year, Month Columns', day: 'year', layout: 'year', mode: 'month_columns', width: 900 },
  { name: 'Year, Dates', day: 'year', layout: 'year', mode: 'dates', width: 900 },
];

/** What a card writes for a day's tap: that it adds an event, nothing, or the Day Panel. */
export const DAY_TAPS = {
  'add-event': { day_tap_action: { action: 'add-event' } },
  'none written': {},
  'day-panel': { day_tap_action: { action: 'day-panel' } },
} as const;

/** The card a form is, at one day tap. */
export function dayFormCard(form: DayForm, tap: keyof typeof DAY_TAPS): Record<string, unknown> {
  const said = DAY_TAPS[tap];
  // Full size opens in the form too, which it takes no layout or mode of from the card.
  const drawn = {
    view: form.layout,
    [form.layout]: { mode: form.mode, ...(form.block && { [form.mode]: form.block }) },
  };
  return {
    type: 'custom:calendar-card-pro-dev',
    config_version: 8,
    profiles: ['Anna', 'Ben', 'Cleo'].map((name) => {
      const id = name.toLowerCase();
      return { id, name, calendars: [`calendar.${id}`] };
    }),
    toolbar: { show: true },
    show_empty_days: true,
    ...drawn,
    ...(form.lanes && { lanes: true }),
    ...form.card,
    ...said,
    overlay: { ...drawn, ...said },
  };
}
