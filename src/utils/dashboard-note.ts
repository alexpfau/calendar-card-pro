/**
 * A note of how this card's instances on a dashboard are written, one `localStorage` entry for
 * every dashboard this device opened. It prepares a later upgrade: a version that keeps a device's
 * choices across an edit of the card can tell from it which card is which, though the first edit
 * came before this device returned. This version writes it and only ever reads it to see whether it
 * would write the same.
 *
 * What stands in it is as little as that needs ({@link reduced}): never what a press carries or a
 * condition asks, and a fingerprint in place of any text that may be more than a word. Beside each
 * card stands what its choices are kept under (`view-choice.ts`), a fingerprint of the whole
 * configuration, since that can't be worked out from the rest.
 *
 * It must never be felt: `calendar-card-pro.ts` › `_syncNote` asks for it two seconds after the
 * first draw, and a storage that is full or refused leaves it out without a word.
 */

import { hasOwn, isConfigBlock } from './helpers';
import { configFingerprint } from './view-choice';
import { PROFILES_CONFIG_VERSION, migrate } from '../config/migrate';
import { profileIds } from '../config/profiles';

/** The one key, shared by every dashboard of this device. */
export const DASHBOARD_NOTE_KEY = 'calendar_card_pro_dashboards';

/** The longest the note gets; past it, the dashboards not opened for longest go. */
export const MAX_NOTE_LENGTH = 200_000;

const VERSION = 1;

/** A card in the note. */
interface NotedCard {
  /** What its choices are kept under: the fingerprint of its profile shape. */
  readonly key: string;
  /** Its profile shape, {@link reduced}. */
  readonly config: unknown;
  /**
   * For a card written before that shape: the fingerprint of its YAML, which older choices are
   * kept under, and what its calendars and lists became, where they became anything.
   */
  readonly was?: readonly [key: string, successors: Readonly<Record<string, unknown>>];
}

/** A dashboard in the note: its address, the cards' type, and the cards in order. */
type NotedDashboard = readonly [path: string, type: string, cards: ReadonlyArray<NotedCard>];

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
 * @returns The same, reduced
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
          /^\w+$/.test(name) ? name : fingerprint(name),
          reduced(member, name),
        ]),
    );
  }
  if (typeof value !== 'string' || (PLAIN.test(value) && !OWN_TEXT.test(key))) return value;
  return fingerprint(value);
}

const fingerprint = (text: string) => `~${configFingerprint(text)}`;

function noted(written: Readonly<Record<string, unknown>>): NotedCard {
  const { config, receipt } = migrate(written);
  const [key, was] = [configFingerprint(config), configFingerprint(written)];
  return {
    key,
    config: reduced(config),
    ...(was !== key && { was: [was, receipt.successors] as const }),
  };
}

const isNoted = (one: unknown): one is NotedDashboard =>
  Array.isArray(one) &&
  typeof one[0] === 'string' &&
  typeof one[1] === 'string' &&
  Array.isArray(one[2]) &&
  one[2].every(isConfigBlock);

/**
 * The dashboards in the note's text, none where nothing can be made of it, or undefined where a
 * newer version wrote it, which is left alone.
 */
function dashboardsIn(text: string | null): NotedDashboard[] | undefined {
  let note: unknown;
  try {
    note = JSON.parse(text ?? 'null');
  } catch {
    // Nothing anyone could read.
  }
  if (!isConfigBlock(note)) return [];
  if (Number(note.version) > VERSION) return undefined;
  return note.version === VERSION && Array.isArray(note.dashboards)
    ? note.dashboards.filter(isNoted)
    : [];
}

const textOf = (dashboards: ReadonlyArray<NotedDashboard>) =>
  JSON.stringify({ version: VERSION, dashboards });

/**
 * A dashboard as it goes into the note.
 *
 * @returns It alone in a list, an empty one where it is too long by itself, or undefined where it
 *   is not to be noted
 */
function noteOf(views: unknown, path: string, type: string): NotedDashboard[] | undefined {
  const cards: Array<Record<string, unknown>> = [];
  const walked = new WeakSet<object>();
  const collect = (value: unknown): void => {
    if (isConfigBlock(value) && value.type === type) cards.push(value);
    else if (typeof value === 'object' && value !== null && !walked.has(value)) {
      walked.add(value);
      Object.values(value).forEach(collect);
    }
  };
  collect(views);
  if (
    cards.length === 0 ||
    cards.some(({ config_version }) => Number(config_version) > PROFILES_CONFIG_VERSION)
  ) {
    return undefined;
  }
  const made: NotedCard[] = [];
  let length = textOf([[path, type, made]]).length;
  for (const card of cards) {
    const one = noted(card);
    length += JSON.stringify(one).length + 1;
    if (length > MAX_NOTE_LENGTH) return [];
    made.push(one);
  }
  return [[path, type, made]];
}

/**
 * The dashboard this page looked at last, since every card on it asks: what of it goes into the
 * note, and the note's text once it stood there.
 */
let latest:
  | { readonly config: unknown; readonly own?: ReadonlyArray<NotedDashboard>; text?: string }
  | undefined;

/** What Home Assistant hands every view of a dashboard, found from a card on it. */
function lovelaceAround(card: Element): Record<string, unknown> | undefined {
  for (let node: Node | null = card; node;) {
    const { lovelace } = node as Node & { lovelace?: unknown };
    if (isConfigBlock(lovelace)) return lovelace;
    node = node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;
  }
  return undefined;
}

/** The configuration of the dashboard around a card: another object once anything on it changed. */
export const dashboardConfig = (card: Element): unknown => lovelaceAround(card)?.config;

/**
 * Whether a card is in its place on a dashboard, rather than in the editor's preview, which Home
 * Assistant marks the same way (`preview` and `editMode`) while the dashboard is edited.
 *
 * @param card - The card's element, on the page
 * @returns False for a preview, and wherever it cannot be told
 */
export function standsOnDashboard(card: Element): boolean {
  try {
    return lovelaceAround(card) !== undefined;
  } catch {
    // Asked while the card draws, which an element around it must not be able to stop.
    return false;
  }
}

/**
 * Notes the dashboard around a card. Nothing where Home Assistant shows none, as in a pop-up,
 * while it is being edited, where its configuration holds no card of this type, and where a newer
 * version saved one there: what stands is then the last this version saw, which is just what the
 * note is for.
 *
 * @param card - The card, on the page, and no preview
 */
export function noteDashboard(card: Element): void {
  try {
    const lovelace = lovelaceAround(card);
    if (!lovelace || lovelace.editMode !== false) return;
    const { config, urlPath } = lovelace;
    if (!isConfigBlock(config)) return;
    // The default dashboard has no address.
    const path = typeof urlPath === 'string' ? urlPath : '';
    const type = `custom:${card.localName}`;
    if (latest?.config !== config) latest = { config, own: noteOf(config.views, path, type) };
    if (!latest.own) return;
    const text = localStorage.getItem(DASHBOARD_NOTE_KEY);
    if (text !== null && text === latest.text) return;
    const before = dashboardsIn(text);
    if (!before) return;
    let room = MAX_NOTE_LENGTH - textOf(latest.own).length;
    const others = before.filter(
      (one) =>
        (one[0] !== path || one[1] !== type) && (room -= JSON.stringify(one).length + 1) >= 0,
    );
    const next = textOf([...latest.own, ...others]);
    if (next !== text) localStorage.setItem(DASHBOARD_NOTE_KEY, next);
    latest.text = next;
  } catch {
    // Full or refused: the note stays as it was, if there is one, and nothing else changes.
  }
}
