/**
 * What people chose on this device, card by card, kept across an edit of the card.
 *
 * One `localStorage` entry holds a record for each card the device has seen, by the fingerprint of
 * its configuration, and for each dashboard the cards that stood on it. The second is what lets a
 * card be recognized once an edit has changed its fingerprint (`card-pairing.ts`), and why a card
 * nobody chose anything on has a record as well: without one, an edit of it would look like the
 * arrival of a card resembling its neighbor, and take that one's choices. A device on which nobody
 * chose anything on any card has no entry at all (`device-choices.ts` › `remember`).
 *
 * **One choice, one setting.** Each choice is kept with the value its author's setting had when it
 * was made ({@link Reference}). Where another value applies now, that choice is dropped, and only
 * it. A dropped choice is kept for a day, unread, so that undoing the edit brings it back.
 *
 * **Several tabs.** `localStorage` has no transaction, and a lock (`navigator.locks`) is to be had
 * over https alone, which most homes do not use. So what takes long is done first, and then the
 * entry is read, changed and written in one go. What remains is a write between another tab's read
 * and its write, a matter of milliseconds: the later one wins whole, and a Reset in the other has
 * to be pressed again. A tab that still holds an older state of a dashboard changes nothing
 * ({@link DashboardState}).
 *
 * **What is not promised.**
 * - A dashboard is looked at only by a card on it. Where its last card was deleted, nothing notes
 *   that, and a card much like it that is put there later is taken for it.
 * - A clock set back is noticed by the last write. Where nothing was written since a choice was
 *   dropped, it can still come back once more than a day has passed.
 * - The age of a dashboard's state is when this page first saw it, not when it was saved. A page
 *   that slept through an edit and looks at its old state only after waking counts as newer, until
 *   it has read the dashboard again.
 * - Cards are told apart by how they look. Two that exchanged their looks and both got a new title
 *   are taken to have changed places, and where a card was moved to a dashboard and edited in the
 *   same absence as a card like it there, it may be taken for that one.
 * - What a newer version adds is kept, but for an outline, which is worked out anew.
 * - Where the browser refuses to write, a full storage above all, nothing is remembered, and each
 *   load of the page works out the same edit again.
 * - Values are kept as they are found. Whoever reads a choice checks that the card can use it.
 */

import { type KnownCard, type Outline, pairCards } from './card-pairing';
import { hasOwn, isConfigBlock } from './helpers';
import { type ChoiceStorage, canonicalJson, deviceStorage } from './view-choice';
import * as Constants from '../config/constants';

/** The key, shared by every card on every dashboard of this device. */
export const CARD_MEMORY_STORAGE_KEY = 'calendar_card_pro_card_memory';

/**
 * The most cards remembered. Those without a choice go first, and those not seen for longest among
 * either. A dashboard with more cards of ours than this is not settled: an edit there forgets.
 */
export const MAX_CARDS = 100;

/** The most places on dashboards remembered; the dashboards not seen for longest go first. */
export const MAX_PLACES = 2 * MAX_CARDS;

/** How long a dropped choice can come back, and how often being seen is noted at most. */
export const DAY = 24 * 60 * 60 * 1000;

/** How far a clock may be corrected without counting as set back. */
const CLOCK_SLACK = 60 * 1000;

/** How many of a card's earlier fingerprints are kept, for a tab that still shows it as it was. */
const MAX_EARLIER = 5;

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
  return (!was.written && !is.written) || canonicalJson(was.value) === canonicalJson(is.value);
}

/** Whether a dropped choice can still come back. */
const canReturn = (dropped: number, now: number) => now - dropped < DAY;

/** A card's choices after an edit: each as it was, dropped, or back again. */
function carry(
  choices: Readonly<Record<string, KeptChoice>>,
  author: Author,
  now: number,
): Record<string, KeptChoice> {
  const carried: Record<string, KeptChoice> = {};
  for (const [name, { dropped, ...choice }] of Object.entries(choices)) {
    if (dropped !== undefined && !canReturn(dropped, now)) continue;
    const is = author(name, choice);
    const stands = is !== undefined && unchanged(choice.against, is);
    carried[name] = stands ? upToDate(choice, is) : { ...choice, dropped: dropped ?? now };
  }
  return carried;
}

/**
 * A choice that stands, against what applies now: the next edit is compared with that, so writing
 * out what applies is no change, whichever version's default it is.
 */
const upToDate = (choice: Choice, is: Reference | true): Choice =>
  is === true ? choice : { ...choice, against: is };

/** The same for a card nobody edited, where a new version changed a default. */
function refreshed(record: CardRecord, author: Author): CardRecord {
  const choices = Object.entries(record.choices).map(([name, choice]): [string, KeptChoice] => {
    const is = author(name, choice);
    const stands = is !== undefined && unchanged(choice.against, is);
    return [name, stands ? upToDate(choice, is) : choice];
  });
  return { ...record, choices: Object.fromEntries(choices) };
}

//-----------------------------------------------------------------------------
// STORAGE
//-----------------------------------------------------------------------------

// Each of these may hold more than it names: what a newer version of the card added is kept.

interface CardRecord {
  /** Absent for a card its dashboard's configuration does not hold, which is never paired. */
  readonly outline?: Outline;
  readonly choices: Readonly<Record<string, KeptChoice>>;
  /** When it was last seen on a dashboard or chosen on, give or take a day. */
  readonly seen: number;
  /** What its fingerprint was before its edits, the newest first. */
  readonly earlier?: ReadonlyArray<string>;
}

/**
 * A card's place on a dashboard: its fingerprint, that of its configuration as written, and the id
 * written in it. The id stands here and not in the card's record, which a copy of the card shares.
 */
type Place = readonly [key: string, written: string, id?: string];

interface Dashboard {
  /** Its cards as they last stood there, in order. */
  readonly cards: ReadonlyArray<Place>;
  /** Since when they have, as far as this device knows. */
  readonly since: number;
  readonly seen: number;
  /** The version of the card that worked out the fingerprints. */
  readonly by: unknown;
}

interface Memory {
  readonly cards: Record<string, CardRecord>;
  readonly dashboards: Record<string, Dashboard>;
  /** When it was last written. */
  readonly at: number;
}

/** An object with no inherited members, since its keys come from a configuration or an address. */
const bare = <T>(entries: Iterable<readonly [string, T]>): Record<string, T> =>
  Object.assign(Object.create(null) as Record<string, T>, Object.fromEntries(entries));

/** The members of a block that `read` can make sense of. */
function each<T>(block: unknown, read: (value: unknown) => T | undefined): Record<string, T> {
  return bare(
    Object.entries(isConfigBlock(block) ? block : {}).flatMap(([key, value]) => {
      const one = read(value);
      return one === undefined ? [] : [[key, one] as const];
    }),
  );
}

function readChoice(value: unknown): KeptChoice | undefined {
  if (!isConfigBlock(value) || !hasOwn(value, 'value')) return undefined;
  const { against, dropped } = value;
  const answers =
    against === undefined ||
    (isConfigBlock(against) &&
      typeof against.setting === 'string' &&
      typeof against.written === 'boolean');
  const timed = dropped === undefined || typeof dropped === 'number';
  return answers && timed ? (value as unknown as KeptChoice) : undefined;
}

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

function readRecord(value: unknown): CardRecord | undefined {
  if (!isConfigBlock(value) || typeof value.seen !== 'number' || !isConfigBlock(value.choices)) {
    return undefined;
  }
  const { outline, earlier, ...rest } = value;
  const drawn =
    isConfigBlock(outline) &&
    typeof outline.sources === 'string' &&
    typeof outline.lines === 'string';
  return {
    ...rest,
    seen: value.seen,
    choices: each(value.choices, readChoice),
    ...(drawn ? { outline: outline as unknown as Outline } : {}),
    ...(isTexts(earlier) ? { earlier } : {}),
  };
}

function readDashboard(value: unknown): Dashboard | undefined {
  if (!isConfigBlock(value) || !Array.isArray(value.cards)) return undefined;
  const { since, seen, by } = value;
  if (typeof since !== 'number' || typeof seen !== 'number') return undefined;
  const cards = value.cards.filter(
    (one): one is Place => isTexts(one) && (one.length === 2 || one.length === 3),
  ) as ReadonlyArray<Place>;
  return { ...value, cards, since, seen, by };
}

/**
 * The memory in an entry's text, anything malformed in it left out.
 *
 * @param text - The entry, or null for none
 * @returns The memory, or undefined where a version with another way to write it did, which is
 *   left alone
 */
function parse(text: string | null): Memory | undefined {
  let parsed: unknown;
  try {
    parsed = text === null ? undefined : JSON.parse(text);
  } catch {
    // Nothing anyone could read.
  }
  if (!isConfigBlock(parsed)) return { cards: bare([]), dashboards: bare([]), at: 0 };
  if (parsed.version !== VERSION) return undefined;
  return {
    ...parsed,
    cards: each(parsed.cards, readRecord),
    dashboards: each(parsed.dashboards, readDashboard),
    at: typeof parsed.at === 'number' ? parsed.at : 0,
  };
}

/**
 * The memory as the storage holds it now, or undefined where there is none to work with.
 *
 * Where it was last written in what is now the future, the clock was set back: no time in it says
 * anything then, so no dropped choice can come back and no state of a dashboard is newer.
 */
function load(
  storage: ChoiceStorage | null,
  now: number,
  read: (text: string | null) => Memory | undefined = parse,
): Memory | undefined {
  let memory: Memory | undefined;
  try {
    memory = storage ? read(storage.getItem(CARD_MEMORY_STORAGE_KEY)) : undefined;
  } catch {
    return undefined;
  }
  if (!memory || memory.at - now <= CLOCK_SLACK) return memory;
  return {
    ...memory,
    cards: each(memory.cards, (record) => ({
      ...(record as CardRecord),
      choices: standingIn(record as CardRecord),
      seen: 0,
    })),
    dashboards: each(memory.dashboards, (one) => ({ ...(one as Dashboard), since: 0, seen: 0 })),
  };
}

/** The entries last looked at, since every card of a dashboard asks for the same one. */
let looked: ReadonlyArray<{ readonly text: string | null; readonly memory?: Memory }> = [];

/** The memory to look at and never to change, read from its text once. */
const look = (storage: ChoiceStorage | null): Memory | undefined =>
  load(storage, Date.now(), (text) => {
    const known = looked.find((one) => one.text === text);
    const found = known ?? { text, memory: parse(text) };
    // Two, for what the page holds and has not written yet.
    if (!known) looked = [found, ...looked.slice(0, 1)];
    return found.memory;
  });

/** Every card that stands on a dashboard. */
const standing = (dashboards: Memory['dashboards']) =>
  new Set(Object.values(dashboards).flatMap(({ cards }) => cards.map(([key]) => key)));

/**
 * Writes the memory back without what has had its day, within {@link MAX_CARDS} and
 * {@link MAX_PLACES}. A card keeps its place on a dashboard where its record has gone.
 *
 * @param kept - The card being chosen on, which is never the one let go
 * @returns Whether the storage holds it now
 */
function write(storage: ChoiceStorage, memory: Memory, now: number, kept?: string): boolean {
  let places = 0;
  const dashboards = Object.fromEntries(
    Object.entries(memory.dashboards)
      .sort(([, a], [, b]) => b.seen - a.seen)
      .filter(([, { cards }]) => cards.length > 0 && (places += cards.length) <= MAX_PLACES),
  );
  const stands = standing(dashboards);
  const chosen = ({ choices }: CardRecord) => (Object.keys(choices).length > 0 ? 1 : 0);
  const cards = Object.entries(memory.cards)
    .map(([key, record]): [string, CardRecord] => {
      const choices = Object.entries(record.choices).filter(
        ([, { dropped }]) => dropped === undefined || canReturn(dropped, now),
      );
      return [key, { ...record, choices: Object.fromEntries(choices) }];
    })
    // One that stands nowhere is kept for its choices alone.
    .filter(([key, record]) => stands.has(key) || chosen(record))
    .sort(
      ([one, a], [other, b]) =>
        Number(other === kept) - Number(one === kept) || chosen(b) - chosen(a) || b.seen - a.seen,
    )
    .slice(0, MAX_CARDS);
  try {
    if (cards.length === 0) storage.removeItem(CARD_MEMORY_STORAGE_KEY);
    else {
      const text = JSON.stringify({
        ...memory,
        version: VERSION,
        at: now,
        cards: Object.fromEntries(cards),
        dashboards,
      });
      storage.setItem(CARD_MEMORY_STORAGE_KEY, text);
    }
    return true;
  } catch {
    return false;
  }
}

//-----------------------------------------------------------------------------
// A CARD'S CHOICES
//-----------------------------------------------------------------------------

/** A record's choices but for the dropped ones. */
function standingIn(record: CardRecord | undefined): Record<string, KeptChoice> {
  return bare(
    Object.entries(record?.choices ?? {}).filter(([, { dropped }]) => dropped === undefined),
  );
}

/**
 * What a card became since: the cards an edit made of it, where the device has settled that edit
 * and no longer knows the card itself. A tab that still shows it as it was asks.
 */
const became = (memory: Memory, key: string) =>
  hasOwn(memory.cards, key)
    ? []
    : Object.entries(memory.cards).filter(([, { earlier }]) => earlier?.includes(key));

/**
 * Whether the device has settled an edit of a card, and so has nothing on it as it was. A page that
 * still shows it so has nothing to learn from the storage until it is built anew.
 */
export function wasEdited(key: string, storage: ChoiceStorage | null = deviceStorage()): boolean {
  return recall(key, storage)?.edited === true;
}

/** What a device has of a card. */
export interface Recalled {
  /** Whether it has a record of it, chosen on or not. */
  readonly known: boolean;
  /** Whether it was edited since ({@link wasEdited}). */
  readonly edited: boolean;
  readonly choices: Choices;
}

/**
 * What a device has of a card, or undefined where the storage cannot be read, which says nothing
 * about the card.
 *
 * @param key - The card's fingerprint
 * @param storage - Where choices are kept
 */
export function recall(
  key: string,
  storage: ChoiceStorage | null = deviceStorage(),
): Recalled | undefined {
  const memory = look(storage);
  return (
    memory && {
      known: hasOwn(memory.cards, key),
      edited: became(memory, key).length > 0,
      choices: standingIn(memory.cards[key]),
    }
  );
}

/**
 * What the device's viewers chose on a card, none where nothing is remembered or can be read.
 *
 * @param key - The card's fingerprint
 * @param storage - Where choices are kept
 * @returns Its choices
 */
export const readChoices = (
  key: string,
  storage: ChoiceStorage | null = deviceStorage(),
): Choices => recall(key, storage)?.choices ?? {};

/**
 * A card's choices in one side of a `storage` event, by which another tab's write is heard.
 *
 * @param text - The event's `oldValue` or `newValue`
 * @param key - The card's fingerprint
 */
export function choicesInText(text: string | null, key: string): Choices {
  return standingIn(parse(text)?.cards[key]);
}

/** A record with some of its choices changed, those set to undefined gone. */
function changed(
  record: CardRecord | undefined,
  patch: Readonly<Record<string, Choice | undefined>>,
  now: number,
): CardRecord {
  const choices = Object.entries({ ...record?.choices, ...patch }).filter(
    (entry): entry is [string, KeptChoice] => entry[1] !== undefined,
  );
  return { ...record, choices: Object.fromEntries(choices), seen: now };
}

/**
 * Remembers choices for a card, or forgets some of them.
 *
 * Refused for a card that another tab has settled as edited since: what someone chooses on the
 * card as it was lasts as long as that page.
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
  const memory = load(storage, now);
  if (!memory || !storage || became(memory, key).length > 0) return false;
  memory.cards[key] = changed(memory.cards[key], patch, now);
  return write(storage, memory, now, key);
}

/**
 * Forgets what was chosen on a card, as the toolbar's Reset does, dropped choices included. The
 * card stays known, so nothing it was before can bring a choice back. Pressed on a card that was
 * edited since, in a tab that still shows it as it was, it holds for what the card has become.
 *
 * @param key - The card's fingerprint
 * @param which - The choices to forget, by name; all of them by default
 * @param storage - Where choices are kept
 * @param now - When it is reset
 * @returns Whether the storage holds none of them now; false too for a card it does not know,
 *   which may be one too many edits ago ({@link MAX_EARLIER})
 */
export function forgetChoices(
  key: string,
  which: (name: string) => boolean = () => true,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
): boolean {
  const memory = load(storage, now);
  if (!memory || !storage) return false;
  const keys = hasOwn(memory.cards, key) ? [key] : became(memory, key).map(([one]) => one);
  if (keys.length === 0) return false;
  let found = false;
  for (const one of keys) {
    const names = Object.keys(memory.cards[one].choices).filter(which);
    if (names.length === 0) continue;
    found = true;
    const gone = Object.fromEntries(names.map((name) => [name, undefined]));
    memory.cards[one] = changed(memory.cards[one], gone, now);
  }
  return found ? write(storage, memory, now) : true;
}

//-----------------------------------------------------------------------------
// A DASHBOARD'S CARDS
//-----------------------------------------------------------------------------

/** A dashboard in one state of its configuration. */
export interface DashboardState {
  /** Its address. */
  readonly path: string;
  /** When this page first saw it so. An older state than the one last settled changes nothing. */
  readonly since: number;
}

/** What a card's configuration comes to. */
export type ReadCard = Required<Omit<KnownCard, 'id'>> & {
  /** What the configuration says about a choice. */
  readonly author: Author;
  /** What an older version of the card kept for it, for one that is not known in any other way. */
  readonly older?: Choices;
};

/** A card as it stands on a dashboard. */
export interface DashboardCard {
  /** The fingerprint of its configuration as written. */
  readonly written: string;
  /** The id written in it, if any. */
  readonly id?: string;
  /**
   * Reads the configuration. Only asked of a card that is not known as written, since bringing a
   * configuration up to date costs far more than everything here together.
   */
  readonly read: () => ReadCard;
}

/**
 * A dashboard as another version left it, for one this version has not seen: its cards as they
 * stood, which take part like cards this version knew. Nothing of them is written unless one is
 * found again.
 */
export interface DashboardBefore {
  readonly cards: ReadonlyArray<Required<Omit<KnownCard, 'id'>> & { readonly choices?: Choices }>;
  /** Told of each that was found again, by its fingerprint and the card's now, once that is stored. */
  readonly found: (was: string, key: string) => void;
}

/**
 * Whether the device has seen a dashboard. Where it has not, no card of it can have been edited,
 * and there is no hurry to settle it.
 */
export function knowsDashboard(
  path: string,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  return hasOwn(look(storage)?.dashboards ?? {}, path);
}

/**
 * The cards of a dashboard that are known by how they are written: by this version of the card,
 * since another may work out another fingerprint for the same lines, and with an outline, unless
 * their record went for want of room.
 */
function knownAsWritten({ cards }: Memory, dashboard: Dashboard | undefined): Map<string, string> {
  if (dashboard?.by !== Constants.VERSION.CURRENT) return new Map();
  return new Map(
    dashboard.cards
      .filter(([key]) => !hasOwn(cards, key) || cards[key].outline !== undefined)
      .map(([key, written]) => [written, key]),
  );
}

/**
 * Takes up a dashboard's cards as they stand now: recognizes the edited ones and gives each its
 * choices, all but those about a setting that was edited, and notes the new ones.
 *
 * All of the dashboard's cards at once, so that no card's place in the load decides anything. An
 * edited card gets a copy, and what it was is let go only once it stands on no dashboard: a copy of
 * the card elsewhere, or its twin beside it, keeps its own. A card that vanished with nothing in
 * its place is found again by its fingerprint alone, as after an undone deletion, and a card the
 * device knew before keeps the past it has, whatever was edited into it.
 *
 * Call it once per state of a dashboard, not once per card, and never for a preview or while the
 * dashboard is being edited.
 *
 * @param state - The dashboard, and since when it stands so
 * @param cards - Every card of ours its configuration holds, in order
 * @param storage - Where choices are kept
 * @param now - When it is looked at
 * @param left - The dashboard as another version left it, used where this one has not seen it
 * @returns Whether anything changed, and every card on the page has to read its choices again
 */
export function settleDashboard(
  { path, since }: DashboardState,
  cards: ReadonlyArray<DashboardCard>,
  storage: ChoiceStorage | null = deviceStorage(),
  now: number = Date.now(),
  left?: DashboardBefore,
): boolean {
  if (!storage || cards.length > MAX_CARDS) return false;
  const read = new Map<string, ReadCard>();
  const readOnce = (card: DashboardCard): ReadCard => {
    const one = read.get(card.written) ?? card.read();
    read.set(card.written, one);
    return one;
  };

  // The slow part first, on a look at the storage that is not used for anything else.
  const early = load(storage, now);
  if (!early) return false;
  const familiar = knownAsWritten(early, early.dashboards[path]);
  for (const card of cards) if (!familiar.has(card.written)) readOnce(card);

  // From here to the write nothing may take long: see the note on several tabs.
  const memory = load(storage, now);
  if (!memory) return false;
  const before = memory.dashboards[path] as Dashboard | undefined;
  if (before && since < before.since) return false;
  const known = knownAsWritten(memory, before);
  const same =
    before?.cards.length === cards.length &&
    cards.every(({ written }, place) => known.get(written) === before.cards[place][0]);
  if (same && now - before.seen < DAY) return false;

  const remembered = (key: string): KnownCard => ({ key, outline: memory.cards[key]?.outline });
  const stand = cards.map((card) => {
    const key = known.get(card.written);
    return key === undefined
      ? readOnce(card)
      : { ...remembered(key), author: undefined, older: undefined };
  });
  const were = before || !left ? undefined : left.cards;
  const paired = pairCards(
    were ?? (before?.cards ?? []).map(([key, , id]) => ({ ...remembered(key), id })),
    stand.map(({ key, outline }, place) => ({ key, outline, id: cards[place].id })),
    // One with choices of its own from v7 has a past as well, and the newer one.
    (key) => hasOwn(memory.cards, key) || stand.some((one) => one.key === key && one.older),
  );
  for (const { key, outline, author, older } of stand) {
    const record = memory.cards[key] as CardRecord | undefined;
    const was = record ? undefined : paired.get(key);
    if (was !== undefined && author) {
      const from = memory.cards[was] ?? {
        choices: were?.find((one) => one.key === was)?.choices ?? {},
        seen: now,
      };
      // What another version called it says nothing here.
      const earlier = [...(were ? [] : [was]), ...(from.earlier ?? [])].filter(
        (one) => one !== key,
      );
      const choices = carry(from.choices, author, now);
      memory.cards[key] = { ...from, choices, earlier: earlier.slice(0, MAX_EARLIER), seen: now };
    }
    if (record && author) memory.cards[key] = refreshed(record, author);
    const first = hasOwn(memory.cards, key) ? {} : (older ?? {});
    if (outline) memory.cards[key] = { ...changed(memory.cards[key], first, now), outline };
  }
  memory.dashboards[path] = {
    ...before,
    cards: stand.map(({ key }, place): Place => {
      const { written, id } = cards[place];
      return id === undefined ? [key, written] : [key, written, id];
    }),
    since,
    seen: now,
    by: Constants.VERSION.CURRENT,
  };
  const stands = standing(memory.dashboards);
  for (const was of paired.values()) if (!stands.has(was)) delete memory.cards[was];
  if (!write(storage, memory, now)) return false;
  if (were) for (const [key, was] of paired) left?.found(was, key);
  return !same;
}
