/**
 * What this device chose with the header toolbar, remembered per card: the view the switcher
 * last picked, and the calendars the legend hides.
 *
 * Never written to the configuration: `view` stays the layout the card opens in and the
 * calendars it starts hidden (`hidden_by_default`) stay its starting state, and the toolbar only
 * moves away from that on the device where someone pressed it. One `localStorage` entry holds
 * every card's choice, keyed by a fingerprint of that card's configuration. A changed
 * configuration has a different fingerprint, which is what resets every device to the
 * configured view, and to the calendars it starts hidden, after an edit. The toolbar's reset
 * forgets the choice on the one device where it is pressed.
 *
 * So a choice with no `hidden` means the configured start, which the caller knows and passes in
 * where it reads, and an empty `hidden` means every calendar shown, chosen on this device. The
 * two differ only on a card that starts a calendar hidden; elsewhere nothing writes an empty one.
 *
 * Every tab of the browser shares the one entry, so the legend's half is kept in step across
 * them: a tab hears another's write as a `storage` event ({@link hiddenCalendarsChange}) and
 * reads the entry again when it comes back ({@link readStoredFilter}). Without that, a
 * stale tab writes its whole hidden set over a newer one, and brings back calendars a reset in
 * another tab had shown. The switcher's half needs neither: a view is written as a patch of its
 * own half, never as a copy of a set read earlier, so a stale tab cannot restore one.
 *
 * Storage is optional everywhere here. A browser that refuses it — private mode, a full
 * quota, a policy — leaves the choice in memory for as long as the page lives, and nothing
 * else changes.
 */

import { hashString, isConfigBlock } from './helpers';
import * as Types from '../config/types';
import { VIEWS } from '../config/views';

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/**
 * The one `localStorage` key, shared by every card on every dashboard of this device. v8's own:
 * v7 keeps its choices under the name without the ending, which `choice-carry.ts` moves here.
 */
export const VIEW_CHOICE_STORAGE_KEY = 'calendar_card_pro_view_choice_v8';

/**
 * Bumped when the stored shape changes; an entry of any other version is ignored.
 *
 * Still 1 with the legend's `hidden` added beside `view`: both are optional, and an entry
 * written before the legend existed is one with a view and no hidden calendars. Still 1 with an
 * empty `hidden` kept: a release before `hidden_by_default` drops it and shows every calendar,
 * which is what it says.
 */
const STORAGE_VERSION = 1;

/**
 * What a stored `only` holds for the filter's Not assigned: a key no calendar, list or identity
 * can have, since every one of theirs is an entity id or `identity:<id>`.
 */
export const ONLY_UNASSIGNED = '@unassigned';

/**
 * Most choices kept. A choice belongs to a configuration, and every edit makes a new one, so
 * without a cap the map would only grow. The oldest choices go first.
 */
export const MAX_VIEW_CHOICES = 50;

/**
 * How each view is stored: the layout it is part of, and the mode where the layout has several
 * views. A layout without a mode opens in the one the card says.
 */
export const STORED_VIEWS: Readonly<
  Record<Types.EffectiveView, { readonly view: string; readonly mode?: string }>
> = {
  list: { view: 'agenda', mode: 'list' },
  column: { view: 'agenda', mode: 'day_cards' },
  grid: { view: 'time_grid' },
  month: { view: 'month' },
};

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

interface StoredChoice {
  /** The view the switcher picked, stored as {@link STORED_VIEWS}; absent to follow `view`. */
  view?: Types.EffectiveView;
  /**
   * The calendars the legend hides, by entity id: absent while the card shows those its
   * configuration starts hidden, empty once this device shows every calendar.
   */
  hidden?: string[];
  /**
   * What the filter's Only shows, a chip's key or {@link ONLY_UNASSIGNED}: absent while it shows
   * everyone the chips do (backlog item 823). Kept beside `hidden`, never in it, so leaving Only
   * brings back the chips as they were.
   */
  only?: string;
  /**
   * What the menu beside the date chose: a mode per layout, a number per mode and Grid's lanes
   * (`config/v8/shown.ts` › `Picks`), as stored; its reader checks it.
   */
  picks?: Readonly<Record<string, unknown>>;
  /** When the choice was last changed, in milliseconds since the epoch; orders pruning. */
  at: number;
}

/** The part of `Storage` this module uses, so a test can hand it any stand-in. */
export type ChoiceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

//-----------------------------------------------------------------------------
// FINGERPRINT
//-----------------------------------------------------------------------------

/**
 * JSON with every object's keys in sorted order, arrays left in theirs.
 *
 * Key order carries no meaning in a configuration, but `JSON.stringify` keeps it, and the
 * editor and Home Assistant both rebuild objects. Sorting makes two equal configurations
 * one string however they were assembled; array order is kept because it does carry
 * meaning — the order of `entities` is the order calendars are drawn and deduplicated in.
 *
 * @param value - A configuration or any part of one
 * @returns Canonical JSON text
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  }

  if (isConfigBlock(value)) {
    const members = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${members.join(',')}}`;
  }

  return JSON.stringify(value) ?? 'null';
}

/**
 * Identifies a card's configuration, for keying its remembered view.
 *
 * Taken from the configuration exactly as Home Assistant hands it to `setConfig`, before
 * defaults are merged in, so a default changing in a later release does not reset anyone.
 * Everything in it counts, the dashboard's own layout keys included.
 *
 * @param config - Raw configuration
 * @returns A short fingerprint
 */
export function configFingerprint(config: unknown): string {
  const text = canonicalJson(config);
  return `${hashString(text)}${text.length.toString(36)}`;
}

//-----------------------------------------------------------------------------
// STORAGE
//-----------------------------------------------------------------------------

/**
 * This device's `localStorage`, or null when the browser will not provide it.
 *
 * Reading the property itself can throw — Safari does with storage blocked — so the access
 * is inside the guard too.
 *
 * @returns Storage, or null
 */
export function deviceStorage(): ChoiceStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The view a stored layout and mode are drawn by, or undefined for one this build doesn't draw. */
function storedView(entry: Readonly<Record<string, unknown>>): Types.EffectiveView | undefined {
  return VIEWS.find((each) => {
    const { view, mode } = STORED_VIEWS[each];
    return entry.view === view && (mode === undefined || entry.mode === mode);
  });
}

/**
 * The entity ids in a stored `hidden`, or undefined when it is not a list. An empty list is kept:
 * it says every calendar is shown, which differs from no list on a card that starts one hidden.
 *
 * @param value - The stored value
 * @returns Its strings, in order and without repeats
 */
function hiddenIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && id !== ''))];
}

/**
 * The stored entry's text, or undefined when the storage cannot be read at all.
 *
 * @param storage - Where choices are kept
 * @returns The text, null when there is no entry, undefined when reading fails
 */
function readText(storage: ChoiceStorage | null): string | null | undefined {
  if (!storage) return undefined;

  try {
    return storage.getItem(VIEW_CHOICE_STORAGE_KEY);
  } catch {
    return undefined;
  }
}

/**
 * Every choice in an entry's text, with anything malformed dropped.
 *
 * A choice keeps whichever of its halves is valid. One with neither is dropped.
 *
 * @param text - The entry as stored, or null for none
 * @returns Valid choices by fingerprint; empty when there are none
 */
function parseAll(text: string | null | undefined): Record<string, StoredChoice> {
  if (text === null || text === undefined) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }

  if (!isConfigBlock(parsed) || parsed.version !== STORAGE_VERSION) return {};
  if (!isConfigBlock(parsed.choices)) return {};

  const valid: Record<string, StoredChoice> = {};
  for (const [fingerprint, entry] of Object.entries(parsed.choices)) {
    if (!isConfigBlock(entry) || typeof entry.at !== 'number') continue;
    const view = storedView(entry);
    const hidden = hiddenIds(entry.hidden);
    const only = typeof entry.only === 'string' && entry.only !== '' ? entry.only : undefined;
    const picks = isConfigBlock(entry.picks) ? entry.picks : undefined;
    if ([view, hidden, only, picks].every((half) => half === undefined)) continue;
    valid[fingerprint] = {
      ...(view !== undefined ? { view } : {}),
      ...(hidden !== undefined ? { hidden } : {}),
      ...(only !== undefined ? { only } : {}),
      ...(picks !== undefined ? { picks } : {}),
      at: entry.at,
    };
  }

  return valid;
}

/**
 * Every stored choice, with anything malformed dropped.
 *
 * @param storage - Where choices are kept
 * @returns Valid choices by fingerprint; empty when there are none or storage fails
 */
function readAll(storage: ChoiceStorage | null): Record<string, StoredChoice> {
  return parseAll(readText(storage));
}

/**
 * Writes the choices back, keeping only the newest {@link MAX_VIEW_CHOICES}.
 *
 * @param storage - Where choices are kept
 * @param choices - Every choice to keep
 * @returns Whether the storage now holds them
 */
function writeAll(storage: ChoiceStorage | null, choices: Record<string, StoredChoice>): boolean {
  if (!storage) return false;

  const kept = Object.entries(choices)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, MAX_VIEW_CHOICES)
    .map(([fingerprint, { view, ...rest }]) => [
      fingerprint,
      { ...(view !== undefined && STORED_VIEWS[view]), ...rest },
    ]);

  try {
    if (kept.length === 0) {
      storage.removeItem(VIEW_CHOICE_STORAGE_KEY);
      return true;
    }
    const payload = { version: STORAGE_VERSION, choices: Object.fromEntries(kept) };
    storage.setItem(VIEW_CHOICE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // A full or refused storage keeps the choice for this page only; see the module note.
    return false;
  }
}

/**
 * Changes one half of a configuration's choice and keeps the other, removing the choice once
 * neither half is left.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param patch - The half to change; undefined clears it
 * @param storage - Where choices are kept
 * @param now - The time the change is made
 * @returns Whether the storage now holds the change
 */
function updateChoice(
  fingerprint: string,
  patch: Partial<Omit<StoredChoice, 'at'>>,
  storage: ChoiceStorage | null,
  now: number,
): boolean {
  const choices = readAll(storage);
  const previous = choices[fingerprint];
  const next: StoredChoice = { ...previous, ...patch, at: now };
  for (const half of ['view', 'hidden', 'only', 'picks'] as const) {
    if (next[half] === undefined) delete next[half];
  }

  // `at` alone is left.
  if (Object.keys(next).length === 1) {
    if (!previous) return storage !== null;
    delete choices[fingerprint];
  } else {
    choices[fingerprint] = next;
  }

  return writeAll(storage, choices);
}

/**
 * The view this device last chose for a configuration.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param storage - Where choices are kept
 * @returns The remembered view, or undefined when there is none
 */
export function readViewChoice(
  fingerprint: string,
  storage: ChoiceStorage | null = deviceStorage(),
): Types.EffectiveView | undefined {
  return readAll(storage)[fingerprint]?.view;
}

/**
 * Remembers a view for a configuration, or forgets it when there is no view to keep. The
 * calendars the legend hides for it are kept either way.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param view - The chosen view, or undefined to forget the choice
 * @param storage - Where choices are kept
 * @param now - The time the choice is made
 */
export function writeViewChoice(
  fingerprint: string,
  view: Types.EffectiveView | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): void {
  updateChoice(fingerprint, { view }, storage, now);
}

/**
 * What the menu beside the date chose on this device for a configuration, as stored.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param storage - Where choices are kept
 * @returns The picks, for `config/v8/shown.ts` › `readPicks`, or undefined
 */
export function readStoredPicks(
  fingerprint: string,
  storage: ChoiceStorage | null = deviceStorage(),
): unknown {
  return readAll(storage)[fingerprint]?.picks;
}

/**
 * Remembers what the menu beside the date chose for a configuration, or forgets it. The view, the
 * hidden calendars and Only are kept either way.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param picks - The picks, or undefined for none
 * @param storage - Where choices are kept
 * @param now - The time the choice is made
 */
export function writePicks(
  fingerprint: string,
  picks: object | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): void {
  updateChoice(fingerprint, { picks: picks as StoredChoice['picks'] }, storage, now);
}

/**
 * The calendars the legend hides on this device for a configuration.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param storage - Where choices are kept
 * @param start - The calendars the configuration starts hidden, for a device that chose nothing
 * @returns Entity ids, or an empty list when every calendar is shown
 */
export function readHiddenCalendars(
  fingerprint: string,
  storage: ChoiceStorage | null = deviceStorage(),
  start: ReadonlyArray<string> = [],
): string[] {
  return readAll(storage)[fingerprint]?.hidden ?? [...start];
}

/** What the filter chose for a configuration on this device ({@link readStoredFilter}). */
export interface StoredFilter {
  /** Entity ids of the hidden calendars; the configured start where the device chose nothing. */
  readonly hidden: string[];
  /** What Only shows, a chip's key or {@link ONLY_UNASSIGNED}; undefined for everyone. */
  readonly only: string | undefined;
}

/**
 * The calendars the legend hides for a configuration and what its Only shows, as the storage holds
 * them now, from one read of the entry both ride in; undefined when it cannot be read.
 *
 * {@link readHiddenCalendars} answers an empty list where it cannot be read, which is right for a
 * card starting up and wrong for one catching up: there, an unreadable storage says nothing, and
 * must not show every calendar again.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param storage - Where choices are kept
 * @param start - The calendars the configuration starts hidden, for a device that chose nothing
 * @returns Both choices, or undefined
 */
export function readStoredFilter(
  fingerprint: string,
  storage: ChoiceStorage | null = deviceStorage(),
  start: ReadonlyArray<string> = [],
): StoredFilter | undefined {
  const text = readText(storage);
  if (text === undefined) return undefined;
  const choice = parseAll(text)[fingerprint];
  return { hidden: choice?.hidden ?? [...start], only: choice?.only };
}

/**
 * Remembers which calendars the legend hides for a configuration, or forgets it, leaving the
 * configured start, when given none. The caller forgets it whenever the set is the configured
 * start, so a card that starts nothing hidden writes no empty list. The view chosen for it is
 * kept either way.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param hidden - Entity ids of the hidden calendars, empty to show every one, or undefined for
 *   the configured start
 * @param storage - Where choices are kept
 * @param now - The time the choice is made
 * @returns Whether the storage now holds them
 */
export function writeHiddenCalendars(
  fingerprint: string,
  hidden: ReadonlyArray<string> | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  return updateChoice(fingerprint, { hidden: hiddenIds(hidden) }, storage, now);
}

/**
 * Remembers what the filter's Only shows for a configuration, or forgets it for everyone. The view
 * and the hidden calendars are kept either way.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param only - A chip's key or {@link ONLY_UNASSIGNED}, or undefined for everyone
 * @param storage - Where choices are kept
 * @param now - The time the choice is made
 * @returns Whether the storage now holds it
 */
export function writeOnlyChoice(
  fingerprint: string,
  only: string | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  return updateChoice(fingerprint, { only }, storage, now);
}

/**
 * Forgets everything this device chose for a configuration, the view, the hidden calendars and
 * Only together, in one write. What the toolbar's reset does to storage.
 *
 * @param fingerprint - From {@link configFingerprint}
 * @param storage - Where choices are kept
 * @returns Whether the storage now holds no choice for it
 */
export function forgetChoice(
  fingerprint: string,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  const choices = readAll(storage);
  if (!Object.prototype.hasOwnProperty.call(choices, fingerprint)) return storage !== null;
  delete choices[fingerprint];
  return writeAll(storage, choices);
}

/** The parts of a `storage` event this module reads, so a test can hand it a plain object. */
export type ChoiceStorageChange = Pick<StorageEvent, 'key' | 'oldValue' | 'newValue'>;

/**
 * The calendars now hidden for a configuration, when another tab's write changed them.
 *
 * Read from the event's own before and after, not from the storage, so a write that changed
 * only another configuration's choice, or only this one's view, is no change here. A cleared
 * storage (`key` null) carries neither, and leaves the configured start.
 *
 * @param change - A `storage` event from `window`
 * @param fingerprint - From {@link configFingerprint}
 * @param start - The calendars the configuration starts hidden, for a choice with none stored
 * @returns The hidden entity ids now stored, or undefined when this choice's set is unchanged
 */
export function hiddenCalendarsChange(
  change: ChoiceStorageChange,
  fingerprint: string,
  start: ReadonlyArray<string> = [],
): string[] | undefined {
  if (change.key === null) return [...start];
  if (change.key !== VIEW_CHOICE_STORAGE_KEY) return undefined;

  const before = parseAll(change.oldValue)[fingerprint]?.hidden ?? [...start];
  const after = parseAll(change.newValue)[fingerprint]?.hidden ?? [...start];
  const same = before.length === after.length && before.every((id) => after.includes(id));
  return same ? undefined : after;
}

/**
 * What the filter's Only shows now for a configuration, when another tab's write changed it, read
 * from the event's own before and after as {@link hiddenCalendarsChange} reads the hidden set.
 *
 * @param change - A `storage` event from `window`
 * @param fingerprint - From {@link configFingerprint}
 * @returns `{ only }`, `only` undefined for everyone, or undefined where it is unchanged
 */
export function onlyChoiceChange(
  change: ChoiceStorageChange,
  fingerprint: string,
): { only: string | undefined } | undefined {
  if (change.key === null) return { only: undefined };
  if (change.key !== VIEW_CHOICE_STORAGE_KEY) return undefined;
  const before = parseAll(change.oldValue)[fingerprint]?.only;
  const after = parseAll(change.newValue)[fingerprint]?.only;
  return before === after ? undefined : { only: after };
}
