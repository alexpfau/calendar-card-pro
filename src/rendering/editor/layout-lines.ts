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
 * (an unknown one, or one its mode never reads) stays as it is, and a configuration nobody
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
import { UI } from '../../config/constants';
import { LINE_DEFAULT_KEYS, TINTED_LINE_GAP, rootDefaults } from '../../config/day-line';
import type { TodoKind } from '../../config/todo-config';
import { todoListIds } from '../../config/todo-config';
import type * as Types from '../../config/types';
import {
  DAYS_FIT_KEYS,
  LAYOUTS,
  LAYOUT_NAMES,
  LIST_READS_FOR_AGENDA,
  type ModeDef,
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
import {
  type Raw,
  drawableModes,
  isWritten,
  layoutModes,
  narrowStart,
  nearest,
  unwrittenModes,
} from '../../config/v8/resolve';
import {
  namedLayouts,
  openingView,
  placeOf,
  viewBlock,
  yearOptions,
} from '../../config/v8/runtime';
import { V8_CONFIG_VERSION } from '../../config/v8/shape';
import { type Reach, reachOf, reachableModes } from '../../config/v8/shown';
import type { Layout, Mode, View } from '../../config/v8/types';
import {
  type COLUMN_DEFAULTS,
  DAY_LANE_PX,
  LIST_SUMMARY_KEYS,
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

/** Whether viewers can turn Grid's lanes on and off: for all of its modes, and one line in its block. */
export const LANES_SWITCH = 'lanes_switch';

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

/** Where {@link HELD} keeps the layouts as they stood before a change made in one of them ({@link seenOut}). */
const WAS = 'was';

/**
 * Whether the YAML writes anything for a layout, a line no page shows included.
 *
 * @param raw - The working form
 * @returns `true` where it does
 */
export function holdsLayoutLines(raw: Raw): boolean {
  const aside = [WRITTEN, EMPTY, NARROW_START, WAS, COUNTED];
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
  isConfigBlock(surface[HELD]) &&
  !Array.isArray(surface[HELD].views) &&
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
  ...LAYOUT_NAMES.flatMap((layout) => modesOf(layout) as ReadonlyArray<string>),
]);

const FIT: ReadonlyArray<string> = DAYS_FIT_KEYS;
/** What Month's Day List alone reads, so its block is where each is written. */
const NARROW: ReadonlyArray<string> = LAYOUTS.month.modes.day_list.own;
const LIST_READS: ReadonlyArray<string> = LIST_READS_FOR_AGENDA;
/** What Column List alone reads of Agenda's modes. */
const COLUMN_LIST: ReadonlyArray<string> = LAYOUTS.agenda.modes.column_list.own;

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
  if (COLUMN_LIST.includes(key)) return ['agenda', 'column_list', key];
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
      [['agenda', 'column_list'], (key) => COLUMN_LIST.includes(key)],
      [['agenda', 'list'], (key) => !COLUMN_LIST.includes(key)],
      [['agenda'], (key) => LIST_READS.includes(key)],
      [[], (key) => LIST_ONLY.includes(key)],
    ];
  }
  if (view === 'month') {
    return [
      [['month', 'day_list'], (key) => NARROW.includes(key)],
      // One of those the YAML holds for all of Month is read by nothing, so it is no line of a page's.
      [['month'], (key) => !NARROW.includes(key)],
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

/**
 * The mode Agenda's topics open on: the one the card opens it in, where the card says more for that
 * one alone than for all of Agenda, else none, for all of them. A card from an earlier version has what
 * its List or its Columns said in that mode's own lines, and a page of all of Agenda would show none
 * of it as the card draws it.
 *
 * What only that mode reads doesn't count, since it can stand nowhere else.
 *
 * @param raw - The working form as stored
 * @param drawn - Another mode to ask about, where the card draws that one
 * @returns The mode, or undefined for all of them
 */
export function homeMode(raw: Raw, drawn?: Mode): Mode | undefined {
  const { modes, frame } = LAYOUTS.agenda;
  const lines = block(block(raw[HELD]).agenda);
  const opens = drawn ?? layoutModes({ agenda: lines }, 'agenda').opens;
  const ofModes = Object.values(modes).flatMap(({ own }) => own);
  const written = (from: Raw) =>
    Object.keys(from).filter((key) => !ofModes.includes(key) && isWritten(from, key)).length;
  const shared = written(without(lines, [...frame, ...modesOf('agenda')]));
  // What Column List has from List is drawn there as well.
  const { like } = LAYOUTS.agenda.modes[opens];
  const own = { ...block(like && lines[like]), ...block(lines[opens]) };
  return written(own) > shared ? opens : undefined;
}

/**
 * The mode that takes this one's values, as Column List takes List's, where the card can be drawn in it:
 * the card itself, a narrow one with a start of its own, or full size. A surface counts where it opens in
 * that mode or its own toolbar leads there, so a mode Agenda allows does not where nothing offers Agenda
 * or its modes.
 *
 * @param raw - The working form as stored
 * @param place - The mode
 * @param opensFullSize - Whether something on the card opens it full size
 * @returns It, or undefined where nothing else is set by this mode's lines
 */
export function takerOf(
  raw: Raw,
  { layout, mode }: Place,
  opensFullSize: boolean,
): Place | undefined {
  const { modes } = LAYOUTS[layout] as { readonly modes: Readonly<Record<string, ModeDef>> };
  const taker = modesOf(layout).find((each) => modes[each].like === mode);
  if (taker === undefined) return undefined;
  const yaml = toLayouts(raw);
  const surfaces = [
    yaml,
    narrowStart(yaml).config,
    ...(opensFullSize ? [composeFullSize(yaml)] : []),
  ];
  const isDrawn = surfaces.some((each) =>
    (reachableModes(each as unknown as Types.Config, each) as ReadonlyArray<Mode>).includes(taker),
  );
  return isDrawn ? { layout, mode: taker } : undefined;
}

/** The modes of Month in the word its page keeps for each, which names it (`month.start.option`). */
export const START_OF = { full_month: 'month', weeks: 'week', day_list: 'day_list' } as const;

/** Year's page, a block of its own beside the views', with everything `year:` says for all of its modes. */
export const YEAR_KEY = 'year';

/**
 * The layouts whose page says which mode they open in and which viewers can pick, each with the block
 * of the working form that holds the two, as `start` and `modes`.
 */
const MODE_PAGES = {
  agenda: OLD_BLOCKS.list.key,
  time_grid: OLD_BLOCKS.grid.key,
  month: OLD_BLOCKS.month.key,
  year: YEAR_KEY,
} as const satisfies Record<Layout, string>;

/** A layout whose page has the two. */
export type ModePage = keyof typeof MODE_PAGES;
const MODE_LAYOUTS = Object.keys(MODE_PAGES) as ReadonlyArray<ModePage>;
const layoutWithModes = (view: Types.EffectiveView): ModePage | undefined =>
  MODE_LAYOUTS.find((layout) => MODE_PAGES[layout] === OLD_BLOCKS[view as Types.BlockView]?.key);
/** The layouts whose modes a surface holds so. Full size's page says those of the layout it opens in ({@link fullModes}). */
const modesHeldBy = (full: boolean) => (full ? [] : MODE_LAYOUTS);

/**
 * A mode in the word its layout's page has for it: the YAML's own, but for two of Month's.
 *
 * @param mode - The mode
 * @returns The word
 */
export const wordOf = (mode: Mode): string => START_OF[mode as keyof typeof START_OF] ?? mode;
const modeOf = (layout: Layout, word: unknown): Mode | undefined =>
  modesOf(layout).find((mode) => wordOf(mode) === word);

/**
 * A layout's start as its page shows it: the mode it opens in, where the surface writes one. A `modes`
 * that leaves it one to open in says what viewers can pick, not where it starts.
 *
 * @param own - The surface
 * @param drawn - What it draws: itself, or full size composed
 * @param layout - The layout
 * @returns The start, or undefined where the surface leaves it as it is
 */
function startOf(own: Raw, drawn: Raw, layout: Layout): string | undefined {
  const mode = at(own, [layout, 'mode']);
  if (mode === undefined) return undefined;
  const { opens } = layoutModes(drawn, layout);
  if (opens === LAYOUTS[layout].opens && !(modesOf(layout) as unknown[]).includes(mode)) {
    return undefined;
  }
  return wordOf(opens);
}

/**
 * The mode a surface writes for a layout, in its page's word, where that isn't the one it opens in:
 * one its `modes` leaves out.
 *
 * @param surface - The card or `overlay` as the working form holds it
 * @param layout - The layout
 * @returns What is written, or undefined where the layout opens in it, or nothing is
 */
export function unopenedStart(surface: Raw, layout: ModePage): unknown {
  const mode = at(surface[HELD], [layout, 'mode']);
  const written = wordOf(mode as Mode);
  const { start } = block(surface[MODE_PAGES[layout]]);
  return mode === undefined || start === undefined || written === start ? undefined : written;
}

/**
 * The modes a card's Grid is written to offer, where a count of one day leaves it Day alone.
 *
 * @param raw - The working form, as stored
 * @returns The list in its page's words, or undefined where Grid offers what is written
 */
export function unofferedGrid(raw: Raw): ReadonlyArray<unknown> | undefined {
  const written = listOf(at(raw[HELD], ['time_grid', 'modes']));
  if (written === undefined || !isOneDayGrid(raw, false)) return undefined;
  const words = written.map((mode) =>
    modesOf('time_grid').includes(mode as Mode) ? wordOf(mode as Mode) : mode,
  );
  return words.every((word) => word === wordOf('day')) ? undefined : words;
}

/**
 * The mode a narrow card opens a layout in, in its page's word, where `narrow` names one: always
 * offered there.
 *
 * @param raw - The working form
 * @param layout - The layout
 * @returns The mode, or undefined where a narrow card opens in no mode of the layout
 */
export function narrowMode(raw: Raw, layout: ModePage): string | undefined {
  const narrow = block(block(raw[HELD])[NARROW_START]);
  const mode = modesOf(layout).find((each) => each === narrow.mode);
  return narrow.view === layout && mode !== undefined ? wordOf(mode) : undefined;
}

/**
 * The mode a narrow card opens in, and the width it is narrow below.
 *
 * @param raw - The working form
 * @returns The mode, where `narrow` names one, and the width
 */
export function narrowPlace(raw: Raw): { readonly place?: Place; readonly below: number } {
  const { config, below } = narrowStart(block(raw[HELD]));
  const { view, mode } = block(config[NARROW_START]);
  const layout = LAYOUT_NAMES.find((each) => each === view);
  const named = layout && modesOf(layout).find((each) => each === mode);
  return { below, ...(layout && named && { place: { layout, mode: named } }) };
}

/**
 * The modes of a layout viewers can pick, as its page shows them: those a surface's `modes` leaves,
 * the one it opens in among them.
 *
 * @param own - The surface
 * @param drawn - What it draws: itself, or full size composed
 * @param layout - The layout
 * @returns The modes in the page's words and the menu's order, or undefined where it names none
 */
function pickableOf(own: Raw, drawn: Raw, layout: Layout): string[] | undefined {
  if (listOf(at(own, [layout, 'modes'])) === undefined) return undefined;
  return layoutModes(drawn, layout).offered.map(wordOf);
}

//-----------------------------------------------------------------------------
// YEAR'S PAGE
//-----------------------------------------------------------------------------

/** The words Year's page has for what the card has under the same names for other layouts. */
const YEAR_WORDS: Readonly<Record<string, string>> = {
  show_countdown: 'countdown',
  show_countdown_allday: 'countdown_allday',
  scroll: 'scrolling',
};

/**
 * The settings Year's page has, what it opens in and offers apart, each by its word there with its place
 * in the YAML: what one mode alone reads under that mode, the rest for all of them.
 */
const YEAR_LINES: ReadonlyMap<string, Path> = new Map<string, Path>([
  ...LAYOUTS.year.shared.map((key) => [key, ['year', key]] as const),
  ...Object.entries(LAYOUTS.year.modes).flatMap(([mode, { own }]) =>
    own.map((key) => [YEAR_WORDS[key] ?? key, ['year', mode, key]] as const),
  ),
  ...LAYOUTS.year.modes.dates.reads!.map((key) => [YEAR_WORDS[key] ?? key, ['year', key]] as const),
]);

/** What Dates alone draws though `year:` says it for every mode: how long until an event. */
const IN_DATES: ReadonlyArray<string> = LAYOUTS.year.modes.dates.reads!.map(
  (key) => YEAR_WORDS[key] ?? key,
);

/**
 * Where the YAML has a setting of Year's page, or would have it: under one mode while that is edited by
 * itself, else for all of Year. What one mode alone reads has one line, which both pages edit wherever
 * it stands.
 *
 * @param surface - The layouts as the YAML writes them
 * @param word - The setting, by its word on the page
 * @param mode - The mode edited by itself, if one is
 * @returns The line's keys, or undefined for no setting of the page
 */
function yearLine(surface: Raw, word: string, mode?: Mode): Path | undefined {
  const line = YEAR_LINES.get(word);
  if (line === undefined) return undefined;
  const [, key] = line;
  if (line.length > 2) {
    // One the YAML has for all of Year is read by that mode where it has none of its own.
    const forAll = ['year', line[2]];
    const readsIt = isDisplayOption({ layout: 'year', mode: line[1] as Mode }, line[2]);
    return readsIt && !holds(surface, line) && holds(surface, forAll) ? forAll : line;
  }
  if (!IN_DATES.includes(word)) return mode ? ['year', mode, key] : line;
  const own = ['year', 'dates', key];
  return holds(surface, own) ? own : line;
}

/**
 * The lines of Year as its page holds them: those its modes share, or the ones one of them has.
 *
 * @param surface - The layouts as the YAML writes them
 * @param mode - The mode edited by itself, if one is
 * @returns Each line by its setting's word
 */
const yearLines = (surface: Raw, mode?: Mode): Block =>
  Object.fromEntries(
    [...YEAR_LINES.keys()].flatMap((word) => {
      const path = yearLine(surface, word, mode)!;
      const isIts = mode === undefined || yearReaders(word).includes(mode);
      return isIts && holds(surface, path) ? [[word, at(surface, path)]] : [];
    }),
  );

/** The layouts with what a page of Year changed, each line where it stands. */
function withYear(surface: Raw, page: Raw, mode?: Mode): Block {
  const was = yearLines(surface, mode);
  let out: Block = { ...surface };
  for (const word of YEAR_LINES.keys()) {
    if (hasOwn(page, word) === hasOwn(was, word) && same(page[word], was[word])) continue;
    out = withLine(out, yearLine(surface, word, mode)!, page[word]);
  }
  return out;
}

/**
 * The modes of Year that read a setting of its page.
 *
 * @param word - The setting, by its word on the page
 * @returns The modes, in the menu's order
 */
export function yearReaders(word: string): ReadonlyArray<Mode> {
  const line = YEAR_LINES.get(word);
  if (line === undefined) return [];
  const [, ...path] = line;
  const key = path[path.length - 1];
  return modesOf('year').filter(
    (mode) =>
      (path.length < 2 || path[0] === mode) &&
      (mode === 'dates' || !IN_DATES.includes(word)) &&
      !(LAYOUTS.year.modes as Readonly<Record<string, ModeDef>>)[mode].skips?.includes(key),
  );
}

/**
 * What a mode of Year has for itself of a setting its page has for more of them.
 *
 * @param raw - The card as the working form holds it
 * @param mode - The mode
 * @returns Each line by its setting's word, with its keys in the YAML
 */
export function yearModeLines(
  raw: Raw,
  mode: Mode,
): Array<{ readonly word: string; readonly value: unknown; readonly path: Path }> {
  const held = block(raw[HELD]);
  return Object.entries(yearLines(held, mode)).flatMap(([word, value]) =>
    yearReaders(word).length > 1 ? [{ word, value, path: yearLine(held, word, mode)! }] : [],
  );
}

/**
 * What the YAML says of a setting for all of Year, whichever of its modes is edited.
 *
 * @param raw - The card as the working form holds it
 * @param word - The setting, by its word on Year's page
 * @returns The value, or undefined where nothing is written
 */
export const yearShared = (raw: Raw, word: string): unknown => yearLines(block(raw[HELD]))[word];

/**
 * Year's block as its page shows it: its own lines, and while one mode is edited by itself, what that
 * mode takes from all of Year where it has none.
 *
 * @param config - The configuration as the editor holds it
 * @returns The block
 */
export function yearBlock(config: Raw): Block {
  const own = block(config[YEAR_KEY]);
  if (seenPlace(config)?.layout !== 'year') return own;
  const lines = layoutsOf(config);
  const start = startOf(lines, lines, 'year');
  const modes = pickableOf(lines, lines, 'year');
  return {
    ...yearLines(lines),
    ...(start !== undefined && { start }),
    ...(modes !== undefined && { modes }),
    ...own,
  };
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

const isAgendaView = (view: unknown) => view === undefined || view === 'list' || view === 'column';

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
  return own.view === undefined && (full || view === 'list') ? undefined : view;
}

/**
 * The mode full size opens its layout in and those viewers can pick there, as its page holds them
 * beside the layout: where `overlay` says so, in the words of the layout's own page.
 *
 * @param surface - Full size
 * @returns The two, each only where it is written
 */
function fullModes({ own, drawn }: Surface): Block {
  const layout = placeOf(drawn, openingView(drawn)).layout;
  const mode = startOf(own, drawn, layout);
  const modes = pickableOf(own, drawn, layout);
  return { ...(mode !== undefined && { mode }), ...(modes !== undefined && { modes }) };
}

/** The layout full size opens in, by its page's word for it: Grid where nothing names one. */
const fullLayout = ({ view }: Raw): Layout =>
  OLD_BLOCKS[view as Types.BlockView]?.place.layout ??
  LAYOUT_NAMES.find((layout) => layout === view) ??
  'time_grid';

/**
 * Whether Grid draws one day whatever its `mode` and `modes` say, as a count of one leaves it.
 *
 * @param config - The working form
 * @param full - Whether full size is asked about
 * @returns True where it does
 */
export function isOneDayGrid(config: Raw, full: boolean): boolean {
  const yaml = toLayouts(config);
  const drawn: Raw = full ? composeFullSize(yaml) : yaml;
  const several = { ...block(drawn.time_grid), mode: 'days', modes: undefined };
  return layoutModes({ ...drawn, time_grid: several }, 'time_grid').opens === 'day';
}

/** What full size opens in, as {@link fullStart} says it. */
export interface FullStart {
  readonly layout: Layout;
  /** The mode it opens there and those viewers can pick, in the words of the layout's page. */
  readonly mode: string;
  readonly modes: ReadonlyArray<string>;
  /** The mode the card itself opens the layout in. */
  readonly card: string;
  /** Every mode it can draw there: a count of one day leaves Grid no Several Days. */
  readonly every: ReadonlyArray<Mode>;
}

/**
 * The layout full size opens in, with the mode it opens there and those viewers can pick, whoever says
 * so: asked of the YAML a save would write and composed as the card composes it, so the counts, the
 * lists and the starts of the card and of `overlay` are all heard.
 *
 * @param config - The working form, as stored or merged with the defaults
 * @returns What it opens in
 */
export function fullStart(config: Raw): FullStart {
  const known = fullStarts.get(config);
  if (known) return known;
  const yaml = toLayouts(config);
  const layout = fullLayout(block(config.overlay));
  const full = composeFullSize(yaml);
  const { opens, offered } = layoutModes(full, layout);
  const start = {
    layout,
    mode: wordOf(opens),
    modes: offered.map(wordOf),
    card: wordOf(layoutModes(yaml, layout).opens),
    every: drawableModes(full, layout),
  };
  fullStarts.set(config, start);
  return start;
}

/** Each configuration's answer: a configuration is never changed once it is read. */
const fullStarts = new WeakMap<Raw, FullStart>();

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

/**
 * The views of the modes Agenda offers, whether the switcher offers it or not: what its checkbox
 * writes to the switcher's list.
 *
 * @param config - The working form, as stored or merged with the defaults
 * @param full - Whether full size is asked about, which takes the card's modes where it names none
 * @returns The views, in the order the list names them
 */
export function agendaViews(config: object, full = false): ReadonlyArray<Types.EffectiveView> {
  const raw = config as Raw;
  const card = only(block(raw[HELD]), LAYOUT_KEYS);
  const drawn = full ? composed(card, only(block(block(raw.overlay)[HELD]), LAYOUT_KEYS)) : card;
  return namedLayouts(drawn, ['agenda']) as ReadonlyArray<Types.EffectiveView>;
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
 * The members of `narrow` its page cannot show: a layout or a mode v8 has no such name for, and a
 * width that is no number above 0, which the card reads as none. They stay as written, and {@link otherLines} lists them.
 */
function narrowAside(narrow: Raw): ReadonlyArray<string> {
  const layout = LAYOUT_NAMES.find((each) => each === narrow.view);
  const aside = {
    view: !VIEW_NAMES.includes(narrow.view as View),
    mode: layout !== undefined && !(modesOf(layout) as unknown[]).includes(narrow.mode),
    below: !(typeof narrow.below === 'number' && narrow.below > 0),
  };
  return Object.entries(aside).flatMap(([key, is]) => (is && hasOwn(narrow, key) ? [key] : []));
}

/**
 * What a narrow card opens in as its page shows it: the layout by the name its page has, and its mode as
 * the YAML names it, without what no choice there stands for ({@link narrowAside}).
 *
 * @param narrow - The block as the YAML has it
 * @returns The block, or undefined where the card writes none
 */
function narrowOf(narrow: unknown): unknown {
  if (!isConfigBlock(narrow)) return narrow;
  const shown = without(narrow, narrowAside(narrow));
  const page = VIEWS.find((view) => NEW_VIEW[view] === shown.view && !isAgendaView(view));
  return page === undefined ? shown : { ...shown, view: page };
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
  const before = block(narrowOf(held ?? undefined));
  const { narrow } = working;
  const now = block(narrow);
  if (same(now, before)) return held === undefined ? narrow : held;
  // A block without a layout does nothing, so none is left.
  if (now.view === undefined && before.view !== undefined) return undefined;
  const moved = (key: string) => !same(now[key] ?? null, before[key] ?? null);
  let next: Block = { ...block(held) };
  if (moved('view')) {
    const view = NEW_VIEW[now.view as string] ?? now.view;
    next = { view, ...without(next, ['view', 'mode']) };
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
 * The mode a narrow card opens a layout in where nothing names one for it: the layout's own, but Year's
 * Dates in place of its Planner. Where cards are called narrow from more than its own line on, the wider
 * ones keep that (`starts.ts` › `StartsIn.orDates`).
 *
 * @param config - The working form, as stored
 * @param own - The mode the layout opens in
 * @returns The mode
 */
export const unnamedNarrowMode = (config: Raw, own: Mode): Mode =>
  own === 'planner' && narrowStart(config).below <= UI.WIDE_LINE_HOLD ? 'dates' : own;

/**
 * Whether a narrow card that starts in a mode draws it: one day for the whole card leaves Grid no
 * Several Days.
 *
 * @param config - The working form, as stored or merged with the defaults
 * @param mode - The mode
 * @returns `true` where it does
 */
export function narrowDraws(config: Raw, mode: Mode): boolean {
  const layout = LAYOUT_NAMES.find((each) => modesOf(each).includes(mode))!;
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
    const layout = layoutWithModes(view);
    const holds = layout !== undefined && modesHeldBy(surface.full).includes(layout);
    const start = holds ? startOf(surface.own, surface.drawn, layout) : undefined;
    if (start !== undefined) own.start = start;
    const modes = holds ? pickableOf(surface.own, surface.drawn, layout) : undefined;
    if (modes !== undefined) own.modes = modes;
    if (Object.keys(own).length > 0) views[OLD_BLOCKS[view].key] = own;
  }
  if (!surface.full) {
    const start = startOf(surface.own, surface.drawn, 'year');
    const modes = pickableOf(surface.own, surface.drawn, 'year');
    const own = {
      ...yearLines(surface.own),
      ...(start !== undefined && { start }),
      ...(modes !== undefined && { modes }),
    };
    if (Object.keys(own).length > 0) views[YEAR_KEY] = own;
  }
  if (surface.full) Object.assign(out, fullModes(surface));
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
  if ((!surface.full || hasOwn(held, 'time_grid')) && count !== undefined) held[COUNTED] = count;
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
  if (narrow !== undefined) out[NARROW_START] = narrowOf(narrow);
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
  const drawn = drawnBy(own);
  const modes = listOf(at(drawn, [layout, 'modes'])) ?? layoutModes(drawn, layout).offered;
  return modes.includes(mode) ? { ...own } : withLine(own, [layout, 'modes'], [...modes, mode]);
}

/**
 * A layout's `modes` with those its page checks, in the author's order. The mode it opens in is always
 * among them and stays the one it opens in; what nothing written offers is written nowhere.
 */
function picking(own: Raw, drawnBy: (own: Raw) => Raw, layout: Layout, wanted: unknown): Block {
  const unwritten = withLine(own, [layout, 'modes'], undefined);
  const all = modesOf(layout);
  const { opens } = layoutModes(drawnBy(own), layout);
  // A list that left out the mode it opens in by default said where it opens; it goes on there.
  const opening = (out: Block): Block =>
    layoutModes(drawnBy(out), layout).opens === opens
      ? out
      : withLine(out, [layout, 'mode'], opens);
  if (listOf(wanted) === undefined) return opening(unwritten);
  const isPicked = (mode: Mode) => mode === opens || listOf(wanted)!.includes(wordOf(mode));
  const unsaid = unwrittenModes(layout, opens);
  const before = listOf(at(drawnBy(own), [layout, 'modes'])) ?? unsaid;
  const isMode = (mode: unknown): mode is Mode => all.includes(mode as Mode);
  const modes = [
    ...before.filter((mode) => !isMode(mode) || isPicked(mode)),
    ...all.filter((mode) => isPicked(mode) && !before.includes(mode)),
  ];
  // As with nothing written, but for a member the editor doesn't know.
  const isUnsaid =
    all.every((mode) => isPicked(mode) === unsaid.includes(mode)) &&
    before.every(isMode) &&
    at(drawnBy(unwritten), [layout, 'modes']) === undefined;
  return opening(isUnsaid ? unwritten : withLine(own, [layout, 'modes'], modes));
}

/**
 * A surface with what a layout's page says of its modes, where that changed: which viewers can pick,
 * then which it opens in, offered with it where the list leaves it out, as the switcher's list keeps
 * the start.
 */
function withModes(
  own: Raw,
  before: Surface,
  drawnBy: (own: Raw) => Raw,
  layout: Layout,
  page: Raw,
): Block {
  let out: Block = { ...own };
  if (!same(page.modes ?? null, pickableOf(before.own, before.drawn, layout) ?? null)) {
    out = picking(out, drawnBy, layout, page.modes);
  }
  if (page.start !== startOf(before.own, before.drawn, layout)) {
    const mode = modeOf(layout, page.start) ?? LAYOUTS[layout].opens;
    out = withLine(out, [layout, 'mode'], page.start === undefined ? undefined : mode);
    if (page.start !== startOf(out, drawnBy(out), layout)) {
      out = alsoOffering(out, drawnBy, layout, mode);
    }
  }
  return out;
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

/** Whether two lists name the same views, in any order. */
const sameViews = (a: ReadonlyArray<string>, b: ReadonlyArray<string>) =>
  a.length === b.length && a.every((view) => b.includes(view));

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
  // Which modes Agenda offers is its own setting, moved here only by a list naming other views than
  // they draw: Summary alone is drawn as List is, and offers no List for that. No list says nothing
  // of them.
  const modes = every ? [] : names.filter(isAgendaView);
  if (modes.length > 0 && !sameViews(modes, namedLayouts(drawnBy(own), ['agenda']))) {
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
      if (layoutWithModes(view) && (key === 'start' || key === 'modes')) continue;
      const path = places.get(key);
      const value = hasOwn(lines, key) ? lines[key] : undefined;
      if (path !== undefined && value !== undefined && same(value, at(held, path))) continue;
      if (path === undefined && value === undefined) continue;
      const home =
        view === 'month' && key === 'weeks' ? ['month', 'weeks', 'count'] : homeOf(view, key);
      own = withLine(own, path ?? home, value);
    }
  }
  if (!full) {
    own = withYear(own, block(working[YEAR_KEY]));
  }
  for (const layout of modesHeldBy(full)) {
    own = withModes(own, before, drawnBy, layout, block(working[MODE_PAGES[layout]]));
  }

  // What full size's page says of the modes of the layout it opened in.
  const said = full ? fullModes(before) : {};
  const { mode, modes } = working;
  const isModed =
    full && !(same(mode ?? null, said.mode ?? null) && same(modes ?? null, said.modes ?? null));
  if (isModed) {
    const { layout } = placeOf(before.drawn, openingView(before.drawn));
    own = withModes(own, before, drawnBy, layout, { start: mode, modes });
  }

  // The mode Agenda opens in moves the view that draws it, which the write need not have said.
  const opened = viewOfSurface(before);
  const started =
    own.agenda !== undefined &&
    isAgendaView(opened) &&
    isAgendaView(working.view) &&
    startOf(own, drawnBy(own), 'agenda') !== startOf(held, before.drawn, 'agenda');
  const { view } = working;
  const { opens } = layoutModes(before.drawn, 'agenda');
  // A view draws two of Agenda's modes, so the one it opened in stays: for the card as Agenda is picked
  // again, for full size as the card's own mode moves. Picked there by name, List is List.
  const drawnAs = (as: 'list' | 'column'): Mode =>
    (!full || as === opened) && viewOf({ layout: 'agenda', mode: opens }) === as
      ? opens
      : MODE_OF[as];
  const isMoved =
    full &&
    isAgendaView(view) &&
    view === opened &&
    layoutModes(drawnBy(own), 'agenda').opens !== opens;
  const isPicked = !isModed || view !== opened;
  if (!started && isPicked && (view !== viewOfSurface(surface()) || isMoved)) {
    // Agenda stays the layout the card starts in, whichever of its modes it opens in now.
    const stays =
      !full && isConfigBlock(working[HELD]) && isAgendaView(view) && isAgendaView(opened);
    if (stays) {
      own = openIn(own, drawnBy, drawnAs((view as 'list' | 'column' | undefined) ?? 'list'));
    } else if (view === undefined) {
      delete own.view;
      if (!full) own = openIn(own, drawnBy, drawnAs('list'));
    } else {
      own.view = isView(view) ? NEW_VIEW[view] : view;
      if (isAgendaView(view)) own = openIn(own, drawnBy, drawnAs(view));
    }
  }

  const named = listOf(block(working.toolbar).view_switcher_layouts) as string[] | undefined;
  const was = offersOf(before, overlay, mixed);
  const saysOnly = !full && block(working.todos).view_in === 'full_size';
  // Offered On, taken back from Full Size Only, offers To-dos in the list that left it out.
  const isBack = was.fullOnly && !saysOnly && same(named ?? null, was.list ?? null);
  const list = isBack && named && !named.includes('todos') ? [...named, 'todos'] : named;
  // Checking To-dos in the switcher takes Full Size Only back, as Offered On does.
  const fullOnly = saysOnly && !(was.fullOnly && list?.includes('todos'));
  const wanted: Offers = { list, fullOnly };
  const now = offersOf(surface(), overlay, mixed);
  const isOffered = (offers: Offers) =>
    same(offers.list ?? null, wanted.list ?? null) && offers.fullOnly === fullOnly;
  // What was offered before is no change of the page's, whatever moved under it since.
  if (!isOffered(was) && !isOffered(now)) {
    // What the surface opens in is always offered, whether the list names it or not.
    const composedNow = drawnBy(own);
    const opens = composedNow.view === 'todos' ? undefined : openingView(composedNow);
    const offered =
      list && opens !== undefined && !isBack && !list.includes(opens) ? [...list, opens] : list;
    own = offering(own, drawnBy, { list: offered, fullOnly }, mixed);
  }
  return own;
}

/** Everything of a surface but what the pages hold in the views' words. */
function restOf(working: Raw, full = false): Block {
  const ofModes = full ? ['mode', 'modes'] : [];
  const out = without(working, [HELD, 'view', YEAR_KEY, ...ofModes, ...VIEW_BLOCK_KEYS]);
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
 * @param beside - The working form of `overlay`, where `working` is the card without it: what Offered On
 *   says reads both
 * @returns A configuration in v8's shape, its calendars and lists still flat; a new object
 */
export function toLayouts(working: Raw, beside = working.overlay): Block {
  const mixed = kindOf(working) === 'mixed';
  const rest: Block = without(restOf(working), ['overlay']);
  const overlay = isConfigBlock(working.overlay) ? working.overlay : undefined;
  const fullHeld = only(block(block(beside)[HELD]), LAYOUT_KEYS);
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
 * Whether a line `overlay` holds for a layout decides an option in one of its modes at full size, as the
 * card reads it: one the mode reads from its own block alone, or that full size drops, is no line there.
 *
 * @param place - The mode
 * @param key - The option
 * @param value - The layout's line
 * @returns `true` where it does
 */
const decidesFull = (place: Place, key: string, value: unknown): boolean =>
  nearest(composed({}, { [place.layout]: { [key]: value } }), place, key)?.from === 'layout';

/**
 * `overlay` in v8's shape, over a card that may have changed under it. What full size takes from
 * the card and the card's page has just changed, a mode Agenda opens in or a line for one mode of it,
 * is written out where full size showed something else.
 */
function fullSizeOf(card: Raw, own: Raw, working: Raw, cardHeld: Raw, mixed: boolean): Block {
  const drawnOver = (over: Raw) => (lines: Raw) =>
    composed(over, { ...restOf(working, true), ...lines });
  const was = isConfigBlock(cardHeld[WAS]) ? cardHeld[WAS] : cardHeld;
  const heldBy = (lines: Raw) =>
    composed(asRead({ ...without(cardHeld, LAYOUT_KEYS), ...was }), {
      ...restOf(working, true),
      ...countOf(working[HELD]),
      ...lines,
    });
  let lines = linesOf(working, drawnOver(card), heldBy, true, mixed, {});
  // What the card's own modes narrow or widen now, full size goes on offering as it did.
  const modes = at(own, ['agenda', 'modes']);
  const offered = at(cardHeld, ['agenda', 'modes']);
  if (!same(modes ?? null, offered ?? null) && at(lines, ['agenda', 'modes']) === undefined) {
    lines = withLine(lines, ['agenda', 'modes'], offered ?? modesOf('agenda'));
  }
  // The mode full size is written to open a layout in stays offered there, too, where the card's list
  // offered it until now.
  for (const layout of MODE_LAYOUTS) {
    const written = at(lines, [layout, 'mode']);
    const mode = modesOf(layout).find((each) => each === written);
    const offers = (over: Raw) => layoutModes(over, layout).offered.includes(mode!);
    if (mode !== undefined && offers(heldBy(lines)) && !offers(drawnOver(card)(lines))) {
      lines = alsoOffering(lines, drawnOver(card), layout, mode);
    }
  }
  // A line for one mode beats one for all of its layout, wherever each stands.
  for (const layout of LAYOUT_NAMES) {
    for (const mode of modesOf(layout)) {
      for (const key of Object.keys(block(at(own, [layout, mode])))) {
        const path = [layout, mode, key];
        const line = at(lines, [layout, key]);
        if (holds(was, path) || !decidesFull({ layout, mode }, key, line)) continue;
        if (!isWritten(at(lines, [layout, mode]), key)) lines = withLine(lines, path, line);
      }
    }
  }
  return inPlace(working, restOf(working, true), lines);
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

/**
 * Whether a line stands in what the pages hold in the views' words, so that taking it out moves what
 * they say of the start and of what is offered.
 *
 * @param path - The line's keys in the YAML
 * @returns `true` for a line of the layouts, the card's or `overlay`'s
 */
export const isLayoutLine = (path: Path): boolean =>
  LAYOUT_KEYS.includes(path[path[0] === 'overlay' ? 1 : 0]);

/**
 * The working form of the same YAML without some lines, and without the blocks they leave empty: every
 * page is read again from what is left. Taken out of a page's block alone, a line that says what a
 * layout opens in or offers would come back, since the start and the switcher's list still say it.
 *
 * @param working - The working form as stored
 * @param paths - The lines' keys in the YAML
 * @returns A new working form
 */
export function withoutLines(working: Raw, paths: ReadonlyArray<Path>): Block {
  const yaml = paths.reduce<Raw>(
    (from, path) => (holds(from, path) ? withLine(from, path, undefined) : from),
    toLayouts(working),
  );
  const read = toViews(yaml);
  if (!hasOwn(working, 'config_version')) delete read.config_version;
  return read;
}

/**
 * Whether the YAML names the layout the card starts in. A card that names none and opens Agenda in its
 * Day Cards holds that view on its pages all the same ({@link viewOfSurface}).
 *
 * @param raw - The working form as stored
 * @returns `true` where it does
 */
export const writesStart = (raw: Raw): boolean =>
  raw.view !== undefined && (!isConfigBlock(raw[HELD]) || hasOwn(raw[HELD], 'view'));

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

/**
 * What a page of a layout with modes edits: one mode by itself, or without `mode` all of them, by the
 * lines they share.
 */
export interface Edited {
  readonly layout: Layout;
  readonly mode?: Mode;
}

/**
 * The one mode something edits by itself.
 *
 * @param edited - What is edited
 * @returns The mode, or undefined where it is all of a layout's modes, or no layout with modes
 */
export const oneMode = (edited: Edited | undefined): Place | undefined =>
  edited?.mode === undefined ? undefined : (edited as Place);

/** What a working form is seen as, or undefined where its pages are its views'. */
const seenAs = (config: Raw): Edited | undefined => block(config[HELD])[SEEN] as Edited | undefined;

/**
 * Whether a working form is seen as one mode or a layout's modes together ({@link seenIn}).
 *
 * @param config - The working form
 * @returns `true` where it is
 */
export const isSeen = (config: object): boolean => seenAs(config as Raw) !== undefined;

/**
 * The toolbar with the switcher's list as the layouts now offer it: it names Agenda's modes in the
 * views' words, the one it opens in first, and one left as it was would undo what their own page has
 * just picked.
 */
function offeringAs(from: Raw, before: Raw, now: Raw): Block {
  const says = (own: Raw) => only(block(own.agenda), ['mode', 'modes']);
  if (same(says(before), says(now))) return {};
  const overlay = only(block(block(from.overlay)[HELD]), LAYOUT_KEYS);
  const surface: Surface = { own: now, drawn: now, full: false };
  const { list } = offersOf(surface, overlay, kindOf(from) === 'mixed');
  const toolbar = without(block(from.toolbar), ['view_switcher_layouts']);
  if (list !== undefined) toolbar.view_switcher_layouts = list;
  return from.toolbar === undefined && list === undefined ? {} : { toolbar };
}

/**
 * What a working form is seen as ({@link seenIn}).
 *
 * @param config - The working form
 * @returns The mode, or the layout whose modes are seen together; undefined for neither
 */
export const editedOf = (config: object): Edited | undefined => seenAs(config as Raw);

/** The one mode a working form is seen in. */
const seenPlace = (config: Raw): Place | undefined => oneMode(seenAs(config));

/**
 * The view whose pages edit a mode: the one that draws it, where the editor has a block for it. Year
 * draws its modes without one.
 *
 * @param place - The mode
 * @returns The view, or undefined for a mode no page edits by itself
 */
export const pageViewOf = (place: Place): Types.BlockView | undefined =>
  VIEWS.find((view) => view === viewOf(place));

/** The views whose blocks hold the lines of what is seen: the one that draws a mode, or all of its layout's. */
export const viewsOf = ({ layout, mode }: Edited): ReadonlyArray<Types.BlockView> =>
  VIEWS.filter((view) =>
    (mode === undefined ? modesOf(layout) : [mode]).some(
      (each) => pageViewOf({ layout, mode: each }) === view,
    ),
  );

/** What a page's block holds of the layout, which no mode has a line for: what it opens in, and offers. */
const OF_LAYOUT: ReadonlyArray<string> = ['mode', 'modes', 'start'];

/** What a block seen for all of a layout holds that no block of the YAML's reads for it. */
const OF_BLOCK: ReadonlyArray<string> = [
  ...OF_LAYOUT,
  ...LIST_ONLY,
  ...COLUMN_LIST,
  'lines',
  LANES_SWITCH,
];

/** What a page keeps under another name than the YAML has in the mode's block: Weeks' count. */
const RENAMED = [{ mode: 'weeks', yaml: 'count', page: 'weeks' }] as const;
const renamed = (place: Place, key: string, from: 'yaml' | 'page', to: 'yaml' | 'page') =>
  RENAMED.find((each) => each.mode === place.mode && each[from] === key)?.[to] ?? key;

/**
 * A page's option by its name in one mode's block of the YAML.
 *
 * @param place - The mode
 * @param key - The page's name
 * @returns The YAML's, or undefined where the option is another mode's
 */
export function nameIn(place: Place, key: string): string | undefined {
  const other = RENAMED.find(({ page }) => page === key);
  if (other) return other.mode === place.mode ? other.yaml : undefined;
  return RENAMED.some(({ mode, yaml }) => mode === place.mode && yaml === key) ? undefined : key;
}

/**
 * A mode's lines as its page's block names them. One the page would take for something else, the
 * layout's or another option under the count's name, stays out: it is no line of the page's.
 */
const pageLines = (place: Place, surface: Raw): Map<string, Path> => {
  const { layout, mode } = place;
  const lines = new Map<string, Path>(
    Object.keys(block(at(surface, [layout, mode])))
      .filter((key) => !UNSHOWN.has(key) && !OF_LAYOUT.includes(key) && key !== LANES_SWITCH)
      .map((key) => [renamed(place, key, 'yaml', 'page'), [layout, mode, key]]),
  );
  for (const key of readAlone(place)) {
    if (!lines.has(key) && holds(surface, [layout, key])) lines.set(key, [layout, key]);
  }
  return lines;
};

/** What is drawn before a day that isn't the first, and how many there are: nothing to a Day. */
const DAYS_ALONE: ReadonlyArray<string> = [
  'days_to_show',
  'day_separator_width',
  'day_separator_color',
  'week_separator_width',
  'week_separator_color',
  'month_separator_width',
  'month_separator_color',
];

/**
 * The options of a layout's block that one of its modes alone reads, though every mode's block takes
 * them. Each is one setting with one line, wherever that stands: the page of all modes and the mode's
 * own both show and change it, or one of them would change what nothing draws.
 *
 * @param place - The mode
 * @returns The options
 */
export const readAlone = ({ mode }: Place): ReadonlyArray<string> =>
  mode === 'days' ? DAYS_ALONE : NOTHING;
const NOTHING: ReadonlyArray<string> = [];

/** What only one mode of a layout reads, so all of its modes share no line for it. */
const isOwn = (place: Place, key: string): boolean =>
  LAYOUTS[place.layout].modes[place.mode].own.includes(key) || readAlone(place).includes(key);

/** The mode a view draws that has an option of its page to itself. */
const ownerOf = (layout: Layout, view: Types.BlockView, key: string): Place | undefined =>
  modesOf(layout)
    .map((mode): Place => ({ layout, mode }))
    .find((place) => {
      const name = nameIn(place, key);
      return pageViewOf(place) === view && name !== undefined && isOwn(place, name);
    });

/**
 * The lines a layout's modes share, as the block of one of its views names them, each with where it
 * stands: what one mode alone reads under that mode, the rest for the layout, and List's own for the
 * whole card.
 */
function sharedLines(layout: Layout, view: Types.BlockView, surface: Raw): Map<string, Path> {
  const lines = new Map<string, Path>();
  const take = (path: Path, takes: (key: string) => boolean, of?: Place) => {
    for (const key of Object.keys(block(at(surface, path)))) {
      const name = of ? renamed(of, key, 'yaml', 'page') : key;
      if (!UNSHOWN.has(key) && !OF_LAYOUT.includes(key) && !lines.has(name) && takes(key)) {
        lines.set(name, [...path, key]);
      }
    }
  };
  for (const mode of modesOf(layout)) {
    const place = { layout, mode };
    if (pageViewOf(place) === view) take([layout, mode], (key) => isOwn(place, key), place);
  }
  take([layout], () => true);
  if (view === 'list') take([], (key) => LIST_ONLY.includes(key));
  return lines;
}

/** Where the lines of what is seen stand, as the block of a view names them, and where a new one goes. */
const linesOfSeen = (seen: Edited, view: Types.BlockView, surface: Raw): Map<string, Path> => {
  const place = oneMode(seen);
  return place ? pageLines(place, surface) : sharedLines(seen.layout, view, surface);
};
const homeOfSeen = (seen: Edited, view: Types.BlockView, key: string): Path => {
  const place = oneMode(seen) ?? ownerOf(seen.layout, view, key);
  return place && !readAlone(place).includes(key)
    ? [place.layout, place.mode, renamed(place, key, 'page', 'yaml')]
    : [seen.layout, key];
};

/**
 * A working form as the pages of one mode edit it: the block of the view that draws the mode holds
 * the lines written for that mode, and those alone, so one it doesn't have is inherited, from its
 * layout or the card, whatever mode the card opens in.
 *
 * Or as the pages of a layout two views draw, Agenda, edit all of its modes: both views' blocks hold
 * the lines the modes share, and none a mode sets apart ({@link otherLines} names those). What one
 * mode alone reads stays under it.
 *
 * Read and change it as any working form, then hand it to {@link seenOut}. It is never saved.
 *
 * @param config - The working form, merged with the defaults or as stored
 * @param seen - The mode, one a view draws, or the layout
 * @returns A new working form
 */
export function seenIn<T extends object>(config: T, seen: Edited): T {
  const from = config as Raw;
  const lines = layoutsOf(from);
  // A line for the whole card that List alone reads is List's own on its page, and inherited in a mode.
  const out: Block = { ...from, ...(seen.mode === undefined ? {} : only(lines, LIST_ONLY)) };
  for (const view of viewsOf(seen)) {
    const { key } = OLD_BLOCKS[view];
    const own = [...linesOfSeen(seen, view, lines)].map(([name, path]) => [name, at(lines, path)]);
    const ofLayout = seen.mode === undefined ? only(block(from[key]), OF_LAYOUT) : {};
    delete out[key];
    const now = { ...(Object.fromEntries(own) as Block), ...ofLayout };
    if (!isEmpty(now)) out[key] = now;
  }
  if (seen.layout === 'year') {
    delete out[YEAR_KEY];
    const own = yearLines(lines, seen.mode);
    if (!isEmpty(own)) out[YEAR_KEY] = own;
  }
  out[HELD] = {
    ...only(lines, LAYOUT_KEYS),
    ...only(block(from[HELD]), [EMPTY, NARROW_START, COUNTED]),
    [WAS]: block(from[HELD])[WAS] ?? only(block(from[HELD]), LAYOUT_KEYS),
    [WRITTEN]: block(from[HELD])[WRITTEN] ?? [],
    [SEEN]: seen,
    [UNDER]: only(from, LIST_ONLY),
  };
  return out as T;
}

/**
 * The layouts of a seen form, with what changed of the lines seen in their place. The others stay as
 * written, one no page shows or the card doesn't accept included.
 */
function linesSeen(config: Raw, seen: Edited): Block {
  const rest = without(restOf(writtenFor(config)), ['profiles', 'overlay']);
  const held: Block = { ...rest, ...only(block(config[HELD]), LAYOUT_KEYS) };
  if (seen.layout === 'year') return withYear(held, block(config[YEAR_KEY]), seen.mode);
  let lines = held;
  for (const view of viewsOf(seen)) {
    const before = linesOfSeen(seen, view, held);
    const now = without(block(config[OLD_BLOCKS[view].key]), OF_LAYOUT);
    for (const key of new Set([...before.keys(), ...Object.keys(now)])) {
      const path = before.get(key);
      if (hasOwn(now, key) === (path !== undefined) && path && same(now[key], at(held, path))) {
        continue;
      }
      lines = withLine(lines, path ?? homeOfSeen(seen, view, key), now[key]);
    }
  }
  return lines;
}

/**
 * The working form a change made to a seen one leaves: its lines where the YAML has them, and every
 * page's block read again from there.
 *
 * @param config - A form {@link seenIn} gave, changed or not
 * @returns A new working form, seen as none
 */
export function seenOut<T extends object>(config: T): T {
  const from = config as Raw;
  const seen = seenAs(from);
  if (seen === undefined) return config;
  const own = linesSeen(from, seen);
  const layout = MODE_LAYOUTS.find((each) => each === seen.layout && seen.mode === undefined);
  const page = layout && block(from[MODE_PAGES[layout]]);
  const drawnBy = (lines: Raw) => lines;
  // What the page says of the modes is read against the lines it was made from: a count of days changed
  // since would read as another mode picked.
  const held = from[HELD];
  const was: Surface = {
    own: only(block(held), LAYOUT_KEYS),
    drawn: asRead(held),
    full: false,
  };
  const now = page ? withModes(own, was, drawnBy, layout, page) : own;
  const read = toViews(now);
  const ofYear = seen.layout === 'year' ? [YEAR_KEY] : [];
  const out: Block = {
    ...without(from, [...VIEW_BLOCK_KEYS, ...LIST_ONLY, ...ofYear]),
    ...(layout === 'agenda' && offeringAs(from, own, now)),
    // The mode Agenda opens in is the view it opens in as well.
    ...(layout === 'agenda' && isAgendaView(from.view) && { view: read.view ?? 'list' }),
    ...block(block(from[HELD])[UNDER]),
    ...only(read, [...VIEW_BLOCK_KEYS, ...ofYear]),
    [HELD]: {
      ...without(block(read[HELD]), [EMPTY]),
      ...only(block(from[HELD]), [EMPTY, NARROW_START, WAS]),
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
  const all = seenAs(config)?.layout === 'agenda' && !seen;
  const lines = all ? sharedOf(layoutsOf(config), 'agenda') : layoutsOf(config);
  const of = (view: 'list' | 'column') =>
    viewBlock(
      lines,
      view,
      all ? OLD_BLOCKS[view].place : seen && viewOf(seen) === view ? seen : undefined,
    );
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
  // What a layout opens in, and offers, is in other words there, which a count of days moves while the
  // line stays as it was.
  const { layout } = OLD_BLOCKS[view].place;
  const now = asRead(config[HELD]);
  const words = [
    ['start', 'mode', startOf],
    ['modes', 'modes', pickableOf],
  ] as const;
  const ofModes = words.flatMap(([word, line, read]) => {
    const said = block(config[key])[word];
    const written = at(held, [layout, line]);
    const stands = written !== undefined && same(written, at(now, [layout, line]));
    return stands && same(said ?? null, read(now, now, layout) ?? null) ? [[word, said]] : [];
  });
  const lines = Object.keys(without(block(config[key]), OF_LAYOUT)).flatMap((option) => {
    const path = lineIn(config, [key, option]);
    return holds(held, path) ? [[option, at(held, path)]] : [];
  });
  const all = [...lines, ...ofModes];
  return all.length === 0 ? authored[key] : { ...block(authored[key]), ...Object.fromEntries(all) };
}

/** The configurations {@link drawn} and {@link paged} made, which read as themselves. */
const projected = new WeakSet<object>();
const projections = { drawn: new WeakMap<object, Raw>(), paged: new WeakMap<object, Raw>() };
const layouts = new WeakMap<object, Block>();

/** The layouts of a configuration the editor holds, in v8's shape, over what it writes for all. */
function layoutsOf(config: Raw): Block {
  let known = layouts.get(config);
  if (known === undefined) {
    const seen = seenAs(config);
    known = seen
      ? linesSeen(config, seen)
      : toLayouts(without(writtenFor(config), ['profiles', 'overlay']), config.overlay);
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

/**
 * The same with one view's block alone, or with none, for reading an option of the card there: the
 * others stand as they do in {@link HELD}'s form and say nothing.
 *
 * @param config - The configuration as the editor holds it, merged with the defaults or as stored
 * @param view - The view, or `undefined` for the whole card
 * @returns The configuration to read that view from
 */
export const pagedIn = <T extends object>(config: T, view: Types.EffectiveView | undefined): T =>
  projection(
    config,
    'paged',
    VIEWS.filter((each) => each === view),
  );

function projection<T extends object>(
  config: T,
  as: 'drawn' | 'paged',
  views: ReadonlyArray<Types.BlockView> = VIEWS,
): T {
  if (projected.has(config)) return config;
  const known = projections[as].get(config);
  if (known !== undefined) return known as T;
  if (views.length === 0) return config;
  const from = config as Raw;
  const seen = seenAs(from);
  const place = oneMode(seen);
  const lines = place
    ? layoutsOf(from)
    : seen
      ? sharedOf(layoutsOf(from), seen.layout)
      : as === 'paged'
        ? sharedOf(layoutsOf(from), 'month')
        : layoutsOf(from);
  const out: Block = { ...from };
  for (const view of views) {
    const { key } = OLD_BLOCKS[view];
    const isSeen = seen !== undefined && viewsOf(seen).includes(view);
    // List's page is List's on a card whose Agenda draws its Summary in the same view, too.
    const listed = view === 'list' || (isSeen && !place) ? OLD_BLOCKS[view].place : undefined;
    const drawnIn = isSeen && place ? place : listed;
    const read = readBlock(lines, view, drawnIn);
    // Drawn as one day, a Grid still has the count its other mode shows.
    if (view === 'grid' && !isSeen && placeOf(lines, view).mode === 'day') {
      const days = nearest(lines, OLD_BLOCKS.grid.place, 'days_to_show');
      delete read.days_to_show;
      if (days && days.from !== 'card') read.days_to_show = days.value;
    }
    // What the Day List alone reads is one line on the page of all modes too, though the card has it
    // aside for the small month where another mode is drawn.
    if (view === 'month' && !place && (isSeen || as === 'paged')) {
      Object.assign(read, only(block(read.small), NARROW));
    }
    const own: Block = {
      ...(isSeen ? only(block(from[key]), place ? [] : OF_BLOCK) : block(from[key])),
      ...read,
    };
    // Over an empty line for the whole card, List takes what the day line brings.
    for (const option of view === 'list' ? LINE_DEFAULT_KEYS : []) {
      const line = nearest(lines, drawnIn ?? OLD_BLOCKS.list.place, option);
      if (line?.from !== 'card' || line.value !== null) continue;
      if (hasOwn(BROUGHT, option) && same(from[option], BROUGHT[option]))
        own[option] = from[option];
    }
    if (Object.keys(read).length > 0 || !same(own, block(from[key]))) out[key] = own;
  }
  if (views !== VIEWS) return out as T;
  projections[as].set(config, out);
  projected.add(out);
  return out as T;
}

/** The layouts with one as its pages edit all of its modes, without what a mode says for itself. */
function sharedOf(lines: Raw, layout: Layout): Raw {
  const from = lines[layout];
  if (!isConfigBlock(from)) return lines;
  const shared: Block = { ...from };
  for (const mode of modesOf(layout)) {
    const lines = from[mode];
    if (!isConfigBlock(lines)) continue;
    const own = Object.keys(lines).filter((key) => isOwn({ layout, mode }, key));
    shared[mode] = only(lines, own);
  }
  return { ...lines, [layout]: shared };
}

/**
 * A view's block as the card draws a mode by it: its lines, and what Day has as a built-in value of its
 * own where no line says one (`view.ts` › `DAY_LANE_PX`).
 */
function readBlock(lines: Raw, view: Types.EffectiveView, place = placeOf(lines, view)): Block {
  const read = viewBlock(lines, view, place);
  return place.mode === 'day' && !hasOwn(read, 'min_lane_width')
    ? { ...read, min_lane_width: DAY_LANE_PX }
    : read;
}

/** What the card reads for an option of a view's page, or a part of its `weather`, in one mode. */
function answer(config: Raw, view: Types.EffectiveView, [key, ...rest]: Path): unknown {
  const read = config as unknown as Types.Config;
  if (key === 'weather') return at(layoutWeather(read, view), rest);
  if (key === 'min_days_to_show') return resolveMinDaysToShow(read, view);
  // What only Column List or Summary has, has no default to resolve: a line is what it says.
  const ofMode: ReadonlyArray<string> = [...LIST_SUMMARY_KEYS, ...COLUMN_LIST];
  // Nor has what only Agenda has.
  if (LAYOUTS.agenda.shared.includes(key) && OLD_BLOCKS[view].place.layout === 'agenda') {
    return block(config[OLD_BLOCKS[view].key])[key] || null;
  }
  if (view === 'list' && ofMode.includes(key)) {
    return block(config.list)[key] ?? null;
  }
  if (!VIEW_BLOCKS[view]!.onlyKeys.includes(key)) {
    return normalizeRootValue(key, (resolveEffectiveConfig(read, view) as unknown as Raw)[key]);
  }
  if (view === 'column') return resolveColumnOption(read, key as keyof typeof COLUMN_DEFAULTS);
  if (view === 'grid') return resolveTimeGridOption(read, key as keyof typeof TIME_GRID_DEFAULTS);
  return resolveMonthOption(read, key as keyof typeof MONTH_DEFAULTS);
}

/**
 * The same in every mode of the view's layout, each read as though the layout opened in it. Where a
 * page edits all of them, they are read without lines of their own, which would hide what the page has
 * just been given.
 * Seen in one mode, it is that mode's answer alone.
 */
function answers(config: Raw, view: Types.EffectiveView, path: Path): unknown[] {
  const seen = seenPlace(config);
  if (seen) {
    const { key } = OLD_BLOCKS[view];
    return [answer({ ...config, [key]: readBlock(layoutsOf(config), view, seen) }, view, path)];
  }
  const { layout } = OLD_BLOCKS[view].place;
  const isShared = view === 'month' || seenAs(config)?.layout === layout;
  // Which mode opens and which are offered stand in the layout's block once the form is unseen.
  const from = OF_LAYOUT.includes(path[0]) ? seenOut(config) : config;
  if (path[0] === LANES_SWITCH)
    return [block(config[OLD_BLOCKS[view].key])[LANES_SWITCH] !== false];
  // A mode's own count of days, which a page of all of them leaves out, decides what Grid opens in.
  const every = layoutsOf(from);
  if (path[0] === 'start') return [layoutModes(every, layout).opens];
  // A list says which mode opens as well, where no line names it.
  if (path[0] === 'modes') {
    return [at(every, [layout, 'modes']) ?? null, layoutModes(every, layout).opens];
  }
  const lines = isShared ? sharedOf(every, layout) : every;
  // What one mode has to itself, the count of weeks above all, is asked of that mode.
  const owner = isShared ? ownerOf(layout, view as Types.BlockView, path[0]) : null;
  const modes = owner ? [owner.mode] : modesOf(layout);
  return modes.map((mode) => {
    const drawnAs = pageViewOf({ layout, mode });
    if (drawnAs === undefined) {
      const line = nearest(lines, { layout, mode }, path[0]);
      return line ? at({ line: line.value }, ['line', ...path.slice(1)]) : config[path[0]];
    }
    const opened = { ...lines, [layout]: { ...without(block(lines[layout]), ['modes']), mode } };
    const { key } = OLD_BLOCKS[drawnAs];
    // A line for the whole card that List alone reads stands in its block here ({@link seenIn}).
    const ofCard = drawnAs === 'list' && isShared ? only(block(config[key]), LIST_ONLY) : {};
    const read = { ...ofCard, ...readBlock(opened, drawnAs, { layout, mode }) };
    return answer({ ...config, [key]: read }, drawnAs, path);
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
 * ({@link seenIn}) the line for all of its layout, whichever layout that is, or the one it takes from
 * the mode it draws the same rows as.
 *
 * @param config - The configuration as the editor holds it
 * @param view - The page's view
 * @param key - The option
 * @returns Its value, and that mode where it is one of its lines, or undefined where none reaches the view
 */
export function fromAgenda(
  config: Raw,
  view: Types.EffectiveView | undefined,
  key: string,
): { readonly value: unknown; readonly like?: Place } | undefined {
  const seen = seenPlace(config);
  if (seen && viewOf(seen) === view) {
    const line = shared(config, seen, key);
    if (line?.from === 'like') {
      const mode = LAYOUTS[seen.layout].modes[seen.mode].like!;
      return { value: line.value, like: { layout: seen.layout, mode } };
    }
    return line?.from === 'layout' ? { value: line.value } : undefined;
  }
  if ((view !== 'list' && view !== 'column') || seenAs(config)) return undefined;
  if (homeOf(view, key).length === 2) return undefined;
  const agenda = at(config[HELD], ['agenda']);
  const { place } = OLD_BLOCKS[view];
  const isShared = LAYOUTS.agenda.shared.includes(key);
  if (!isShared && !isDisplayOption(place, key)) return undefined;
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
  if (path[0] === 'overlay' && path.length === 2 && (path[1] === 'mode' || path[1] === 'modes')) {
    return ['overlay', fullLayout(block(raw.overlay)), path[1]];
  }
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
  if (first === YEAR_KEY && key !== undefined) {
    if (key === 'start') return ['year', 'mode'];
    const seen = seenPlace(surface);
    const mode = seen?.layout === 'year' ? seen.mode : undefined;
    return [...(yearLine(block(surface[HELD]), key, mode) ?? ['year', key]), ...deeper];
  }
  const view = VIEWS.find((each) => OLD_BLOCKS[each].key === first);
  if (view === undefined) return path;
  const seen = seenAs(surface);
  const ofLayout = key === 'start' || key === 'modes';
  if (seen && viewsOf(seen).includes(view) && !ofLayout) {
    if (key === undefined) return seen.mode ? [seen.layout, seen.mode] : [seen.layout];
    const lines = linesOfSeen(seen, view, block(surface[HELD]));
    return [...(lines.get(key) ?? homeOfSeen(seen, view, key)), ...deeper];
  }
  if (key === undefined) {
    const { layout, mode } = OLD_BLOCKS[view].place;
    return layout === 'agenda' ? [layout, mode] : [layout];
  }
  const layout = layoutWithModes(view);
  if (layout && key === 'start') return [layout, 'mode'];
  if (layout && key === 'modes') return [layout, 'modes'];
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
 * @param full - Whether the surface is `overlay`, whose page has no field for what Agenda opens in
 * @returns Each line's keys under {@link HELD}, and its value
 */
export function otherLines(
  surface: Raw,
  card?: Raw,
  full = card !== undefined,
): Array<{ path: Path; value: unknown }> {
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
  // The starting layout, the switcher's list and a layout's modes speak for these.
  for (const layout of modesHeldBy(full)) {
    if (startOf(held, drawnFrom, layout) !== undefined) shown.add(`${layout}.mode`);
    if (pickableOf(held, drawnFrom, layout) !== undefined) shown.add(`${layout}.modes`);
  }
  for (const each of ['view', 'views']) shown.add(each);
  // Full size's page says these of the layout it opens in, Grid where it names none.
  if (full) {
    const layout = fullLayout(surface);
    for (const key of ['mode', 'modes']) if (key in surface) shown.add(`${layout}.${key}`);
  }
  if (!full) for (const word of YEAR_LINES.keys()) shown.add(yearLine(held, word)!.join('.'));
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
 * What the YAML says for all of a layout that only one of its modes reads, and says again for that mode,
 * which is then the one read ({@link readAlone}).
 *
 * @param raw - The working form
 * @returns Each line's keys under {@link HELD}, its value, and the mode with the value read instead
 */
export function overruledLines(
  raw: Raw,
): Array<{ path: Path; value: unknown; by: { place: Place; value: unknown } }> {
  const held = block(raw[HELD]);
  const alone: ReadonlyArray<readonly [Place, ReadonlyArray<string>]> = [
    [{ layout: 'time_grid', mode: 'days' }, DAYS_ALONE],
    [{ layout: 'year', mode: 'dates' }, LAYOUTS.year.modes.dates.reads!],
  ];
  return alone.flatMap(([place, keys]) =>
    keys.flatMap((key) => {
      const [all, own] = [
        [place.layout, key],
        [place.layout, place.mode, key],
      ];
      return holds(held, all) && holds(held, own)
        ? [{ path: [HELD, ...all], value: at(held, all), by: { place, value: at(held, own) } }]
        : [];
    }),
  );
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
 * The working form with a layout opening in a mode, at every width: what the preview draws while that
 * mode is edited by itself. Never saved.
 *
 * @param raw - The working form
 * @param place - The mode
 * @returns A new working form
 */
export function openingIn(raw: Raw, { layout, mode }: Place): Block {
  const key = MODE_PAGES[layout as ModePage];
  return { ...without(raw, ['narrow']), [key]: { ...block(raw[key]), start: wordOf(mode) } };
}

/**
 * The configuration as the card draws its layouts, whatever page it is read for: each layout in the mode
 * it opens in, with that mode's own lines, which a page of all of its modes leaves out. To read from,
 * never to write.
 *
 * @param raw - The working form, as stored or as a page sees it
 * @param place - A mode to read its layout in instead
 * @returns The configuration to read
 */
export function asDrawn(raw: Raw, place = seenPlace(raw)): Raw {
  const lines = layoutsOf(raw);
  const out: Block = { ...drawn(seenOut(raw)) };
  for (const view of VIEWS) {
    const read = place && pageViewOf(place) === view ? place : placeOf(lines, view);
    const { key } = OLD_BLOCKS[view];
    if (read === place) out[key] = readBlock(lines, view, place);
    if (read.mode === 'day') out[key] = { ...block(out[key]), days_to_show: 1 };
  }
  return out;
}

/**
 * The card as it opens, with what the mode it opens in says of its own: what its height goes by. To read
 * from, never to write.
 *
 * @param raw - The working form, as stored
 * @returns The configuration to read
 */
export function asOpened(raw: Raw): Raw {
  const lines = layoutsOf(raw);
  return asDrawn(raw, placeOf(lines, openingView(lines)));
}

/**
 * Whether Year ends with its dates, in the mode it opens in.
 *
 * @param raw - The working form, as stored or as a page sees it
 * @returns True where it does
 */
export const yearStops = (raw: Raw): boolean => !yearOptions(layoutsOf(raw)).scrolls;

/**
 * What the card can be brought to show, by its switcher, its mode button or its narrow start.
 *
 * @param raw - The working form, as stored or as a page sees it
 * @returns It
 */
export const reached = (raw: Raw): Reach =>
  reachOf(asOpened(raw) as unknown as Types.Config, layoutsOf(raw), kindOf(raw));

/**
 * The mode a surface opens a layout in, as the card reads it.
 *
 * @param layout - The layout
 * @param surface - The card or `overlay` as the working form holds it
 * @param card - The card, where the surface is `overlay`
 * @returns The mode
 */
export function opensIn(layout: ModePage, surface: Raw, card?: Raw): Mode {
  const drawnFrom =
    card === undefined
      ? asRead(surface[HELD])
      : composed(asRead(card[HELD]), asRead(surface[HELD]));
  return layoutModes(drawnFrom, layout).opens;
}

/**
 * The modes of a layout the card offers, the one it opens in among them.
 *
 * @param layout - The layout
 * @param card - The card as the working form holds it
 * @returns The modes
 */
export const offeredIn = (layout: ModePage, card: Raw): ReadonlyArray<Mode> =>
  layoutModes(asRead(card[HELD]), layout).offered;

/** What a viewer can be brought to see: the card, wide or narrow, and full size where something opens it. */
interface Shown {
  /** Its lines for the layouts, in v8's shape. */
  readonly config: Raw;
  readonly modes: ReadonlyArray<Mode>;
  /** What it says for all of them over the card. */
  readonly own: Raw;
}
const onCard = new WeakMap<Raw, Shown>();
const atFullSize = new WeakMap<Raw, Shown>();

function shownTo(raw: Raw, opensFullSize: boolean): Shown[] {
  let card = onCard.get(raw);
  if (card === undefined) {
    card = { config: asRead(raw[HELD]), modes: reached(raw).modes, own: {} };
    onCard.set(raw, card);
  }
  if (!opensFullSize) return [card];
  let full = atFullSize.get(raw);
  if (full === undefined) {
    const config = composeFullSize(toLayouts(raw));
    const modes = reachableModes(config as unknown as Types.Config, config);
    full = { config, modes, own: block(raw.overlay) };
    atFullSize.set(raw, full);
  }
  return [card, full];
}

/** Whether viewers can be brought to a mode, on the card or at full size. */
export const isReached = (raw: Raw, { mode }: Place, opensFullSize: boolean): boolean =>
  shownTo(raw, opensFullSize).some(({ modes }) => modes.includes(mode));

/**
 * Whether a mode viewers can be brought to takes a line for the whole card where one is written: it has
 * none nearer.
 *
 * @param raw - The working form as stored
 * @param place - The mode
 * @param key - The option, or the group it stands in
 * @param opensFullSize - Whether something on the card opens it full size
 * @returns `true` where it does
 */
export const takesCardLine = (
  raw: Raw,
  place: Place,
  key: string,
  opensFullSize: boolean,
): boolean =>
  shownTo(raw, opensFullSize).some(
    ({ config, modes, own }) =>
      modes.includes(place.mode) &&
      (nearest(config, place, key)?.from ?? 'card') === 'card' &&
      // A group is laid over the card's part by part.
      (!isWritten(own, key) || isConfigBlock(own[key])),
  );

/**
 * Whether a mode takes a line all of its layout's share, and none of its own or of the mode it is like.
 *
 * @param raw - The working form, as a page sees it
 * @param place - The mode
 * @param key - The option, or the group it stands in
 * @returns `true` where it does
 */
export const takesLayoutLine = (raw: Raw, place: Place, key: string): boolean =>
  !['mode', 'like'].includes(nearest(asRead(raw[HELD]), place, key)?.from ?? '');

/**
 * The working form without what its pages say of the layouts' modes, which no view's block has.
 *
 * @param raw - The working form
 * @returns A new working form, to ask the card about and never to save
 */
export const withoutModes = (raw: Raw): Block => ({
  ...raw,
  ...Object.fromEntries(
    [OLD_BLOCKS.list.key, OLD_BLOCKS.grid.key].flatMap((key) =>
      isConfigBlock(raw[key]) ? [[key, without(raw[key], [...OF_LAYOUT, LANES_SWITCH])]] : [],
    ),
  ),
});

/**
 * Every mode a layout of the card can draw, whatever it is said to offer: a count of one day, wherever
 * it stands, leaves Grid its Day alone.
 *
 * @param layout - The layout
 * @param card - The card as the working form holds it
 * @returns The modes
 */
export const everyMode = (layout: Layout, card: Raw): ReadonlyArray<Mode> =>
  drawableModes(asRead(card[HELD]), layout);

/**
 * The mode a layout opens in where no line names one: its own first, or the first of those viewers can
 * pick where that is not among them.
 *
 * @param layout - The layout
 * @param card - The card as the working form holds it
 * @returns The mode
 */
export const opensUnnamed = (layout: ModePage, card: Raw): Mode =>
  layoutModes(withLine(asRead(card[HELD]), [layout, 'mode'], undefined), layout).opens;

/**
 * A mode's name in the editor's strings, the one the card's own menu has: "Day List".
 *
 * @param layout - The layout
 * @param word - The mode, in the word its layout's page has for it
 * @returns The string's key
 */
export const modeNameKey = (layout: Layout, word: string): string =>
  `${MODE_PAGES[layout]}.start.option.${word}.label`;

/**
 * The modes `overlay` names for the layout full size opens in, all of them: those a count of days
 * leaves undrawn and those the editor doesn't know included.
 *
 * @param raw - The working form
 * @returns The list, a known mode in its page's word, or undefined where none is written
 */
export function writtenFullModes(raw: Raw): ReadonlyArray<unknown> | undefined {
  const overlay = block(raw.overlay);
  const layout = fullLayout(overlay);
  const all: ReadonlyArray<unknown> = modesOf(layout);
  return listOf(at(overlay, [HELD, layout, 'modes']))?.map((mode) =>
    all.includes(mode) ? wordOf(mode as Mode) : mode,
  );
}

/**
 * Whether {@link writtenFullModes} names one the editor doesn't know, which only its author can take out.
 *
 * @param raw - The working form
 * @returns True where it does
 */
export function namesUnknownFullMode(raw: Raw): boolean {
  const words: ReadonlyArray<unknown> = modesOf(fullLayout(block(raw.overlay))).map(wordOf);
  return (writtenFullModes(raw) ?? []).some((mode) => !words.includes(mode));
}

/**
 * The mode full size is written to open its layout in, in that layout's words, where its own `modes`
 * leave it out ({@link unopenedStart}).
 *
 * @param raw - The working form
 * @returns What is written, or undefined where full size opens in it, or nothing is
 */
export function unopenedFull(raw: Raw): unknown {
  const { mode } = block(raw.overlay);
  const written = at(raw.overlay, [HELD, fullLayout(block(raw.overlay)), 'mode']);
  return mode === undefined || wordOf(written as Mode) === mode
    ? undefined
    : wordOf(written as Mode);
}
