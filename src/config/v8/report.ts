/**
 * What a configuration gets wrong, reported from its lines as the author wrote them: `setConfig`
 * reads an upgraded card in the form of today's views (`runtime.ts`), which holds neither a name
 * nobody knows nor the place a value was written in.
 *
 * An old line that a new one replaces for the same option says nothing: it has no effect, and the
 * next save drops it.
 */

import {
  LAYOUTS,
  LAYOUT_NAMES,
  OLD_BLOCKS,
  VIEW_NAMES,
  isDisplayOption,
  modesOf,
  viewOf,
} from './layouts';
import type { Raw } from './resolve';
import { shapeOf, splitLines } from './shape';
import { type Layout, type Mode, V8_KEYS } from './types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import * as Logger from '../../utils/logger';
import {
  DEFAULT_CONFIG,
  mergeConfig,
  unknownSwitcherViews,
  validateFoldedLengths,
  validateWeekMarkColors,
} from '../config';
import { type IdleReturnProblem, readIdleReturn } from '../idle-return';
import type * as Types from '../types';
import {
  VIEW_BLOCKS,
  validateBlockValues,
  validateBlockWeather,
  validateColumnOverrides,
} from '../view';
import { VIEWS } from '../views';

type Names = ReadonlyArray<unknown>;

const listed = (names: Names, last = ' or ') => names.map((name) => `"${String(name)}"`).join(last);

/** The old lines without those a new one replaces, for the same option of the same layout. */
function withoutReplaced(rest: Raw, added: Raw): Raw {
  const left: Record<string, unknown> = { ...rest };
  for (const { key, place } of Object.values(OLD_BLOCKS)) {
    const layout = added[place.layout];
    if (!isConfigBlock(rest[key]) || !isConfigBlock(layout)) continue;
    const mode = layout[place.mode];
    left[key] = Object.fromEntries(
      Object.entries(rest[key]).filter(
        ([option]) => !hasOwn(layout, option) && !(isConfigBlock(mode) && hasOwn(mode, option)),
      ),
    );
  }
  return left;
}

/** Reports what a layout's own lines get wrong, and its modes'. */
function reportLayout(layout: Layout, block: Raw, where: string): void {
  const { frame } = LAYOUTS[layout];
  const modes = modesOf(layout);
  const { mode, modes: offered } = block;
  if (mode !== undefined && mode !== null && !modes.includes(mode as Mode)) {
    Logger.warn(
      `Ignoring "${where}.mode: ${JSON.stringify(mode)}": not one of its modes. ` +
        `Expected ${listed(modes)}.`,
    );
  }
  for (const each of Array.isArray(offered) ? (offered as unknown[]) : []) {
    if (modes.includes(each as Mode)) continue;
    Logger.warn(
      `Mode left out of ${where}.modes, as it names none: ${JSON.stringify(each)}. ` +
        `Expected ${listed(modes, ', ')}.`,
    );
  }
  const { shared, modes: rows } = LAYOUTS[layout];
  const reads = (each: Mode, key: string) =>
    !rows[each].skips?.includes(key) &&
    (rows[each].own.includes(key) ||
      shared.includes(key) ||
      isDisplayOption({ layout, mode: each }, key));
  const check = (values: Raw, path: string, readers: typeof modes) => {
    const known = readers.map((each) => viewOf({ layout, mode: each })).find((view) => view);
    if (known) validateBlockValues(values, VIEW_BLOCKS[known]!, path);
    if (shared.includes('weather')) {
      validateBlockWeather(values.weather, `${path}.weather`);
    }
    for (const key of Object.keys(values)) {
      if (readers.length > 1 && (frame.includes(key) || modes.some((each) => each === key)))
        continue;
      if (readers.some((each) => reads(each, key))) continue;
      Logger.warn(
        `Ignoring "${path}.${key}": ` +
          (hasOwn(DEFAULT_CONFIG, key)
            ? 'this layout reads it at the top level alone, if at all.'
            : 'not an option of it.'),
      );
    }
  };
  check(block, where, modes);
  for (const each of modes) {
    if (isConfigBlock(block[each])) check(block[each], `${where}.${each}`, [each]);
  }
}

/** Reports what the card, or its `overlay`, gets wrong. */
function reportLines(raw: Raw, prefix: string, isOld: boolean, hasLists: boolean): void {
  const { added, rest } = splitLines(raw);
  // An option of the whole card is read as it stands, whether v7 knew it or not.
  const whole = Object.entries(added).filter(
    ([key]) => hasOwn(V8_KEYS.root, key) && hasOwn(DEFAULT_CONFIG, key),
  );
  const merged = mergeConfig(DEFAULT_CONFIG as unknown as Record<string, unknown>, {
    ...withoutReplaced(rest, added),
    ...Object.fromEntries(whole),
  }) as unknown as Types.Config;
  validateFoldedLengths(merged, prefix);
  validateWeekMarkColors(merged, prefix);
  validateColumnOverrides(merged, prefix);
  for (const layout of LAYOUT_NAMES) {
    if (isConfigBlock(added[layout])) reportLayout(layout, added[layout], prefix + layout);
  }

  const { view } = raw;
  const layouts: Names = isOld ? VIEWS : LAYOUT_NAMES;
  const known: Names = [...VIEWS, ...LAYOUT_NAMES, ...(hasLists && !prefix ? ['todos'] : [])];
  if (view !== undefined && !known.includes(view)) {
    Logger.warn(
      prefix
        ? `Ignoring "overlay.view: ${JSON.stringify(view)}": the full-size card opens on a layout, ` +
            'and on To-dos where the card it opens from shows them. ' +
            `Expected ${listed(layouts)}. Opening "${isOld ? 'grid' : 'time_grid'}".`
        : `Ignoring "view: ${JSON.stringify(view)}": not a recognized view. ` +
            `Expected ${listed(layouts)}. Falling back to "${String(layouts[0])}".`,
    );
  }
  const offers: ReadonlyArray<readonly [string, unknown[], Names]> = [
    ['toolbar.view_switcher_layouts', unknownSwitcherViews(raw as unknown as Types.Config), VIEWS],
    [
      'views',
      Array.isArray(raw.views)
        ? (raw.views as unknown[]).filter((each) => !(VIEW_NAMES as Names).includes(each))
        : [],
      VIEW_NAMES,
    ],
  ];
  for (const [list, members, names] of offers) {
    for (const member of members) {
      // A card with lists offers To-dos for it; on one without, it names no layout.
      if (member === 'todos' && hasLists) continue;
      Logger.warn(
        `Layout left out of ${prefix}${list}, as it names none: ${JSON.stringify(member)}. ` +
          `Expected ${listed(names, ', ')}.`,
      );
    }
  }
}

/**
 * Reports, once per configuration, what a card's lines get wrong, each by the path it was written
 * in, `overlay`'s among them. The full-size card reports nothing: its opener has.
 *
 * @param raw - The configuration as written
 * @param hasLists - Whether the card has to-do lists, which make `todos` a view
 */
export function reportConfig(raw: Raw, hasLists: boolean): void {
  const isOld = shapeOf(raw) === 'old';
  reportLines(raw, '', isOld, hasLists);
  if (isConfigBlock(raw.overlay)) reportLines(raw.overlay, 'overlay.', isOld, hasLists);
  const read = readIdleReturn(raw.idle_return);
  if (typeof read === 'string') Logger.warn(`idle_return: ${RETURNS_NOTHING[read]}`);
}

/** What keeps `idle_return` from ever happening, and what to write. */
const RETURNS_NOTHING: Readonly<Record<IdleReturnProblem, string>> = {
  minutes:
    'minutes has to be a whole number of at least 1, so the card never returns to its start.',
  to: 'to names nothing the card knows, so nothing returns. It takes view, today and calendars.',
  devices:
    'devices names no device, so the card never returns to its start. Write "all", or a list of ' +
    'conditions the device has to meet.',
};
