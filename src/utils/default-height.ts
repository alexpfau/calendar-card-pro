/**
 * How tall a card is that nobody gave a height, which is the one place that says so.
 *
 * One height in every view, on a tablet, a wall and a desktop: the most that any view it offers needs by
 * its settings, never by a day's events. That is a month's twelve rows of a Sections dashboard where a
 * viewer can reach Month, and ten rows where they can't. On a phone it is as tall as its days, as the page
 * is what a finger scrolls there, but for a card that opens in Month. In a panel view it fills the screen.
 *
 * What needs more by itself has it alone: Day Cards, which are as tall as their events, and a Grid whose
 * author set how tall an hour is. Where another view is offered too, both make do with the height that
 * has, and such a Grid scrolls through its hours ({@link keepsHours}).
 *
 * Nobody gave it one where neither `card_height` nor another line that sizes the card is written for
 * the view it opens in. `card_height: auto` is such a line, as tall as its days on any screen, and so is
 * the dashboard's own "Fit height to content" (`grid_options → rows: auto`). An older card carries the
 * first from its upgrade (`config/v8/migrate.ts`), so its height stays what it was. A card told to stop
 * at its last day (`scroll: off`) is as tall as its days as well, and so is a list with a limit, which is
 * small until somebody unfolds it.
 *
 * One height for the card, not one per view: a slot on a Sections dashboard holds every view a viewer
 * switches to, so where a dashboard has no rows the card gives itself the same height in all of them.
 */

import { PANEL_HEIGHT, drawnLength } from './events-room';
import * as Config from '../config/config';
import { UI } from '../config/constants';
import type * as Types from '../config/types';
import { modeRow } from '../config/v8/modes';
import type { Reach } from '../config/v8/shown';
import * as ViewConfig from '../config/view';
import { VIEWS } from '../config/views';

/** A height a card has by itself: what it asks a Sections dashboard for, and what it writes elsewhere. */
export interface DefaultHeight {
  readonly rows: number;
  readonly height: string;
}

/** What the configuration in the form the views read doesn't say, or what the screen does. */
export interface Around {
  /** Whether the card is on a phone (`media.ts` › `isPhone`). */
  readonly phone: boolean;
  /** Whether Year is told not to go on, which only its own lines say (`runtime.ts` › `yearOptions`). */
  readonly yearStops: boolean;
  /** What a viewer can bring the card to show. Not at full size, whose height is the screen's. */
  readonly reach: Reach;
}

/**
 * Whether a configuration says how tall the card is in a view: its height, `auto` and a value that is
 * none included, its cap, the events area's own pair where the view reads it, or a compact List's.
 *
 * @param config - Merged configuration, as its author wrote it
 * @param view - The view
 * @returns True where it does
 */
export function saysHeight(config: Types.Config, view: Types.EffectiveView): boolean {
  const own = ViewConfig.resolveEffectiveConfig(config, view);
  if (own.card_height !== undefined) return true;
  if (view === 'month') return ViewConfig.monthSetsCardSize(config);
  const { height, max } =
    view === 'list'
      ? ViewConfig.resolveCompactCardSize(config)
      : ViewConfig.resolveCardSize(config, view);
  return (
    height !== 'auto' ||
    max !== 'none' ||
    ViewConfig.resolveCardSize(config, view).max !== 'none' ||
    (own.height ?? 'auto') !== 'auto' ||
    (own.max_height ?? 'none') !== 'none'
  );
}

/**
 * Whether a List is as tall as its days because its author says so: with `card_height: auto`, or a cap
 * alone. The card writes that `auto` for a cap by itself, but not on a phone (`withDefaultHeight`), so
 * a look at the line would tell the two screens apart. A set height of the events area, or of the
 * compact card, is no such thing: there one line more leaves the card as tall as it is.
 *
 * @param config - Merged configuration
 * @returns True where it is, and false where nobody gave the card a height
 */
export function isTallAsDays(config: Types.Config): boolean {
  const { height } = ViewConfig.resolveEffectiveConfig(config, 'list');
  return (
    ViewConfig.resolveCardSize(config, 'list').height === 'auto' &&
    ViewConfig.resolveCompactCardSize(config).height === 'auto' &&
    (height ?? 'auto') === 'auto' &&
    saysHeight(config, 'list')
  );
}

/** Whether the view a card opens in is to end with its days, or shows less than those until it is unfolded. */
function stops(config: Types.Config, yearStops: boolean): boolean {
  const { view } = config;
  if (view === 'year') return yearStops;
  const own = ViewConfig.resolveEffectiveConfig(config, view);
  return (
    ViewConfig.scrolling(own.scroll) === 'off' || (view === 'list' && ViewConfig.listHasLimit(own))
  );
}

/** Whether a card's author said how tall an hour of Grid is. */
export function setsHours(config: Types.Config): boolean {
  const { time_grid: grid } = config as { time_grid?: { hour_height?: unknown } };
  return ViewConfig.saysHour(grid?.hour_height);
}

/** Whether a card shows nothing but what is as tall as it needs to be: Day Cards, or a Grid of set hours. */
function standsAlone(config: Types.Config, { modes, todos }: Reach): boolean {
  if (todos) return false;
  if (config.view === 'column') return modes.every((mode) => mode === 'day_cards');
  if (config.view !== 'grid' || !setsHours(config)) return false;
  return modes.every((mode) => modeRow(mode).layout === 'time_grid');
}

/**
 * Whether the card has the height that its views share: off a phone, where nobody gave it one, it goes on
 * past its days and it shows more than what is as tall as it needs to be.
 *
 * @param config - Merged configuration, as its author wrote it
 * @param around - What it doesn't say
 * @returns Whether it has
 */
export function sharesHeight(config: Types.Config, around: Around): boolean {
  return !(
    around.phone ||
    saysHeight(config, config.view) ||
    stops(config, around.yearStops) ||
    standsAlone(config, around.reach)
  );
}

/**
 * The height a card has by itself: the most that a view it offers needs.
 *
 * @param config - Merged configuration, as its author wrote it: neither a viewer's pick nor a narrow
 *   card's start moves the height
 * @param around - What it doesn't say
 * @returns The height, or undefined where the card is as tall as what it shows, or its author sized it
 */
export function defaultHeight(config: Types.Config, around: Around): DefaultHeight | undefined {
  const form = Config.asksForToolbar(config) ? 'toolbar' : 'plain';
  const months = { rows: UI.MONTH_SECTIONS_ROWS[form], height: UI.MONTH_CARD_HEIGHT[form] };
  if (config.view === 'month') return ViewConfig.monthSetsCardSize(config) ? undefined : months;
  if (!sharesHeight(config, around)) return undefined;
  // One its author sized has that instead.
  const offersMonth =
    around.reach.modes.some((mode) => modeRow(mode).layout === 'month') &&
    !saysHeight(config, 'month');
  return offersMonth ? months : { rows: UI.CARD_SECTIONS_ROWS, height: UI.CARD_HEIGHT };
}

/**
 * Marks that Grid keeps its hours as tall as its author set them, and scrolls through them, where it would
 * fit them to a height: the one the views share, which nobody chose over them. Month's own height is none
 * of these where a card has it for another reason, as on a phone.
 *
 * @param config - The configuration the card draws from
 * @param authored - The same as its author wrote it, which decides the height
 * @param around - What it doesn't say
 * @returns It, or a new one where that is so
 */
export function keepsHours(
  config: Types.Config,
  authored: Types.Config,
  around: Around,
): Types.Config {
  const keeps = setsHours(config) && sharesHeight(authored, around) && !saysHeight(config, 'grid');
  return keeps ? { ...config, _gridKeepsHours: true } : config;
}

/** Where a card stands that has no rows to ask for. */
export interface Place extends Around {
  /** Whether it is the one card of a panel view, which it fills on a phone as well. */
  readonly panel: boolean;
}

/**
 * The configuration a card draws from where nothing outside it gives it a height: with the height it
 * has by itself, as if its author had written it for the whole card. So whatever asks whether the card
 * has a height finds one, and every view fills it as it fills any other. A view its author sized
 * otherwise keeps that.
 *
 * @param shown - Merged configuration: a viewer's picks and a narrow start may be in it
 * @param authored - The same as its author wrote it, which decides the height
 * @param place - Where the card stands
 * @returns A new configuration, or the one it was given where the card has no such height
 */
export function withDefaultHeight(
  shown: Types.Config,
  authored: Types.Config,
  place: Place,
): Types.Config {
  if (shown.card_height !== undefined) return shown;
  // The dashboard's "Fit height to content" is written for its rows; a panel has none.
  const fitted = gridOptions(authored).rows === 'auto';
  const height = place.panel
    ? PANEL_HEIGHT
    : fitted
      ? undefined
      : defaultHeight(authored, place)?.height;
  if (height === undefined) return shown;
  const config = place.panel ? shown : keepsHours(shown, authored, place);
  const out = { ...config, card_height: drawnLength(height) } as Record<string, unknown>;
  const own = config as unknown as Readonly<Record<string, object | undefined>>;
  for (const view of VIEWS) {
    // A card that opens in Month has that height from Month, which draws it by itself.
    const keeps = view === 'month' && authored.view === 'month' && !place.panel;
    if (!keeps && !saysHeight(config, view)) continue;
    const { blockKey } = ViewConfig.VIEW_BLOCKS[view]!;
    const block = own[blockKey] as { card_height?: unknown; small?: object } | undefined;
    // The author's line stands. The small month reads a block of its own (`smallMonthConfig`).
    out[blockKey] = {
      card_height: 'auto',
      ...block,
      ...(block?.small && { small: { card_height: 'auto', ...block.small } }),
    };
  }
  return out as unknown as Types.Config;
}

/**
 * Whether a card alone in a panel view is drawn as tall as the screen there, so that no page behind it
 * waits to be scrolled.
 *
 * @param config - The configuration the card draws from
 * @param view - The view drawn
 * @returns Whether it is, in a panel
 */
export function fillsPanel(config: Types.Config, view: Types.EffectiveView): boolean {
  return ViewConfig.resolveCardSize(config, view).height === drawnLength(PANEL_HEIGHT);
}

/**
 * Whether a card opens in Month and nobody gave it a height there. It has one all the same on every
 * dashboard, and on one with rows they count as given to it.
 *
 * @param authored - Merged configuration, as its author wrote it
 * @returns Whether it does
 */
export function opensAtMonthsHeight(authored: Types.Config): boolean {
  return (
    authored.view === 'month' &&
    ViewConfig.resolveEffectiveConfig(authored, 'month').card_height === undefined &&
    !ViewConfig.monthSetsCardSize(authored) &&
    gridOptions(authored).rows !== 'auto'
  );
}

/** Whether a value is a plain object, which Home Assistant's options are. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * What the configuration says of its slot on a Sections dashboard, as Home Assistant's own card wrapper
 * reads it (`hui-card`, `getConfigGridOptions`): its `grid_options`, or where it has none its older
 * `layout_options`, whose `grid_rows` are the rows.
 *
 * @param config - Merged configuration, which keeps Home Assistant's own keys
 * @returns The options, empty where it says nothing
 */
export function gridOptions(config: Types.Config): Readonly<Record<string, unknown>> {
  const raw = config as unknown as Record<string, unknown>;
  const layout = raw.layout_options;
  if (raw.grid_options) return isObject(raw.grid_options) ? raw.grid_options : {};
  return isObject(layout) && layout.grid_rows !== undefined ? { rows: layout.grid_rows } : {};
}
