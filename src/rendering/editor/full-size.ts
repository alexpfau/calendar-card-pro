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

import { toNested } from './profiles';
import { DEFAULT_CONFIG, mergeConfig, toValidNumber } from '../../config/config';
import { overlayConfig, overlayView, pressActionReaches } from '../../config/overlay';
import { fullSizeReachable, resolveTodoSetup } from '../../config/todo-config';
import type * as Types from '../../config/types';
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
  ['days_to_show'],
  ['size'],
  ...FULL_SIZE_TOOLBAR_KEYS.map((key) => ['toolbar', key]),
];

/**
 * What the full-size card's toolbar is read from: the configuration `overlayConfig` makes of the
 * card's `toolbar:` and its `overlay:` block, in the layout the full-size card opens in, which
 * `overlayView` reads as the card does. Nothing else of the card's reaches the full-size toolbar,
 * so only those two are read, and the answer is kept for the pair last asked about, which every
 * form the editor draws asks for again.
 *
 * @param toolbar - The card's `toolbar:`, as stored or merged with the defaults
 * @param overlay - The card's `overlay:`
 * @returns A configuration holding the full-size card's toolbar and layout
 */
export const fullSizeToolbarConfig = memoizeLast(
  (toolbar: unknown, overlay: unknown): Types.Config =>
    ({
      ...overlayConfig({
        ...(toolbar !== undefined && { toolbar }),
        ...(overlay !== undefined && { overlay }),
      }),
      view: overlayView({ overlay } as Pick<Types.Config, 'overlay'>),
    }) as unknown as Types.Config,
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
 * The to-do side of the card as full size opens it, on the configuration `overlayConfig` made. The
 * full-size card takes its lists, its `todos:` block, whether To-dos is offered and the body it
 * starts on from the card that opens it (`OverlayFrame.todos`), never from `overlay:`, and the
 * preview's card is an ordinary one that reads them from its own configuration. So the opener's
 * `todo_lists` and `todos` stand in place of `overlay:`'s, and what the preview's card would read
 * differently is said in its configuration: `todos.view_in: full_size` no longer keeps To-dos from
 * it, and where `overlay.toolbar.view_switcher_layouts` writes no list, `todos` joins the default
 * one (the switcher's order is `VIEWS`', so nothing else moves) where the full-size card offers
 * To-dos (`fullSizeReachable`). A card that starts on To-dos opens full size on it where it is
 * offered, which `start` says; the layout it returns to is put first, as the full-size card's own.
 * A card without lists, and an `overlay:` without either, are handed back as they were.
 *
 * @param raw - The configuration as stored
 * @param config - What `overlayConfig` made of it
 * @returns The configuration, and `'todos'` where the preview starts on the To-dos view
 */
function withOpenersTodos(
  raw: Readonly<Record<string, unknown>>,
  config: Record<string, unknown>,
): { readonly config: Record<string, unknown>; readonly start?: 'todos' } {
  const overlay = isConfigBlock(raw.overlay) ? raw.overlay : {};
  const names = ['todo_lists', 'todos'] as const;
  if (!names.some((name) => name in raw || name in overlay)) return { config };
  const out: Record<string, unknown> = { ...config };
  for (const name of names) {
    // A card of profiles holds its lists under them, which `config` carries already.
    if (name === 'todo_lists' && Array.isArray(out.profiles)) continue;
    if (name in raw) out[name] = raw[name];
    else delete out[name];
  }
  const opener = mergeConfig(
    DEFAULT_CONFIG as unknown as Record<string, unknown>,
    raw as Record<string, unknown>,
  ) as unknown as Types.Config;
  const setup = resolveTodoSetup(raw, opener);
  // A lists-only opener's full-size card always draws its to-dos, whatever layouts its switcher
  // writes (backlog item 641), and so does this preview's card, which holds the lists alone.
  if (setup.kind !== 'mixed') return { config: out };

  const toolbar = isConfigBlock(overlay.toolbar) ? overlay.toolbar : {};
  const authored = Array.isArray(toolbar.view_switcher_layouts);
  const reachable = authored
    ? (toolbar.view_switcher_layouts as unknown[]).includes('todos')
    : fullSizeReachable(opener, setup);
  if (isConfigBlock(out.todos) && out.todos.view_in === 'full_size') {
    out.todos = { ...out.todos, view_in: 'card' };
  }
  const start = reachable && setup.startsOnTodos ? 'todos' : undefined;
  const outToolbar = isConfigBlock(out.toolbar) ? out.toolbar : {};
  const list = Array.isArray(outToolbar.view_switcher_layouts)
    ? (outToolbar.view_switcher_layouts as unknown[])
    : [];
  const view = overlayView(raw as Pick<Types.Config, 'overlay'>);
  const named = [
    ...(start ? [view] : []),
    ...list.filter((entry) => !start || entry !== view),
    ...(reachable && !authored ? ['todos'] : []),
  ];
  out.toolbar = { ...outToolbar, view_switcher_layouts: named };
  return { config: out, ...(start && { start }) };
}

/**
 * What the preview draws on Full-Size Settings: the card as full size opens it (`overlayConfig`),
 * with the to-do lists and the body it opens from the card (`withOpenersTodos`), in the layout it
 * opens in, at the height it takes there with nothing to fill. Close is not drawn: that takes the
 * overlay's frame, which makes the card fill a height the editor's preview never gives it, and
 * measured in Home Assistant's dialog it drew the card 141 px tall. Kept for the configuration
 * last asked about, so the preview is configured once per change.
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
  } => ({
    view: overlayView(raw as Pick<Types.Config, 'overlay'>),
    // Built from the card as written, its calendars and lists under their profiles; the opener's
    // to-do side is read from the editor's working form, whose lists stand flat as the card's do.
    ...withOpenersTodos(raw, overlayConfig(toNested(raw))),
  }),
);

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
  // How large the overlay is drawn is its own, never the card's (`overlaySize`).
  if (path.length === 1 && path[0] === 'size') return 'default';
  const held = atPath(raw, path);
  if (held === undefined || path[0] === FULL_SIZE_KEY) {
    return atPath(cardOnly(raw), path) === undefined ? 'card' : 'default';
  }
  const press = path.length === 1 ? pressActionReaches(path[0], held) : undefined;
  return (press ?? reaches(path)) ? 'card' : 'default';
}

/**
 * The layouts whose own value for an option `overlay:` holds in their block, and the value: Grid's
 * three days under `overlay.time_grid`. Only a layout that keeps its own copy of the option.
 *
 * @param raw - The configuration as stored
 * @param path - The option's path inside `overlay:`, a top-level option
 * @returns The layouts in the card's order, each with its value
 */
export function fullSizeLayoutsOwn(
  raw: Readonly<Record<string, unknown>>,
  path: ReadonlyArray<string>,
): ReadonlyArray<{ readonly view: Types.EffectiveView; readonly value: unknown }> {
  if (path.length !== 1) return [];
  const block = raw[FULL_SIZE_KEY];
  return VIEWS.flatMap((view) => {
    const blockKey = viewBlockFor(view)?.blockKey;
    if (blockKey === undefined || routeForKey(path[0], view) !== 'block') return [];
    const value = atPath(block, [blockKey as string, path[0]]);
    return value === undefined ? [] : [{ view, value }];
  });
}

/** What the full-size card opens with, as the lines leading to its page name it. */
export interface FullSizeSummary {
  readonly view: Types.EffectiveView;
  readonly days: number;
}

/**
 * What the full-size card opens with: its layout, and the days its List, Columns and Grid show.
 *
 * @param raw - The configuration as stored
 * @returns The summary
 */
export function fullSizeSummary(raw: Readonly<Record<string, unknown>>): FullSizeSummary {
  const config = overlayConfig(raw);
  // Read as the card reads it: a count below one, or none, is the card's default.
  const days = toValidNumber(config.days_to_show, 1) ?? DEFAULT_CONFIG.days_to_show;
  return {
    view: overlayView(raw as Pick<Types.Config, 'overlay'>),
    days: Math.floor(days),
  };
}
