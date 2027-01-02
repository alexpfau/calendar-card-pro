/**
 * The upgrade into v8's shape (`config_version: 8`): one pure function for the card, which runs it
 * in memory on every load, and for the editor, which writes what it returns with the first change
 * someone saves.
 *
 * `config/migrate.ts` goes first and is never changed: it reads every older shape into profiles,
 * and what devices remember is keyed by what it returns. This then gives the layouts' blocks their
 * new places, and keeps what the card draws.
 *
 * - **What a card resolves to stays.** v7 let a layout's own default beat a line for the whole card
 *   and v8 doesn't, so such a default is written into the layout's block where the card relied on
 *   it. Rather than list the cases, every option of every layout is asked for on both sides, on the
 *   card and full size, and a value is written where v8 would answer something else.
 * - **Full size is judged composed,** since its lines and the card's meet only there.
 * - **New lines win.** In a card holding both, the old lines are read alone, the new ones laid on
 *   top, and an old line that says the same as a new one, for the same layout and surface, goes. A
 *   default nobody wrote is only written where no new line decides, so it never stands in one's way.
 * - **Nothing it drops did anything,** and it says nothing about it.
 *
 * What v7 says today is written out here where a later change to the card would move it: the layouts'
 * defaults, the order of the lines, what the switcher's list and `todos.view_in` meant. The card's own
 * modules answer for v8 from here on, and `tests/v8-oracle.test.ts` holds these to v7.3's.
 *
 * Pure: no hass, no clock, no storage. The input is not changed, no key comes out `undefined`, and
 * a second run returns what it is given.
 */

import { COLUMN_LINES, withColumnList } from './column-list-lines';
import {
  DAYS_FIT_KEYS,
  LAYOUTS,
  LAYOUT_NAMES,
  LIST_READS_FOR_AGENDA,
  NARROW_CARD_KEYS,
  OLD_BLOCKS,
  type Place,
  VIEW_NAMES,
  modesOf,
} from './layouts';
import { composeFullSize, stripLayout } from './overlay';
import {
  type Raw,
  type Written,
  emptyMeansNothing,
  isWritten,
  kindOf,
  layoutModes,
  nearest,
} from './resolve';
import { placeOf } from './runtime';
import { V8_CONFIG_VERSION, shapeOf, splitLines } from './shape';
import { type Mode, V8_KEYS, type View } from './types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import { canonicalJson } from '../../utils/view-choice';
import {
  DEFAULT_CONFIG,
  DEPRECATED_CONFIG_MAP,
  DEPRECATED_ENTITY_CONFIG_MAP,
  PICKER_CALENDAR_KEY,
  coercePixelLength,
  mergeConfig,
  normalizeLengthOptions,
  readProfileConfig,
  toValidNumber,
} from '../config';
import { OVERLAY_ACTION } from '../constants';
import { rootDefaults } from '../day-line';
import * as Profiles from '../migrate';
import { SIZE_OPTIONS, overlayConfig } from '../overlay';
import { type TodoKind, resolveTodoSetup } from '../todo-config';
import type * as Types from '../types';
import {
  AGENDA_KEYS,
  COLUMN_OVERRIDE_KEYS,
  VIEW_BLOCKS,
  drawnViewWeather,
  isPinned,
  isZeroLength,
  monthStartsAtWeek,
  resolveMonthOption,
} from '../view';
import { VIEWS } from '../views';

type Block = Record<string, unknown>;

const block = (value: unknown): Block => (isConfigBlock(value) ? value : {});
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const isView = (value: unknown): value is Types.BlockView =>
  VIEWS.includes(value as Types.BlockView);

/** A block inside another, made where there is none. */
function within(at: Block, ...path: string[]): Block {
  return path.reduce((from, key) => {
    if (!isConfigBlock(from[key])) from[key] = {};
    return from[key] as Block;
  }, at);
}

/**
 * The defaults v7 gave a layout of its own, which beat a line for the whole card. v7's, whatever a
 * later version makes them: `tests/v8-migrate.test.ts` holds them to its frozen reader.
 */
const V7_LAYOUT_DEFAULTS: Readonly<Record<Types.BlockView, Raw>> = {
  list: {},
  column: { show_empty_days: true, split_multiday_events: true },
  grid: {
    day_separator_width: '1px',
    day_separator_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
    day_spacing: '1px',
    description_color: 'accent',
    event_background_opacity: 20,
    event_color: 'accent',
    event_font_size: '12px',
    location_color: 'accent',
    progress_bar_color: 'accent',
    time_color: 'accent',
    progress_bar_width: '100%',
    show_empty_days: true,
    show_location: false,
    show_past_events: true,
    min_lane_width: 40,
  },
  month: {
    day_font_size: '16px',
    weekday_font_size: '16px',
    week_number_font_size: '13.5px',
    month_font_size: '16px',
    vertical_line_width: '3px',
    event_gap: '6px',
    show_past_events: true,
  },
};

//-----------------------------------------------------------------------------
// WHAT V7 OPENS & OFFERS
//-----------------------------------------------------------------------------

/** What each of v7's names became. */
const NEW_VIEW: Readonly<Record<string, View>> = {
  list: 'agenda',
  column: 'agenda',
  grid: 'time_grid',
  month: 'month',
  todos: 'todos',
};

/** Every layout, for a surface whose list leaves To-dos out though nobody wrote one. */
const EVERY_LAYOUT: ReadonlyArray<View> = ['agenda', 'time_grid', 'month', 'year'];

/** One surface of an old card. */
interface OldSurface {
  /** The layout it opens in, or the one To-dos leads back to. */
  readonly under: Types.BlockView;
  /** The switcher's list, where it is written as one. */
  readonly listed?: ReadonlyArray<unknown>;
  /** The layouts it offers, that one among them. */
  readonly offers: ReadonlyArray<Types.BlockView>;
  /** Whether To-dos can be reached there. */
  readonly todos: boolean;
  /** Whether its month starts at a week. */
  readonly byWeek: boolean;
  /** The weeks a month shows then, or would. */
  readonly weeks: number;
}

const listOf = (config: Raw) => {
  const list = block(config.toolbar).view_switcher_layouts;
  return Array.isArray(list) ? (list as unknown[]) : undefined;
};
const onlyInFullSize = (config: Raw) => block(config.todos).view_in === 'full_size';

function oldSurface(
  config: Raw,
  listed: ReadonlyArray<unknown> | undefined,
  under: Types.BlockView,
  todos: boolean,
): OldSurface {
  const month = config as unknown as Types.Config;
  return {
    under,
    listed,
    offers: VIEWS.filter((view) => view === under || !listed || listed.includes(view)),
    todos,
    byWeek: monthStartsAtWeek(month),
    weeks: resolveMonthOption(month, 'weeks'),
  };
}

function oldCard(config: Raw, kind: TodoKind): OldSurface {
  const listed = listOf(config);
  const onTodos = config.view === 'todos' && kind !== 'none';
  const under = isView(config.view) ? config.view : onTodos ? listed?.find(isView) : undefined;
  const offered = !onlyInFullSize(config) && (onTodos || !listed || listed.includes('todos'));
  return oldSurface(
    config,
    listed,
    under ?? 'list',
    kind === 'todo-only' || (kind === 'mixed' && offered),
  );
}

function oldFullSize(config: Raw, composed: Raw, kind: TodoKind, card: OldSurface): OldSurface {
  const listed = listOf(block(config.overlay));
  const reached = listed ? listed.includes('todos') : card.todos || onlyInFullSize(config);
  const under = isView(composed.view) ? composed.view : kind === 'none' ? 'list' : 'grid';
  return oldSurface(composed, listed, under, kind === 'todo-only' || (kind === 'mixed' && reached));
}

/**
 * Agenda's modes in the order an upgraded card has them in, whatever order they are listed in: what
 * devices chose is kept under the upgraded card, and another order would be another card.
 */
const WRITTEN_MODES: ReadonlyArray<Mode> = ['list', 'summary', 'day_cards'];

/** Agenda's modes for a surface that offers List or Columns alone; undefined for all of them. */
function agendaModes({ offers }: OldSurface): Mode[] | undefined {
  const [list, column] = [offers.includes('list'), offers.includes('column')];
  if (list === column) return undefined;
  return list ? ['list', 'summary'] : ['day_cards'];
}

/**
 * `views` for a written list: the author's order, then the start, To-dos where it is offered. Year,
 * which v7 had not, is taken by its name from a list somebody has written since.
 */
function viewsFor(surface: OldSurface, todos: boolean, first?: View): View[] {
  const named = (surface.listed ?? [])
    .filter((each) => isView(each) || each === 'year' || each === 'todos')
    .map((each) => NEW_VIEW[each as string] ?? 'year');
  const views = [first, ...named, NEW_VIEW[surface.under], todos ? 'todos' : undefined];
  return [...new Set(views)].filter(
    (view): view is View => view !== undefined && (view !== 'todos' || todos),
  );
}

//-----------------------------------------------------------------------------
// ONE DAY, FULL SIZE
//-----------------------------------------------------------------------------

const isOne = (value: unknown) => toValidNumber(value, 1) === 1;
const DAYS = 'days_to_show';

/**
 * A full size set to one day, in v7's words: the day belongs to the view full size opens in, and
 * every other view there shows as many days as it does on the card. A view's own count in
 * `overlay` stays.
 *
 * @param config - The card, in v7's profile shape
 * @param under - The view full size opens in
 * @returns The card, and whether full size opens in Time Grid's Day
 */
function settleOneDay(
  config: Raw,
  under: Types.BlockView,
): { readonly config: Raw; readonly day: boolean } {
  if (!isConfigBlock(config.overlay)) return { config, day: false };
  const overlay: Block = { ...config.overlay };
  const own = (view: Types.BlockView) => overlay[OLD_BLOCKS[view].key];
  const set = (view: Types.BlockView, days: unknown) => {
    overlay[OLD_BLOCKS[view].key] = { ...block(own(view)), [DAYS]: days };
  };
  const general = isOne(overlay[DAYS]);
  const day =
    under === 'grid' && (isWritten(own('grid'), DAYS) ? isOne(block(own('grid'))[DAYS]) : general);
  if (!general && !day) return { config, day };
  if (day && isWritten(own('grid'), DAYS)) {
    const rest = { ...block(own('grid')) };
    delete rest[DAYS];
    overlay.time_grid = rest;
  }
  if (general) {
    delete overlay[DAYS];
    const counting = (['list', 'column', 'grid'] as const).filter(
      (view) => !isWritten(own(view), DAYS),
    );
    const others = counting.filter((view) => view !== under || day);
    const usual = others.map(
      (view) => toValidNumber(oldLine(config, view, DAYS, false).value, 1) ?? DEFAULT_CONFIG[DAYS],
    );
    if (others.length < counting.length) set(under, 1);
    if (new Set(usual).size === 1) overlay[DAYS] = usual[0];
    else others.forEach((view, at) => set(view, usual[at]));
  }
  return { config: { ...config, overlay }, day };
}

//-----------------------------------------------------------------------------
// NEW PLACES
//-----------------------------------------------------------------------------

/** What List and Day Cards read since v8, which a line of v7's `list` or `column` never meant. */
const V8_SHARED_KEYS: ReadonlyArray<string> = ['scroll'] satisfies Array<
  keyof Types.ColumnOverrides
>;

/**
 * A card, and its `overlay`, without the lines of its `list` and `column` that v7 never read and v8 would.
 *
 * @param from - The card, in v7's shape
 * @returns A copy; the input is not changed
 */
function withoutAsleep(from: Block): Block {
  const out = { ...from };
  for (const name of ['list', 'column'] as const) {
    if (V8_SHARED_KEYS.some((key) => hasOwn(block(from[name]), key))) {
      out[name] = without(block(from[name]), V8_SHARED_KEYS);
    }
  }
  if (isConfigBlock(from.overlay)) out.overlay = withoutAsleep(from.overlay);
  return out;
}

/**
 * The layouts' blocks of the card or of `overlay`, in their new places. An option List and Columns
 * say alike goes to all of Agenda, and so does one only List reads. A key that would mean something
 * in its new place and meant nothing in the old one is left out; any other the card doesn't know
 * goes along.
 *
 * @param from - The card or `overlay`, in v7's shape
 * @param apart - Options List and Columns keep apart, alike or not
 */
function moveBlocks(from: Raw, apart: ReadonlyArray<string> = []): Block {
  const awake = (view: 'list' | 'column') => {
    const { place } = OLD_BLOCKS[view];
    const own: string[] = [...LAYOUTS.agenda.modes[place.mode].own, ...AGENDA_KEYS];
    if (view === 'list') own.push(...COLUMN_LINES);
    const known = VIEW_BLOCKS[view]!.onlyKeys;
    const entries = Object.entries(clone(block(from[view])));
    return Object.fromEntries(entries.filter(([key]) => !own.includes(key) || known.includes(key)));
  };
  const [list, column] = [awake('list'), awake('column')];
  const shared: Block = {};
  for (const key of LIST_READS_FOR_AGENDA) if (hasOwn(list, key)) shared[key] = list[key];
  for (const key of [...COLUMN_OVERRIDE_KEYS, 'weather']) {
    if (
      [...apart, ...NOT_FOR_SUMMARY].includes(key) ||
      !hasOwn(list, key) ||
      !same(list[key], column[key])
    )
      continue;
    if (!hasOwn(column, key)) continue;
    shared[key] = list[key];
    delete column[key];
  }
  for (const key of Object.keys(shared)) delete list[key];

  const part = (block: Block, keys: ReadonlyArray<string>) => {
    const taken: Block = {};
    for (const key of keys) {
      if (hasOwn(block, key)) taken[key] = block[key];
      delete block[key];
    }
    return taken;
  };
  const grid = clone(block(from.time_grid));
  const month = clone(block(from.month));
  const days = part(grid, DAYS_FIT_KEYS);
  const narrow = part(month, NARROW_CARD_KEYS);
  part(month, ['start', 'weeks']);
  return {
    agenda: { ...shared, list, day_cards: column },
    time_grid: { ...grid, days },
    month: { ...month, day_list: narrow },
  };
}

/**
 * What List and Columns said of an option a Summary has a default of its own for, which is another on
 * purpose: its date is one line where theirs is three. A line for both stays with each of them.
 */
const NOT_FOR_SUMMARY: ReadonlyArray<string> = ['day_font_size'];

/**
 * Says once, for all of Agenda, what the upgrade has written for List and Day Cards alike: a forecast
 * above all, which v7 had for every layout at once.
 *
 * @param at - Where the lines are: the card, or its `overlay`
 * @param apart - Options the two keep apart, alike or not
 * @param added - The lines only v8 reads: one the author wrote for a mode stays there
 * @param under - The card `overlay` is laid over, whose line for one mode beats one for all of them
 */
function shareAlike(at: Block, apart: ReadonlyArray<string>, added: Raw, under: Raw = {}): void {
  const agenda = block(at.agenda);
  const [list, cards] = [block(agenda.list), block(agenda.day_cards)];
  const below = block(under.agenda);
  const own = block(added.agenda);
  const stays = (key: string) =>
    [below.list, below.day_cards, own, own.list, own.day_cards].some((lines) =>
      hasOwn(block(lines), key),
    );
  for (const key of [...COLUMN_OVERRIDE_KEYS, 'weather']) {
    if (!hasOwn(list, key) || !hasOwn(cards, key) || !same(list[key], cards[key])) continue;
    // A forecast already shared is one both have settled otherwise since, and nothing else reads it.
    if ((hasOwn(agenda, key) && key !== 'weather') || stays(key)) continue;
    if ([...apart, ...NOT_FOR_SUMMARY].includes(key)) continue;
    const said = list[key];
    // A forecast is laid over the card's part by part, so one that draws empties what only the
    // card's says.
    const lays = isConfigBlock(said) && said.position !== 'none' && isConfigBlock(below[key]);
    agenda[key] = lays ? whole(said, block(below[key])) : said;
    delete list[key];
    delete cards[key];
  }
}

/** The keys of the root that {@link moveBlocks} and the starts give a new place, or that go. */
const REPLACED = ['list', 'column', 'time_grid', 'month', 'view', 'weather', 'config_version'];
/** What the step into profiles leaves where it had nothing to read there. */
const BEFORE_PROFILES = ['entities', 'todo_lists', 'identities'];
const REMOVED = [...Object.keys(DEPRECATED_CONFIG_MAP), PICKER_CALENDAR_KEY];
/** What full size takes from the card alone, or never read. */
const NOT_IN_OVERLAY = ['profiles', 'identities', 'todo_lists', 'todos', ...SIZE_OPTIONS];

const without = (from: Raw, keys: ReadonlyArray<string>): Block =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)));

/** The root of the card or of `overlay` as it stays: without what moves and what did nothing. */
function keepRoot(from: Raw): Block {
  const out = clone(without(from, [...REPLACED, ...REMOVED]));
  // Written for a beta, and nothing on a day since: the press is the card's own again.
  if (block(out.day_tap_action).action === OVERLAY_ACTION) delete out.day_tap_action;
  for (const [key, gone] of [
    ['toolbar', 'view_switcher_layouts'],
    ['todos', 'view_in'],
  ] as const) {
    if (!isConfigBlock(out[key]) || !hasOwn(out[key], gone)) continue;
    delete out[key][gone];
    if (Object.keys(out[key]).length === 0) delete out[key];
  }
  return out;
}

const itemsOf = (value: unknown) => (Array.isArray(value) ? (value as unknown[]) : []);

/** Takes the options v3 removed off calendars. */
function dropRemovedFrom(calendars: unknown): void {
  for (const calendar of itemsOf(calendars)) {
    for (const key of Object.keys(DEPRECATED_ENTITY_CONFIG_MAP)) delete block(calendar)[key];
  }
}

//-----------------------------------------------------------------------------
// WHAT EACH SIDE SAYS
//-----------------------------------------------------------------------------

/** What an old card resolves an option to. */
interface OldLine {
  /** Whether a line decides it, a layout's default does over a line, or nothing is written. */
  readonly by: 'line' | 'default' | 'nothing';
  readonly value: unknown;
  /** Where a value for it goes, other than where the view's own lines go. */
  readonly at?: 'mode' | 'layout';
}

/**
 * What v7 reads for an option of a view: its block's line, its own default, the card's line.
 *
 * @param config - The card or its composed full size, in v7's shape
 * @param view - The view
 * @param key - The option
 * @param newOrder - Whether the card's line beats the view's default, as in a card that says 8
 * @returns The value, undefined where only a built-in default is left
 */
function oldLine(config: Raw, view: Types.BlockView, key: string, newOrder: boolean): OldLine {
  const own = config[OLD_BLOCKS[view].key];
  if (isWritten(own, key)) return { by: 'line', value: own[key] };
  const rooted = VIEW_BLOCKS[view]!.overrideKeys.includes(key) && isWritten(config, key);
  const defaults = V7_LAYOUT_DEFAULTS[view];
  if (hasOwn(defaults, key) && !(newOrder && rooted)) {
    return { by: rooted ? 'default' : 'nothing', value: defaults[key] };
  }
  return rooted ? { by: 'line', value: config[key] } : { by: 'nothing', value: undefined };
}

/** The line only v8 reads that reaches an option of a mode, if any: at the root, where v7 has no such option. */
function newLine(added: Raw, place: Place, key: string) {
  const line = nearest(added, place, key);
  return line?.from === 'card' && !hasOwn(V8_KEYS.root, key) ? undefined : line;
}

/** Whether a line only v8 reads says a forecast for Agenda. */
const saysForecast = (added: Raw) =>
  [added.agenda, ...modesOf('agenda').map((mode) => block(added.agenda)[mode])].some((lines) =>
    hasOwn(block(lines), 'weather'),
  );

/** The options of a view that are compared one by one. */
function comparedOptions(view: Types.BlockView): string[] {
  const { overrideKeys, onlyKeys } = VIEW_BLOCKS[view]!;
  return [...overrideKeys, ...onlyKeys].filter(
    (key) =>
      !isPinned(view, key) &&
      !(view === 'month' && ['start', 'weeks', ...NARROW_CARD_KEYS].includes(key)),
  );
}

/** The mode an option of a view is read in, and the block a value for the view is written in. */
function placeFor(config: Raw, view: Types.BlockView, key: string): Place {
  const fits = view === 'grid' && [...DAYS_FIT_KEYS, DAYS].includes(key);
  return fits ? OLD_BLOCKS.grid.place : placeOf(config, view);
}

const fitsDays = (view: Types.BlockView, key: string) =>
  view === 'grid' && (DAYS_FIT_KEYS as readonly string[]).includes(key);

function writeFor(
  at: Block,
  view: Types.BlockView,
  key: string,
  value: unknown,
  to: 'mode' | 'layout' = view === 'list' || view === 'column' || fitsDays(view, key)
    ? 'mode'
    : 'layout',
): void {
  const { layout, mode } = OLD_BLOCKS[view].place;
  within(at, layout, ...(to === 'mode' ? [mode] : []))[key] = value ?? null;
}

/**
 * Says v7's narrowest lane where Grid draws lanes and no line does. v8's are wider, on several days
 * and more so on one alone (`ViewConfig.dayLanesScrollPx`), which would draw fewer days on such a
 * card, or scroll lanes that all fit.
 *
 * @param at - Where to write: the card, or its `overlay`
 * @param now - The configuration v8 reads for the surface, as it stands
 */
function keepLaneWidth(at: Block, now: Raw): void {
  const { place } = OLD_BLOCKS.grid;
  if (nearest(now, place, 'lanes')?.value !== true) return;
  // A width the card can't use is none: it reads the layout's own there.
  const line = nearest(now, place, 'min_lane_width');
  if (toValidNumber(line?.value, Number.MIN_VALUE) !== undefined) return;
  writeFor(at, 'grid', 'min_lane_width', V7_LAYOUT_DEFAULTS.grid.min_lane_width);
}

/**
 * Says that the card is as tall as what it shows where it says no height, which v7 took for just that.
 * v8 gives a card nobody gave a height one of its own (`utils/default-height.ts`), and only a line that
 * is missing asks for it, so this one keeps every layout of an older card as tall as it was.
 *
 * @param at - The card
 */
function keepHeight(at: Block): void {
  if (at.card_height === undefined) at.card_height = 'auto';
}

/**
 * Says that months go without a name where a line of the card's is about the rule between two of them
 * and none about the name, so that its author keeps what he set: a rule alone, or with a width of 0
 * nothing at all. A card that says neither has the name without a rule, as a new one does.
 *
 * @param at - Where to write: the card, or its `overlay`
 * @param now - The configuration v8 reads for the surface, as it stands
 */
function keepMonthRule(at: Block, now: Raw): void {
  const { place } = OLD_BLOCKS.list;
  if (!nearest(at, place, 'month_separator_width')) return;
  if (nearest(now, place, 'month_separator_label')) return;
  // For the whole card, so that a line of its author's goes before it wherever that stands, in
  // `overlay` above all.
  at.month_separator_label = false;
}

const MONTH_LINE = 'month_separator_width';
const MONTH_LINE_COLOR = 'month_separator_color';
const MONTH_NAME_COLOR = 'month_separator_label_color';

/**
 * The colors v7 draws a month line of its author's in where nobody writes one, and the name on it:
 * v8's are quieter (`ViewConfig.MONTH_MARK`). Without such a line, the colors somebody wrote, which one
 * written for the card is not to beat at full size.
 *
 * @param now - The configuration v8 reads for a surface, before any is written for the card
 * @returns The colors by option
 */
function oldMonthColors(now: Raw): Block {
  const said = (key: string) => nearest(now, OLD_BLOCKS.list.place, key)?.value ?? undefined;
  const width = said(MONTH_LINE);
  if (width === undefined || isZeroLength(String(width))) {
    const written = [MONTH_LINE_COLOR, MONTH_NAME_COLOR].filter((key) => said(key));
    return Object.fromEntries(written.map((key) => [key, said(key)]));
  }
  const line = said(MONTH_LINE_COLOR) ?? 'var(--primary-text-color)';
  const isNamed = said('month_separator_label') === true;
  return {
    [MONTH_LINE_COLOR]: line,
    // An empty text took the line's color as well.
    ...(isNamed && { [MONTH_NAME_COLOR]: said(MONTH_NAME_COLOR) || line }),
  };
}

/**
 * Writes those colors where v8 would draw others, beside the line that decides, so that a mode v7
 * didn't have takes the new ones wherever that line isn't for it.
 *
 * @param at - Where to write: the card, or its `overlay`
 * @param now - The configuration v8 reads for the surface, as it stands
 * @param colors - The colors
 */
function keepMonthColors(at: Block, now: Raw, colors: Block): void {
  const { place } = OLD_BLOCKS.list;
  for (const [key, color] of Object.entries(colors)) {
    const line = nearest(now, place, key);
    if (line && same(line.value, color)) continue;
    // Over an empty line for List alone: elsewhere that one goes on saying nothing.
    const isEmpty = line !== undefined && line.value == null;
    const from = isEmpty ? 'mode' : (line ?? nearest(now, place, MONTH_LINE)!).from;
    const path = { card: [], layout: [place.layout], like: [], mode: [place.layout, place.mode] };
    within(at, ...path[from])[key] = color;
  }
}

/** Where lines for a layout stand, in either shape. */
const LAYOUT_BLOCKS = [...new Set([...LAYOUT_NAMES, ...VIEWS.map((view) => OLD_BLOCKS[view].key)])];

/**
 * Every key some configurations say anything of: at the root, in a layout's block or in a mode's. An
 * option missing here has no line on either side, so nothing about it can differ.
 */
function keysSaid(...configs: ReadonlyArray<Raw>): ReadonlySet<string> {
  const said = new Set<string>();
  const add = (from: unknown) => {
    for (const key of Object.keys(block(from))) said.add(key);
  };
  for (const config of configs) {
    add(config);
    for (const key of LAYOUT_BLOCKS) {
      add(config[key]);
      Object.values(block(config[key])).forEach(add);
    }
  }
  return said;
}

/**
 * Writes what the old card, or a new line, resolves to wherever v8 would read something else.
 *
 * @param at - Where to write: the card, or its `overlay`
 * @param now - The configuration v8 reads for the surface, as it stands
 * @param said - The keys any configuration `wanted` asks says something of ({@link keysSaid})
 * @param wanted - What an option is to resolve to, given the line v8 finds for it
 */
function settle(
  at: Block,
  now: Raw,
  said: ReadonlySet<string>,
  wanted: (view: Types.BlockView, key: string, place: Place, line: Written | undefined) => OldLine,
): void {
  for (const view of VIEWS) {
    for (const key of comparedOptions(view)) {
      if (!said.has(key)) continue;
      const place = placeFor(now, view, key);
      const line = nearest(now, place, key);
      const want = wanted(view, key, place, line);
      if (line === undefined && want.by === 'nothing') continue;
      const drawn = (value: unknown) => coercePixelLength(key, value) ?? null;
      const isSaid = line !== undefined && same(drawn(line.value), drawn(want.value));
      if (isSaid && want.at === undefined) continue;
      writeFor(at, view, key, want.value, want.at);
    }
  }
}

//-----------------------------------------------------------------------------
// WEATHER
//-----------------------------------------------------------------------------

/** The forecast a view draws, entity included, or undefined for none. */
function drawnWeather(config: Raw, view: Types.BlockView): Block | undefined {
  const shipped = DEFAULT_CONFIG.weather as Block;
  const weather = isConfigBlock(config.weather)
    ? mergeConfig(shipped, config.weather)
    : hasOwn(config, 'weather')
      ? config.weather
      : shipped;
  const { key } = OLD_BLOCKS[view];
  const drawn = drawnViewWeather(
    normalizeLengthOptions({
      weather,
      weather_entity: config.weather_entity,
      [key]: config[key],
    } as unknown as Types.Config),
    view,
  ) as Block | undefined;
  if (!drawn?.entity) return undefined;
  const position = drawn.position || 'date';
  return position === 'none' ? undefined : { ...drawn, position };
}

/** The same for a configuration in v8's shape, whose modes hold their weather whole. */
function drawnNow(config: Raw, view: Types.BlockView): Block | undefined {
  return drawnBy(config, view, nearest(config, placeOf(config, view), 'weather')?.value);
}

/** The forecast a line draws in a view, for the configuration's entity. */
function drawnBy(
  { weather_entity }: Raw,
  view: Types.BlockView,
  weather: unknown,
): Block | undefined {
  return drawnWeather({ weather_entity, [OLD_BLOCKS[view].key]: { weather } }, view);
}

/**
 * The forecast written before version 6, for every layout at once, as each layout's own. It drew
 * in List, Columns and Grid, over anything their blocks or Month's say. One that names no entity
 * drew nothing.
 */
function moveWeather(old: Raw, card: Block): void {
  const { entity, ...presentation } = block(old.weather);
  if (!entity) return;
  card.weather_entity = entity;
  if (!presentation.position) presentation.position = 'date';
  for (const view of ['list', 'column', 'grid'] as const) {
    writeFor(card, view, 'weather', clone(presentation));
  }
  for (const layout of ['agenda', 'month']) delete within(card, layout).weather;
}

/**
 * A forecast that leaves nothing of another it is laid over part by part, as full size's is over the
 * card's: what only the other one says is emptied.
 */
function whole(weather: Block, other: Block): Block {
  const out: Block = { ...weather };
  for (const [key, value] of Object.entries(other)) {
    if (isConfigBlock(value) && isConfigBlock(out[key])) out[key] = whole(out[key], value);
    else if (!hasOwn(out, key) || out[key] === undefined) out[key] = null;
  }
  return out;
}

const NO_ENTITY = 'weather.none';

/**
 * A configuration with an entity to draw a forecast from. What a card without one says about its
 * forecasts is settled as if it had one: the day it is given one, they draw.
 */
const withEntity = (config: Raw): Raw =>
  namesEntity(config) ? config : { ...config, weather_entity: NO_ENTITY };
const namesEntity = (config: Raw) => !!(block(config.weather).entity || config.weather_entity);

/**
 * Writes each layout's forecast, full size, where v8 would draw another than v7, or than a new line.
 *
 * @param overlay - Where to write
 * @param card - The card it is laid over
 * @param read - The composed configuration as it stands
 * @param added - The new line that decides a layout's forecast, if any
 * @param oldFull - Full size as v7 composed it
 * @param said - The keys the card and full size say anything of, old and new ({@link keysSaid}): with
 *   no word on a forecast, every layout draws the built-in one on both sides
 */
function settleWeather(
  overlay: Block,
  card: Raw,
  read: () => Raw,
  added: (view: Types.BlockView, place: Place) => Written | undefined,
  oldFull: Raw,
  said: ReadonlySet<string>,
): void {
  let now = read();
  // The card's entity stands for full size as well, so only where neither has one is there none.
  const none = !namesEntity(now);
  if (none) now = withEntity(now);
  const was = (view: Types.BlockView) => drawnWeather(none ? withEntity(oldFull) : oldFull, view);
  // Whatever new lines say about where the forecast stands, it is drawn from where it was.
  const entity = block(oldFull.weather).entity || oldFull.weather_entity;
  if (entity && entity !== now.weather_entity) {
    overlay.weather_entity = entity;
    now = read();
  }
  if (!said.has('weather')) return;
  for (const view of VIEWS) {
    const line = added(view, placeOf(now, view));
    const each = line ? drawnBy(now, view, line.value) : was(view);
    if (same(each, drawnNow(now, view))) continue;
    const { layout, mode } = OLD_BLOCKS[view].place;
    const held = (from: Raw) =>
      block(block(layout === 'agenda' ? block(from[layout])[mode] : from[layout]).weather);
    const weather = each
      ? whole(without(each, ['entity']), without(held(card), ['entity']))
      : { ...block(block(overlay[layout]).weather), ...held(overlay), position: 'none' };
    writeFor(overlay, view, 'weather', weather);
  }
}

//-----------------------------------------------------------------------------
// NEW LINES ON TOP
//-----------------------------------------------------------------------------

/** Takes out what List's and Columns' old blocks say where a new line reaches the same option. */
function yieldTo(added: Raw, at: Block): void {
  for (const view of ['list', 'column'] as const) {
    const { place } = OLD_BLOCKS[view];
    const own = within(at, place.layout, place.mode);
    for (const key of Object.keys(own)) if (newLine(added, place, key)) delete own[key];
  }
}

/** Lays the new lines over a block. One that stands for no value takes nothing's place. */
function lay(at: Block, added: Raw): void {
  for (const [key, value] of Object.entries(added)) {
    if (isConfigBlock(value) && isConfigBlock(at[key])) lay(at[key], value);
    else if (isConfigBlock(value) || !hasOwn(at, key) || isWritten(added, key)) {
      at[key] = clone(value);
    }
  }
}

/**
 * The old lines without those a new one makes pointless as a whole: `views` answers what the
 * switcher's list and `todos.view_in` did, and `month.mode` what `month.start` did.
 */
function withoutAnswered(old: Raw, added: Raw): Raw {
  const out: Block = { ...old };
  const drop = (key: string, gone: string) => {
    if (!isConfigBlock(out[key]) || !hasOwn(out[key], gone)) return;
    out[key] = without(out[key], [gone]);
    if (Object.keys(out[key] as Block).length === 0) delete out[key];
  };
  if (added.views !== undefined) {
    drop('toolbar', 'view_switcher_layouts');
    drop('todos', 'view_in');
  }
  if (block(added.month).mode !== undefined) drop('month', 'start');
  if (isConfigBlock(old.overlay) && isConfigBlock(added.overlay)) {
    out.overlay = withoutAnswered(old.overlay, added.overlay);
  }
  return out;
}

//-----------------------------------------------------------------------------
// STARTS
//-----------------------------------------------------------------------------

/** Whether a month's block, in v7's shape, says how many weeks it shows. */
const countsWeeks = (month: unknown) =>
  Number.isFinite(Number.parseFloat(String(block(month).weeks)));

/** Whether a month's block, in v7's shape, says that it starts at the 1st, as it does by default. */
const saysMonth = (month: unknown) => block(month).start === 'month';

/** What the card opens in, offers and leads back to. */
function writeCardStarts(card: Block, old: Raw, was: OldSurface, kind: TodoKind): void {
  const fullOnly = kind !== 'none' && onlyInFullSize(old);
  const onTodos = old.view === 'todos' && !fullOnly;
  if (onTodos) card.view = 'todos';
  else if (isView(old.view) || old.view === 'todos') card.view = NEW_VIEW[was.under];
  if (was.listed) {
    const todos = !fullOnly && (was.listed.includes('todos') || (onTodos && kind === 'mixed'));
    card.views = viewsFor(was, todos, onTodos ? NEW_VIEW[was.under] : undefined);
  } else if (fullOnly) card.views = [...EVERY_LAYOUT];
  // `todos.view_in: card`, the default, said again where it was written: To-dos is offered here.
  else if (kind === 'mixed' && block(old.todos).view_in === 'card') card.views = [...VIEW_NAMES];
  const modes = agendaModes(was);
  if (modes) within(card, 'agenda').modes = modes;
  if (was.under === 'column' || (modes && !modes.includes('list'))) {
    within(card, 'agenda').mode = 'day_cards';
  }
  // The default start is said again where it was written, so a later default can't move the card.
  if (was.byWeek || saysMonth(old.month)) {
    within(card, 'month').mode = was.byWeek ? 'weeks' : 'full_month';
  }
  // A count that only waits for that is kept as well.
  if (was.byWeek || countsWeeks(old.month)) within(card, 'month', 'weeks').count = was.weeks;
}

/** Lays the new lines over the card or `overlay`, its modes where the old ones made something else. */
function layOver(at: Block, added: Raw): void {
  lay(at, without(added, ['overlay']));
  const agenda = block(at.agenda);
  const own = block(added.agenda);
  if (!Array.isArray(agenda.modes) || agenda.modes.includes(agenda.mode)) return;
  if (agenda.mode === undefined) return;
  // The side that is old yields: its list takes in a new mode, its mode goes before a new list.
  if (own.modes === undefined) {
    agenda.modes = WRITTEN_MODES.filter(
      (mode) => mode === agenda.mode || (agenda.modes as unknown[]).includes(mode),
    );
  } else if (own.mode === undefined) delete agenda.mode;
}

/** What full size opens in and offers, against what it takes from the card. */
function writeFullStarts(
  overlay: Block,
  { old, card, added, kind }: { old: Raw; card: Raw; added: Raw; kind: TodoKind },
  on: OldSurface,
  was: OldSurface,
  day: boolean,
): void {
  const written = isView(block(old.overlay).view);
  if (was.under !== 'grid' || day || written) overlay.view = NEW_VIEW[was.under];
  if (day) within(overlay, 'time_grid').mode = 'day';

  const cards = block(card.agenda);
  const modes = agendaModes(was);
  const fromOld = cards.modes !== undefined && block(added.agenda).modes === undefined;
  // A new mode here widens a list of full size's own, even one that says what the card's does.
  const widens = modes && block(block(added.overlay).agenda).mode !== undefined;
  if (was.listed ? widens || !same(modes, cards.modes) : fromOld) {
    within(overlay, 'agenda').modes = modes ?? [...WRITTEN_MODES];
  }
  const inherited = layoutModes(card, 'agenda').opens;
  const agenda = { ...cards, ...block(overlay.agenda), mode: inherited };
  const opens =
    was.under === 'list' || was.under === 'column'
      ? OLD_BLOCKS[was.under].place.mode
      : layoutModes({ agenda }, 'agenda').opens;
  if (opens !== inherited) within(overlay, 'agenda').mode = opens;

  if (was.listed) overlay.views = viewsFor(was, was.listed.includes('todos'));
  else if (kind === 'mixed' && !was.todos) overlay.views = [...EVERY_LAYOUT];

  const month = block(old.overlay).month;
  const ownStart = month !== undefined && (!isConfigBlock(month) || month.start !== undefined);
  const newMode = block(added.month).mode !== undefined;
  const mode = was.byWeek !== on.byWeek || (newMode && ownStart) || saysMonth(month);
  if (mode) within(overlay, 'month').mode = was.byWeek ? 'weeks' : 'full_month';
  // A count written away in `overlay` stays away, whatever a new line says on the card.
  const counts = block(block(card.month).weeks).count;
  const away =
    counts !== undefined &&
    counts !== was.weeks &&
    month !== undefined &&
    (!isConfigBlock(month) || month.weeks !== undefined);
  // A new count on the card is full size's too, where `overlay` says none.
  const counted = block(block(added.month).weeks).count !== undefined;
  const differs = !counted && (was.weeks !== on.weeks || (mode && was.byWeek));
  if (differs || countsWeeks(month) || away) {
    within(overlay, 'month', 'weeks').count = was.weeks;
  }
}

//-----------------------------------------------------------------------------
// THE UPGRADE
//-----------------------------------------------------------------------------

/**
 * Takes out the layouts' blocks that hold nothing, and their modes'. What is left of one reads from the
 * outside in: what it opens in and offers, what its modes share, then each mode's own.
 */
function prune(at: Block): void {
  const empty = (value: unknown) => isConfigBlock(value) && Object.keys(value).length === 0;
  for (const layout of LAYOUT_NAMES) {
    const own = at[layout];
    if (!isConfigBlock(own)) continue;
    const modes: ReadonlyArray<string> = modesOf(layout);
    for (const mode of modes) if (empty(own[mode])) delete own[mode];
    if (empty(own)) delete at[layout];
    else {
      const first = ['mode', 'modes'];
      const shared = Object.keys(own).filter((key) => ![...first, ...modes].includes(key));
      const keys = [...first, ...shared, ...modes].filter((key) => hasOwn(own, key));
      at[layout] = Object.fromEntries(keys.map((key) => [key, own[key]]));
    }
  }
}

/** The upgraded card with its keys where the author had them, each new one beside what it replaces. */
function inOrder(config: Block, like: Raw): Block {
  const places = Object.keys(like).flatMap((key) =>
    key === 'list' || key === 'column'
      ? ['agenda']
      : key === 'weather'
        ? ['weather_entity']
        : key === 'view'
          ? ['view', 'views']
          : [key],
  );
  const keys = new Set([...places, ...Object.keys(config)]);
  return Object.fromEntries(
    [...keys].filter((key) => hasOwn(config, key)).map((key) => [key, config[key]]),
  );
}

/** Whether a key anywhere is `undefined`, which Home Assistant's dialog cannot write as YAML. */
const holdsUndefined = (value: unknown): boolean =>
  value === undefined ||
  (typeof value === 'object' && value !== null && Object.values(value).some(holdsUndefined));

/** A configuration in v8's shape, and what was found on the way. */
export interface Upgrade {
  /** The input itself where it is v8's already, or needs a newer version. */
  readonly config: Raw;
  /**
   * The step into profiles of a card without a new line, which is by far the longest on a card of
   * many calendars, and which what a device remembers is found by (`utils/choice-carry.ts`).
   */
  readonly profiles?: Profiles.Migration;
}

/**
 * A configuration in v8's shape.
 *
 * @param raw - The configuration as written, in any shape
 * @returns It: the input itself where it is v8's already, or needs a newer version
 */
export const migrate = (raw: Raw): Raw => upgrade(raw).config;

/**
 * {@link migrate}, with the step into profiles for whoever needs both.
 *
 * @param input - The configuration as written, in any shape
 * @returns Both
 */
export function upgrade(input: Raw): Upgrade {
  const shape = shapeOf(input);
  if (shape === 'future') return { config: input };
  const raw = withColumnList(holdsUndefined(input) ? clone(input) : input);
  if (shape === 'v8') {
    return {
      config:
        raw.config_version === V8_CONFIG_VERSION
          ? raw
          : { ...raw, config_version: V8_CONFIG_VERSION },
    };
  }

  // A card that says 8 was written under v8's order, whatever old line it holds as well.
  const newOrder = raw.config_version === V8_CONFIG_VERSION;
  const { added, rest } = splitLines(raw);
  const step = Profiles.migrate(
    newOrder ? { ...rest, config_version: Profiles.PROFILES_CONFIG_VERSION } : rest,
  );
  const tree = step.config;
  const kind = kindOf(tree);
  // What follows never reads who the card shows, which on a large card is most of it.
  let old = withoutAsleep(withoutAnswered(clone(without(tree, ['profiles'])), added));
  const on = oldCard(old, kind);
  const oldFull = overlayConfig(old);
  const full = oldFullSize(old, oldFull, kind, on);
  const oldAsWritten = old;
  const settled = newOrder ? { config: old, day: false } : settleOneDay(old, full.under);
  old = settled.config;
  /** Full size with the days it is to show, which is all that differs from what v7 composes. */
  const settledFull = settled.config === oldAsWritten ? oldFull : overlayConfig(old);

  const written = block(old.overlay);
  const addedFull = block(added.overlay);

  // The card: its old lines in their new places, the new ones on top, then what v8 reads otherwise.
  // What full size can take away for one mode only stays apart.
  const clears = ['list', 'column'].some((key) => block(old.overlay)[key] !== undefined);
  const apart: string[] = clears ? COLUMN_OVERRIDE_KEYS.filter(emptyMeansNothing) : [];
  // So does a forecast full size changes a part of for one of the two, and one a new line is for,
  // which takes the whole of it.
  const [list, column] = (['list', 'column'] as const).map((key) => block(written[key]).weather);
  if (!same(list ?? null, column ?? null) || saysForecast(added)) apart.push('weather');
  const card: Block = { ...without(keepRoot(old), BEFORE_PROFILES), ...moveBlocks(old, apart) };
  delete card.overlay;
  if (hasOwn(tree, 'profiles')) {
    card.profiles = clone(tree.profiles);
    itemsOf(card.profiles).forEach((profile) => dropRemovedFrom(block(profile).calendars));
    if (!newOrder) itemsOf(card.profiles).forEach(keepLane);
  }
  moveWeather(old, card);
  writeCardStarts(card, old, on, kind);
  yieldTo(added, card);
  layOver(card, added);
  settle(card, card, keysSaid(card, old, added), (view, key, place) => {
    const line = newLine(added, place, key);
    return line ? { by: 'line', value: line.value } : oldLine(old, view, key, newOrder);
  });
  if (!newOrder) keepLaneWidth(card, card);
  if (!newOrder) keepHeight(card);
  shareAlike(card, apart, added);

  // Full size, judged as it is composed.
  const byMode = ['list', 'day_cards'].some((mode) =>
    hasOwn(block(block(card.agenda)[mode]), 'weather'),
  );
  const moved = moveBlocks(written, byMode || saysForecast(addedFull) ? ['weather'] : []);
  for (const layout of LAYOUT_NAMES) {
    if (hasOwn(moved, layout)) {
      moved[layout] = stripLayout(layout, block(moved[layout]), (key) =>
        SIZE_OPTIONS.includes(key),
      );
    }
  }
  const overlay: Block = { ...without(keepRoot(written), NOT_IN_OVERLAY), ...moved };
  dropRemovedFrom(overlay.entities);
  writeFullStarts(overlay, { old, card, added, kind }, on, full, settled.day);
  yieldTo(addedFull, overlay);
  layOver(overlay, addedFull);
  const composed = () => composeFullSize({ ...without(card, ['profiles']), overlay });
  const newFull = composeFullSize(added);
  /** The new line that decides an option full size, unless an old one of `overlay`'s own does. */
  const newInFull = (view: Types.BlockView, place: Place, key: string) => {
    const own = OLD_BLOCKS[view];
    const oldOwn =
      (own.place.layout === 'agenda' || fitsDays(view, key)) &&
      isWritten(written[own.key], key) &&
      !newLine(addedFull, place, key);
    return oldOwn ? undefined : newLine(newFull, place, key);
  };
  let brought: Block | undefined;
  const byDayLine = (key: string) =>
    (brought ??= lineDefaults({ ...old, profiles: tree.profiles }, oldFull))[key];
  const builtIn = (view: Types.BlockView, key: string) =>
    byDayLine(key) ??
    (DEFAULT_CONFIG as unknown as Block)[key] ??
    VIEW_BLOCKS[view]!.onlyDefaults[key];
  const now = composed();
  const outside = without(now, LAYOUT_NAMES);
  const said = keysSaid(now, oldFull, settledFull, newFull);
  settle(overlay, now, said, (view, key, place, found) => {
    const line = newInFull(view, place, key);
    if (line) return { by: 'line', value: line.value };
    const was = oldLine(key === DAYS ? settledFull : oldFull, view, key, newOrder);
    // Without the line v8 finds in a layout's block it would read what v7 did, and it can go.
    if (
      found &&
      found.from !== 'card' &&
      emptyMeansNothing(key) &&
      (was.value === undefined || !same(found.value, was.value))
    ) {
      const left = nearest(outside, place, key)?.value;
      if (same(left ?? null, was.value ?? null)) {
        return { by: 'line', value: null, at: found.from === 'mode' ? 'mode' : 'layout' };
      }
    }
    // The day line takes an empty line for the whole card as none.
    const fromRoot = was.by === 'line' && !isWritten(oldFull[OLD_BLOCKS[view].key], key);
    if (found && found.from !== 'card' && fromRoot && was.value === null && byDayLine(key)) {
      return { by: 'nothing', value: byDayLine(key) };
    }
    // Nothing was written, and v8 finds a line: the built-in value has to be said.
    return found && was.by === 'nothing' && was.value === undefined
      ? { by: 'nothing', value: builtIn(view, key) }
      : was;
  });
  settleWeather(
    overlay,
    card,
    composed,
    (view, place) => newInFull(view, place, 'weather'),
    oldFull,
    said,
  );
  if (!newOrder) keepLaneWidth(overlay, composed());
  // An empty line takes the card's own for the same place away, so it stays where it was put.
  shareAlike(overlay, COLUMN_OVERRIDE_KEYS.filter(emptyMeansNothing), addedFull, card);
  if (!newOrder) {
    const [colors, fullColors] = [oldMonthColors(card), oldMonthColors(composed())];
    keepMonthRule(card, card);
    keepMonthColors(card, card, colors);
    keepMonthRule(overlay, composed());
    keepMonthColors(overlay, composed(), fullColors);
  }

  prune(card);
  prune(overlay);
  // A key v7 didn't know, whose name v8 gave a layout, and no block: it says nothing in either.
  if (!hasOwn(card, 'agenda') && hasOwn(old, 'agenda')) card.agenda = old.agenda;
  if (Object.keys(overlay).length > 0) card.overlay = overlay;
  card.config_version = V8_CONFIG_VERSION;
  return { config: inOrder(card, tree), ...(shape === 'old' && { profiles: step }) };
}

/**
 * v7 kept only a profile's lists out of the lanes under `lane: false`, and its calendars in one of
 * their own, which the line takes away in v8. So it goes from a profile with calendars, whose events
 * stay where they are; its to-dos join them.
 *
 * @param profile - One of `profiles`, changed in place
 */
function keepLane(profile: unknown): void {
  const old = block(profile);
  if (old.lane === false && itemsOf(old.calendars).length > 0) delete old.lane;
}

/** What the day line brings where nothing is written, which counts as a default of the card's. */
function lineDefaults(card: Raw, full: Raw): Block {
  const { config } = readProfileConfig(card);
  const setup = resolveTodoSetup(config, config as unknown as Types.Config);
  const tint = toValidNumber(full.event_background_opacity, 0);
  return rootDefaults(
    full,
    { event_background_opacity: tint ?? DEFAULT_CONFIG.event_background_opacity } as Types.Config,
    setup,
  ) as Block;
}
