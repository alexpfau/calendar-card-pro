/**
 * Split This Calendar as data: when a calendar entry can be split in two and when it cannot, and
 * the two entries a split writes in its place.
 *
 * DOM-free. What it promises is tested where it can fail, through the card's own `processEvents`
 * and `groupEventsByDay` (`tests/split-membership.dst.test.ts`): every event the entry shows now
 * lands in exactly one of the two parts, none twice and none missing. Each refusal names a case
 * where two entries could not keep that promise.
 */

import { type ListState, duplicateEntry } from './calendar-list';
import { asEntityConfig } from './entities';
import { compiles, orPatterns, toPattern } from './word-lists';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import { filterMatchOf } from '../../utils/word-match';

/** How to split: by event type, or by words in one field, matched one way. */
export type SplitHow =
  | { kind: 'type' }
  | {
      kind: 'words';
      terms: ReadonlyArray<string>;
      field: Types.FilterField;
      /** How the words match; absent, anywhere. */
      match?: Types.FilterMatch;
    };

/** Why a method cannot be used, by string key, and what Match Against and Match Words are held
 * to. */
export interface SplitRefusals {
  /** An effective all-day or timed event type, the entry's own or the card's: by type only. */
  readonly type?: string;
  /** Its own allowlist: by words only. */
  readonly words?: string;
  /** A blocklist or allowlist the card cannot read: by words only. */
  readonly pattern?: string;
  /** Its own Compact Events to Show: both methods. */
  readonly budget?: string;
  /** Match Against held to the field the entry's own blocklist looks in. */
  readonly field?: Types.FilterField;
  /** Match Words held to how the entry's own blocklist matches. */
  readonly match?: Types.FilterMatch;
}

/**
 * The field a word list is matched against, read as the card reads it (`filterSubject`): the
 * title unless `filter_field` names the location or the description.
 *
 * @param value - The stored `filter_field`
 * @returns The field
 */
export function filterFieldOf(value: unknown): Types.FilterField {
  return value === 'location' || value === 'description' ? value : 'title';
}

/**
 * The event type an entry keeps, as the card resolves it (`events.ts` › `resolveEventType`): its
 * own, else the card's, and anything but `timed` or `all_day` keeps every event.
 *
 * @param entry - The entry
 * @param card - The card's configuration
 * @returns The type
 */
export function effectiveEventType(
  entry: Types.EntityConfig,
  card: Readonly<Types.Config>,
): Types.EventType {
  const configured = entry.event_type ?? card.event_type;
  return configured === 'timed' || configured === 'all_day' ? configured : 'all';
}

/**
 * When a split cannot keep what the entry shows, and why, as string keys.
 *
 * @param entry - The entry as stored
 * @param card - The card's configuration
 * @returns The refusals that apply, and what Match Against and Match Words are held to
 */
export function refusals(
  entry: string | Types.EntityConfig,
  card: Readonly<Types.Config>,
): SplitRefusals {
  const own = asEntityConfig(entry);
  const result: { -readonly [K in keyof SplitRefusals]: SplitRefusals[K] } = {};
  const type = effectiveEventType(own, card);
  if (type !== 'all') {
    result.type = `split.refused.${type}${own.event_type == null ? '_card' : ''}`;
  }
  // Truthiness, as the card tests a list before building it (`filterEventsForEntity`).
  const blocklist = own.blocklist ? String(own.blocklist) : '';
  const allowlist = own.allowlist ? String(own.allowlist) : '';
  if (blocklist && !compiles(blocklist, own.filter_match)) {
    result.pattern = 'split.refused.blocklist';
  } else if (allowlist && !compiles(allowlist, own.filter_match)) {
    result.pattern = 'split.refused.allowlist';
  }
  if (allowlist) result.words = 'split.refused.words';
  if (Config.toValidNumber(own.compact_events_to_show, 0) !== undefined) {
    result.budget = 'split.refused.budget';
  }
  // Part 2 joins the words to the blocklist, and one entry matches both one way, in one field.
  if (blocklist && result.pattern === undefined) {
    result.field = filterFieldOf(own.filter_field);
    result.match = filterMatchOf(own.filter_match);
  }
  return result;
}

/**
 * The two entries a split writes: each draft with its rule applied, all-day or worded first.
 *
 * By words, part 1 keeps the words as its allowlist, beside a blocklist it already has; part 2
 * takes them as its blocklist, joined to one it already has. `filter_field` is written on both
 * unless the words are matched against the title, and `filter_match` unless they match anywhere.
 *
 * @param entry - The entry as stored
 * @param how - How to split it
 * @param drafts - The two editable entries, defaulting to the original for both
 * @returns The two entries
 */
export function splitEntry(
  entry: string | Types.EntityConfig,
  how: SplitHow,
  drafts?: readonly [Types.EntityConfig, Types.EntityConfig],
): readonly [Types.EntityConfig, Types.EntityConfig] {
  const base = asEntityConfig(entry);
  const [first, second] = (drafts ?? [base, base]).map((part) => structuredClone(part));
  if (how.kind === 'type') {
    first.event_type = 'all_day';
    second.event_type = 'timed';
  } else {
    const words = toPattern(how.terms);
    first.allowlist = words;
    second.blocklist = base.blocklist ? orPatterns(String(base.blocklist), words) : words;
    for (const part of [first, second]) {
      if (how.field === 'title') delete part.filter_field;
      else part.filter_field = how.field;
      const match = how.match ?? 'anywhere';
      if (match === 'anywhere') delete part.filter_match;
      else part.filter_match = match;
    }
  }
  return [first, second];
}

/**
 * The list with an entry split in two: part 1 in its place under its key, part 2 right after it
 * under a new key, every other entry and key as it was.
 *
 * @param state - The list
 * @param index - The entry's position
 * @param pair - What `splitEntry` wrote
 * @param newKey - Part 2's key
 * @returns The list
 */
export function splitInList(
  state: ListState,
  index: number,
  pair: readonly [Types.EntityConfig, Types.EntityConfig],
  newKey: number,
): ListState {
  const next = duplicateEntry(state, index, newKey);
  const entities = [...next.entities];
  entities[next.keys.indexOf(state.keys[index])] = pair[0];
  entities[next.keys.indexOf(newKey)] = pair[1];
  return { entities, keys: next.keys };
}
