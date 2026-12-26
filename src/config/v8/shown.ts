/**
 * What a device's picks make of a configuration: the mode each layout is drawn in, how many days or
 * weeks of it, and Grid's lanes. List's columns are the one pick kept here and applied where they are
 * measured (`list-columns-controller.ts`), so that the place read stays. The author's configuration stays as it is; what comes out reads as
 * if the author had written the picks, so nothing that draws, pages or loads learns of them.
 *
 * Three things a configuration can't say go along in `_shown`, which nobody writes:
 * - **the most days drawn.** Fewer days than the author's are the author's days with fewer of them
 *   in view, as on a narrow card, so today stays in view, ‹ › pages through the rest and a working
 *   week stays one. A Day is one of Several Days' the same way.
 * - **the views a pick can reach**, and **the days and weeks to load** for all of them, so a press
 *   in the menu fetches nothing but days beyond what the author shows.
 */

import { LAYOUTS, viewOf } from './layouts';
import { PICKABLE, type PickableMode, modeRow, offeredModes, openingMode } from './modes';
import { type Raw, kindOf, readStarts } from './resolve';
import { placeOf, toRuntime } from './runtime';
import type { Layout } from './types';
import { isConfigBlock } from '../../utils/helpers';
import { keepTwoLanes } from '../../utils/lanes';
import { resolveToolbar } from '../config';
import type * as Types from '../types';
import * as ViewConfig from '../view';

/** What a device chose in the menu beside the date, each absent where it follows the author. */
export interface Picks {
  /** The mode each layout is drawn in. */
  readonly modes?: Readonly<Partial<Record<Layout, PickableMode>>>;
  /** The number asked for, by mode, whatever fits. */
  readonly counts?: Readonly<Partial<Record<PickableMode, number>>>;
  /** Grid's lanes, on or off, in both of its modes. */
  readonly lanes?: boolean;
  /** List's days in columns, on or off. */
  readonly columns?: boolean;
  /** Who has a lane, the card's and full size's alike. */
  readonly who?: PickedLanes;
}

/** What a device chose about who has a lane of their own, each absent where it follows the author. */
export interface PickedLanes {
  /** By lane key, whether it is drawn as one of its own or shares the others'. */
  readonly own?: Readonly<Record<string, boolean>>;
  /** Whether the lane those share is drawn, which it is until somebody hides it. */
  readonly others?: false;
}

/** No pick at all. */
export const NO_PICKS: Picks = {};

/** The most days a count goes to, wherever more would fit. */
export const MOST_DAYS = 31;

/** Whether nothing is picked. */
export const picksNothing = ({ modes, counts, lanes, columns, who }: Picks): boolean =>
  lanes === undefined &&
  columns === undefined &&
  who === undefined &&
  Object.keys(modes ?? {}).length === 0 &&
  Object.keys(counts ?? {}).length === 0;

/**
 * Picks as they can be kept: what names no mode or no number is left out, as something a hand or a
 * newer version stored may be anything.
 *
 * @param value - What was stored
 * @returns The picks, or undefined for none
 */
export function readPicks(value: unknown): Picks | undefined {
  if (!isConfigBlock(value)) return undefined;
  const isMode = (mode: unknown): mode is PickableMode => PICKABLE.includes(mode as PickableMode);
  const modes = Object.entries(isConfigBlock(value.modes) ? value.modes : {}).filter(
    ([layout, mode]) => isMode(mode) && modeRow(mode).layout === layout,
  );
  const counts = Object.entries(isConfigBlock(value.counts) ? value.counts : {}).filter(
    ([mode, count]) =>
      isMode(mode) &&
      modeRow(mode).count !== undefined &&
      Number.isInteger(count) &&
      (count as number) >= 1 &&
      (count as number) <= (modeRow(mode).count!.most ?? MOST_DAYS),
  );
  const picks: Picks = {
    ...(modes.length > 0 && { modes: Object.fromEntries(modes) }),
    ...(counts.length > 0 && { counts: Object.fromEntries(counts) }),
    ...(typeof value.lanes === 'boolean' && { lanes: value.lanes }),
    ...(typeof value.columns === 'boolean' && { columns: value.columns }),
    ...readWho(value.who),
  };
  return picksNothing(picks) ? undefined : picks;
}

/** The kept choices about who has a lane, or nothing where there are none. */
function readWho(value: unknown): Pick<Picks, 'who'> {
  const { own, others } = isConfigBlock(value) ? value : {};
  const lanes = Object.entries(isConfigBlock(own) ? own : {}).filter(
    (lane): lane is [string, boolean] => typeof lane[1] === 'boolean',
  );
  const who: PickedLanes = {
    ...(lanes.length > 0 && { own: Object.fromEntries(lanes) }),
    ...(others === false && { others }),
  };
  return Object.keys(who).length === 0 ? {} : { who };
}

/** Who shares the others' lane: whoever the author starts there, but for what this device chose. */
function lanesShown(
  card: Types.Config,
  { who }: Picks,
  lanes: ReadonlyArray<string>,
): Pick<NonNullable<Types.Config['_shown']>, 'lanesShown'> | undefined {
  const own = who?.own ?? {};
  const starts = card._profiles?.others ?? [];
  const without = [
    ...starts.filter((key) => own[key] !== true),
    ...Object.keys(own).filter((key) => !own[key] && !starts.includes(key)),
  ].sort();
  if (without.length === 0) return undefined;
  const drawn = keepTwoLanes({ without, others: who?.others !== false }, lanes);
  return drawn && { lanesShown: drawn };
}

/** The mode a layout is drawn in: the device's, where the card still offers it, else the author's. */
export function modeIn(config: Raw, layout: Layout, picks: Picks): PickableMode | undefined {
  const picked = picks.modes?.[layout];
  return picked !== undefined && offeredModes(config, layout).includes(picked)
    ? picked
    : openingMode(config, layout);
}

/** A layout's block with some of its lines set, the author's block where they say it already. */
function withLayout(config: Raw, layout: Layout, lines: Raw): Raw {
  const own = isConfigBlock(config[layout]) ? config[layout] : {};
  return Object.entries(lines).every(([key, value]) => own[key] === value)
    ? config
    : { ...config, [layout]: { ...own, ...lines } };
}

/** The configuration with Grid's lanes as the device has them, over its layout's and its modes'. */
function withLanes(config: Raw, lanes: boolean | undefined): Raw {
  if (lanes === undefined) return config;
  const own = isConfigBlock(config.time_grid) ? config.time_grid : {};
  const modes = Object.keys(LAYOUTS.time_grid.modes)
    .filter((mode) => isConfigBlock(own[mode]) && 'lanes' in (own[mode] as object))
    .map((mode) => [mode, { ...(own[mode] as object), lanes }]);
  return withLayout(config, 'time_grid', { lanes, ...Object.fromEntries(modes) });
}

/** The views' blocks as a configuration in v8's shape has them, over the card's. */
function withBlocks(card: Types.Config, config: Raw): Types.Config {
  const { list, column, time_grid, month } = toRuntime(config);
  return { ...card, list, column, time_grid, month } as Types.Config;
}

const daysOf = (card: Types.Config, view: Types.EffectiveView) =>
  Math.max(1, Math.floor(ViewConfig.resolveViewOption(card, 'days_to_show', view)));

/** A view's block with its days set. */
const withDays = (card: Types.Config, key: 'column' | 'time_grid', days: number): Types.Config => ({
  ...card,
  [key]: { ...card[key], days_to_show: days },
});

/**
 * The modes a card can be brought into: every one offered where it has the mode button, else the one
 * each of its layouts opens in.
 */
export function reachableModes(card: Types.Config, config: Raw): PickableMode[] {
  const { show, viewSwitcher, modeButton } = resolveToolbar(card);
  const { under, offered } = readStarts(config, kindOf(config));
  const layouts = show && viewSwitcher ? offered : [under];
  return layouts.flatMap((layout) => {
    if (layout === 'todos') return [];
    if (show && modeButton) return offeredModes(config, layout);
    return openingMode(config, layout) ?? [];
  });
}

/** Everything the picks are worked out from. */
export interface ShownFrom {
  /** The card's configuration as the author has it, in the form the views read. */
  readonly card: Types.Config;
  /** The same in v8's shape. */
  readonly config: Raw;
  readonly picks: Picks;
  /** Other starts the card may take, whose days are loaded along (`narrow`). */
  readonly starts?: ReadonlyArray<Raw>;
  /** Whether the card is too narrow for titles in Month's days: it draws the mode it opens in, small. */
  readonly narrowMonth?: boolean;
  /** Every lane the layout has for this viewer, of which two always stay; none where nobody asks. */
  readonly lanes?: ReadonlyArray<string>;
}

/**
 * The configuration a card draws with a device's picks.
 *
 * @param from - What to work it out from
 * @returns The configuration; the card's own object where no pick changes anything
 */
export function shownConfig({
  card,
  config,
  picks,
  starts = [],
  narrowMonth = false,
  lanes = [],
}: ShownFrom): Types.Config {
  const severalOffered = offeredModes(config, 'time_grid').includes('days');
  const opensOnADay = openingMode(config, 'time_grid') === 'day' && severalOffered;
  // A card nobody can pick anything on is drawn as it is written.
  const { show } = resolveToolbar(card);
  const whoShown = lanesShown(card, show ? picks : NO_PICKS, lanes);
  if (!show && starts.length === 0 && !opensOnADay) {
    return whoShown ? { ...card, _shown: whoShown } : card;
  }
  const grid = modeIn(config, 'time_grid', picks);
  // A pick waits there for a wider card. A card set to Weeks keeps its weeks, over the day's list.
  const month = narrowMonth ? openingMode(config, 'month') : modeIn(config, 'month', picks);
  const agenda = modeIn(config, 'agenda', picks);

  let drawn = withLanes(config, picks.lanes);
  if (grid !== undefined && grid !== openingMode(config, 'time_grid')) {
    drawn = withLayout(drawn, 'time_grid', { mode: grid });
  }
  // The list draws two of Agenda's modes, and its block says which. Day Cards leave it as it is, for
  // where they have no room.
  if (
    agenda !== undefined &&
    viewOf({ layout: 'agenda', mode: agenda }) === 'list' &&
    agenda !== placeOf(config, 'list').mode
  ) {
    drawn = withLayout(drawn, 'agenda', { mode: agenda });
  }
  if (month !== undefined && month !== openingMode(config, 'month')) {
    drawn = withLayout(drawn, 'month', { mode: month });
  }
  if (month === 'weeks' && picks.counts?.weeks !== undefined) {
    const own = isConfigBlock(config.month) ? config.month.weeks : undefined;
    drawn = withLayout(drawn, 'month', {
      weeks: { ...(isConfigBlock(own) ? own : {}), count: picks.counts.weeks },
    });
  }
  let next = drawn === config ? card : withBlocks(card, drawn);

  const atMost: Partial<Record<Types.EffectiveView, number>> = {};
  const asked = picks.counts ?? {};
  /** The author's number for Several Days, which a Day's block says nothing of. */
  const several =
    grid === 'day' && severalOffered
      ? daysOf(withBlocks(card, withLayout(drawn, 'time_grid', { mode: 'days' })), 'grid')
      : daysOf(next, 'grid');
  if (grid === 'day' && severalOffered) {
    next = withDays(next, 'time_grid', several);
    atMost.grid = 1;
  } else if (grid === 'days' && asked.days !== undefined) {
    next = withDays(next, 'time_grid', Math.max(several, asked.days));
    atMost.grid = asked.days;
  }
  if (asked.day_cards !== undefined && offeredModes(config, 'agenda').includes('day_cards')) {
    next = withDays(next, 'column', Math.max(daysOf(next, 'column'), asked.day_cards));
    atMost.column = asked.day_cards;
  }

  // What is loaded, for the author's start, the others the card may take and every pick.
  const modes = new Set([config, ...starts].flatMap((each) => reachableModes(card, each)));
  // Weeks run past the month they start in, so a card that opens on the month loads them once picked.
  if (
    month !== 'weeks' &&
    ![config, ...starts].some((each) => openingMode(each, 'month') === 'weeks')
  ) {
    modes.delete('weeks');
  }
  // Year loads its own events, once it is opened.
  const reach = [...modes]
    .map((mode) => viewOf({ layout: modeRow(mode).layout, mode })!)
    .filter((view) => view !== 'year');
  const authored = [config, ...starts].map((each) => {
    const card_ = each === config ? card : withBlocks(card, each);
    const days = modes.has('days') ? withLayout(each, 'time_grid', { mode: 'days' }) : each;
    const counted = days === each ? card_ : withBlocks(card, days);
    // The list's days in each of the two modes it draws, since its block holds one of them.
    const listed = (['list', 'summary'] as const)
      .filter((mode) => modes.has(mode) && mode !== placeOf(each, 'list').mode)
      .map((mode) => daysOf(withBlocks(card, withLayout(each, 'agenda', { mode })), 'list'));
    return {
      days: Math.max(ViewConfig.loadedDaysToShow({ ...counted, _shown: { reach } }), ...listed),
      weeks: ViewConfig.resolveMonthOption(
        withBlocks(card, withLayout(each, 'month', { mode: 'weeks' })),
        'weeks',
      ),
    };
  });
  const days = Math.max(
    ...authored.map((each) => each.days),
    modes.has('days') ? (asked.days ?? 0) : 0,
    modes.has('day_cards') ? (asked.day_cards ?? 0) : 0,
  );
  const both = modes.has('weeks') && modes.has('full_month');
  const weeks = Math.max(...authored.map((each) => each.weeks), asked.weeks ?? 0);
  const beyond = reach.some((view) => !ViewConfig.reachableViews(card).includes(view));
  const shown: NonNullable<Types.Config['_shown']> = {
    ...(beyond && { reach }),
    ...(days > ViewConfig.loadedDaysToShow({ ...next, _shown: { reach } }) && { days }),
    ...((both || (modes.has('weeks') && asked.weeks !== undefined)) && {
      weeks,
      ...(both && { wholeMonth: true }),
    }),
    ...(Object.keys(atMost).length > 0 && { atMost }),
    ...whoShown,
  };
  return Object.keys(shown).length === 0 ? next : { ...next, _shown: shown };
}
