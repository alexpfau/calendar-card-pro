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
 * Pure: no hass, no clock, no storage. The input is not changed, no key comes out `undefined`, and
 * a second run returns what it is given.
 */

import {
  DAYS_FIT_KEYS,
  LAYOUTS,
  LAYOUT_NAMES,
  LIST_READS_FOR_AGENDA,
  NARROW_CARD_KEYS,
  OLD_BLOCKS,
  type Place,
  modesOf,
} from './layouts';
import { CLEARED_BY_NULL, composeFullSize } from './overlay';
import { type Raw, type Written, isWritten, kindOf, layoutModes, nearest } from './resolve';
import { placeOf } from './runtime';
import { V8_CONFIG_VERSION, shapeOf, splitLines } from './shape';
import type { Mode, View } from './types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import { canonicalJson } from '../../utils/view-choice';
import {
  DEFAULT_CONFIG,
  DEPRECATED_CONFIG_MAP,
  DEPRECATED_ENTITY_CONFIG_MAP,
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
  COLUMN_OVERRIDE_KEYS,
  VIEW_BLOCKS,
  drawnViewWeather,
  isPinned,
  monthStartsAtWeek,
  monthWeekRows,
} from '../view';
import { VIEWS } from '../views';

type Block = Record<string, unknown>;

const block = (value: unknown): Block => (isConfigBlock(value) ? value : {});
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const isView = (value: unknown): value is Types.EffectiveView =>
  VIEWS.includes(value as Types.EffectiveView);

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
export const V7_LAYOUT_DEFAULTS: Readonly<Record<Types.EffectiveView, Raw>> = {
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
  readonly under: Types.EffectiveView;
  /** The switcher's list, where it is written as one. */
  readonly listed?: ReadonlyArray<unknown>;
  /** The layouts it offers, that one among them. */
  readonly offers: ReadonlyArray<Types.EffectiveView>;
  /** Whether To-dos can be reached there. */
  readonly todos: boolean;
  /** The weeks a month shows while it starts at a week. */
  readonly weeks?: number;
}

const listOf = (config: Raw) => {
  const list = block(config.toolbar).view_switcher_layouts;
  return Array.isArray(list) ? (list as unknown[]) : undefined;
};
const onlyInFullSize = (config: Raw) => block(config.todos).view_in === 'full_size';

function oldSurface(
  config: Raw,
  listed: ReadonlyArray<unknown> | undefined,
  under: Types.EffectiveView,
  todos: boolean,
): OldSurface {
  const month = config as unknown as Types.Config;
  return {
    under,
    listed,
    offers: VIEWS.filter((view) => view === under || !listed || listed.includes(view)),
    todos,
    ...(monthStartsAtWeek(month) && { weeks: monthWeekRows(month) }),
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

/** Agenda's modes for a surface that offers List or Columns alone; undefined for all of them. */
function agendaModes({ offers }: OldSurface): Mode[] | undefined {
  const [list, column] = [offers.includes('list'), offers.includes('column')];
  if (list === column) return undefined;
  return list ? ['list', 'summary'] : ['day_cards'];
}

/** `views` for a written list: the author's order, then the start, To-dos where it is offered. */
function viewsFor(surface: OldSurface, todos: boolean, first?: View): View[] {
  const named = (surface.listed ?? [])
    .filter((each) => isView(each) || each === 'todos')
    .map((each) => NEW_VIEW[each as string]);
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
  under: Types.EffectiveView,
): { readonly config: Raw; readonly day: boolean } {
  if (!isConfigBlock(config.overlay)) return { config, day: false };
  const overlay: Block = { ...config.overlay };
  const own = (view: Types.EffectiveView) => overlay[OLD_BLOCKS[view].key];
  const set = (view: Types.EffectiveView, days: unknown) => {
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
    const own = LAYOUTS.agenda.modes[place.mode].own;
    const known = VIEW_BLOCKS[view]!.onlyKeys;
    const entries = Object.entries(clone(block(from[view])));
    return Object.fromEntries(entries.filter(([key]) => !own.includes(key) || known.includes(key)));
  };
  const [list, column] = [awake('list'), awake('column')];
  const shared: Block = {};
  for (const key of LIST_READS_FOR_AGENDA) if (hasOwn(list, key)) shared[key] = list[key];
  for (const key of COLUMN_OVERRIDE_KEYS) {
    if (apart.includes(key) || !hasOwn(list, key) || !same(list[key], column[key])) continue;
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

/** The keys of the root that {@link moveBlocks} and the starts give a new place, or that go. */
const REPLACED = ['list', 'column', 'time_grid', 'month', 'view', 'weather', 'config_version'];
const REMOVED = Object.keys(DEPRECATED_CONFIG_MAP);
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

/** Takes the options v3 removed off the card's calendars. */
function dropRemovedFromCalendars(config: Block): void {
  const profiles = Array.isArray(config.profiles) ? (config.profiles as unknown[]) : [];
  for (const profile of profiles) {
    const calendars = block(profile).calendars;
    if (!Array.isArray(calendars)) continue;
    for (const calendar of calendars as unknown[]) {
      for (const key of Object.keys(DEPRECATED_ENTITY_CONFIG_MAP)) delete block(calendar)[key];
    }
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
function oldLine(config: Raw, view: Types.EffectiveView, key: string, newOrder: boolean): OldLine {
  const own = config[OLD_BLOCKS[view].key];
  if (isWritten(own, key)) return { by: 'line', value: own[key] };
  const rooted = VIEW_BLOCKS[view]!.overrideKeys.includes(key) && isWritten(config, key);
  const defaults = V7_LAYOUT_DEFAULTS[view];
  if (hasOwn(defaults, key) && !(newOrder && rooted)) {
    return { by: rooted ? 'default' : 'nothing', value: defaults[key] };
  }
  return rooted ? { by: 'line', value: config[key] } : { by: 'nothing', value: undefined };
}

/** The line only v8 reads that reaches an option of a mode, if any. */
function newLine(added: Raw, place: Place, key: string) {
  const line = nearest(added, place, key);
  return line?.from === 'card' ? undefined : line;
}

/** The options of a view that are compared one by one. */
function comparedOptions(view: Types.EffectiveView): string[] {
  const { overrideKeys, onlyKeys } = VIEW_BLOCKS[view]!;
  return [...overrideKeys, ...onlyKeys].filter(
    (key) =>
      !isPinned(view, key) &&
      !(view === 'month' && ['start', 'weeks', ...NARROW_CARD_KEYS].includes(key)),
  );
}

/** The mode an option of a view is read in, and the block a value for the view is written in. */
function placeFor(config: Raw, view: Types.EffectiveView, key: string): Place {
  const fits = view === 'grid' && [...DAYS_FIT_KEYS, DAYS].includes(key);
  return fits ? OLD_BLOCKS.grid.place : placeOf(config, view);
}

function writeFor(at: Block, view: Types.EffectiveView, key: string, value: unknown): void {
  const { layout, mode } = OLD_BLOCKS[view].place;
  const exact =
    layout === 'agenda' || (view === 'grid' && (DAYS_FIT_KEYS as readonly string[]).includes(key));
  within(at, layout, ...(exact ? [mode] : []))[key] = value ?? null;
}

/**
 * Writes what the old card, or a new line, resolves to wherever v8 would read something else.
 *
 * @param at - Where to write: the card, or its `overlay`
 * @param now - The configuration v8 reads for the surface, as it stands
 * @param wanted - What an option is to resolve to, given the line v8 finds for it
 */
function settle(
  at: Block,
  now: Raw,
  wanted: (
    view: Types.EffectiveView,
    key: string,
    place: Place,
    line: Written | undefined,
  ) => OldLine,
): void {
  for (const view of VIEWS) {
    for (const key of comparedOptions(view)) {
      const place = placeFor(now, view, key);
      const line = nearest(now, place, key);
      const want = wanted(view, key, place, line);
      if (line === undefined && want.by === 'nothing') continue;
      const drawn = (value: unknown) => coercePixelLength(key, value) ?? null;
      if (line !== undefined && same(drawn(line.value), drawn(want.value))) continue;
      writeFor(at, view, key, want.value);
    }
  }
}

//-----------------------------------------------------------------------------
// WEATHER
//-----------------------------------------------------------------------------

/** The forecast a view draws, entity included, or undefined for none. */
function drawnWeather(config: Raw, view: Types.EffectiveView): Block | undefined {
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
function drawnNow(config: Raw, view: Types.EffectiveView): Block | undefined {
  const line = nearest(config, placeOf(config, view), 'weather');
  return drawnWeather(
    { weather_entity: config.weather_entity, [OLD_BLOCKS[view].key]: { weather: line?.value } },
    view,
  );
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
  delete within(card, 'month').weather;
}

/** Writes each layout's forecast, full size, where v8 would draw another than v7. */
function settleWeather(
  overlay: Block,
  read: () => Raw,
  wanted: (view: Types.EffectiveView, place: Place) => Block | undefined | 'as is',
): void {
  const want = VIEWS.map((view) => [view, wanted(view, placeOf(read(), view))] as const);
  const drawn = want.map(([, each]) => each).find((each): each is Block => isConfigBlock(each));
  if (drawn && drawn.entity !== read().weather_entity) overlay.weather_entity = drawn.entity;
  const now = read();
  for (const [view, each] of want) {
    if (each === 'as is' || same(each, drawnNow(now, view))) continue;
    const { layout, mode } = OLD_BLOCKS[view].place;
    const at = layout === 'agenda' ? block(overlay[layout])[mode] : overlay[layout];
    // Whole, since full size's forecast is laid over the card's part by part.
    const weather = each
      ? without(each, ['entity'])
      : { ...block(block(at).weather), position: 'none' };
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
    if (isConfigBlock(value) && isConfigBlock(at[key]) && key !== 'weather') lay(at[key], value);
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

/** Writes the count of weeks a month shows, or would under Weeks where only that is written. */
function writeWeeks(at: Block, month: unknown, weeks: number | undefined): void {
  const written = Number.parseFloat(String(block(month).weeks));
  if (weeks === undefined && !Number.isFinite(written)) return;
  const count =
    weeks ?? monthWeekRows({ month: { start: 'week', weeks: written } } as unknown as Types.Config);
  within(at, 'month', 'weeks').count = count;
}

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
  const modes = agendaModes(was);
  if (modes) within(card, 'agenda').modes = modes;
  if (was.under === 'column' || (modes && !modes.includes('list'))) {
    within(card, 'agenda').mode = 'day_cards';
  }
  if (was.weeks !== undefined) within(card, 'month').mode = 'weeks';
  writeWeeks(card, old.month, was.weeks);
}

/** The new lines on the card's modes, where they meet what the old ones made of them. */
function layCard(card: Block, added: Raw): void {
  lay(card, without(added, ['overlay']));
  const agenda = block(card.agenda);
  const own = block(added.agenda);
  if (!Array.isArray(agenda.modes) || agenda.modes.includes(agenda.mode)) return;
  if (agenda.mode === undefined) return;
  // The side that is old yields: its list takes in a new mode, its mode goes before a new list.
  if (own.modes === undefined) {
    agenda.modes = Object.keys(LAYOUTS.agenda.modes).filter(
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
  if (was.under !== 'grid' || day) overlay.view = NEW_VIEW[was.under];
  if (day) within(overlay, 'time_grid').mode = 'day';

  const cards = block(card.agenda);
  const modes = agendaModes(was);
  const fromOld = cards.modes !== undefined && block(added.agenda).modes === undefined;
  if (was.listed ? !same(modes, cards.modes) : fromOld) {
    within(overlay, 'agenda').modes = modes ?? Object.keys(LAYOUTS.agenda.modes);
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
  const starts = (each: OldSurface) => each.weeks !== undefined;
  if (starts(was) !== starts(on) || (newMode && ownStart)) {
    within(overlay, 'month').mode = starts(was) ? 'weeks' : 'full_month';
    writeWeeks(overlay, month, was.weeks);
  } else writeWeeks(overlay, month, was.weeks === on.weeks ? undefined : was.weeks);
}

//-----------------------------------------------------------------------------
// THE UPGRADE
//-----------------------------------------------------------------------------

/** Takes out the layouts' blocks that hold nothing, and their modes'. */
function prune(at: Block): void {
  const empty = (value: unknown) => isConfigBlock(value) && Object.keys(value).length === 0;
  for (const layout of LAYOUT_NAMES) {
    const own = block(at[layout]);
    for (const mode of modesOf(layout)) if (empty(own[mode])) delete own[mode];
    if (empty(at[layout])) delete at[layout];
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

/**
 * A configuration in v8's shape.
 *
 * @param raw - The configuration as written, in any shape
 * @returns It: the input itself where it is v8's already, or needs a newer version
 */
export function migrate(raw: Raw): Raw {
  const shape = shapeOf(raw);
  if (shape === 'future') return raw;
  if (shape === 'v8') {
    return raw.config_version === V8_CONFIG_VERSION
      ? raw
      : { ...raw, config_version: V8_CONFIG_VERSION };
  }

  // A card that says 8 was written under v8's order, whatever old line it holds as well.
  const newOrder = raw.config_version === V8_CONFIG_VERSION;
  const { added, rest } = splitLines(raw);
  const profiles = Profiles.migrate(
    newOrder ? { ...rest, config_version: Profiles.PROFILES_CONFIG_VERSION } : rest,
  ).config;
  const kind = kindOf(profiles);
  let old = withoutAnswered(clone(profiles), added);
  const on = oldCard(old, kind);
  const oldFull = overlayConfig(old);
  const full = oldFullSize(old, oldFull, kind, on);
  const settled = newOrder ? { config: old, day: false } : settleOneDay(old, full.under);
  old = settled.config;
  /** Full size with the days it is to show, which is all that differs from what v7 composes. */
  const settledFull = overlayConfig(old);

  // The card: its old lines in their new places, the new ones on top, then what v8 reads otherwise.
  // A countdown has no line that means no limit, so what full size can only clear stays apart.
  const clears = ['list', 'column'].some((key) => block(old.overlay)[key] !== undefined);
  const card: Block = { ...keepRoot(old), ...moveBlocks(old, clears ? [CLEARED_BY_NULL] : []) };
  delete card.overlay;
  dropRemovedFromCalendars(card);
  moveWeather(old, card);
  writeCardStarts(card, old, on, kind);
  yieldTo(added, card);
  layCard(card, added);
  settle(card, card, (view, key, place) => {
    const line = newLine(added, place, key);
    return line ? { by: 'line', value: line.value } : oldLine(old, view, key, newOrder);
  });

  // Full size, judged as it is composed.
  const written = block(old.overlay);
  const moved = moveBlocks(written);
  for (const each of Object.values(moved)) {
    for (const part of [each as Block, ...Object.values(each as Block).filter(isConfigBlock)]) {
      for (const key of SIZE_OPTIONS) delete part[key];
    }
  }
  const overlay: Block = { ...without(keepRoot(written), NOT_IN_OVERLAY), ...moved };
  const addedFull = block(added.overlay);
  writeFullStarts(overlay, { old, card, added, kind }, on, full, settled.day);
  yieldTo(addedFull, overlay);
  lay(overlay, addedFull);
  const composed = () => composeFullSize({ ...card, overlay });
  const newFull = composeFullSize(added);
  /** The new line that decides an option full size, unless an old one of `overlay`'s own does. */
  const newInFull = (view: Types.EffectiveView, place: Place, key: string) => {
    const own = OLD_BLOCKS[view];
    const oldOwn =
      own.place.layout === 'agenda' &&
      isWritten(written[own.key], key) &&
      !newLine(addedFull, place, key);
    return oldOwn ? undefined : newLine(newFull, place, key);
  };
  const builtIn = (view: Types.EffectiveView, key: string) =>
    lineDefaults(old, oldFull)[key] ??
    (DEFAULT_CONFIG as unknown as Block)[key] ??
    VIEW_BLOCKS[view]!.onlyDefaults[key];
  settle(overlay, composed(), (view, key, place, found) => {
    const line = newInFull(view, place, key);
    if (line) return { by: 'line', value: line.value };
    const was = oldLine(key === DAYS ? settledFull : oldFull, view, key, newOrder);
    // Nothing was written, and v8 finds a line: the built-in value has to be said.
    return found && was.by === 'nothing' && was.value === undefined
      ? { by: 'nothing', value: builtIn(view, key) }
      : was;
  });
  settleWeather(overlay, composed, (view, place) =>
    newInFull(view, place, 'weather') ? 'as is' : drawnWeather(oldFull, view),
  );

  prune(card);
  prune(overlay);
  if (Object.keys(overlay).length > 0) card.overlay = overlay;
  card.config_version = V8_CONFIG_VERSION;
  return inOrder(card, profiles);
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
