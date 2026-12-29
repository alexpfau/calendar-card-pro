/**
 * How tall a card is that nobody gave a height, which is the one place that says so.
 *
 * Ten rows of a Sections dashboard on a tablet, a wall and a desktop, in every column and every view,
 * and as tall as its days on a phone, where the page is what a finger scrolls. A card that opens in
 * Month keeps the height a month needs on both, and in a panel view a card fills the screen.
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

/**
 * The height a card has by itself, by the view it opens in.
 *
 * @param config - Merged configuration, as its author wrote it: neither a viewer's pick nor a narrow
 *   card's start moves the height
 * @param around - What it doesn't say
 * @returns The height, or undefined where the card is as tall as what it shows, or its author sized it
 */
export function defaultHeight(config: Types.Config, around: Around): DefaultHeight | undefined {
  if (config.view === 'month') {
    if (ViewConfig.monthSetsCardSize(config)) return undefined;
    const form = Config.asksForToolbar(config) ? 'toolbar' : 'plain';
    return { rows: UI.MONTH_SECTIONS_ROWS[form], height: UI.MONTH_CARD_HEIGHT[form] };
  }
  if (around.phone || saysHeight(config, config.view) || stops(config, around.yearStops)) {
    return undefined;
  }
  return { rows: UI.CARD_SECTIONS_ROWS, height: UI.CARD_HEIGHT };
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
 * @param config - Merged configuration: a viewer's picks and a narrow start may be in it
 * @param authored - The same as its author wrote it, which decides the height
 * @param place - Where the card stands
 * @returns A new configuration, or the one it was given where the card has no such height
 */
export function withDefaultHeight(
  config: Types.Config,
  authored: Types.Config,
  place: Place,
): Types.Config {
  if (config.card_height !== undefined) return config;
  // The dashboard's "Fit height to content" is written for its rows; a panel has none.
  const fitted = gridOptions(authored).rows === 'auto';
  const height = place.panel
    ? PANEL_HEIGHT
    : fitted
      ? undefined
      : defaultHeight(authored, place)?.height;
  if (height === undefined) return config;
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
