/**
 * The dashboard a card stands on, as Home Assistant's own elements hold it.
 *
 * **The only place that reads `lovelace`.** Home Assistant hands it to every view, custom ones
 * included, but promises nobody what is in it. So everything read from it is read here, each step
 * checked, and any surprise means no dashboard: the card then forgets its viewers' choices on an
 * edit, as it did before it could recognize itself, and says why in the browser's log, once for each
 * reason.
 */

import { isConfigBlock } from './helpers';
import * as Logger from './logger';
import { canonicalJson } from './view-choice';

/** What a card can know of the dashboard it stands on. */
export interface DashboardAround {
  /** Its address, which tells it from other dashboards. */
  readonly path: string;
  /** When this page first saw this state of it, by which an older one is told from a newer. */
  readonly since: number;
  /** Whether someone is editing it. Right from the start, where a card is told a moment later. */
  readonly editing: boolean;
  /**
   * The configuration of every card of ours on it, on every view, in order: one and the same array
   * for as long as the dashboard stays as it is.
   */
  readonly cards: ReadonlyArray<Readonly<Record<string, unknown>>>;
}

type Cards = DashboardAround['cards'];

/**
 * When each configuration was first seen, and the cards in it by their kind. Home Assistant makes a
 * new object of it whenever it reads the dashboard again, so a page left open for a week still says
 * how old what it holds is, and the cards are looked for once however many of them ask.
 */
const seen = new WeakMap<object, { readonly since: number; readonly cards: Map<unknown, Cards> }>();

/** What was logged: a pop-up, which is never on a dashboard, must not hide a change in Home Assistant. */
const said = new Set<string>();

/** Whether one of the cards says what a copied configuration does. */
function holds(cards: Cards, config: unknown): boolean {
  const own = canonicalJson(config);
  return cards.some((one) => canonicalJson(one) === own);
}

function unseen(why: string, error?: unknown): undefined {
  if (!said.has(why)) {
    said.add(why);
    const text = `An edit of this card starts every device over: ${why}`;
    if (error === undefined) Logger.warn(text);
    else Logger.warn(text, error);
  }
  return undefined;
}

/** What Home Assistant's elements around a card hold of its dashboard, the nearest first. */
function lovelaceAround(card: Element): Readonly<Record<string, unknown>> | undefined {
  for (let node: Node | null = card; node;) {
    const { lovelace } = node as Node & { lovelace?: unknown };
    if (isConfigBlock(lovelace)) return lovelace;
    node = node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;
  }
  return undefined;
}

/**
 * Whether a card is in its place on a dashboard, rather than in the editor's preview, which Home
 * Assistant marks the same way (`preview` and `editMode`) while the dashboard is edited.
 *
 * @param card - The card's element, on the page
 * @returns False for a preview, and for a card nothing around says anything of
 */
export function standsOnDashboard(card: Element): boolean {
  try {
    return lovelaceAround(card) !== undefined;
  } catch {
    return false;
  }
}

/**
 * Finds the dashboard around a card that is on the page.
 *
 * Cards made by a view's or a section's strategy or by a template card, and most pop-ups, are not
 * in the dashboard's configuration: for those there is none.
 *
 * Ask as soon as the card is on the page, while the dashboard is being edited too: that is when
 * `since` is noted.
 *
 * @param card - The card's element
 * @param config - The configuration Home Assistant gave it
 * @param now - The time
 * @returns The dashboard, or undefined where the card cannot see itself on one
 */
export function dashboardAround(
  card: Element,
  config: unknown,
  now: number = Date.now(),
): DashboardAround | undefined {
  try {
    const lovelace = lovelaceAround(card);
    if (!lovelace) return unseen('it finds no dashboard around it');
    const dashboard = lovelace.config;
    const { urlPath, editMode } = lovelace;
    if (
      !isConfigBlock(dashboard) ||
      !Array.isArray(dashboard.views) ||
      // The default dashboard has no address.
      (typeof urlPath !== 'string' && urlPath !== null) ||
      typeof editMode !== 'boolean'
    ) {
      return unseen('its dashboard has another shape than expected');
    }
    const state = seen.get(dashboard) ?? { since: now, cards: new Map<unknown, Cards>() };
    seen.set(dashboard, state);

    const type = isConfigBlock(config) ? config.type : undefined;
    let cards = state.cards.get(type);
    if (!cards) {
      const found: Array<Cards[number]> = [];
      const collect = (value: unknown): void => {
        if (typeof value !== 'object' || value === null) return;
        if (isConfigBlock(value) && typeof type === 'string' && value.type === type) {
          found.push(value);
        } else for (const member of Object.values(value)) collect(member);
      };
      collect(dashboard.views);
      cards = found;
      state.cards.set(type, cards);
    }
    if (!cards.some((one) => one === config) && !holds(cards, config)) {
      return unseen("its dashboard's configuration does not hold it");
    }
    return { path: urlPath ?? '', since: state.since, editing: editMode, cards };
  } catch (error) {
    return unseen("its dashboard's configuration cannot be read", error);
  }
}
