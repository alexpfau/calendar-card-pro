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
  /** Whether someone is editing it. Right from the start, where a card is told a moment later. */
  readonly editing: boolean;
  /** The configuration of every card of ours on it, on every view, in order. */
  readonly cards: ReadonlyArray<Readonly<Record<string, unknown>>>;
}

/** What was logged: a pop-up, which is never on a dashboard, must not hide a change in Home Assistant. */
const said = new Set<string>();

function unseen(why: string, error?: unknown): undefined {
  if (!said.has(why)) {
    said.add(why);
    const text = `An edit of this card starts every device over: ${why}`;
    if (error === undefined) Logger.info(text);
    else Logger.info(text, error);
  }
  return undefined;
}

/**
 * Finds the dashboard around a card that is on the page.
 *
 * Cards made by a view's or a section's strategy or by a template card, and most pop-ups, are not
 * in the dashboard's configuration: for those there is none.
 *
 * @param card - The card's element
 * @param config - The configuration Home Assistant gave it
 * @returns The dashboard, or undefined where the card cannot see itself on one
 */
export function dashboardAround(card: Element, config: unknown): DashboardAround | undefined {
  try {
    let lovelace: unknown;
    for (let node: Node | null = card; node && !isConfigBlock(lovelace);) {
      lovelace = (node as Node & { lovelace?: unknown }).lovelace;
      node = node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;
    }
    if (!isConfigBlock(lovelace)) return unseen('it finds no dashboard around it');
    const dashboard = lovelace.config;
    if (!isConfigBlock(dashboard) || !Array.isArray(dashboard.views)) {
      return unseen("its dashboard's configuration has another shape than expected");
    }

    const type = isConfigBlock(config) ? config.type : undefined;
    const cards: Array<Readonly<Record<string, unknown>>> = [];
    const collect = (value: unknown): void => {
      if (typeof value !== 'object' || value === null) return;
      if (isConfigBlock(value) && typeof type === 'string' && value.type === type)
        cards.push(value);
      else for (const member of Object.values(value)) collect(member);
    };
    collect(dashboard.views);
    const own = canonicalJson(config);
    if (!cards.some((one) => one === config || canonicalJson(one) === own)) {
      return unseen("its dashboard's configuration does not hold it");
    }
    return {
      path: typeof lovelace.urlPath === 'string' ? lovelace.urlPath : '',
      editing: lovelace.editMode === true,
      cards,
    };
  } catch (error) {
    return unseen("its dashboard's configuration cannot be read", error);
  }
}
