/**
 * The Full-Size Settings page's model (`pages.ts` › `full_size`): where each value the card opens
 * full size with comes from, the layouts whose own count the `overlay:` block holds, and what the
 * lines leading to the page say. DOM-free, so the tests call it directly.
 *
 * Every answer is read through `config/overlay.ts` › `overlayConfig`, which builds the configuration
 * the full-size card is given, so nothing here restates a default: Grid, seven days and the toolbar
 * are whatever `OVERLAY_DEFAULTS` says. The lines the block holds beyond this page's own settings
 * are `audit.ts` › `fullSizeLines`, since Stored Settings already walks a card-shaped block.
 */

import {
  HELD,
  fromAgenda,
  inheritedLayouts,
  modeNameKey,
  withoutLines,
  wordOf,
} from './layout-lines';
import { toNested, toWorking } from './profiles';
import { interpolate } from './strings';
import { SWITCHER_LAYOUTS, type SwitcherLayout, switcherLayout } from './workspace';
import {
  DEFAULT_CONFIG,
  asksForToolbar,
  mergeConfig,
  resolveToolbar,
  toValidNumber,
} from '../../config/config';
import { UI } from '../../config/constants';
import { overlayConfig, overlayView, pressActionReaches } from '../../config/overlay';
import { resolveTodoSetup } from '../../config/todo-config';
import type * as Types from '../../config/types';
import { LAYOUT_NAMES, type Place, VIEW_NAMES, modesOf, viewOf } from '../../config/v8/layouts';
import { composeFullSize } from '../../config/v8/overlay';
import { kindOf, layoutModes, nearest, readStarts } from '../../config/v8/resolve';
import { openingView, placeOf } from '../../config/v8/runtime';
import type { Layout, Mode, View } from '../../config/v8/types';
import { routeForKey, viewBlockFor } from '../../config/view';
import { VIEWS } from '../../config/views';
import { isConfigBlock, memoizeLast } from '../../utils/helpers';

/** The card option holding the full-size card's own options. */
export const FULL_SIZE_KEY = 'overlay';

/**
 * Where a value the full-size card uses comes from: set in `overlay:`; the full-size card's own
 * (`OVERLAY_DEFAULTS`, what it assumes, or the built-in default of an option it leaves out of the
 * card's); or the card's, which reaches it unchanged.
 */
export type FullSizeSource = 'set' | 'default' | 'card';

/**
 * The full-size card's toolbar settings the page edits, by their key inside `overlay.toolbar`:
 * Show Toolbar, and every built-in control the card's own toolbar offers with its qualifiers and
 * its size, the Sidebar Button on a card with lists among them, but Open Full Size, which the
 * full-size card never draws. Its own buttons stay YAML's.
 */
export const FULL_SIZE_TOOLBAR_KEYS: ReadonlyArray<string> = [
  'show',
  'todos',
  'legend',
  'add_event',
  'view_switcher',
  'mode_button',
  'view_switcher_layouts',
  'reset',
  'refresh',
  'search',
  'navigation',
  'size',
];

/** The page's own settings, by their path inside `overlay:`. */
export const FULL_SIZE_PATHS: ReadonlyArray<ReadonlyArray<string>> = [
  ['view'],
  ['mode'],
  ['modes'],
  ['days_to_show'],
  ['day_tap_action'],
  ['size'],
  ...FULL_SIZE_TOOLBAR_KEYS.map((key) => ['toolbar', key]),
];

/**
 * The view that draws what full size opens in: Grid where nothing names a layout, and Year, which v7
 * never had (`config/overlay.ts` › `overlayView`).
 *
 * @param config - The configuration as the editor holds it
 * @returns The view
 */
export function fullSizeView(config: { readonly [FULL_SIZE_KEY]?: unknown }): Types.EffectiveView {
  const own = config[FULL_SIZE_KEY];
  const isYear = isConfigBlock(own) && own.view === 'year';
  return isYear ? 'year' : overlayView(config as Pick<Types.Config, 'overlay'>);
}

/**
 * What the full-size card's toolbar is read from: the configuration `overlayConfig` makes of the
 * card's `toolbar:` and its `overlay:` block, in the layout the full-size card opens in, which
 * `overlayView` reads as the card does, and the layouts the card's own modes of Agenda leave it
 * where `overlay:` names none. Nothing else of the card's reaches the full-size toolbar, so only
 * those are read, and the answer is kept for the ones last asked about, which every form the editor
 * draws asks for again.
 *
 * @param config - The configuration as the editor holds it, as stored or merged with the defaults
 * @returns A configuration holding the full-size card's toolbar and layout
 */
export const fullSizeToolbarConfig = (config: Readonly<Types.Config>): Types.Config =>
  toolbarConfigOf(
    config.toolbar,
    config.overlay,
    (config as unknown as Record<string, unknown>)[HELD],
  );

const toolbarConfigOf = memoizeLast(
  (toolbar: unknown, overlay: unknown, held: unknown): Types.Config => {
    const full = overlayConfig({
      ...(toolbar !== undefined && { toolbar }),
      ...(overlay !== undefined && { overlay }),
    });
    const layouts = inheritedLayouts(held, overlay);
    return {
      ...full,
      ...(layouts && {
        toolbar: { ...(full.toolbar as object | undefined), view_switcher_layouts: layouts },
      }),
      view: fullSizeView({ overlay }),
    } as unknown as Types.Config;
  },
);

/** A string no configuration holds, so a value that reaches the full-size card is told apart. */
const PROBE = '\u0000full-size-probe';

/**
 * A value at a path, through nested blocks.
 *
 * @param value - Where to start
 * @param path - Keys, outermost first
 * @returns The value, or `undefined` where a step is missing or no block
 */
function atPath(value: unknown, path: ReadonlyArray<string>): unknown {
  let at = value;
  for (const key of path) {
    if (!isConfigBlock(at)) return undefined;
    at = at[key];
  }
  return at;
}

/**
 * A copy with one value set at a path, the blocks on the way copied rather than changed.
 *
 * @param value - The configuration
 * @param path - Keys, outermost first
 * @param set - The value
 * @returns The copy
 */
function withPath(
  value: Readonly<Record<string, unknown>>,
  path: ReadonlyArray<string>,
  set: unknown,
): Record<string, unknown> {
  const [key, ...rest] = path;
  const inner = value[key];
  return {
    ...value,
    [key]: rest.length === 0 ? set : withPath(isConfigBlock(inner) ? inner : {}, rest, set),
  };
}

/**
 * The path inside `overlay:` a field writes, or `undefined` for a field outside it.
 *
 * @param field - A field: its enclosing data keys and its name
 * @param field.dataPath - Its enclosing data keys
 * @param field.node - Its schema node
 * @param field.node.name - Its name
 * @returns The path, outermost first
 */
export function fullSizePath(field: {
  readonly dataPath: ReadonlyArray<string>;
  readonly node: { readonly name: string };
}): ReadonlyArray<string> | undefined {
  return field.dataPath[0] === FULL_SIZE_KEY
    ? [...field.dataPath.slice(1), field.node.name]
    : undefined;
}

/**
 * The card opened full size, as the card composes it (`config/v8/overlay.ts`), in the editor's
 * working form. Its lists, what they do and what they show are the card's, never `overlay:`'s.
 *
 * @param raw - The editor's working form
 * @returns The full-size card's configuration
 */
export const fullSizeCard = (raw: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  toWorking(composeFullSize(toNested(raw)));

/**
 * Whether full size offers the To-dos view, read as the card reads it when it opens full size
 * (`calendar-card-pro.ts` › `_overlayTodos`), for a card with lists and a calendar.
 *
 * @param raw - The opener, in the editor's working form
 * @param full - The card opened full size, where the caller has it
 * @returns `true` where it does
 */
export function fullSizeOffersTodos(
  raw: Readonly<Record<string, unknown>>,
  full: Readonly<Record<string, unknown>> = composeFullSize(toNested(raw)),
): boolean {
  return readStarts(full, 'mixed').offered.includes('todos');
}

/**
 * Whether a card opens full size on the To-dos view: one that starts on it, where full size offers it.
 *
 * @param raw - The opener, in the editor's working form
 * @param full - The card opened full size, where the caller has it
 * @returns `true` where it does
 */
export function fullSizeStartsOnTodos(
  raw: Readonly<Record<string, unknown>>,
  full: Readonly<Record<string, unknown>> = composeFullSize(toNested(raw)),
): boolean {
  const opener = mergeConfig(
    DEFAULT_CONFIG as unknown as Record<string, unknown>,
    raw as Record<string, unknown>,
  ) as unknown as Types.Config;
  return fullSizeOffersTodos(raw, full) && resolveTodoSetup(raw, opener).startsOnTodos;
}

/**
 * The full-size card with Month's own height given to its small month, which is as tall as it was: a list
 * under a small month goes on in a height it was given, as full size is, and the preview's card has no
 * overlay's frame to tell it.
 *
 * @param full - The composed card, in v8's shape
 * @returns The configuration the preview's card is handed
 */
function asOpened(full: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const month = isConfigBlock(full.month) ? full.month : {};
  const list = isConfigBlock(month.day_list) ? month.day_list : {};
  const merged = mergeConfig(DEFAULT_CONFIG as unknown as Record<string, unknown>, { ...full });
  const toolbar = asksForToolbar(merged as unknown as Types.Config);
  const height = UI.MONTH_CARD_HEIGHT[toolbar ? 'toolbar' : 'plain'];
  return { ...full, month: { ...month, day_list: { ...list, narrow_card_height: height } } };
}

/**
 * What the preview draws on Full-Size Settings: the card as full size opens it (`fullSizeCard`), in
 * the layout it opens in, at the height it takes there with nothing to fill. A card that starts on
 * To-dos opens full size on it where full size offers it, which `start` says; the layout To-dos
 * leads back to, the first the switcher's list names, is then the one full size opens in. Close is
 * not drawn: that takes the overlay's frame, which makes the card fill a height the editor's preview
 * never gives it, and measured in Home Assistant's dialog it drew the card 141 px tall. Kept for the
 * configuration last asked about, so the preview is configured once per change.
 *
 * @param raw - The editor's working form (`profiles.ts` › `toWorking`)
 * @returns The layout, the configuration the preview's card is handed, and `start` where it
 *   starts on the To-dos view
 */
export const fullSizePreview = memoizeLast(
  (
    raw: Readonly<Record<string, unknown>>,
  ): {
    readonly view: Types.EffectiveView;
    readonly config: Record<string, unknown>;
    readonly start?: 'todos';
  } => {
    const view = fullSizeView(raw);
    const full = composeFullSize(toNested(raw));
    if (!fullSizeStartsOnTodos(raw, full)) {
      return { view, config: toWorking(asOpened(full)) };
    }
    const views = Array.isArray(full.views) ? (full.views as unknown[]) : VIEW_NAMES;
    const first = { ...full, views: [...new Set([full.view, ...views])] };
    return { view, config: toWorking(asOpened(first)), start: 'todos' };
  },
);

/**
 * The layouts full size can show that count days: the one it opens in, and those its Layout Switcher
 * offers. Month draws its weeks and Year its months, so with those alone Days To Show does nothing.
 *
 * @param config - The configuration as the editor holds it
 * @returns The layouts, in the switcher's order
 */
export function fullSizeCounts(config: Readonly<Types.Config>): ReadonlyArray<SwitcherLayout> {
  const start = switcherLayout(fullSizeView(config));
  const { show, viewSwitcher, switcherViews } = resolveToolbar(fullSizeToolbarConfig(config));
  const offered = show && viewSwitcher ? switcherViews.map(switcherLayout) : [];
  return SWITCHER_LAYOUTS.filter(
    (each) => (each === 'agenda' || each === 'grid') && (each === start || offered.includes(each)),
  );
}

/** The full-size card's configuration without `overlay:`, by the configuration it is built from. */
const withoutOwn = new WeakMap<object, Record<string, unknown>>();

/**
 * The configuration the full-size card would be given from the card's own options alone, without
 * its `overlay:` block. Kept for each stored configuration, which a page asks about once for every
 * full-size setting it draws.
 *
 * @param raw - The configuration as stored
 * @returns The full-size card's configuration, `overlay:` left out
 */
function cardOnly(raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  let known = withoutOwn.get(raw);
  if (known === undefined) {
    const card: Record<string, unknown> = { ...raw };
    delete card[FULL_SIZE_KEY];
    withoutOwn.set(raw, (known = overlayConfig(card)));
  }
  return known;
}

/** Whether the card's own value at a path reaches the full-size card, by the path. */
const reaching = new Map<string, boolean>();

/**
 * Whether a value the card holds at a path reaches the full-size card, which a probe value set in
 * its place tells. The path alone decides: the card holds a block at every step of it, and what
 * `overlayConfig` leaves out or puts in its place is named by path (`OVERLAY_DEFAULTS`, the sizes,
 * the compact limits, the day count, the overlay action), so the answer is kept by path. The press
 * actions are the exception, decided by their value (`pressActionReaches`), and are not asked here.
 *
 * @param path - The path inside the card
 * @returns `true` where the card's value comes through
 */
function reaches(path: ReadonlyArray<string>): boolean {
  const key = path.join('\u0000');
  let known = reaching.get(key);
  if (known === undefined) {
    known = atPath(overlayConfig(withPath({}, path, PROBE)), path) === PROBE;
    reaching.set(key, known);
  }
  return known;
}

/**
 * Where the value the full-size card uses at a path comes from. Set where `overlay:` holds one.
 * Otherwise the full-size card's own where the card holds none and the full-size card has one
 * anyway, or where the card's own would not reach it (`reaches`, or for a press action its value,
 * `pressActionReaches`); else the card's.
 *
 * @param raw - The configuration as stored
 * @param path - The path inside `overlay:`
 * @returns The source
 */
export function fullSizeSource(
  raw: Readonly<Record<string, unknown>>,
  path: ReadonlyArray<string>,
): FullSizeSource {
  const own = atPath(raw[FULL_SIZE_KEY], path);
  if (own !== undefined && own !== null && own !== '') return 'set';
  // A day's tap written as nothing does nothing there.
  if (own === null && path.join() === 'day_tap_action') return 'set';
  // How large the overlay is drawn is its own, never the card's (`overlaySize`).
  if (path.length === 1 && path[0] === 'size') return 'default';
  const held = atPath(raw, path);
  // The mode button comes with the full-size card's own switcher, unless the card sets it.
  if (path.join('.') === 'toolbar.mode_button' && typeof held !== 'boolean') return 'default';
  if (held === undefined || path[0] === FULL_SIZE_KEY) {
    return atPath(cardOnly(raw), path) === undefined ? 'card' : 'default';
  }
  const press = path.length === 1 ? pressActionReaches(path[0], held) : undefined;
  return (press ?? reaches(path)) ? 'card' : 'default';
}

/**
 * The layouts whose own value for an option `overlay:` holds in their block, or for all of Agenda,
 * and the value: Grid's three days under `overlay.time_grid`. Only a layout that keeps its own copy of the option.
 *
 * @param raw - The configuration as stored
 * @param path - The option's path inside `overlay:`, a top-level option
 * @returns The layouts in the card's order, each with its value
 */
export function fullSizeLayoutsOwn(
  raw: Readonly<Record<string, unknown>>,
  path: ReadonlyArray<string>,
): ReadonlyArray<{
  readonly view: Types.EffectiveView;
  readonly place?: Place;
  readonly value: unknown;
}> {
  if (path.length !== 1) return [];
  const block = raw[FULL_SIZE_KEY];
  // Column List and Summary draw in List's view, with lines of their own.
  const ofModes = (['column_list', 'summary'] as const).flatMap((mode) => {
    const place = { layout: 'agenda', mode } as const;
    const value = atPath(block, [HELD, 'agenda', mode, path[0]]);
    return value === undefined ? [] : [{ view: viewOf(place)!, place, value }];
  });
  const layouts = VIEWS.flatMap((view) => {
    const blockKey = viewBlockFor(view)?.blockKey;
    if (blockKey === undefined || routeForKey(path[0], view) !== 'block') return [];
    const value =
      atPath(block, [blockKey as string, path[0]]) ??
      (isConfigBlock(block) ? fromAgenda(block, view, path[0])?.value : undefined);
    return value === undefined ? [] : [{ view, value }];
  });
  return [...ofModes, ...layouts];
}

/** What the full-size card opens with, as the lines leading to its page name it. */
export interface FullSizeSummary {
  readonly view: Types.EffectiveView;
  /** The layout, and the mode it opens in. */
  readonly place: Place;
  readonly days: number;
}

/**
 * What the full-size card opens with: its layout, and the days its List, Columns and Grid show.
 *
 * @param raw - The configuration as stored
 * @returns The summary
 */
export function fullSizeSummary(raw: Readonly<Record<string, unknown>>): FullSizeSummary {
  const full = composeFullSize(toNested(raw));
  const { layout } = placeOf(full, openingView(full));
  const place: Place = { layout, mode: layoutModes(full, layout).opens };
  // Read as the card reads it: a count below one, or none, is the card's default.
  const count = nearest(full, place, 'days_to_show')?.value ?? overlayConfig(raw).days_to_show;
  const days = toValidNumber(count, 1) ?? DEFAULT_CONFIG.days_to_show;
  return {
    view: fullSizeView(raw),
    place,
    // One day is a mode of Grid's, whatever the count for every layout says.
    days: place.mode === 'day' ? 1 : Math.floor(days),
  };
}

/**
 * Where full size opens with no mode of its own for the layout it opens in: what Same as the Layout
 * comes to there. The modes full size offers and its days have their say, so it need not be the mode
 * the layout opens in on the card.
 *
 * @param raw - The configuration as stored
 * @returns The layout and that mode
 */
export function fullSizeSamePlace(raw: Readonly<Record<string, unknown>>): Place {
  const { layout } = fullSizeSummary(raw).place;
  return fullSizeSummary(withoutLines(raw, [[FULL_SIZE_KEY, layout, 'mode']])).place;
}

/**
 * The layouts full size can show, and To-dos: the one it opens in, and those its Layout Switcher offers
 * where it draws one.
 *
 * @param raw - The configuration as stored
 * @param full - The card opened full size, as the card composes it
 * @returns The entries, by their names in the YAML
 */
function fullSizeEntries(
  raw: Readonly<Record<string, unknown>>,
  full: Readonly<Record<string, unknown>>,
): ReadonlyArray<View> {
  const { show, viewSwitcher } = resolveToolbar(
    fullSizeToolbarConfig(raw as unknown as Types.Config),
  );
  const { under, offered } = readStarts(full, kindOf(full));
  return show && viewSwitcher ? offered : [under];
}

/**
 * The mode full size draws a layout in, however it gets there.
 *
 * @param raw - The configuration as stored
 * @param layout - The layout
 * @returns The mode, or undefined where full size never shows the layout
 */
export function fullSizeModeOf(
  raw: Readonly<Record<string, unknown>>,
  layout: Layout,
): Mode | undefined {
  const full = composeFullSize(toNested(raw));
  return fullSizeEntries(raw, full).includes(layout) ? layoutModes(full, layout).opens : undefined;
}

/**
 * A line of `overlay` for the mode a layout opens in, or those viewers can pick there, in words:
 * "Viewers Can Pick in Month", "Weeks, Day List".
 *
 * @param line - The line, by its path in the YAML
 * @param t - The editor's strings
 * @returns Its label and value, or undefined for any other line
 */
export function fullSizeModeWords(
  { text, value }: { readonly text: string; readonly value: unknown },
  t: (key: string) => string,
): { readonly label: string; readonly value: string } | undefined {
  const [first, key, member, ...deeper] = text.split('.');
  const layout = LAYOUT_NAMES.find((each) => each === key);
  if (first !== FULL_SIZE_KEY || layout === undefined || deeper.length > 0) return undefined;
  if (member !== 'mode' && member !== 'modes') return undefined;
  const all = modesOf(layout);
  const known = (mode: unknown) => all.find((each) => each === mode || wordOf(each) === mode);
  const nameOf = (mode: unknown): string => {
    const each = known(mode);
    return each === undefined
      ? interpolate(t('value.from_yaml'), { value: String(mode) })
      : t(modeNameKey(layout, wordOf(each)));
  };
  const list: ReadonlyArray<unknown> = Array.isArray(value) ? value : [value];
  const isEvery =
    member === 'modes' &&
    list.length === all.length &&
    all.every((each) => list.map(known).includes(each));
  return {
    label: interpolate(t('audit.in_layout'), {
      label: t(`overlay.${member}`),
      layout: t(`view.option.${layout === 'time_grid' ? 'grid' : layout}.label`),
    }),
    value: isEvery ? t('summary.all_modes') : list.map(nameOf).join(', '),
  };
}
