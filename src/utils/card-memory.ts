/**
 * What people chose on this device, card by card, kept across an edit of the card.
 *
 * One `localStorage` entry holds a record for each card the device has seen, by the fingerprint of
 * its configuration, and for each dashboard the cards that stood on it. The second is what lets a
 * card be recognized once an edit has changed its fingerprint (`card-pairing.ts`), and why a card
 * nobody chose anything on has a record as well: without one, an edit of it would look like the
 * arrival of a card resembling its neighbor, and take that one's choices.
 *
 * **One choice, one setting.** Each choice is kept with the value its author's setting had when it
 * was made ({@link Reference}). Where another value applies now, that choice is dropped, and only
 * it. A dropped choice is kept for a day, unread, so that undoing the edit brings it back.
 *
 * Every function here reads the storage, works out the change and writes it in one go, never from
 * anything read earlier, so two tabs cannot put back what the other took away. Storage is optional:
 * where the browser refuses it, nothing is remembered and nothing else changes.
 */

import { type KnownCard, type Outline, pairCards } from './card-pairing';
import { isConfigBlock } from './helpers';
import { type ChoiceStorage, deviceStorage } from './view-choice';
import * as Constants from '../config/constants';

/** The key, shared by every card on every dashboard of this device. */
export const CARD_MEMORY_STORAGE_KEY = 'calendar_card_pro_card_memory';

/** The most cards remembered; the ones on the open dashboard are never among those let go. */
export const MAX_CARDS = 50;

/** How long a dropped choice can come back, and how often being seen is noted at most. */
export const DAY = 24 * 60 * 60 * 1000;

const VERSION = 1;

//-----------------------------------------------------------------------------
// CHOICES
//-----------------------------------------------------------------------------

/** An author's setting and what it says: what a choice was made against. */
export interface Reference {
  /** The setting, by its path in the configuration. */
  readonly setting: string;
  /** The value that applies, a built-in default's included. */
  readonly value: unknown;
  /** Whether the configuration says so, anywhere the setting takes its value from. */
  readonly written: boolean;
}

/** One choice. */
export interface Choice {
  readonly value: unknown;
  /** What it answers to; absent for one that answers to no setting. */
  readonly against?: Reference;
}

/** A card's choices by name. */
export type Choices = Readonly<Record<string, Choice>>;

/**
 * What a card's configuration says about a choice: the setting as it is now, `true` for a choice
 * that answers to none and still names something the card has, or undefined for one that no longer
 * can be made, such as a view the card does not offer. Asked only about a card that was edited.
 *
 * @param name - The choice's name
 * @param choice - The choice, whose `against` says which setting it was made against
 */
export type Author = (name: string, choice: Choice) => Reference | true | undefined;

interface KeptChoice extends Choice {
  /** When it was dropped, in milliseconds since the epoch. */
  readonly dropped?: number;
}

/**
 * Whether an author's setting still says what a choice was made against. A built-in default that a
 * new version changes is not the author's doing, and neither is a line that says what applied
 * without it.
 */
function unchanged(was: Reference | undefined, is: Reference | true): boolean {
  if (was === undefined || is === true) return was === undefined && is === true;
  if (was.setting !== is.setting) return false;
  return (!was.written && !is.written) || JSON.stringify(was.value) === JSON.stringify(is.value);
}

/** A card's choices after an edit: each as it was, dropped, or back again. */
function carry(
  choices: Readonly<Record<string, KeptChoice>>,
  author: Author,
  now: number,
): Record<string, KeptChoice> {
  const carried: Record<string, KeptChoice> = {};
  for (const [name, { dropped, ...choice }] of Object.entries(choices)) {
    if (dropped !== undefined && now - dropped >= DAY) continue;
    const is = author(name, choice);
    const stands = is !== undefined && unchanged(choice.against, is);
    carried[name] = stands ? choice : { ...choice, dropped: dropped ?? now };
  }
  return carried;
}

//-----------------------------------------------------------------------------
// STORAGE
//-----------------------------------------------------------------------------

interface CardRecord {
  /** Absent for a card its dashboard's configuration does not hold, which is never paired. */
  readonly outline?: Outline;
  readonly choices: Readonly<Record<string, KeptChoice>>;
  /** When a dashboard last showed it, give or take a day. */
  readonly seen: number;
}

/** A card's place on a dashboard: its fingerprint, and that of its configuration as written. */
type Stood = readonly [key: string, written: string];

interface Memory {
  cards: Record<string, CardRecord>;
  /** Each dashboard's cards as they last stood there, in order. */
  dashboards: Record<string, ReadonlyArray<Stood>>;
  /** Whether this version of the card worked out the fingerprints. */
  ours: boolean;
}

const keysIn = (dashboards: Memory['dashboards']) =>
  new Set(Object.values(dashboards).flatMap((cards) => cards.map(([key]) => key)));

const has = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
/** An object with no inherited members, since its keys come from a configuration or an address. */
const bare = <T>(entries: Iterable<readonly [string, T]>): Record<string, T> =>
  Object.assign(Object.create(null) as Record<string, T>, Object.fromEntries(entries));

function validReference(value: unknown): value is Reference {
  return (
    isConfigBlock(value) && typeof value.setting === 'string' && typeof value.written === 'boolean'
  );
}

function validChoice(value: unknown): value is KeptChoice {
  return (
    isConfigBlock(value) &&
    has(value, 'value') &&
    (value.against === undefined || validReference(value.against)) &&
    (value.dropped === undefined || typeof value.dropped === 'number')
  );
}

function validRecord(value: unknown): CardRecord | undefined {
  if (!isConfigBlock(value) || typeof value.seen !== 'number') return undefined;
  if (!isConfigBlock(value.choices)) return undefined;
  const { outline } = value;
  const drawn =
    isConfigBlock(outline) &&
    typeof outline.sources === 'string' &&
    typeof outline.lines === 'string';
  return {
    ...(drawn ? { outline: { sources: outline.sources, lines: outline.lines } as Outline } : {}),
    choices: bare(
      Object.entries(value.choices).filter((entry): entry is [string, KeptChoice] =>
        validChoice(entry[1]),
      ),
    ),
    seen: value.seen,
  };
}

function validStood(value: unknown, cards: Record<string, CardRecord>): value is Stood {
  return (
    Array.isArray(value) &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'string' &&
    has(cards, value[0]) &&
    cards[value[0]].outline !== undefined
  );
}

/**
 * The memory in an entry's text, anything malformed in it left out.
 *
 * @param text - The entry, or null for none
 * @returns The memory, or undefined where a newer version wrote it, which is left alone
 */
function parse(text: string | null): Memory | undefined {
  const empty = (): Memory => ({ cards: bare([]), dashboards: bare([]), ours: true });
  if (text === null) return empty();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return empty();
  }
  if (!isConfigBlock(parsed)) return empty();
  if (parsed.version !== VERSION) return undefined;
  const cards = bare(
    Object.entries(isConfigBlock(parsed.cards) ? parsed.cards : {}).flatMap(([key, value]) => {
      const record = validRecord(value);
      return record ? [[key, record] as const] : [];
    }),
  );
  const dashboards = bare(
    Object.entries(isConfigBlock(parsed.dashboards) ? parsed.dashboards : {}).map(
      ([path, stood]) =>
        [
          path,
          (Array.isArray(stood) ? stood : []).filter((one) => validStood(one, cards)),
        ] as const,
    ),
  );
  return { cards, dashboards, ours: parsed.by === Constants.VERSION.CURRENT };
}

function read(storage: ChoiceStorage | null): Memory | undefined {
  try {
    return storage ? parse(storage.getItem(CARD_MEMORY_STORAGE_KEY)) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Writes the memory back without what has had its day, and with no more than {@link MAX_CARDS}
 * cards: those of the open dashboard always, then those somebody chose something on, then those
 * seen last.
 *
 * @param open - The fingerprints of the cards that stay whatever happens
 * @returns Whether the storage holds it now
 */
function write(
  storage: ChoiceStorage,
  memory: Memory,
  open: ReadonlySet<string>,
  now: number,
): boolean {
  const standing = keysIn(memory.dashboards);
  const rank = ([key, { choices }]: readonly [string, CardRecord]) =>
    open.has(key) ? 2 : Object.keys(choices).length > 0 ? 1 : 0;
  const cards = Object.entries(memory.cards)
    .map(([key, record]) => {
      const choices = Object.entries(record.choices).filter(
        ([, { dropped }]) => dropped === undefined || now - dropped < DAY,
      );
      return [key, { ...record, choices: Object.fromEntries(choices) }] as const;
    })
    // One that stands nowhere is kept for its choices alone.
    .filter((entry) => standing.has(entry[0]) || rank(entry) > 0)
    .sort((a, b) => rank(b) - rank(a) || b[1].seen - a[1].seen)
    .filter((entry, place) => place < MAX_CARDS || open.has(entry[0]));
  const kept = new Set(cards.map(([key]) => key));
  const dashboards = Object.entries(memory.dashboards)
    .map(([path, stood]) => [path, stood.filter(([key]) => kept.has(key))] as const)
    .filter(([, stood]) => stood.length > 0);
  try {
    if (cards.length === 0) storage.removeItem(CARD_MEMORY_STORAGE_KEY);
    else {
      storage.setItem(
        CARD_MEMORY_STORAGE_KEY,
        JSON.stringify({
          version: VERSION,
          by: Constants.VERSION.CURRENT,
          cards: Object.fromEntries(cards),
          dashboards: Object.fromEntries(dashboards),
        }),
      );
    }
    return true;
  } catch {
    return false;
  }
}

//-----------------------------------------------------------------------------
// A CARD'S CHOICES
//-----------------------------------------------------------------------------

const standingIn = (record: CardRecord | undefined): Choices =>
  bare(Object.entries(record?.choices ?? {}).filter(([, { dropped }]) => dropped === undefined));

/** Whether the device has a record of a card, chosen on or not. */
export function knowsCard(key: string, storage: ChoiceStorage | null = deviceStorage()): boolean {
  return has(read(storage)?.cards ?? {}, key);
}

/**
 * What the device's viewers chose on a card.
 *
 * @param key - The card's fingerprint
 * @param storage - Where choices are kept
 * @returns Its choices, none where nothing is remembered
 */
export function readChoices(key: string, storage: ChoiceStorage | null = deviceStorage()): Choices {
  return standingIn(read(storage)?.cards[key]);
}

/**
 * A card's choices in one side of a `storage` event, by which another tab's write is heard.
 *
 * @param text - The event's `oldValue` or `newValue`
 * @param key - The card's fingerprint
 */
export function choicesInText(text: string | null, key: string): Choices {
  return standingIn(parse(text)?.cards[key]);
}

/**
 * Remembers choices for a card, or forgets some of them.
 *
 * @param key - The card's fingerprint
 * @param patch - The choices to change by name, undefined for one to forget
 * @param storage - Where choices are kept
 * @param now - When they are made
 * @returns Whether the storage holds them now
 */
export function choose(
  key: string,
  patch: Readonly<Record<string, Choice | undefined>>,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  const memory = read(storage);
  if (!memory || !storage) return false;
  const record = memory.cards[key];
  const choices = { ...record?.choices, ...patch };
  memory.cards[key] = {
    ...record,
    choices: Object.fromEntries(
      Object.entries(choices).filter((entry): entry is [string, KeptChoice] => !!entry[1]),
    ),
    seen: now,
  };
  const beside = Object.entries(memory.dashboards).filter(([, stood]) =>
    stood.some(([one]) => one === key),
  );
  return write(storage, memory, keysIn(bare(beside)).add(key), now);
}

/**
 * Forgets what was chosen on a card, as the toolbar's Reset does, dropped choices included. The
 * card stays known, so nothing it was before can bring a choice back.
 *
 * @param key - The card's fingerprint
 * @param which - The choices to forget, by name; all of them by default
 * @param storage - Where choices are kept
 * @param now - When it is reset
 * @returns Whether the storage holds none of them now
 */
export function forgetChoices(
  key: string,
  which: (name: string) => boolean = () => true,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  const memory = read(storage);
  if (!memory) return false;
  const names = Object.keys(memory.cards[key]?.choices ?? {}).filter(which);
  if (names.length === 0) return true;
  return choose(key, Object.fromEntries(names.map((name) => [name, undefined])), storage, now);
}

//-----------------------------------------------------------------------------
// A DASHBOARD'S CARDS
//-----------------------------------------------------------------------------

/** A card as it stands on a dashboard. */
export interface DashboardCard {
  /** The fingerprint of its configuration as written. */
  readonly written: string;
  /**
   * Reads the configuration. Only asked of a card that is not known as written, since bringing a
   * configuration up to date costs far more than everything here together.
   */
  readonly read: () => KnownCard & {
    /** What the configuration says about a choice. */
    readonly author: Author;
  };
}

/**
 * Whether the device has seen a dashboard. Where it has not, no card of it can have been edited,
 * and there is no hurry to settle it.
 */
export function knowsDashboard(
  dashboard: string,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  return has(read(storage)?.dashboards ?? {}, dashboard);
}

/**
 * Takes up a dashboard's cards as they stand now: recognizes the edited ones and gives each its
 * choices, all but those about a setting that was edited, and notes the new ones.
 *
 * All of the dashboard's cards at once, so that no card's place in the load decides anything. An
 * edited card gets a copy, and what it was is let go only once it stands on no dashboard: a copy of
 * the card elsewhere, or its twin beside it, keeps its own. A card that vanished with nothing in
 * its place is found again by its fingerprint alone, as after an undone deletion, and never gives
 * its choices to one that comes later.
 *
 * Never call it for a preview or while the dashboard is being edited.
 *
 * @param dashboard - The dashboard, by its address
 * @param cards - Every card of ours its configuration holds, in order
 * @param storage - Where choices are kept
 * @param now - When it is looked at
 * @returns Whether anything changed, and every card on the page has to read its choices again
 */
export function settleDashboard(
  dashboard: string,
  cards: ReadonlyArray<DashboardCard>,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  const memory = read(storage);
  if (!memory || !storage) return false;
  const were = memory.dashboards[dashboard] ?? [];
  // Another version may work out another fingerprint for the same lines.
  const known = new Map(memory.ours ? were.map(([key, written]) => [written, key]) : []);
  const same =
    were.length === cards.length &&
    cards.every(({ written }, place) => known.get(written) === were[place][0]);
  if (same && were.every(([key]) => now - memory.cards[key].seen < DAY)) return false;

  const outlined = (key: string) => ({ key, outline: memory.cards[key].outline as Outline });
  const stand = cards.map(({ written, read: readCard }) => {
    const key = known.get(written);
    return { written, author: undefined, ...(key === undefined ? readCard() : outlined(key)) };
  });
  const paired = pairCards(
    were.map(([key]) => outlined(key)),
    stand,
  );
  for (const { key, outline, author } of stand) {
    const record = memory.cards[key];
    const from = record ? undefined : memory.cards[paired.get(key) ?? ''];
    const choices = from && author ? carry(from.choices, author, now) : {};
    memory.cards[key] = { outline, choices: record?.choices ?? choices, seen: now };
  }
  memory.dashboards[dashboard] = stand.map(({ key, written }) => [key, written]);
  const standing = keysIn(memory.dashboards);
  for (const key of paired.values()) if (!standing.has(key)) delete memory.cards[key];
  const open = new Set(stand.map(({ key }) => key));
  return write(storage, memory, open, now) && !same;
}
