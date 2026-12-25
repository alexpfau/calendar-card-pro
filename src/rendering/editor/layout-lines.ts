/**
 * v8's layouts as the editor holds them while its pages are one per view: List, Columns, Grid and
 * Month.
 *
 * The YAML holds a block per layout with a block per mode (`config/v8/types.ts`). The editor's
 * working form (`profiles.ts`) lays that out as it lays the profiles out: each page's own lines in
 * the block its view has always read, `list`, `column`, `time_grid` and `month`, on the card and in
 * `overlay`, and what the card opens in and offers as the starting layout, the switcher's list and
 * Offered On. Beside them stands {@link HELD}, the layouts exactly as the YAML writes them.
 *
 * {@link toViews} reads the one from the other, and {@link toLayouts} writes a change back: it takes
 * the YAML as held, looks for the lines that differ from what `toViews` would read there, and moves
 * those alone, each to where it stood, or a new one to its page's place. So a line no page shows
 * (`agenda.summary`, `year`, a value of Day's own) stays as it is, and a configuration nobody
 * changed comes back as it was.
 *
 * A page's own line is not all that decides an option: a line for all of Agenda reaches List and
 * Day Cards, and one for the whole card reaches every layout, over a layout's own default. What a
 * layout draws is read through {@link drawn}, which asks the card's own rule (`config/v8/runtime.ts`).
 *
 * **Month's pages edit the line all of its modes share.** One written for a mode (`month.weeks:`,
 * `month.day_list:`) decides in that mode alone, so a page never shows its value as the setting's nor
 * writes over it: it is one of the {@link otherLines}, said beside the setting with a Remove of its
 * own. {@link paged} is Month as its pages read it, without those. What one mode alone reads, the
 * count of weeks and the narrow month's heights, has no shared line and is that mode's on the page.
 *
 * **One mode's own lines** are edited through {@link seenIn}, a working form in which a view's block
 * holds what is written for that mode, over its layout's lines, and {@link seenOut}, which puts them
 * back where the YAML has them. Everything that reads or writes a page works on it unchanged.
 *
 * DOM-free. Nothing here changes what it is given.
 */

import { normalizeRootValue } from './normalize';
import * as Config from '../../config/config';
import { LINE_DEFAULT_KEYS, TINTED_LINE_GAP, rootDefaults } from '../../config/day-line';
import type { TodoKind } from '../../config/todo-config';
import { todoListIds } from '../../config/todo-config';
import type * as Types from '../../config/types';
import {
  DAYS_FIT_KEYS,
  LAYOUT_NAMES,
  LIST_READS_FOR_AGENDA,
  NARROW_CARD_KEYS,
  OLD_BLOCKS,
  type Place,
  VIEW_NAMES,
  appliesToMode,
  isDisplayOption,
  modesOf,
  viewOf,
} from '../../config/v8/layouts';
import { openingMode } from '../../config/v8/modes';
import { composeFullSize } from '../../config/v8/overlay';
import { type Raw, isWritten, layoutModes, narrowStart, nearest } from '../../config/v8/resolve';
import { namedLayouts, openingView, placeOf, viewBlock } from '../../config/v8/runtime';
import { V8_CONFIG_VERSION } from '../../config/v8/shape';
import type { Layout, Mode, View } from '../../config/v8/types';
import {
  type COLUMN_DEFAULTS,
  type MONTH_DEFAULTS,
  type TIME_GRID_DEFAULTS,
  VIEW_BLOCKS,
  VIEW_SCOPE,
  layoutWeather,
  resolveColumnOption,
  resolveEffectiveConfig,
  resolveMinDaysToShow,
  resolveMonthOption,
  resolveTimeGridOption,
} from '../../config/view';
import { DRAWN_VIEWS, VIEWS } from '../../config/views';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import { canonicalJson } from '../../utils/view-choice';

/** The working form's member that keeps the layouts as the YAML writes them. Never written. */
export const HELD = '_layouts';

/** Where {@link HELD} keeps which options the card writes for every layout. */
const WRITTEN = 'written';

/** What a narrow card opens in, which {@link HELD} keeps as the YAML writes it. */
const NARROW_START = 'narrow';

/**
 * Where {@link HELD} keeps the count of days a surface was read with, which tells whether Grid drew
 * its Day: the count for the whole card is no line of a layout, and a page may have changed it since.
 */
const COUNTED = 'counted';

/** Where {@link HELD} keeps which of those options the card writes empty, which says nothing. */
const EMPTY = 'empty';

/** What the day line brings for the whole card (`day-line.ts` › `rootDefaults`). */
const BROUGHT: Readonly<Record<string, unknown>> = {
  date_vertical_alignment: 'top',
  event_gap: TINTED_LINE_GAP,
};

/** Where {@link HELD} names the mode a working form is seen in ({@link seenIn}). */
const SEEN = 'seen';

/** Where {@link HELD} keeps what stood for the whole card under List's own lines there ({@link seenIn}). */
const UNDER = 'under';

/**
 * Whether the YAML writes anything for a layout, a line no page shows included.
 *
 * @param raw - The working form
 * @returns `true` where it does
 */
export function holdsLayoutLines(raw: Raw): boolean {
  const aside = [WRITTEN, EMPTY, NARROW_START];
  return Object.keys(block(raw[HELD])).some((key) => !aside.includes(key));
}

/**
 * Whether a surface's switcher list only says which of Agenda's modes are offered: the YAML writes
 * no list of views, so To-do is offered as soon as the card holds a list.
 *
 * @param surface - The card or `overlay` as the working form holds it
 * @returns `true` where it does
 */
export const offersByModes = (surface: Raw): boolean =>
  !Array.isArray(block(surface[HELD]).views) &&
  Array.isArray(block(surface.toolbar).view_switcher_layouts);

type Block = Record<string, unknown>;
type Path = ReadonlyArray<string>;

const block = (value: unknown): Block => (isConfigBlock(value) ? value : {});
const same = (a: unknown, b: unknown) => a === b || canonicalJson(a) === canonicalJson(b);
const isEmpty = (value: unknown) => isConfigBlock(value) && Object.keys(value).length === 0;
const isView = (value: unknown): value is Types.BlockView =>
  VIEWS.includes(value as Types.BlockView);

/**
 * The options List alone reads, which an older card wrote for every layout. No page but List's could
 * show such a line, so it is List's own, and is changed and taken out where it stands.
 */
const LIST_ONLY: ReadonlyArray<string> = Object.keys(VIEW_SCOPE).filter(
  (key) => VIEW_SCOPE[key].size === 1 && VIEW_SCOPE[key].has('list'),
);

/** What of a surface the layouts' lines are: what `HELD` keeps. */
const LAYOUT_KEYS: ReadonlyArray<string> = ['view', 'views', ...LAYOUT_NAMES, ...LIST_ONLY];
const VIEW_BLOCK_KEYS: ReadonlyArray<string> = VIEWS.map((view) => OLD_BLOCKS[view].key);

const only = (from: Raw, keys: ReadonlyArray<string>): Block =>
  Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key)));
const without = (from: Raw, keys: ReadonlyArray<string>): Block =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)));

/** The count of days held lines were read with, under its own name. */
const countOf = (held: unknown): Block =>
  hasOwn(block(held), COUNTED) ? { days_to_show: block(held)[COUNTED] } : {};

/** Held lines as the card they were read from, for the modes it drew. */
const asRead = (held: unknown): Block => ({ ...only(block(held), LAYOUT_KEYS), ...countOf(held) });

//-----------------------------------------------------------------------------
// PATHS
//-----------------------------------------------------------------------------

function at(from: unknown, path: Path): unknown {
  return path.reduce<unknown>((value, key) => block(value)[key], from);
}

function holds(from: unknown, path: Path): boolean {
  const parent = at(from, path.slice(0, -1));
  return isConfigBlock(parent) && hasOwn(parent, path[path.length - 1]);
}

/** A copy with a line written at a path, or taken out where there is no value, and blocks it empties. */
function withLine(from: Raw, path: Path, value: unknown): Block {
  const [key, ...rest] = path;
  const out: Block = { ...from };
  const inner =
    rest.length === 0
      ? value
      : value === undefined && !isConfigBlock(out[key])
        ? out[key]
        : withLine(block(out[key]), rest, value);
  if (inner === undefined || (value === undefined && isEmpty(inner))) delete out[key];
  else out[key] = inner;
  return out;
}

//-----------------------------------------------------------------------------
// A PAGE'S OWN LINES
//-----------------------------------------------------------------------------

/** What a mode's or a layout's block holds that no page of today's four shows. */
const UNSHOWN: ReadonlySet<string> = new Set([
  'mode',
  'modes',
  'lanes_switch',
  'narrow_scroll',
  ...LAYOUT_NAMES.flatMap((layout) => modesOf(layout) as ReadonlyArray<string>),
]);

const FIT: ReadonlyArray<string> = DAYS_FIT_KEYS;
const NARROW: ReadonlyArray<string> = NARROW_CARD_KEYS;
const LIST_READS: ReadonlyArray<string> = LIST_READS_FOR_AGENDA;

/**
 * Where a view's page writes an option that has no line of its own yet: in its mode's block, where
 * a layout is shown as two pages or one mode alone reads the option, else for the layout.
 *
 * @param view - The page's view
 * @param key - The option
 * @returns Its path
 */
function homeOf(view: Types.EffectiveView, key: string): Path {
  if (view === 'month') {
    return NARROW.includes(key) ? ['month', 'day_list', key] : ['month', key];
  }
  if (view === 'grid') return FIT.includes(key) ? ['time_grid', 'days', key] : ['time_grid', key];
  if (view === 'column') return ['agenda', 'day_cards', key];
  return LIST_READS.includes(key) ? ['agenda', key] : ['agenda', 'list', key];
}

/** The blocks a view's own lines stand in, nearest first, and which of their keys are its. */
function ownBlocks(
  place: Place,
  view: Types.EffectiveView,
): Array<[Path, (key: string) => boolean]> {
  const { layout, mode } = place;
  if (view === 'column') return [[['agenda', 'day_cards'], () => true]];
  if (view === 'list') {
    return [
      [['agenda', 'list'], () => true],
      [['agenda'], (key) => LIST_READS.includes(key)],
      [[], (key) => LIST_ONLY.includes(key)],
    ];
  }
  if (view === 'month') {
    return [
      [['month', 'day_list'], (key) => NARROW.includes(key)],
      [['month'], () => true],
    ];
  }
  const { onlyKeys } = VIEW_BLOCKS[view]!;
  const known = (key: string) =>
    key === 'weather' || isDisplayOption(place, key) || onlyKeys.includes(key);
  // Day is one day whatever it says, so the count its page shows is the other mode's.
  const ofDays = (key: string) => mode === 'day' && key === 'days_to_show';
  return [
    [[layout, mode], (key) => known(key) && !ofDays(key)],
    [['time_grid', 'days'], (key) => FIT.includes(key) || ofDays(key)],
    [[layout], () => true],
  ];
}

/**
 * A view's own lines on a surface, each with where it stands: the nearest one of the blocks its
 * page writes in, so what the page shows as its own is what decides there.
 *
 * @param surface - The card or `overlay`, in v8's shape
 * @param drawn - What tells the mode the view draws: the surface itself, or full size composed
 * @param view - The view
 * @returns The lines' places by option
 */
function ownLines(surface: Raw, drawn: Raw, view: Types.EffectiveView): Map<string, Path> {
  const lines = new Map<string, Path>();
  for (const [path, takes] of ownBlocks(placeOf(drawn, view), view)) {
    for (const key of Object.keys(block(at(surface, path)))) {
      if (!UNSHOWN.has(key) && !lines.has(key) && takes(key)) lines.set(key, [...path, key]);
    }
  }
  if (view === 'month') {
    lines.delete('start');
    lines.delete('weeks');
    if (holds(surface, ['month', 'weeks', 'count']))
      lines.set('weeks', ['month', 'weeks', 'count']);
  }
  return lines;
}

/** The modes of Month in the word its page keeps for each, which names it (`month.start.option`). */
export const START_OF = { full_month: 'month', weeks: 'week', day_list: 'day_list' } as const;

/**
 * Month's start as its page shows it: the mode it opens in, where the surface writes one. A `modes`
 * that leaves Month one to open in says what viewers can pick, not where it starts.
 *
 * @param own - The surface
 * @param drawn - What it draws: itself, or full size composed
 * @returns The start, or undefined where the surface leaves it as it is
 */
function startOf(own: Raw, drawn: Raw): string | undefined {
  const mode = at(own, ['month', 'mode']);
  if (mode === undefined) return undefined;
  const { opens } = layoutModes(drawn, 'month');
  if (opens === 'full_month' && !(modesOf('month') as unknown[]).includes(mode)) return undefined;
  return START_OF[opens as keyof typeof START_OF];
}

/**
 * The mode a surface writes for Month, in its page's word, where that isn't the one it opens in: one
 * its `modes` leaves out.
 *
 * @param surface - The card or `overlay` as the working form holds it
 * @returns What is written, or undefined where Month opens in it, or nothing is
 */
export function unopenedStart(surface: Raw): unknown {
  const mode = at(surface[HELD], ['month', 'mode']);
  const written = START_OF[mode as keyof typeof START_OF] ?? mode;
  const { start } = block(surface.month);
  return mode === undefined || start === undefined || written === start ? undefined : written;
}

/**
 * The mode a narrow card opens Month in, in its page's word, where `narrow` names one: always
 * offered there.
 *
 * @param raw - The working form
 * @returns The mode, or undefined where a narrow card opens in no mode of Month's own
 */
export function narrowMonthStart(raw: Raw): string | undefined {
  const narrow = block(raw.narrow);
  const mode = modesOf('month').find((each) => each === narrow.mode);
  return narrow.view === 'month' && mode !== undefined
    ? START_OF[mode as keyof typeof START_OF]
    : undefined;
}

/**
 * The modes of Month viewers can pick, as its page shows them: those a surface's `modes` leaves,
 * the one it opens in among them.
 *
 * @param own - The surface
 * @param drawn - What it draws: itself, or full size composed
 * @returns The modes in the page's words and the menu's order, or undefined where it names none
 */
function pickableOf(own: Raw, drawn: Raw): string[] | undefined {
  if (listOf(at(own, ['month', 'modes'])) === undefined) return undefined;
  return layoutModes(drawn, 'month').offered.map((mode) => START_OF[mode as keyof typeof START_OF]);
}

//-----------------------------------------------------------------------------
// WHAT OPENS & WHAT IS OFFERED
//-----------------------------------------------------------------------------

const NEW_VIEW: Readonly<Record<string, View>> = {
  list: 'agenda',
  column: 'agenda',
  grid: 'time_grid',
  month: 'month',
  todos: 'todos',
};

/** The mode that List or Columns is. */
const MODE_OF = { list: 'list', column: 'day_cards' } as const;

/** One surface with what tells it apart: full size takes a layout's `mode` and `modes` from the card. */
interface Surface {
  readonly own: Raw;
  readonly drawn: Raw;
  readonly full: boolean;
}

/** The layout a surface opens in, by its page, as the card reads it: undefined while unwritten. */
function viewOfSurface({ own, drawn, full }: Surface): unknown {
  if (own.view === 'todos') return own.view;
  const view = openingView(drawn);
  // No page shows Year, so a card that opens in it is edited as one that opens in List.
  const opens = view === 'year' ? 'list' : view;
  return own.view === undefined && (full || opens === 'list') ? undefined : opens;
}

/**
 * Whether the card, or full size, opens in Year. Its pages edit such a surface as one that opens in
 * List ({@link viewOfSurface}), until somebody picks another layout there, but its switcher offers
 * Year, so the checkboxes read the start here.
 *
 * @param config - The working form, as stored or merged with the defaults
 * @param full - Whether full size is asked about
 * @returns `true` where it does
 */
export function startsInYear(config: Raw, full = false): boolean {
  const surface = full ? block(config.overlay) : config;
  const own = only(block(surface[HELD]), LAYOUT_KEYS);
  const drawn = full ? composed(only(block(config[HELD]), LAYOUT_KEYS), own) : own;
  return (surface.view ?? 'list') === 'list' && openingView(drawn) === 'year';
}

const listOf = (value: unknown): ReadonlyArray<unknown> | undefined =>
  Array.isArray(value) ? (value as unknown[]) : undefined;

/** The members of `views` a page has a checkbox for. */
const isShown = (member: unknown): member is View => VIEW_NAMES.includes(member as View);

/**
 * The switcher's list as its checkboxes read it, in the author's order and the card's own names for
 * it (`runtime.ts` › `namedLayouts`).
 *
 * @param surface - The surface
 * @param mixed - Whether the card holds calendars and lists
 * @returns The list, or undefined where nothing is written
 */
function switcherOf({ own, drawn }: Surface, mixed: boolean): string[] | undefined {
  const views = listOf(own.views);
  if (views === undefined && listOf(at(own, ['agenda', 'modes'])) === undefined) return undefined;
  const every: ReadonlyArray<View> = mixed ? VIEW_NAMES : LAYOUT_NAMES;
  return namedLayouts(drawn, (views ?? every).filter(isShown));
}

/**
 * The layouts full size offers where `overlay` names none and the card's own modes of Agenda narrow
 * them, which full size takes from the card.
 *
 * @param held - The card's layouts as the working form keeps them ({@link HELD})
 * @param overlay - The card's `overlay`, as the working form holds it
 * @returns The list, or undefined where every layout is offered or `overlay` says which
 */
export function inheritedLayouts(held: unknown, overlay: unknown): string[] | undefined {
  const card = only(block(held), LAYOUT_KEYS);
  if (listOf(at(card, ['agenda', 'modes'])) === undefined) return undefined;
  if (at(overlay, ['toolbar', 'view_switcher_layouts']) !== undefined) return undefined;
  const drawn = composed(card, only(block(block(overlay)[HELD]), LAYOUT_KEYS));
  return switcherOf({ own: drawn, drawn, full: true }, false);
}

/**
 * Whether the switcher's list, as written, names something that is no entry of it. Only its author
 * knows what that was meant to be, so the list stays though every checkbox is checked.
 *
 * @param config - The working form, as stored or merged with the defaults
 * @param full - Whether full size's list is asked about
 * @returns `true` where it does
 */
export function namesUnknownLayout(config: Raw, full = false): boolean {
  const held = block((full ? block(config.overlay) : config)[HELD]);
  return listOf(held.views)?.some((member) => !isShown(member)) ?? false;
}

/** Whether To-dos is offered on a surface: a card that starts on it always offers it. */
const offersTodos = (own: Raw) =>
  own.view === 'todos' || (listOf(own.views)?.includes('todos') ?? true);

/** What a surface's checkboxes and Offered On say. */
interface Offers {
  readonly list?: ReadonlyArray<string>;
  /** Offered On's Full Size Only: the card leaves To-dos out and full size offers it. */
  readonly fullOnly: boolean;
}

function offersOf(surface: Surface, overlay: Raw, mixed: boolean): Offers {
  const list = switcherOf(surface, mixed);
  const fullOnly =
    !surface.full && mixed && !offersTodos(surface.own) && offersTodos({ ...overlay, view: '' });
  // Offered On says that To-dos is left out, and every layout there is no list to say.
  const every = fullOnly && DRAWN_VIEWS.every((view) => list?.includes(view));
  return { list: every ? undefined : list, fullOnly };
}

/**
 * The members of `narrow` its page cannot show: a layout or a mode v8 has no such name for, the
 * mode of a layout whose modes the page has no choice for, and a width that is no number above 0,
 * which the card reads as none. They stay as written, and {@link otherLines} lists them.
 */
function narrowAside(narrow: Raw): ReadonlyArray<string> {
  const layout = LAYOUT_NAMES.find((each) => each === narrow.view);
  const aside = {
    view: !VIEW_NAMES.includes(narrow.view as View),
    mode:
      layout !== undefined &&
      (layout === 'year' || !(modesOf(layout) as unknown[]).includes(narrow.mode)),
    below: !(typeof narrow.below === 'number' && narrow.below > 0),
  };
  return Object.entries(aside).flatMap(([key, is]) => (is && hasOwn(narrow, key) ? [key] : []));
}

/**
 * What a narrow card opens in as its page shows it: the layout by the page it has, so Agenda's mode
 * is List or Columns itself, the Summary with List, whose page it is on, and any other layout's mode
 * as the YAML names it, without what no choice there stands for ({@link narrowAside}).
 *
 * @param config - A configuration in v8's shape
 * @returns The block, or undefined where the card writes none
 */
function narrowOf(config: Raw): unknown {
  const { narrow } = config;
  if (!isConfigBlock(narrow)) return narrow;
  const shown = without(narrow, narrowAside(narrow));
  if (narrow.view !== 'agenda') {
    const page = VIEWS.find((view) => NEW_VIEW[view] === shown.view);
    return page === undefined ? shown : { ...shown, view: page };
  }
  const { opens } = layoutModes(narrowStart(config).config, 'agenda');
  const page = VIEWS.find((view) => MODE_OF[view as keyof typeof MODE_OF] === opens) ?? 'list';
  return { ...without(shown, ['mode']), view: page };
}

/**
 * The start for a narrow card back in the YAML's words. What the page left alone keeps its spelling,
 * another layout drops the mode, which was the one before it, and a mode the layout has not, as a
 * form drawn for the layout before might still send, changes nothing. The card offers a start on
 * the cards that take it, so no list of layouts or modes changes with it.
 *
 * @param working - The card as the pages hold it
 * @returns The block, or undefined for none
 */
function narrowLines(working: Raw): unknown {
  const held = block(working[HELD])[NARROW_START];
  const before = block(
    narrowOf({ ...only(block(working[HELD]), LAYOUT_KEYS), narrow: held ?? undefined }),
  );
  const { narrow } = working;
  const now = block(narrow);
  if (same(now, before)) return held === undefined ? narrow : held;
  // A block without a layout does nothing, so none is left.
  if (now.view === undefined && before.view !== undefined) return undefined;
  const moved = (key: string) => !same(now[key] ?? null, before[key] ?? null);
  let next: Block = { ...block(held) };
  if (moved('view')) {
    const named = MODE_OF[now.view as keyof typeof MODE_OF];
    const view = NEW_VIEW[now.view as string] ?? now.view;
    next = { view, ...(named && { mode: named }), ...without(next, ['view', 'mode']) };
  }
  if (moved('mode')) {
    const layout = LAYOUT_NAMES.find((each) => each === next.view);
    if (now.mode === undefined) delete next.mode;
    else if (layout && (modesOf(layout) as unknown[]).includes(now.mode)) next.mode = now.mode;
  }
  if (moved('below')) {
    if (now.below === undefined) delete next.below;
    else next.below = now.below;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Whether a narrow card that starts in a mode draws it: one day for the whole card leaves Grid no
 * Several Days.
 *
 * @param config - The working form, as stored or merged with the defaults
 * @param view - The layout, by its page
 * @param mode - The mode
 * @returns `true` where it does
 */
export function narrowDraws(config: Raw, view: Types.BlockView, mode: Mode): boolean {
  const { layout } = OLD_BLOCKS[view].place;
  const start = narrowStart({
    ...only(block(config[HELD]), LAYOUT_KEYS),
    days_to_show: config.days_to_show,
    narrow: { view: layout, mode },
  });
  return openingMode(start.config, layout) === mode;
}

//-----------------------------------------------------------------------------
// THE YAML TO THE PAGES
//-----------------------------------------------------------------------------

const kindOf = (config: Raw): TodoKind => {
  if (todoListIds(config.todo_lists).length === 0) return 'none';
  return Array.isArray(config.entities) && config.entities.length > 0 ? 'mixed' : 'todo-only';
};

/** Full size as the card composes it, without who it shows, which says nothing of a layout. */
const composed = (card: Raw, overlay: Raw): Raw =>
  composeFullSize({ ...without(card, ['profiles', 'entities', 'todo_lists']), overlay });

/** One surface's lines as its pages hold them. */
function surfaceToViews(from: Raw, surface: Surface, overlay: Raw, mixed: boolean): Block {
  const out: Block = {};
  const views: Block = {};
  for (const view of VIEWS) {
    const lines = [...ownLines(surface.own, surface.drawn, view)];
    const own: Block = Object.fromEntries(lines.map(([key, path]) => [key, at(surface.own, path)]));
    const start = view === 'month' ? startOf(surface.own, surface.drawn) : undefined;
    if (start !== undefined) own.start = start;
    const modes = view === 'month' ? pickableOf(surface.own, surface.drawn) : undefined;
    if (modes !== undefined) own.modes = modes;
    if (Object.keys(own).length > 0) views[OLD_BLOCKS[view].key] = own;
  }
  const opens = viewOfSurface(surface);
  const { list, fullOnly } = offersOf(surface, overlay, mixed);
  for (const [key, value] of Object.entries(from)) {
    if (key === 'view') out.view = opens;
    else if (key === 'agenda') Object.assign(out, only(views, ['list', 'column']));
    else if (LIST_ONLY.includes(key)) Object.assign(out, only(views, ['list']));
    else if (LAYOUT_KEYS.includes(key)) Object.assign(out, only(views, [key]));
    else out[key] = value;
  }
  if (opens !== undefined) out.view = opens;
  if (list !== undefined) out.toolbar = { ...block(out.toolbar), view_switcher_layouts: list };
  if (fullOnly) out.todos = { ...block(out.todos), view_in: 'full_size' };
  const held = only(from, LAYOUT_KEYS);
  const count = surface.drawn.days_to_show;
  if (hasOwn(held, 'time_grid') && count !== undefined) held[COUNTED] = count;
  if (Object.keys(held).length > 0) out[HELD] = held;
  return out;
}

/**
 * A configuration's layouts as the editor's pages hold them.
 *
 * @param config - A configuration in v8's shape, its calendars and lists laid out flat
 * @returns The working form; a new object
 */
export function toViews(config: Raw): Block {
  const mixed = kindOf(config) === 'mixed';
  const overlay = isConfigBlock(config.overlay) ? config.overlay : undefined;
  const card: Surface = { own: config, drawn: config, full: false };
  const out = surfaceToViews(config, card, overlay ?? {}, mixed);
  if (overlay) {
    const full: Surface = { own: overlay, drawn: composed(config, overlay), full: true };
    out.overlay = surfaceToViews(overlay, full, {}, mixed);
  }
  const written = Object.keys(config).filter(
    (key) => hasOwn(Config.DEFAULT_CONFIG, key) && !LIST_ONLY.includes(key),
  );
  const { narrow } = config;
  if (narrow !== undefined) out[NARROW_START] = narrowOf(config);
  const empty = LINE_DEFAULT_KEYS.filter((key) => config[key] === null);
  out[HELD] = {
    ...block(out[HELD]),
    ...(narrow !== undefined && { [NARROW_START]: narrow }),
    [WRITTEN]: written.sort(),
    ...(empty.length > 0 && { [EMPTY]: empty }),
  };
  return out;
}

//-----------------------------------------------------------------------------
// THE PAGES TO THE YAML
//-----------------------------------------------------------------------------

/** A layout's modes with one more among them, where its list leaves it out. */
function alsoOffering(own: Raw, drawnBy: (own: Raw) => Raw, layout: Layout, mode: Mode): Block {
  const modes = listOf(at(drawnBy(own), [layout, 'modes']));
  return modes === undefined || modes.includes(mode)
    ? { ...own }
    : withLine(own, [layout, 'modes'], [...modes, mode]);
}

/**
 * Month's `modes` with those its page checks, in the author's order. The mode it opens in is always
 * among them and stays the one it opens in; every mode is what nothing written offers.
 */
function picking(own: Raw, drawnBy: (own: Raw) => Raw, wanted: unknown): Block {
  const unwritten = withLine(own, ['month', 'modes'], undefined);
  if (listOf(wanted) === undefined) return unwritten;
  const all = modesOf('month');
  const { opens } = layoutModes(drawnBy(own), 'month');
  const isPicked = (mode: Mode) =>
    mode === opens || listOf(wanted)!.includes(START_OF[mode as keyof typeof START_OF]);
  const before = listOf(at(drawnBy(own), ['month', 'modes'])) ?? all;
  const isMode = (mode: unknown): mode is Mode => all.includes(mode as Mode);
  const modes = [
    ...before.filter((mode) => !isMode(mode) || isPicked(mode)),
    ...all.filter((mode) => isPicked(mode) && !before.includes(mode)),
  ];
  // Every mode is what nothing written offers, but for a member the editor doesn't know.
  const every =
    all.every(isPicked) &&
    before.every(isMode) &&
    at(drawnBy(unwritten), ['month', 'modes']) === undefined;
  const out = every ? unwritten : withLine(own, ['month', 'modes'], modes);
  // A list that left out the mode Month opens in by default said where it opens; it goes on there.
  return layoutModes(drawnBy(out), 'month').opens === opens
    ? out
    : withLine(out, ['month', 'mode'], opens);
}

/** Takes Agenda's mode and modes to where the mode opens and is offered. */
function openIn(own: Raw, drawnBy: (own: Raw) => Raw, mode: Mode): Block {
  const opens = (from: Raw) => layoutModes(drawnBy(from), 'agenda').opens === mode;
  if (opens(own)) return { ...own };
  const offered = alsoOffering(own, drawnBy, 'agenda', mode);
  const unwritten = withLine(offered, ['agenda', 'mode'], undefined);
  return opens(unwritten) ? unwritten : withLine(offered, ['agenda', 'mode'], mode);
}

/**
 * Agenda's modes with List and Columns offered as asked, in the author's order. A mode without a
 * checkbox, Summary, stays as it is.
 */
function offeredModes(own: Raw, drawnBy: (own: Raw) => Raw, list: boolean, column: boolean): Block {
  const drawn = drawnBy(own);
  const all: ReadonlyArray<unknown> = modesOf('agenda');
  const before = listOf(at(drawn, ['agenda', 'modes'])) ?? all;
  const wanted: Readonly<Record<string, boolean>> = { list, day_cards: column };
  const modes = before.filter((mode) => wanted[mode as string] ?? true);
  for (const mode of all) if (wanted[mode as string] && !modes.includes(mode)) modes.push(mode);
  if (same(modes, before)) return { ...own };
  // Every mode is what nothing written offers, except where full size takes the card's fewer.
  const unwritten = withLine(own, ['agenda', 'modes'], undefined);
  const every =
    all.every((mode) => modes.includes(mode)) &&
    at(drawnBy(unwritten), ['agenda', 'modes']) === undefined;
  const out = every ? unwritten : withLine(own, ['agenda', 'modes'], modes);
  const opens = at(drawn, ['agenda', 'mode']) ?? 'list';
  if (modes.includes(opens)) return out;
  // It opens in what a checkbox still offers, never in a mode nothing draws yet.
  return withLine(out, ['agenda', 'mode'], list ? 'list' : 'day_cards');
}

/**
 * A surface whose switcher offers what its checkboxes say. What no checkbox stands for stays
 * as it is.
 */
function offering(
  own: Raw,
  drawnBy: (own: Raw) => Raw,
  { list, fullOnly }: Offers,
  mixed: boolean,
): Block {
  const every = list === undefined;
  const names: ReadonlyArray<string> = every ? DRAWN_VIEWS : list;
  const todos = !fullOnly && (every ? mixed : names.includes('todos'));
  let out: Block = { ...own };
  if (names.includes('list') || names.includes('column')) {
    const { opens } = layoutModes(drawnBy(own), 'agenda');
    out = offeredModes(own, drawnBy, names.includes('list'), names.includes('column'));
    // It opens as it did where it still can, though a list of one mode said so before.
    if (layoutModes(drawnBy(out), 'agenda').offered.includes(opens)) {
      out = openIn(out, drawnBy, opens);
    }
  }
  const before = listOf(own.views);
  const unshown = before?.filter((member) => !isShown(member)) ?? [];
  const shown = [...new Set(names.map((name) => NEW_VIEW[name] ?? name))];
  const views: unknown[] = shown.includes('todos')
    ? [...shown, ...unshown]
    : [...shown, ...unshown, ...(todos ? ['todos'] : [])];
  if (!todos) views.splice(0, views.length, ...views.filter((view) => view !== 'todos'));
  // What names no layout stays too, and the line with it ({@link namesUnknownLayout}).
  const all =
    unshown.length === 0 &&
    (mixed ? VIEW_NAMES : LAYOUT_NAMES).every((view) => views.includes(view));
  // To-dos leads back to the first layout named, so there the order says something.
  const unwritten = (every && !fullOnly) || (all && own.view !== 'todos');
  if (unwritten) delete out.views;
  else out.views = views;
  return out;
}

/**
 * One surface's lines back in their places.
 *
 * @param working - The card or `overlay` as the pages hold it
 * @param drawnBy - What the surface's own lines draw, composed for full size
 * @param heldBy - The same over the card as it was held, before the change being saved
 * @param full - Whether it is `overlay`
 * @param mixed - Whether the card holds calendars and lists
 * @param overlay - `overlay` as it is written, for what Offered On says
 * @returns The surface's `view`, `views` and layouts' blocks
 */
function linesOf(
  working: Raw,
  drawnBy: (own: Raw) => Raw,
  heldBy: (own: Raw) => Raw,
  full: boolean,
  mixed: boolean,
  overlay: Raw,
): Block {
  const held = only(block(working[HELD]), LAYOUT_KEYS);
  let own: Block = held;
  const surface = (): Surface => ({ own, drawn: drawnBy(own), full });

  // Each view's lines, against the YAML as held, over the card as it was then: the same mode, so the
  // same places. Read over the card as it is now, a line no page showed would look taken out.
  const before: Surface = { own, drawn: heldBy(own), full };
  for (const view of VIEWS) {
    const places = ownLines(held, before.drawn, view);
    const lines = block(working[OLD_BLOCKS[view].key]);
    for (const key of new Set([...places.keys(), ...Object.keys(lines)])) {
      if (view === 'month' && (key === 'start' || key === 'modes')) continue;
      const path = places.get(key);
      const value = hasOwn(lines, key) ? lines[key] : undefined;
      if (path !== undefined && value !== undefined && same(value, at(held, path))) continue;
      if (path === undefined && value === undefined) continue;
      const home =
        view === 'month' && key === 'weeks' ? ['month', 'weeks', 'count'] : homeOf(view, key);
      own = withLine(own, path ?? home, value);
    }
  }
  const { start, modes: picked } = block(working.month);
  if (!same(picked ?? null, pickableOf(held, before.drawn) ?? null)) {
    own = picking(own, drawnBy, picked);
  }
  if (start !== startOf(held, before.drawn)) {
    const mode =
      modesOf('month').find((each) => START_OF[each as keyof typeof START_OF] === start) ??
      'full_month';
    own = withLine(own, ['month', 'mode'], start === undefined ? undefined : mode);
    // A mode the layout doesn't offer is offered with it, as the switcher's list keeps the start.
    if (start !== startOf(own, drawnBy(own))) own = alsoOffering(own, drawnBy, 'month', mode);
  }

  if (working.view !== viewOfSurface(surface())) {
    const view = working.view;
    if (view === undefined) {
      delete own.view;
      if (!full) own = openIn(own, drawnBy, 'list');
    } else {
      own.view = isView(view) ? NEW_VIEW[view] : view;
      if (view === 'list' || view === 'column') own = openIn(own, drawnBy, MODE_OF[view]);
    }
  }

  const list = listOf(block(working.toolbar).view_switcher_layouts) as string[] | undefined;
  const wasOnly = offersOf(before, overlay, mixed).fullOnly;
  const saysOnly = !full && block(working.todos).view_in === 'full_size';
  // Checking To-dos in the switcher takes Full Size Only back, as Offered On does.
  const fullOnly = saysOnly && !(wasOnly && list?.includes('todos'));
  const wanted: Offers = { list, fullOnly };
  const now = offersOf(surface(), overlay, mixed);
  if (!same(now.list ?? null, wanted.list ?? null) || now.fullOnly !== fullOnly) {
    // What the surface opens in is always offered, whether the list names it or not.
    const composedNow = drawnBy(own);
    const opens = composedNow.view === 'todos' ? undefined : openingView(composedNow);
    const offered =
      list !== undefined && opens !== undefined && !list.includes(opens) ? [...list, opens] : list;
    own = offering(own, drawnBy, { list: offered, fullOnly }, mixed);
  }
  return own;
}

/** Everything of a surface but what the pages hold in the views' words. */
function restOf(working: Raw): Block {
  const out = without(working, [HELD, 'view', ...VIEW_BLOCK_KEYS]);
  for (const [key, gone] of [
    ['toolbar', 'view_switcher_layouts'],
    ['todos', 'view_in'],
  ] as const) {
    const held = out[key];
    if (!isConfigBlock(held) || !hasOwn(held, gone)) continue;
    const rest = without(held, [gone]);
    if (Object.keys(rest).length > 0) out[key] = rest;
    else delete out[key];
  }
  return out;
}

/** A surface with its lines where the working form's stood, so a save keeps the order it finds. */
function inPlace(working: Raw, rest: Raw, own: Raw): Block {
  const out: Block = {};
  const all = { ...rest, ...own };
  const put = (key: string) => {
    if (hasOwn(all, key)) out[key] = all[key];
  };
  for (const key of Object.keys(working)) {
    if (key === 'view') ['view', 'views'].forEach(put);
    else if (key === 'list' || key === 'column') ['agenda', ...LIST_ONLY].forEach(put);
    else if (key === HELD) LAYOUT_KEYS.forEach(put);
    else put(key);
  }
  Object.keys(all).forEach(put);
  return out;
}

/**
 * The editor's working form with its layouts as v8's YAML writes them.
 *
 * @param working - The working form, or any configuration in the views' words
 * @returns A configuration in v8's shape, its calendars and lists still flat; a new object
 */
export function toLayouts(working: Raw): Block {
  const mixed = kindOf(working) === 'mixed';
  const rest: Block = without(restOf(working), ['overlay']);
  const overlay = isConfigBlock(working.overlay) ? working.overlay : undefined;
  const fullHeld = only(block(overlay?.[HELD]), LAYOUT_KEYS);
  const itself = (lines: Raw) => lines;
  const then = (lines: Raw) => ({ ...lines, ...countOf(working[HELD]) });
  const own = linesOf(working, itself, then, false, mixed, fullHeld);
  const narrow = narrowLines(working);
  if (narrow === undefined) delete rest[NARROW_START];
  else rest[NARROW_START] = narrow;
  const fullOnly = block(working.todos).view_in === 'full_size';
  if (overlay !== undefined || !hasOwn(working, 'overlay')) {
    const full = fullSizeOf({ ...rest, ...own }, own, overlay ?? {}, block(working[HELD]), mixed);
    if (fullOnly && !offersTodos({ ...full, view: '' })) {
      // Full Size Only says that full size offers To-dos.
      full.views = [...listOf(full.views)!, 'todos'];
    }
    // A block whose last line a page took out goes with it; one written empty stays.
    const emptied = isEmpty(full) && Object.keys(fullHeld).length > 0;
    if (!emptied && (overlay !== undefined || !isEmpty(full))) rest.overlay = full;
  } else if (hasOwn(working, 'overlay')) rest.overlay = working.overlay;
  const version = working.config_version;
  if (typeof version !== 'number' || version <= V8_CONFIG_VERSION) {
    rest.config_version = V8_CONFIG_VERSION;
  }
  return inPlace(working, rest, own);
}

/**
 * `overlay` in v8's shape, over a card that may have changed under it. What full size takes from
 * the card and the card's page has just changed, a mode Agenda opens in or a line for one mode of it,
 * is written out where full size showed something else.
 */
function fullSizeOf(card: Raw, own: Raw, working: Raw, cardHeld: Raw, mixed: boolean): Block {
  const drawnOver = (over: Raw) => (lines: Raw) => composed(over, { ...restOf(working), ...lines });
  const heldBy = (lines: Raw) =>
    composed(asRead(cardHeld), { ...restOf(working), ...countOf(working[HELD]), ...lines });
  let lines = linesOf(working, drawnOver(card), heldBy, true, mixed, {});
  // What the card's own modes narrow or widen now, full size goes on offering as it did.
  const modes = at(own, ['agenda', 'modes']);
  const offered = at(cardHeld, ['agenda', 'modes']);
  if (!same(modes ?? null, offered ?? null) && at(lines, ['agenda', 'modes']) === undefined) {
    lines = withLine(lines, ['agenda', 'modes'], offered ?? modesOf('agenda'));
  }
  // The mode of Month full size is written to open in stays offered there, too, where the card's list
  // offered it until now.
  const opened = at(lines, ['month', 'mode']);
  const mode = modesOf('month').find((each) => each === opened);
  const offers = (over: Raw) => layoutModes(over, 'month').offered.includes(mode!);
  if (mode !== undefined && offers(heldBy(lines)) && !offers(drawnOver(card)(lines))) {
    lines = alsoOffering(lines, drawnOver(card), 'month', mode);
  }
  // A line for one mode beats one for all of Agenda, wherever each stands.
  for (const mode of ['list', 'day_cards'] as const) {
    for (const key of Object.keys(block(at(own, ['agenda', mode])))) {
      const path = ['agenda', mode, key];
      if (holds(cardHeld, path) || !isWritten(at(lines, ['agenda']), key)) continue;
      if (!isWritten(at(lines, ['agenda', mode]), key)) {
        lines = withLine(lines, path, at(lines, ['agenda', key]));
      }
    }
  }
  return inPlace(working, restOf(working), lines);
}

/**
 * A working form as opening its YAML would give it, after a change: what the editor holds and what
 * it wrote are then one thing.
 *
 * @param working - The working form
 * @returns It, its layouts read again
 */
export const settled = (working: Raw): Block => {
  const read = toViews(toLayouts(working));
  if (!hasOwn(working, 'config_version')) delete read.config_version;
  return read;
};

/**
 * The working form without a line no page shows ({@link otherLines}), and without the blocks it
 * empties.
 *
 * @param working - The working form
 * @param path - The line's keys, {@link HELD} among them
 * @returns A new working form
 */
export const withoutOther = (working: Raw, path: Path): Block => withLine(working, path, undefined);

//-----------------------------------------------------------------------------
// WHAT A LAYOUT DRAWS
//-----------------------------------------------------------------------------

/**
 * The options a configuration writes for every layout. The editor's is merged with the card's
 * defaults, so what is written is what {@link HELD} noted, and any value a change made since, which
 * differs from its default. What the day line brings differs too, and is never written.
 */
function writtenFor(config: Raw): Block {
  const noted = listOf(block(config[HELD])[WRITTEN]) ?? [];
  const empty = listOf(block(config[HELD])[EMPTY]) ?? [];
  const defaults = Config.DEFAULT_CONFIG as unknown as Raw;
  return Object.fromEntries(
    Object.entries(config)
      .filter(
        ([key, value]) =>
          noted.includes(key) ||
          !hasOwn(defaults, key) ||
          (!(LINE_DEFAULT_KEYS as ReadonlyArray<string>).includes(key) &&
            !same(value ?? null, defaults[key] ?? null)),
      )
      // What the day line brings stands for the whole card over an empty line, which stays empty.
      .map(([key, value]) => [
        key,
        empty.includes(key) && same(value, BROUGHT[key]) ? null : value,
      ]),
  );
}

/**
 * What the day line brings where nothing is written for the whole card, as the card reads its
 * layouts: an Agenda that opens in its Summary draws no line.
 *
 * @param raw - The working form as stored
 * @param merged - The same merged with the defaults
 * @returns The values
 */
export const lineDefaultsOf = (
  raw: Raw,
  merged: Readonly<Types.Config>,
): ReturnType<typeof rootDefaults> => rootDefaults({ ...drawn(raw), ...lineBlocks(raw) }, merged);

//-----------------------------------------------------------------------------
// ONE MODE'S OWN LINES
//-----------------------------------------------------------------------------

/** The mode a working form is seen in, or undefined where its pages are its views'. */
const seenPlace = (config: Raw): Place | undefined =>
  block(config[HELD])[SEEN] as Place | undefined;

/**
 * The view whose pages edit a mode: the one that draws it, where the editor has a block for it. Year
 * draws its modes without one.
 *
 * @param place - The mode
 * @returns The view, or undefined for a mode no page edits by itself
 */
export const pageViewOf = (place: Place): Types.BlockView | undefined =>
  VIEWS.find((view) => view === viewOf(place));

/** The block a mode's lines stand in while it is seen: that of the view that draws it. */
const seenBlock = (place: Place): string => OLD_BLOCKS[pageViewOf(place)!].key;

/** What a page's block holds of the layout, which no mode has a line for: what it opens in, and offers. */
const OF_LAYOUT: ReadonlyArray<string> = ['mode', 'modes', 'start'];

/** Weeks' count has the name Month's page keeps for it, there and nowhere else. */
const COUNT = { yaml: 'count', page: 'weeks' } as const;
const renamed = (place: Place, key: string, from: 'yaml' | 'page', to: 'yaml' | 'page') =>
  place.mode === 'weeks' && key === COUNT[from] ? COUNT[to] : key;

/**
 * A mode's lines as its page's block names them. One the page would take for something else, the
 * layout's or another option under the count's name, stays out: it is no line of the page's.
 */
const pageLines = (place: Place, lines: unknown): Block =>
  Object.fromEntries(
    Object.entries(block(lines))
      .filter(([key]) => !UNSHOWN.has(key) && !OF_LAYOUT.includes(key))
      .map(([key, value]) => [renamed(place, key, 'yaml', 'page'), value]),
  );

/**
 * A working form as the pages of one mode edit it: the block of the view that draws the mode holds
 * the lines written for that mode, and those alone, so one it doesn't have is inherited, from its
 * layout or the card, whatever mode the card opens in.
 *
 * Read and change it as any working form, then hand it to {@link seenOut}. It is never saved.
 *
 * @param config - The working form, merged with the defaults or as stored
 * @param place - The mode, one a view draws
 * @returns A new working form
 */
export function seenIn<T extends object>(config: T, place: Place): T {
  const from = config as Raw;
  const lines = layoutsOf(from);
  const key = seenBlock(place);
  const own = pageLines(place, at(lines, [place.layout, place.mode]));
  // A line for the whole card that List alone reads is List's own on its page, and inherited here.
  const out: Block = { ...from, ...only(lines, LIST_ONLY) };
  delete out[key];
  if (!isEmpty(own)) out[key] = own;
  out[HELD] = {
    ...only(lines, LAYOUT_KEYS),
    ...only(block(from[HELD]), [EMPTY]),
    [WRITTEN]: block(from[HELD])[WRITTEN] ?? [],
    [SEEN]: place,
    [UNDER]: only(from, LIST_ONLY),
  };
  return out as T;
}

/**
 * The layouts of a form seen in one mode, with what changed of that mode's lines in their place. The
 * others stay as written, one no page shows or the card doesn't accept included.
 */
function linesSeen(config: Raw, place: Place): Block {
  const path = [place.layout, place.mode];
  const rest = without(restOf(writtenFor(config)), ['profiles', 'overlay']);
  let lines: Block = { ...rest, ...only(block(config[HELD]), LAYOUT_KEYS) };
  const before = pageLines(place, at(lines, path));
  const now = without(block(config[seenBlock(place)]), OF_LAYOUT);
  for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
    if (hasOwn(now, key) === hasOwn(before, key) && same(now[key], before[key])) continue;
    lines = withLine(lines, [...path, renamed(place, key, 'page', 'yaml')], now[key]);
  }
  return lines;
}

/**
 * The working form a change made in one mode leaves: the mode's lines where the YAML has them, and
 * every page's block read again from there.
 *
 * @param config - A form {@link seenIn} gave, changed or not
 * @returns A new working form, seen in no mode
 */
export function seenOut<T extends object>(config: T): T {
  const from = config as Raw;
  const place = seenPlace(from);
  if (place === undefined) return config;
  const read = toViews(linesSeen(from, place));
  const out: Block = {
    ...without(from, [...VIEW_BLOCK_KEYS, ...LIST_ONLY]),
    ...block(block(from[HELD])[UNDER]),
    ...only(read, VIEW_BLOCK_KEYS),
    [HELD]: {
      ...without(block(read[HELD]), [EMPTY]),
      ...only(block(from[HELD]), [EMPTY]),
      [WRITTEN]: block(from[HELD])[WRITTEN],
    },
  };
  return out as T;
}

//-----------------------------------------------------------------------------
// THE CONFIGURATIONS TO READ
//-----------------------------------------------------------------------------

/**
 * What List's and Columns' blocks say as the card reads them, for the day line, whose defaults reach
 * every layout: List's of an Agenda that opens in its Summary is Summary's, which draws no line. Seen
 * in one of their modes, it is that mode's.
 *
 * @param config - The configuration as the editor holds it
 * @returns The two blocks
 */
export function lineBlocks(config: Raw): Block {
  const seen = seenPlace(config);
  const lines = layoutsOf(config);
  const of = (view: 'list' | 'column') =>
    viewBlock(lines, view, seen && viewOf(seen) === view ? seen : undefined);
  return { list: of('list'), column: of('column') };
}

/**
 * Whether the card writes an option for every layout, rather than taking its default.
 *
 * @param config - The configuration as the editor holds it
 * @param key - The option
 * @returns `true` where it does
 */
export const writesForAll = (config: Raw, key: string): boolean =>
  (listOf(block(config[HELD])[WRITTEN]) ?? []).includes(key) ||
  (LIST_ONLY.includes(key) && isWritten(block(config[HELD]), key));

/**
 * A view's block as the YAML held it before a change, each line looked up where it stands now: one
 * the page took from a mode's line until then, and takes from its layout's now, was written all along.
 *
 * @param config - The working form after the change
 * @param authored - The working form as the YAML gave it
 * @param view - The view
 * @returns The block to compare the changed one with
 */
export function writtenBefore(config: Raw, authored: Raw, view: Types.EffectiveView): unknown {
  const { key } = OLD_BLOCKS[view];
  const held = only(block(authored[HELD]), LAYOUT_KEYS);
  // What Month opens in, and offers, is in other words there.
  const lines = Object.keys(without(block(config[key]), OF_LAYOUT)).flatMap((option) => {
    const path = lineIn(config, [key, option]);
    return holds(held, path) ? [[option, at(held, path)]] : [];
  });
  return lines.length === 0
    ? authored[key]
    : { ...block(authored[key]), ...Object.fromEntries(lines) };
}

/** The configurations {@link drawn} and {@link paged} made, which read as themselves. */
const projected = new WeakSet<object>();
const projections = { drawn: new WeakMap<object, Raw>(), paged: new WeakMap<object, Raw>() };
const layouts = new WeakMap<object, Block>();

/** The layouts of a configuration the editor holds, in v8's shape, over what it writes for all. */
function layoutsOf(config: Raw): Block {
  let known = layouts.get(config);
  if (known === undefined) {
    const place = seenPlace(config);
    known = place
      ? linesSeen(config, place)
      : toLayouts(without(writtenFor(config), ['profiles', 'overlay']));
    layouts.set(config, known);
  }
  return known;
}

/**
 * A configuration with every layout's block as the card reads it: a view's own lines, over those for
 * all of its layout, over those for the whole card where the layout has a default of its own. The
 * card's resolvers (`config/view.ts`) then answer for the editor what they answer for the card.
 *
 * To read from, never to write: a line in a block here may stand elsewhere.
 *
 * @param config - The configuration as the editor holds it, merged with the defaults or as stored
 * @returns The configuration to read; the same object for the same one
 */
export const drawn = <T extends object>(config: T): T => projection(config, 'drawn');

/**
 * The same as a page of the editor edits it: Month without the lines written for one of its modes,
 * so a setting shows the value its line for all of Month decides, whatever Month opens in.
 *
 * @param config - The configuration as the editor holds it, merged with the defaults or as stored
 * @returns The configuration to read; the same object for the same one
 */
export const paged = <T extends object>(config: T): T => projection(config, 'paged');

function projection<T extends object>(config: T, as: 'drawn' | 'paged'): T {
  if (projected.has(config)) return config;
  const known = projections[as].get(config);
  if (known !== undefined) return known as T;
  const from = config as Raw;
  const seen = seenPlace(from);
  const lines = as === 'paged' && !seen ? sharedMonth(layoutsOf(from)) : layoutsOf(from);
  const out: Block = { ...from };
  for (const view of VIEWS) {
    const { key } = OLD_BLOCKS[view];
    // List's page is List's on a card whose Agenda draws its Summary in the same view, too.
    const listed = view === 'list' ? OLD_BLOCKS.list.place : undefined;
    const isSeen = seen !== undefined && seenBlock(seen) === key;
    const read = viewBlock(lines, view, isSeen ? seen : listed);
    // Drawn as one day, a Grid still has the count its other mode shows.
    if (view === 'grid' && !isSeen && placeOf(lines, view).mode === 'day') {
      const days = nearest(lines, OLD_BLOCKS.grid.place, 'days_to_show');
      delete read.days_to_show;
      if (days && days.from !== 'card') read.days_to_show = days.value;
    }
    const own: Block = { ...(isSeen ? {} : block(from[key])), ...read };
    // Over an empty line for the whole card, List takes what the day line brings.
    for (const option of view === 'list' ? LINE_DEFAULT_KEYS : []) {
      const line = nearest(lines, isSeen ? seen : OLD_BLOCKS.list.place, option);
      if (line?.from !== 'card' || line.value !== null) continue;
      if (hasOwn(BROUGHT, option) && same(from[option], BROUGHT[option]))
        own[option] = from[option];
    }
    if (Object.keys(read).length > 0 || !same(own, block(from[key]))) out[key] = own;
  }
  projections[as].set(config, out);
  projected.add(out);
  return out as T;
}

/** What of a mode's own block Month's pages show as theirs: what no other mode reads. */
const OWN_OF_MONTH: Readonly<Record<string, ReadonlyArray<string>>> = {
  weeks: ['count'],
  day_list: NARROW,
};

/** The layouts with Month as its pages edit it, without what one of its modes says for itself. */
function sharedMonth(lines: Raw): Raw {
  const month = lines.month;
  if (!isConfigBlock(month)) return lines;
  const shared: Block = { ...month };
  for (const mode of modesOf('month')) {
    if (isConfigBlock(month[mode])) shared[mode] = only(month[mode], OWN_OF_MONTH[mode] ?? []);
  }
  return { ...lines, month: shared };
}

/** What the card reads for an option of a view's page, or a part of its `weather`, in one mode. */
function answer(config: Raw, view: Types.EffectiveView, [key, ...rest]: Path): unknown {
  const read = config as unknown as Types.Config;
  if (key === 'weather') return at(layoutWeather(read, view), rest);
  if (key === 'min_days_to_show') return resolveMinDaysToShow(read, view);
  if (!VIEW_BLOCKS[view]!.onlyKeys.includes(key)) {
    return normalizeRootValue(key, (resolveEffectiveConfig(read, view) as unknown as Raw)[key]);
  }
  if (view === 'column') return resolveColumnOption(read, key as keyof typeof COLUMN_DEFAULTS);
  if (view === 'grid') return resolveTimeGridOption(read, key as keyof typeof TIME_GRID_DEFAULTS);
  return resolveMonthOption(read, key as keyof typeof MONTH_DEFAULTS);
}

/**
 * The same in every mode of the view's layout, each read as though the layout opened in it. Month's
 * modes are read without lines of their own, which would hide what its page has just been given.
 * Seen in one mode, it is that mode's answer alone.
 */
function answers(config: Raw, view: Types.EffectiveView, path: Path): unknown[] {
  const seen = seenPlace(config);
  if (seen) {
    const { key } = OLD_BLOCKS[view];
    return [answer({ ...config, [key]: viewBlock(layoutsOf(config), view, seen) }, view, path)];
  }
  const lines = view === 'month' ? sharedMonth(layoutsOf(config)) : layoutsOf(config);
  const { layout } = OLD_BLOCKS[view].place;
  if (path[0] === 'start') return [layoutModes(lines, layout).opens];
  // A list says which mode opens as well, where no line names it.
  if (path[0] === 'modes') {
    return [at(lines, [layout, 'modes']) ?? null, layoutModes(lines, layout).opens];
  }
  // The count of weeks is Weeks' alone.
  const modes = path[0] === 'weeks' ? (['weeks'] as const) : modesOf(layout);
  return modes.map((mode) => {
    const drawnAs = pageViewOf({ layout, mode });
    if (drawnAs === undefined) {
      const line = nearest(lines, { layout, mode }, path[0]);
      return line ? at({ line: line.value }, ['line', ...path.slice(1)]) : config[path[0]];
    }
    const opened = { ...lines, [layout]: { ...without(block(lines[layout]), ['modes']), mode } };
    return answer(
      { ...config, [OLD_BLOCKS[drawnAs].key]: viewBlock(opened, drawnAs) },
      drawnAs,
      path,
    );
  });
}

/** A copy without a line, the blocks around it kept however empty. */
function cut(from: Raw, [key, ...rest]: Path): Block {
  return rest.length === 0 ? without(from, [key]) : { ...from, [key]: cut(block(from[key]), rest) };
}

/**
 * Whether a line of a page's block says anything: whether the card would read another value without
 * it, in any mode it reaches. The one question a save asks before it leaves a line out.
 *
 * @param config - The configuration as the editor holds it, merged with the defaults, the line in it
 * @param view - The page's view
 * @param path - The line's keys inside the view's block
 * @returns `false` where the card draws the same without it
 */
export function saysSomething(
  config: Readonly<Types.Config>,
  view: Types.EffectiveView,
  path: Path,
): boolean {
  const from = config as unknown as Raw;
  const rest = cut(from, [OLD_BLOCKS[view].key, ...path]);
  return !same(answers(from, view, path), answers(rest, view, path));
}

/**
 * The line for all of Agenda that List's or Columns' page inherits for an option, or in one mode
 * ({@link seenIn}) the line for all of its layout, whichever layout that is.
 *
 * @param config - The configuration as the editor holds it
 * @param view - The page's view
 * @param key - The option
 * @returns Its value, or undefined where no such line reaches the view
 */
export function fromAgenda(
  config: Raw,
  view: Types.EffectiveView | undefined,
  key: string,
): { readonly value: unknown } | undefined {
  const seen = seenPlace(config);
  if (seen && viewOf(seen) === view) {
    const line = shared(config, seen, key);
    return line?.from === 'layout' ? { value: line.value } : undefined;
  }
  if (view !== 'list' && view !== 'column') return undefined;
  if (homeOf(view, key).length === 2) return undefined;
  const agenda = at(config[HELD], ['agenda']);
  const { place } = OLD_BLOCKS[view];
  if (key !== 'weather' && !isDisplayOption(place, key)) return undefined;
  return isWritten(agenda, key) ? { value: agenda[key] } : undefined;
}

/** The line a mode takes for an option where it has none of its own. */
function shared(config: Raw, place: Place, key: string): ReturnType<typeof nearest> {
  const own = [place.layout, place.mode, renamed(place, key, 'page', 'yaml')];
  return nearest(withLine(layoutsOf(config), own, undefined), place, own[2]);
}

/**
 * What a view takes for an option without a line of its page's own, where a line decides it: one for
 * all of Agenda, or one for the whole card over a default of the view's own.
 *
 * @param config - The configuration as the editor holds it
 * @param view - The view
 * @param key - The option
 * @returns The value, or undefined where the view's default or the card's own line decides
 */
export function inheritedLine(
  config: Raw,
  view: Types.EffectiveView,
  key: string,
): { readonly value: unknown } | undefined {
  const line = fromAgenda(config, view, key);
  if (line) return line;
  const { overrideKeys, defaultOverrides } = VIEW_BLOCKS[view]!;
  if (!overrideKeys.includes(key) || !hasOwn(defaultOverrides, key)) return undefined;
  const card = writtenFor(config);
  return isWritten(card, key) ? { value: card[key] } : undefined;
}

//-----------------------------------------------------------------------------
// THE YAML'S WORDS
//-----------------------------------------------------------------------------

/**
 * Where the YAML holds a line the editor names by its place in the working form, or would hold it
 * once written: `agenda.list.event_gap` for List's `event_gap`.
 *
 * @param raw - The working form
 * @param path - The line's keys there, outermost first
 * @returns Its keys in the YAML
 */
export function yamlLine(raw: Raw, path: Path): Path {
  if (path[0] === 'overlay' && path.length > 1) {
    return ['overlay', ...lineIn(block(raw.overlay), path.slice(1), raw)];
  }
  return lineIn(raw, path);
}

function lineIn(surface: Raw, path: Path, card?: Raw): Path {
  const [first, key, ...deeper] = path;
  if (first === HELD) return path.slice(1);
  if (first === 'toolbar' && key === 'view_switcher_layouts') return ['views'];
  if (first === 'todos' && key === 'view_in' && card === undefined) return ['views'];
  const view = VIEWS.find((each) => OLD_BLOCKS[each].key === first);
  if (view === undefined) return path;
  const seen = seenPlace(surface);
  if (seen && seenBlock(seen) === first) {
    const name = key === undefined ? [] : [renamed(seen, key, 'page', 'yaml')];
    return [seen.layout, seen.mode, ...name, ...deeper];
  }
  if (key === undefined) {
    const { layout, mode } = OLD_BLOCKS[view].place;
    return layout === 'agenda' ? [layout, mode] : [layout];
  }
  if (view === 'month' && key === 'start') return ['month', 'mode'];
  if (view === 'month' && key === 'weeks') return ['month', 'weeks', 'count'];
  const held = block(surface[HELD]);
  const read = asRead(held);
  const mode = card === undefined ? read : composed(asRead(card[HELD]), read);
  const stands = ownLines(held, mode, view).get(key);
  return [...(stands ?? homeOf(view, key)), ...deeper];
}

/**
 * The lines of the layouts' blocks no page shows as its own: what is written for all of Agenda, for
 * a mode that has no page yet, or under a mode a page's view doesn't draw.
 *
 * @param surface - The card or `overlay` as the working form holds it
 * @param card - The card, where the surface is `overlay`
 * @returns Each line's keys under {@link HELD}, and its value
 */
export function otherLines(surface: Raw, card?: Raw): Array<{ path: Path; value: unknown }> {
  const held = only(block(surface[HELD]), LAYOUT_KEYS);
  const drawnFrom =
    card === undefined
      ? asRead(surface[HELD])
      : composed(asRead(card[HELD]), asRead(surface[HELD]));
  const shown = new Set(
    VIEWS.flatMap((view) =>
      [...ownLines(held, drawnFrom, view).values()].map((path) => path.join('.')),
    ),
  );
  // The starting layout, the switcher's list and Month's modes speak for these.
  if (startOf(held, drawnFrom) !== undefined) shown.add('month.mode');
  if (pickableOf(held, drawnFrom) !== undefined) shown.add('month.modes');
  for (const each of ['agenda.modes', 'view', 'views']) shown.add(each);
  if (viewOfSurface({ own: held, drawn: drawnFrom, full: card !== undefined }) === 'column') {
    shown.add('agenda.mode');
  }
  const lines: Array<{ path: Path; value: unknown }> = [];
  const walk = (from: Raw, path: Path, blocks: ReadonlyArray<string>) => {
    for (const [key, value] of Object.entries(from)) {
      const here = [...path, key];
      if (shown.has(here.join('.')) || value === undefined) continue;
      if (isConfigBlock(value) && blocks.includes(key)) {
        const layout = LAYOUT_NAMES.find((each) => each === key);
        walk(value, here, path.length === 0 && layout ? modesOf(layout) : []);
      } else lines.push({ path: [HELD, ...here], value });
    }
  };
  walk(held, [], LAYOUT_NAMES);
  const narrow = card === undefined ? block(block(surface[HELD])[NARROW_START]) : {};
  for (const key of narrowAside(narrow)) {
    lines.push({ path: [HELD, NARROW_START, key], value: narrow[key] });
  }
  return lines;
}

/**
 * The mode of Month a line is written for, where the card reads it there: `day_list` for
 * `month.day_list.event_gap`.
 *
 * @param path - The line's keys under {@link HELD}, as {@link otherLines} gives them
 * @returns The mode, or undefined for any other line, one its mode never reads among them
 */
export function monthModeOf(path: Path): Mode | undefined {
  const [, layout, name, key] = path;
  if (layout !== 'month' || key === undefined) return undefined;
  const mode = modesOf('month').find((each) => each === name);
  return mode !== undefined && appliesToMode(key, { layout, mode }) ? mode : undefined;
}

/**
 * The working form with Month opening in a mode, at every width: what the preview draws while that
 * mode is edited by itself. Never saved.
 *
 * @param raw - The working form
 * @param mode - The mode of Month
 * @returns A new working form
 */
export function openingIn(raw: Raw, mode: Mode): Block {
  const start = START_OF[mode as keyof typeof START_OF];
  return { ...without(raw, ['narrow']), month: { ...block(raw.month), start } };
}

/**
 * The mode of Month a surface opens in, as the card reads it.
 *
 * @param surface - The card or `overlay` as the working form holds it
 * @param card - The card, where the surface is `overlay`
 * @returns The mode
 */
export function monthOpensIn(surface: Raw, card?: Raw): Mode {
  const drawnFrom =
    card === undefined
      ? asRead(surface[HELD])
      : composed(asRead(card[HELD]), asRead(surface[HELD]));
  return placeOf(drawnFrom, 'month').mode;
}
