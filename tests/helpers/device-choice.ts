/**
 * A card's choices on a device, for a test to put some there and to look at them: by the name
 * {@link choiceKey} gives a card, and in the words a test thinks in, a view and a hidden set, over
 * the module the card itself uses (`utils/device-choices.ts`).
 */
import type * as Types from '../../src/config/types';
import { migrate } from '../../src/config/v8/migrate';
import {
  CARD_MEMORY_STORAGE_KEY,
  type Choices,
  choicesInText,
  choose,
  forgetChoices,
  readChoices,
} from '../../src/utils/card-memory';
import {
  choosingCard,
  chosenHidden,
  chosenOnly,
  chosenView,
  chosenWidth,
  keyOf,
  rememberFilter,
  rememberView,
  startsHidden,
} from '../../src/utils/device-choices';
import * as v7 from '../fixtures/v7-oracle/reader.mjs';

type Raw = Record<string, unknown>;

/** The key every card's choices are stored under. */
export const CHOICES_KEY = CARD_MEMORY_STORAGE_KEY;

/** v7's name for the store of layouts and hidden chips. */
export const VIEW_CHOICE_BEFORE_V8 = 'calendar_card_pro_view_choice';

const configs = new Map<string, Raw>();

/**
 * What a card keeps its choices under, by which every function here knows it.
 *
 * @param config - The configuration as Home Assistant hands it over
 * @returns The key
 */
export function choiceKey(config: unknown): string {
  const upgraded = migrate(config as Raw);
  const key = keyOf(upgraded);
  configs.set(key, upgraded);
  return key;
}

const cardAt = (key: string) => {
  const config = configs.get(key) ?? {};
  return { config, card: { ...choosingCard(config), key } };
};

/** The view a device picked on a card, or undefined for none. */
export const readView = (key: string): Types.EffectiveView | undefined =>
  chosenView(readChoices(key), cardAt(key).config);

/** Picks a view on a card, or takes the pick back. */
export function writeView(key: string, view: Types.EffectiveView | undefined): boolean {
  if (view) return rememberView(cardAt(key).card, view);
  return forgetChoices(key, (name) => name === 'view' || name.startsWith('mode.'));
}

/** What a card's filter hides on a device: its start where nothing else was chosen. */
export const readHidden = (key: string): string[] =>
  chosenHidden(cardAt(key).card, readChoices(key), startsHidden(cardAt(key).config));

/** Hides exactly these on a card. */
export function writeHidden(key: string, hidden: readonly string[]): boolean {
  const { config, card } = cardAt(key);
  return rememberFilter(card, hidden, startsHidden(config), readOnly(key));
}

/** What a card's Only shows on a device, or undefined for everyone. */
export const readOnly = (key: string): string | undefined => chosenOnly(readChoices(key));

/** Shows one alone on a card, or everyone. */
export function writeOnly(key: string, only: string | undefined): boolean {
  const { config, card } = cardAt(key);
  return rememberFilter(card, readHidden(key), startsHidden(config), only);
}

/** Forgets every choice made on a card. */
export const forgetAll = (key: string): boolean => forgetChoices(key);

/** The sidebar's width on a page. */
export const readWidth = (key: string, path = location.pathname): number | undefined =>
  chosenWidth(readChoices(key), path);

/** A card's choices with the values alone: a list's order and what is hidden each under one name. */
function plain(choices: Choices): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, { value }] of Object.entries(choices)) {
    const [row, about] = [name.split('.')[0], name.slice(name.indexOf('.') + 1)];
    if (row === 'listSorts') {
      out.listSorts = { ...(out.listSorts as object | undefined), [about]: value };
    } else if (row === 'filter') {
      const list = about.startsWith('todo.') ? 'hiddenLists' : 'hidden';
      const places = (value as { in?: string[] }).in?.map(
        (id) => `source:${id}/${about.slice('source:'.length)}`,
      );
      out[list] = [
        ...((out[list] as string[] | undefined) ?? []),
        ...(places ?? (value === 'hidden' ? [about] : [])),
      ];
    } else out[name] = value;
  }
  return out;
}

/** What the device stores for each card somebody chose something on. */
export function storedChoices(): Array<Record<string, unknown>> {
  const text = localStorage.getItem(CHOICES_KEY);
  const { cards = {} } = JSON.parse(text ?? '{}') as { cards?: object };
  return Object.keys(cards)
    .map((key) => plain(choicesInText(text, key)))
    .filter((choices) => Object.keys(choices).length > 0);
}

/** Stores a choice as it is named, whatever it says. */
export const writeRaw = (key: string, name: string, value: unknown): boolean =>
  choose(key, { [name]: { value } });

/**
 * Stores choices as v7.1 did, by calendar and under the YAML as written, for the card to carry over
 * on its first load.
 *
 * @param config - The configuration as Home Assistant hands it over
 * @param choice - The layout, the hidden chips and Only
 */
export function storeBeforeV8(
  config: object,
  choice: { readonly view?: string; readonly hidden?: readonly string[]; readonly only?: string },
): void {
  v7.store(v7.fingerprint(config as Raw), choice, localStorage);
}
