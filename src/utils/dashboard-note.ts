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

/** A word an option may take, an entity id, a small number, a size, or a text reduced before. */
const PLAIN =
  /^(?:[a-z][a-z_-]*|custom:[a-z-]+|(?:calendar|todo)\.\S+|[a-z_]+\.[a-z0-9_]+|\d{0,2}|\d{0,3}(?:\.\d+)?(?:[a-z]{1,3}|%)|~\w+)$/;

/**
 * A configuration, or a part of one, without what could be a secret. An action keeps its kind
 * alone and conditions go altogether, since either may hold a code, and a fingerprint of a code is
 * soon guessed. Any other text but a plain one becomes a fingerprint, whether it is a name, a
 * pattern, a template or an address with a token in it, and still tells two cards apart. A profile
 * gets the id its name gave it, by which choices about it are kept.
 *
 * @param value - The configuration or the part
 * @param key - The option it stands under
 * @returns The same, reduced; reducing it again changes nothing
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
  return typeof value !== 'string' || PLAIN.test(value.trim()) ? value : fingerprint(value);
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

/** The dashboards in the note's text, none where nothing can be made of it. */
function dashboardsIn(text: string | null): NotedDashboard[] {
  try {
    const note: unknown = JSON.parse(text ?? 'null');
    return isConfigBlock(note) && note.version === VERSION && Array.isArray(note.dashboards)
      ? note.dashboards.filter((one): one is NotedDashboard => Array.isArray(one))
      : [];
  } catch {
    return [];
  }
}

/** What the page noted last, since every card on a dashboard asks. */
let latest: unknown;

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
    if (!isConfigBlock(config) || config === latest) return;
    latest = config;

    const type = `custom:${card.localName}`;
    const cards: Array<Record<string, unknown>> = [];
    const collect = (value: unknown): void => {
      if (isConfigBlock(value) && value.type === type) cards.push(value);
      else if (typeof value === 'object' && value !== null) Object.values(value).forEach(collect);
    };
    collect(config.views);
    if (
      cards.length === 0 ||
      cards.some(({ config_version }) => Number(config_version) > PROFILES_CONFIG_VERSION)
    ) {
      return;
    }

    // The default dashboard has no address.
    const path = typeof urlPath === 'string' ? urlPath : '';
    const text = localStorage.getItem(DASHBOARD_NOTE_KEY);
    const others = dashboardsIn(text).filter((one) => one[0] !== path || one[1] !== type);
    const write = (dashboards: ReadonlyArray<NotedDashboard>) =>
      JSON.stringify({ version: VERSION, dashboards });
    let room = MAX_NOTE_LENGTH - write([]).length;
    const dashboards = [[path, type, cards.map(noted)] as const, ...others].filter((one, at) => {
      const left = room - JSON.stringify(one).length - 1;
      // One too long by itself takes no other with it.
      if (left >= 0 || at > 0) room = left;
      return left >= 0;
    });
    const next = write(dashboards);
    if (next !== text) localStorage.setItem(DASHBOARD_NOTE_KEY, next);
  } catch {
    // Full or refused: the note stays as it was, if there is one, and nothing else changes.
  }
}
