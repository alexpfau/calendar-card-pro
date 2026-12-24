/**
 * v7.3 as a candidate of its own for the comparison (`scripts/v7-oracle/README.md`): the one reader
 * with no difference to explain, which the tests plant faults in. It answers with the frozen reader
 * throughout. Only its memory is the next reader's: what a device stored moves to stores of its
 * own, written before the old record is deleted, which v7.3 has no need to do.
 */
import type { Candidate, ChoiceStorage, Raw } from '../../scripts/v7-oracle/comparison.mjs';
import * as v7 from '../fixtures/v7-oracle/reader.mjs';

const WIDTHS = 'calendar_card_pro_sidebar_width';
const STORES = ['calendar_card_pro_view_choice', 'calendar_card_pro_todo_choice', WIDTHS];

type Records = Record<string, unknown>;

/** Its own stores, under the names v7.3's functions ask for. */
const renamed = (storage: ChoiceStorage): ChoiceStorage => ({
  getItem: (key) => storage.getItem(`${key}_v8`),
  setItem: (key, text) => storage.setItem(`${key}_v8`, text),
  removeItem: (key) => storage.removeItem(`${key}_v8`),
});

const recordsIn = (storage: ChoiceStorage, store: string): Records =>
  (JSON.parse(storage.getItem(store) ?? '{"choices":{}}') as { choices: Records }).choices;

function write(storage: ChoiceStorage, store: string, choices: Records): void {
  if (Object.keys(choices).length === 0) storage.removeItem(store);
  else storage.setItem(store, JSON.stringify({ version: 1, choices }));
}

/**
 * Moves what a device stored for a card in v7.3's stores to the new ones, once: a sidebar's width
 * on every page it was set on, since the card's key changes with its next save.
 *
 * @param raw - The card as written
 * @param storage - The device's storage
 * @param deletesFirst - Has it delete the old record before the new one is written, as a fault
 */
export function carry(raw: Raw, storage: ChoiceStorage, deletesFirst = false): void {
  const key: string = v7.fingerprint(v7.migrate(raw).config);
  const olds: string[] = [v7.fingerprint(raw), key];
  // v7.3's own import, on a copy, says what the card remembers and under which key.
  const items = new Map(STORES.map((store) => [store, storage.getItem(store)] as const));
  const copy: ChoiceStorage = {
    getItem: (store) => items.get(store) ?? null,
    setItem: (store, text) => void items.set(store, text),
    removeItem: (store) => void items.set(store, null),
  };
  const pages = Object.keys(recordsIn(storage, WIDTHS))
    .map((each) => JSON.parse(each) as [string, string])
    .filter(([, each]) => olds.includes(each))
    .map(([path]) => path);
  for (const path of new Set(['', ...pages])) v7.remember(raw, copy, { path });

  const move = (store: string, at: (key: string) => string) => {
    const { [at(key)]: found } = recordsIn(copy, store);
    if (found === undefined) return;
    const forget = () => {
      const left = recordsIn(storage, store);
      for (const old of olds) delete left[at(old)];
      write(storage, store, left);
    };
    try {
      if (deletesFirst) forget();
      const own = recordsIn(renamed(storage), store);
      if (own[at(key)] === undefined) write(renamed(storage), store, { ...own, [at(key)]: found });
      if (!deletesFirst) forget();
    } catch {
      // No room: the old record stays, and the next load tries again.
    }
  };
  for (const store of STORES.filter((each) => each !== WIDTHS)) move(store, (each) => each);
  for (const path of new Set(pages)) move(WIDTHS, (each) => JSON.stringify([path, each]));
}

/** v7.3, as a candidate that meets everything the comparison asks. */
export const ITSELF: Required<Candidate> = {
  migrate: (raw) => v7.migrate(raw).config,
  read: (config, at) => v7.read(config, at),
  remember(raw, storage, { path, preview }) {
    if (preview) return {};
    carry(raw, storage);
    return v7.remember(v7.migrate(raw).config, renamed(storage), { path });
  },
  forget: (raw, storage, at) => v7.forget(raw, renamed(storage), at),
};
