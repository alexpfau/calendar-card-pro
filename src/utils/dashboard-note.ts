/**
 * The note v7.3 left of how the cards on a dashboard were written, one `localStorage` entry for
 * every dashboard the device opened with it. From it a card is recognized whose first edit came
 * before this version saw the dashboard. Read here and never written; a dashboard's part goes once
 * it was used, and all of it once none of v7's choices is left to find.
 *
 * It holds no condition, and no text as written but plain words, ids and sizes ({@link reduced}), so
 * a configuration is reduced the same way before the two are compared (`card-pairing.ts` ›
 * `outlineOf`).
 */

import { hasOwn, isConfigBlock } from './helpers';
import { type ChoiceStorage, configFingerprint } from './view-choice';
import { profileIds } from '../config/profiles';

export const DASHBOARD_NOTE_KEY = 'calendar_card_pro_dashboards';

const VERSION = 1;

/** A card in the note. */
export interface NotedCard {
  /** What its choices are kept under: the fingerprint of its profile shape. */
  readonly key: string;
  /** Its profile shape, {@link reduced}. */
  readonly config: Readonly<Record<string, unknown>>;
  /**
   * For a card written before that shape: the fingerprint of its YAML, which older choices are
   * kept under, and what its calendars and lists became, where they became anything.
   */
  readonly was?: readonly [
    key: string,
    successors: Readonly<Record<string, ReadonlyArray<string>>>,
  ];
}

/** A dashboard in the note: its address, the cards' type, and the cards in order. */
type NotedDashboard = readonly [path: string, type: string, cards: ReadonlyArray<NotedCard>];

/** A text v7.3 reduced. */
const REDUCED = /^~[0-9a-z]+$/;

/** The options that hold a person's own text: names, labels, titles, patterns, pictures. */
const OWN_TEXT =
  /^(?:name|title|label|avatar|lane|words|remove_location_country|.*(?:_text|_with|_pattern|cklist|owlist))$/;

/** What any other option may say as it stands: a word, an entity id, a small number or a size. */
const PLAIN =
  /^(?:[a-z][a-z_-]*|custom:[a-z-]+|[a-z_]+\.[a-z0-9_]+|\d{0,2}|\d{0,3}(?:\.\d+)?(?:[a-z]{1,3}|%))$/;

/**
 * A configuration, or a part of one, without what could be a secret. An action keeps its kind
 * alone and conditions go altogether, since either may hold a code, and a fingerprint of a code is
 * soon guessed. A person's own text becomes a fingerprint whatever it says, as does any other but a
 * plain one, such as a template: it still tells two cards apart. A profile gets the id its name
 * gave it, by which choices about it are kept.
 *
 * @param value - The configuration or the part
 * @param key - The option it stands under
 * @returns The same, reduced; reducing it again changes nothing, which v7.3's own doesn't promise
 */
export function reduced(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) {
    const ids = key === 'profiles' ? profileIds(value) : [];
    return value.map((member, at) => {
      const one = reduced(member, key);
      return ids[at] === undefined ? one : { ...(one as object), id: ids[at] };
    });
  }
  if (isConfigBlock(value)) {
    if (key.endsWith('_action') || hasOwn(value, 'action')) {
      const { action } = value;
      return typeof action === 'string' && /^[a-z-]+$/.test(action) ? { action } : {};
    }
    return Object.fromEntries(
      Object.entries(value)
        .filter(([name]) => name !== 'visibility')
        .map(([name, member]) => [
          /^~?\w+$/.test(name) ? name : fingerprint(name),
          reduced(member, name),
        ]),
    );
  }
  if (typeof value !== 'string' || (PLAIN.test(value) && !OWN_TEXT.test(key))) return value;
  return REDUCED.test(value) ? value : fingerprint(value);
}

const fingerprint = (text: string) => `~${configFingerprint(text)}`;

/** The note last looked at, since every card of a dashboard asks for the same one. */
let looked: { text: string | null; dashboards: ReadonlyArray<NotedDashboard> } | undefined;

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

const isWas = (was: unknown): was is NonNullable<NotedCard['was']> =>
  Array.isArray(was) &&
  typeof was[0] === 'string' &&
  isConfigBlock(was[1]) &&
  Object.values(was[1]).every(isTexts);

/** A card of the note, without what it was before where that can't be read; none for any other. */
function readCard(one: unknown): NotedCard[] {
  if (!isConfigBlock(one) || typeof one.key !== 'string' || !isConfigBlock(one.config)) return [];
  const { key, config, was } = one;
  return [{ key, config, ...(isWas(was) && { was }) }];
}

/** The note in a text, or undefined for anything but one of the version read here. */
function noteIn(text: string | null): Readonly<Record<string, unknown>> | undefined {
  try {
    const note: unknown = JSON.parse(text ?? 'null');
    return isConfigBlock(note) && note.version === VERSION ? note : undefined;
  } catch {
    return undefined;
  }
}

function read(storage: ChoiceStorage): ReadonlyArray<NotedDashboard> {
  try {
    const text = storage.getItem(DASHBOARD_NOTE_KEY);
    if (looked?.text === text) return looked.dashboards;
    const listed = noteIn(text)?.dashboards;
    const dashboards = (Array.isArray(listed) ? listed : []).flatMap((one): NotedDashboard[] =>
      Array.isArray(one) && Array.isArray(one[2])
        ? [[one[0], one[1], one[2].flatMap(readCard)]]
        : [],
    );
    looked = { text, dashboards };
    return dashboards;
  } catch {
    return [];
  }
}

/** What v7.3 noted of a dashboard's cards of a type, or undefined. */
export const notedCards = (
  path: string,
  type: unknown,
  storage: ChoiceStorage,
): ReadonlyArray<NotedCard> | undefined =>
  read(storage).find((one) => one[0] === path && one[1] === type)?.[2];

/** Forgets the whole note, where there is one. One another version wrote is not this one's to end. */
export function forgetNote(storage: ChoiceStorage): void {
  try {
    if (noteIn(storage.getItem(DASHBOARD_NOTE_KEY))) storage.removeItem(DASHBOARD_NOTE_KEY);
  } catch {
    // It stays, and is read by nobody.
  }
}

/** Forgets what v7.3 noted of a dashboard, and the note with its last one. */
export function forgetNoted(path: string, type: unknown, storage: ChoiceStorage): void {
  const all = read(storage);
  const kept = all.filter((one) => one[0] !== path || one[1] !== type);
  if (kept.length === all.length) return;
  try {
    if (kept.length === 0) storage.removeItem(DASHBOARD_NOTE_KEY);
    else {
      storage.setItem(DASHBOARD_NOTE_KEY, JSON.stringify({ version: VERSION, dashboards: kept }));
    }
  } catch {
    // It stays, and nothing reads it: this version knows the dashboard now.
  }
}
