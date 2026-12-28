/**
 * One mode at a time: a layout's topics edit all of its modes, or one of them by itself, which the
 * bar at a topic's top says and switches (`views/mode-bar.ts`).
 *
 * The place carries the mode (`navigation.ts` › `Route`), and `SchemaCtx.place` hands it to every
 * form, reset and word of a page, which read and write the editor's state as that mode sees it
 * (`one-mode.ts`). This says which scopes have the bar, what each mode is called and which settings
 * one can hold for itself.
 *
 * DOM-free.
 */

import { type IndexedField, parseFieldId } from './field-index';
import * as LayoutLines from './layout-lines';
import {
  type Edited,
  LANES_SWITCH,
  YEAR_KEY,
  pageViewOf,
  readAlone,
  wordOf,
  yearReaders,
} from './layout-lines';
import { YEAR_PAGES } from './pages';
import type { PageId } from './pages';
import { destination } from './routing';
import { type EditorWorkspace, LAYOUT_GROUPS, type Scope } from './workspace';
import { LAYOUTS, OLD_BLOCKS, type Place, appliesToMode, modesOf } from '../../config/v8/layouts';
import type { Layout, Mode } from '../../config/v8/types';

/** The scopes whose topics have the bar, each with its layout. */
const BAR_SCOPES: Partial<Record<Scope, Layout>> = {
  agenda: 'agenda',
  grid: 'time_grid',
  month: 'month',
};

/** The scopes whose topics have the bar, in the switcher's order. */
export const MODE_SCOPES = Object.keys(BAR_SCOPES) as ReadonlyArray<Scope>;

/**
 * What a mode never reads though its layout has it, beyond `config/v8/layouts.ts`: nothing in
 * Month's Day List draws a Wide Month's day.
 */
export const UNREAD_IN_MODE: Readonly<Record<string, ReadonlyArray<string>>> = {
  // One day has nothing between days, and is one whatever the count says.
  day: readAlone({ layout: 'time_grid', mode: 'days' }),
  // A column's dates stand at its top, where its next day may run on from.
  column_list: ['date_vertical_alignment'],
  day_list: ['multiday_banners', 'min_day_width', 'cell_event_font_size', 'cell_time_font_size'],
};

/**
 * The lines a layout's page says of its modes together that hold on one mode's page too, with the
 * modes; the others are left out there.
 */
const SAYS_OF: Readonly<Record<string, ReadonlyArray<string>>> = {
  'heading_today.month_note': ['day_list'],
};

/**
 * Whether a line a layout's page has for itself holds on the page being drawn.
 *
 * @param key - The line's string key
 * @param place - The one mode edited, if any
 * @returns `true` on the page of all modes, and on the pages of the modes it speaks of
 */
export const saysOf = (key: string, place: Place | undefined): boolean =>
  place === undefined || SAYS_OF[key]?.includes(place.mode) === true;

/**
 * Whether a narrow card draws another mode in this one's place, by that one's settings: Full Month and
 * Weeks give way to the Day List (`config/v8/runtime.ts` › `viewBlock`), and Year opens in Dates rather
 * than its Planner until somebody asks for that.
 *
 * @param place - The mode
 * @returns `true` where it does
 */
export const hasNarrowForm = ({ layout, mode }: Place): boolean =>
  (layout === 'month' && mode !== 'day_list') || (layout === 'year' && mode === 'planner');

/** Whether a mode is the one drawn in another's place on a card too narrow for that one. */
export const isNarrowFormOf = (drawn: Place, place: Place): boolean =>
  hasNarrowForm(place) &&
  drawn.layout === place.layout &&
  drawn.mode === (place.layout === 'year' ? 'dates' : 'day_list');

/** What a layout's page holds of the layout alone, whatever mode is edited. */
const OF_LAYOUT: ReadonlySet<string> = new Set(['start', 'modes', 'mode', LANES_SWITCH]);

/**
 * The modes a scope's topics can edit by themselves, in the mode menu's order.
 *
 * @param scope - The scope
 * @returns The modes, none for a scope without the bar
 */
export const placesIn = (scope: Scope | undefined): ReadonlyArray<Place> =>
  (scope && PLACES.get(scope)) ?? NONE;

/**
 * The modes of a layout its topics can edit by themselves.
 *
 * @param layout - The layout
 * @returns The modes, in the mode menu's order
 */
export const placesOf = (layout: Layout): ReadonlyArray<Place> =>
  layout === 'year'
    ? YEAR_PLACES
    : MODE_SCOPES.flatMap(placesIn).filter((place) => place.layout === layout);

/**
 * The modes a page can edit by themselves: those of the layout it is open in, or Year's on its own page,
 * which is in none.
 *
 * @param page - The page
 * @param scope - The layout it is open in
 * @returns The modes, none for a page without the bar
 */
export const placesOn = (page: PageId, scope: Scope | undefined): ReadonlyArray<Place> =>
  YEAR_PAGES.has(page) ? YEAR_PLACES : placesIn(scope);

/** One object per mode, and one for all of a layout: what a page is built from is compared by it. */
const PLACES: ReadonlyMap<Scope, ReadonlyArray<Place>> = new Map(
  (Object.entries(BAR_SCOPES) as [Scope, Layout][]).map(([scope, layout]) => [
    scope,
    modesOf(layout).map((mode) => ({ layout, mode })),
  ]),
);
const NONE: ReadonlyArray<Place> = [];
const YEAR_PLACES: ReadonlyArray<Place> = modesOf('year').map((mode) => ({ layout: 'year', mode }));

/**
 * The layouts whose page of all modes is seen as such (`one-mode.ts`), by the lines the modes share.
 * Month's block holds those already.
 */
export const SEEN_TOGETHER: Partial<Record<Scope, Edited>> = {
  agenda: { layout: 'agenda' },
  grid: { layout: 'time_grid' },
};

/**
 * A scope's mode by its name.
 *
 * @param scope - The scope
 * @param mode - The mode's name, as the YAML has it
 * @returns The mode, or undefined where the scope has no bar or no such mode
 */
export const placeIn = (scope: Scope | undefined, mode: Mode | undefined): Place | undefined =>
  placesIn(scope).find((place) => place.mode === mode);

/**
 * What a scope's page edits: the one mode it names, or all of Agenda's or Grid's together
 * (`one-mode.ts`). Undefined where the page's block is the scope's own lines already.
 *
 * @param scope - The scope
 * @param mode - The mode, where the page edits one by itself
 * @returns What it edits
 */
export const editedIn = (scope: Scope | undefined, mode: Mode | undefined): Edited | undefined =>
  placeIn(scope, mode) ?? (scope && SEEN_TOGETHER[scope]);

/**
 * The one mode a page is open in, by its name.
 *
 * @param route - The page, the layout it is open in and the mode's name
 * @returns The mode, or undefined for the page of all of them
 */
export const placeOn = (route: {
  readonly page: PageId;
  readonly scope?: Scope;
  readonly mode?: Mode;
}): Place | undefined =>
  placesOn(route.page, route.scope).find((place) => place.mode === route.mode);

/**
 * The workspace a mode's settings are built in: the view's that draws it, and for Year, which has none,
 * the one the whole card's pages have.
 *
 * @param place - The mode
 * @returns The workspace
 */
export const workspaceOf = (place: Place): EditorWorkspace => pageViewOf(place) ?? 'shared';

/**
 * A mode's name in the editor's strings, the one the card's own menu has: "Day List".
 *
 * @param place - The mode
 * @returns The string's key
 */
export const modeNameKey = ({ layout, mode }: Place): string =>
  LayoutLines.modeNameKey(layout, wordOf(mode));

/** Weeks' count has another name in Month's page, whatever mode the page edits. */
const yamlKey = ({ layout }: Place, key: string) =>
  layout === 'month' && key === 'weeks' ? 'count' : key;

/** The options a field of a layout's page writes in the layout's block, by their names in the YAML. */
function linesOf(
  field: Pick<IndexedField, 'id' | 'node' | 'dataPath' | 'configKeys'>,
  place: Place,
): ReadonlyArray<string> {
  const view = pageViewOf(place);
  if (view === undefined) return [];
  const { scope } = parseFieldId(field.id);
  if (scope === 'calendar' || scope === 'button') return [];
  const [group] = field.dataPath;
  if (group === undefined) {
    return field.configKeys.filter((key) => destination(key, view) !== undefined);
  }
  if (LAYOUT_GROUPS.has(group)) return [group];
  if (group !== OLD_BLOCKS[view].key || OF_LAYOUT.has(field.node.name)) return [];
  return [yamlKey(place, field.node.name)];
}

/**
 * Whether a mode can hold a value of its own for a setting: one its layout's block takes and the
 * mode reads. A setting of the whole card has one value, whatever mode reads it.
 *
 * @param field - A card field as the layout's page indexes it
 * @param place - The mode
 * @returns `true` where the mode's page draws it
 */
export function readsField(
  field: Pick<IndexedField, 'id' | 'node' | 'dataPath' | 'configKeys'>,
  place: Place,
): boolean {
  if (place.layout === 'year') {
    return field.dataPath[0] === YEAR_KEY && yearReaders(field.node.name).includes(place.mode);
  }
  const lines = linesOf(field, place);
  const ofAll = place.layout === 'time_grid' && lines.some((key) => READ_BY_ALL.includes(key));
  return !ofAll && lines.some((key) => readsLine(key, place));
}

/**
 * What stands in one mode's block and every mode reads: how a Grid of one day or several fits its
 * width (`config/v8/runtime.ts` › `viewBlock`). Only the page of all modes has it, since a change made
 * for one of them would reach the others.
 */
const READ_BY_ALL: ReadonlyArray<string> = ['min_day_width', 'min_days_fallback'];

/**
 * Whether a mode reads an option, as its page draws it.
 *
 * @param key - The option, by its name in the YAML
 * @param place - The mode
 * @returns `true` where it does
 */
export const readsLine = (key: string, place: Place): boolean =>
  appliesToMode(key, place) &&
  !UNREAD_IN_MODE[place.mode]?.includes(key) &&
  // Month's own Minimum Day Width is read by its wide modes alone.
  !(place.layout === 'time_grid' && READ_BY_ALL.includes(key));

/**
 * Whether a setting is one mode's alone, as Weeks' count is: it has one line, which the layout's
 * page and the mode's both edit, so it sets nothing apart.
 *
 * @param field - The field
 * @param place - The mode
 * @returns `true` for one no other mode of the layout reads
 */
export function isOnlyOf(
  field: Pick<IndexedField, 'id' | 'node' | 'dataPath' | 'configKeys'>,
  place: Place,
): boolean {
  if (place.layout === 'year') return yearReaders(field.node.name).length === 1;
  const { own } = LAYOUTS[place.layout].modes[place.mode];
  const alone = readAlone(place);
  const lines = linesOf(field, place);
  return lines.length > 0 && lines.every((key) => own.includes(key) || alone.includes(key));
}

/**
 * The modes of a layout that read a setting, for the page of all of them, where not every one does.
 *
 * @param field - The field
 * @param layout - The layout
 * @returns The modes, in the menu's order; undefined where all of them read it, or it is the card's
 */
export function readersOf(
  field: Pick<IndexedField, 'id' | 'node' | 'dataPath' | 'configKeys'>,
  layout: Layout,
): ReadonlyArray<Place> | undefined {
  const places = placesOf(layout);
  const readers = places.filter((place) => readsField(field, place));
  return readers.length === 0 || readers.length === places.length ? undefined : readers;
}
