/**
 * Which shape a card is written in, and its lines told apart: those only v8 reads, those v8 gives
 * a new place, and the rest, which both versions spell the same.
 *
 * Told by its keys as well as its number, since half the whole cards in the docs write no number.
 */

import { DAYS_FIT_KEYS, NARROW_CARD_KEYS } from './layouts';
import type { Raw } from './resolve';
import { V8_KEYS, V8_VIEWS } from './types';
import { isConfigBlock } from '../../utils/helpers';
import { VIEWS } from '../views';

/** The version of the shape these modules read and write. */
export const V8_CONFIG_VERSION = 8;

/** What a card is: one that needs a newer version, v8's shape, an older one, or lines of both. */
export type ShapeV8 = 'future' | 'v8' | 'old' | 'mixed';

/** Whether a value is what a new key has to hold. */
const HOLDS: Readonly<Record<'block' | 'list' | 'any', (value: unknown) => boolean>> = {
  block: isConfigBlock,
  list: Array.isArray,
  any: (value) => value !== undefined,
};

type Keys = Readonly<Record<string, 'block' | 'list' | 'any'>>;

const isNew = (keys: Keys, key: string, value: unknown) =>
  Object.prototype.hasOwnProperty.call(keys, key) && HOLDS[keys[key]](value);

/** The blocks both versions spell the same, whose keys are told apart one by one. */
const SHARED_BLOCKS: Readonly<Record<string, Keys>> = {
  time_grid: V8_KEYS.time_grid,
  month: V8_KEYS.month,
};

/** A card's lines, each on its side. */
export interface Lines {
  /** What only v8 reads. */
  readonly added: Raw;
  /** The rest: what v8 gives a new place, and what both spell the same. */
  readonly rest: Raw;
}

/**
 * A card's new lines apart from the rest. A calendar's new option stays with its calendar.
 *
 * @param raw - The configuration as written
 * @returns Both, sharing nothing but values; the input is not changed
 */
export function splitLines(raw: Raw): Lines {
  const added: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isNew(V8_KEYS.root, key, value) || (key === 'view' && V8_VIEWS.includes(value))) {
      added[key] = value;
    } else if (key === 'overlay' && isConfigBlock(value)) {
      const inside = splitLines(value);
      if (Object.keys(inside.added).length > 0) added[key] = inside.added;
      rest[key] = inside.rest;
    } else if (SHARED_BLOCKS[key] && isConfigBlock(value)) {
      const keys = SHARED_BLOCKS[key];
      const entries = Object.entries(value);
      const fresh = entries.filter(([each, held]) => isNew(keys, each, held));
      if (fresh.length > 0) added[key] = Object.fromEntries(fresh);
      rest[key] = Object.fromEntries(entries.filter(([each, held]) => !isNew(keys, each, held)));
    } else {
      rest[key] = value;
    }
  }
  return { added, rest };
}

/** Whether a calendar anywhere on the card holds an option only v8 has. */
function newOnCalendar(raw: Raw): boolean {
  const holds = (entries: unknown) =>
    Array.isArray(entries) &&
    entries.some(
      (entry) =>
        isConfigBlock(entry) &&
        Object.entries(entry).some(([key, value]) => isNew(V8_KEYS.calendar, key, value)),
    );
  return (
    holds(raw.entities) ||
    (Array.isArray(raw.profiles) &&
      raw.profiles.some((profile) => isConfigBlock(profile) && holds(profile.calendars))) ||
    (isConfigBlock(raw.overlay) && holds(raw.overlay.entities))
  );
}

/** What stands at the root in v7 and nowhere there in v8. */
const OLD_ROOT = ['entities', 'todo_lists', 'identities', 'weather', 'list', 'column'];

/**
 * Whether lines hold one v8 gives a new place. The root and the rest of `time_grid` and `month`
 * are spelled the same in both, and `overlay.entities` is v8's too.
 *
 * @param rest - The lines v8 alone does not read, from {@link splitLines}
 * @param inOverlay - Whether they are `overlay`'s
 * @returns True where they do
 */
function holdsOld(rest: Raw, inOverlay = false): boolean {
  const has = (block: unknown, keys: ReadonlyArray<string>) =>
    isConfigBlock(block) && keys.some((key) => block[key] !== undefined);
  // What full size ignored in v7 has no new place, so it is no old line there.
  const root = inOverlay ? ['weather', 'list', 'column'] : OLD_ROOT;
  return (
    has(rest, root) ||
    (VIEWS.includes(rest.view as (typeof VIEWS)[number]) && rest.view !== 'month') ||
    has(rest.toolbar, ['view_switcher_layouts']) ||
    (!inOverlay && has(rest.todos, ['view_in'])) ||
    has(rest.time_grid, DAYS_FIT_KEYS) ||
    has(rest.month, ['start', 'weeks', ...NARROW_CARD_KEYS]) ||
    (!inOverlay && isConfigBlock(rest.overlay) && holdsOld(rest.overlay, true))
  );
}

/**
 * Which shape a card is written in.
 *
 * A whole number above 8 is a newer version's. An 8 without an old line is v8's, and so is a card
 * with a new line, no old one and no whole number. New lines in any other card make it mixed: a
 * number of 7 or less says that the rest was written under v7's order. A number that is not whole
 * counts as none.
 *
 * @param raw - The configuration as written
 * @returns The shape
 */
export function shapeOf(raw: Raw): ShapeV8 {
  const version = Number.isInteger(raw.config_version) ? (raw.config_version as number) : undefined;
  if (version !== undefined && version > V8_CONFIG_VERSION) return 'future';
  const { added, rest } = splitLines(raw);
  const old = holdsOld(rest);
  if (version === V8_CONFIG_VERSION) return old ? 'mixed' : 'v8';
  if (Object.keys(added).length === 0 && !newOnCalendar(raw)) return 'old';
  return old || version !== undefined ? 'mixed' : 'v8';
}
