/**
 * What a device's picks make of a configuration: the mode each layout is drawn in, how many days or
 * weeks of it, and its lanes. The author's configuration stays as it is; what comes out reads as if
 * the author had written the picks, so nothing that draws, pages or loads learns of them.
 *
 * Three things a configuration can't say go along in `_shown`, which nobody writes:
 * - **the most days drawn.** Fewer days than the author's are the author's days with fewer of them
 *   in view, as on a narrow card, so today stays in view, ‹ › pages through the rest and a working
 *   week stays one. A Day is one of Several Days' the same way.
 * - **the views a pick can reach**, and **the days and weeks to load** for all of them, so a press
 *   in the menu fetches nothing but days beyond what the author shows.
 */

import { OLD_BLOCKS, viewOf } from './layouts';
import { PICKABLE, type PickableMode, modeRow, offeredModes, openingMode } from './modes';
import { type Raw, kindOf, narrowStart, nearest, readStarts } from './resolve';
import { placeOf, writtenBlock } from './runtime';
import type { Layout } from './types';
import { isConfigBlock } from '../../utils/helpers';
import { keepTwoLanes } from '../../utils/lanes';
import { resolveToolbar } from '../config';
import type * as Types from '../types';
import * as ViewConfig from '../view';
import { VIEWS } from '../views';

/** The modes that draw lanes, each with a switch of its own. */
export const LANE_MODES = ['day', 'days', 'list', 'day_cards'] as const;

/** One of them. */
export type LaneMode = (typeof LANE_MODES)[number];

/** Whether a mode draws lanes. */
export const isLaneMode = (mode: unknown): mode is LaneMode =>
  (LANE_MODES as ReadonlyArray<unknown>).includes(mode);

/** What a device chose in the menu beside the date, each absent where it follows the author. */
export interface Picks {
  /** The mode each layout is drawn in. */
  readonly modes?: Readonly<Partial<Record<Layout, PickableMode>>>;
  /** The number asked for, by mode, whatever fits. */
  readonly counts?: Readonly<Partial<Record<PickableMode, number>>>;
  /** Lanes on or off, by mode. */
  readonly lanes?: Readonly<Partial<Record<LaneMode, boolean>>>;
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
export const picksNothing = ({ modes, counts, lanes, who }: Picks): boolean =>
  who === undefined &&
  [modes, counts, lanes].every((picked) => Object.keys(picked ?? {}).length === 0);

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
  const lanes = Object.entries(isConfigBlock(value.lanes) ? value.lanes : {}).filter(
    ([mode, on]) => isLaneMode(mode) && typeof on === 'boolean',
  );
  const picks: Picks = {
    ...(modes.length > 0 && { modes: Object.fromEntries(modes) }),
    ...(counts.length > 0 && { counts: Object.fromEntries(counts) }),
    ...(lanes.length > 0 && { lanes: Object.fromEntries(lanes) }),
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

/** The configuration with lanes as the device has them, each in its mode's own block. */
function withLanes(config: Raw, lanes: Picks['lanes'] = {}): Raw {
  return LANE_MODES.reduce((next, mode) => {
    if (lanes[mode] === undefined) return next;
    const { layout } = modeRow(mode);
    const block = isConfigBlock(next[layout]) ? next[layout][mode] : undefined;
    return withLayout(next, layout, {
      [mode]: { ...(isConfigBlock(block) ? block : {}), lanes: lanes[mode] },
    });
  }, config);
}

/**
 * The views' blocks as a configuration in v8's shape has them, over the card's: all of them, or the
 * one a caller goes on to read.
 */
function withBlocks(
  card: Types.Config,
  config: Raw,
  views: ReadonlyArray<Types.BlockView> = VIEWS,
): Types.Config {
  const blocks = views.map((view) => [OLD_BLOCKS[view].key, writtenBlock(config, view)]);
  return { ...card, ...(Object.fromEntries(blocks) as Partial<Types.Config>) };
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

/** What a card can be brought to show, whatever its width: the height it has by itself holds all of it. */
export interface Reach {
  readonly modes: ReadonlyArray<PickableMode>;
  /** Whether To-do is one of its views. */
  readonly todos: boolean;
  /** Whether one of the modes has hours whose author said how tall each is. */
  readonly sizesHours: boolean;
}

/**
 * Everything a card can be brought to show by its switcher and its mode button, or by opening narrow:
 * a card may be wide on one screen and narrow on another, and a start is always offered.
 *
 * @param card - The author's configuration, in the form the views read
 * @param config - The same in v8's shape
 * @param kind - Whether it holds calendars, lists or both; the editor's form tells it otherwise
 * @returns It, the modes in no order that counts
 */
export function reachOf(card: Types.Config, config: Raw, kind = kindOf(config)): Reach {
  const { show, viewSwitcher } = resolveToolbar(card);
  const starts = [...new Set([config, narrowStart(config).config])];
  const modes = [...new Set(starts.flatMap((each) => reachableModes(card, each)))];
  return {
    modes,
    sizesHours: (['day', 'days'] as const).some(
      (mode) =>
        modes.includes(mode) &&
        ViewConfig.saysHour(nearest(config, { layout: 'time_grid', mode }, 'hour_height')?.value),
    ),
    todos: starts.some((each) => {
      const { start, offered } = readStarts(each, kind);
      return start === 'todos' || (show && viewSwitcher && offered.includes('todos'));
    }),
  };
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
  /** Year opens Full Month without changing the configured or remembered mode. */
  readonly monthVisited?: boolean;
  /** Every lane the layout has for this viewer, of which two always stay; none where nobody asks. */
  readonly lanes?: ReadonlyArray<string>;
  /**
   * What Several Days is drawn as where its lanes leave room for one day alone (`ModesController`):
   * its days without lanes, or one of its days in Day's place, with the lanes this device has for a
   * Day and everything else as Several Days has it.
   */
  readonly several?: 'plain' | 'day';
  /** Whether a Column List has no room for its columns, and List is drawn in its place. */
  readonly oneColumn?: boolean;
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
  monthVisited = false,
  lanes = [],
  several: drawnAs,
  oneColumn = false,
}: ShownFrom): Types.Config {
  const severalOffered = offeredModes(config, 'time_grid').includes('days');
  const opensOnADay = openingMode(config, 'time_grid') === 'day' && severalOffered;
  // A card nobody can pick anything on is drawn as it is written.
  const { show } = resolveToolbar(card);
  const whoShown = lanesShown(card, show ? picks : NO_PICKS, lanes);
  if (
    !show &&
    starts.length === 0 &&
    !opensOnADay &&
    drawnAs === undefined &&
    !oneColumn &&
    !monthVisited
  ) {
    return whoShown ? { ...card, _shown: whoShown } : card;
  }
  const grid = modeIn(config, 'time_grid', picks);
  // A pick waits there for a wider card. A card set to Weeks keeps its weeks, over the day's list.
  const month = monthVisited
    ? 'full_month'
    : narrowMonth
      ? openingMode(config, 'month')
      : modeIn(config, 'month', picks);
  const agenda = modeIn(config, 'agenda', picks);

  const { lanes: laned = {} } = picks;
  let drawn = withLanes(config, {
    ...laned,
    ...(drawnAs === 'plain' && { days: false }),
    ...(drawnAs === 'day' && { days: laned.day ?? laned.days }),
  });
  if (grid !== undefined && grid !== openingMode(config, 'time_grid')) {
    drawn = withLayout(drawn, 'time_grid', { mode: grid });
  }
  // The list draws three of Agenda's modes, and its block says which. Day Cards leave it as it is, for
  // where they have no room.
  if (
    agenda !== undefined &&
    viewOf({ layout: 'agenda', mode: agenda }) === 'list' &&
    agenda !== placeOf(config, 'list').mode
  ) {
    drawn = withLayout(drawn, 'agenda', { mode: agenda });
  }
  // Two columns have no room, so it is a List, as List is set.
  if (oneColumn) drawn = withLayout(drawn, 'agenda', { mode: 'list', modes: undefined });
  if (monthVisited) {
    drawn = withLayout(drawn, 'month', { mode: month, modes: undefined });
  } else if (month !== undefined && month !== openingMode(config, 'month')) {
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
      ? daysOf(withBlocks(card, withLayout(drawn, 'time_grid', { mode: 'days' }), ['grid']), 'grid')
      : daysOf(next, 'grid');
  if (grid === 'day' && severalOffered) {
    next = withDays(next, 'time_grid', several);
    atMost.grid = 1;
  } else if (grid === 'days' && asked.days !== undefined) {
    next = withDays(next, 'time_grid', Math.max(several, asked.days));
    atMost.grid = asked.days;
  }
  if (drawnAs === 'day') atMost.grid = 1;
  if (asked.day_cards !== undefined && offeredModes(config, 'agenda').includes('day_cards')) {
    next = withDays(next, 'column', Math.max(daysOf(next, 'column'), asked.day_cards));
    atMost.column = asked.day_cards;
  }

  // What is loaded, for the author's start, the others the card may take and every pick.
  const modes = new Set([config, ...starts].flatMap((each) => reachableModes(card, each)));
  // A month opened from Year draws Full Month whatever Month offers, so it loads the whole month.
  if (monthVisited) modes.add('full_month');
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
    // The list's days in each of the modes it draws, since its block holds one of them.
    const listed = [...modes]
      .filter(
        (mode) =>
          viewOf({ layout: modeRow(mode).layout, mode }) === 'list' &&
          mode !== placeOf(each, 'list').mode,
      )
      .map((mode) =>
        daysOf(withBlocks(card, withLayout(each, 'agenda', { mode }), ['list']), 'list'),
      );
    return {
      days: Math.max(ViewConfig.loadedDaysToShow({ ...counted, _shown: { reach } }), ...listed),
      weeks: ViewConfig.resolveMonthOption(
        withBlocks(card, withLayout(each, 'month', { mode: 'weeks' }), ['month']),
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
