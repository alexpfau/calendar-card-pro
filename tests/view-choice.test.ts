/**
 * What the toolbar remembers per device — the switcher's view and the calendars the legend
 * hides — as a pure module.
 *
 * The card-level behavior — a switch surviving a reload, an edit resetting it — is in
 * `view-switcher.test.ts`. This file pins what that rests on: the fingerprint ignores key
 * order and nothing else, the stored map is bounded, and storage that misbehaves in any way
 * a browser can make it misbehave costs a remembered choice and never an exception.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { OLD_BLOCKS } from '../src/config/v8/layouts';
import {
  type ChoiceStorage,
  MAX_VIEW_CHOICES,
  VIEW_CHOICE_STORAGE_KEY,
  canonicalJson,
  configFingerprint,
  forgetChoice,
  hiddenCalendarsChange,
  readHiddenCalendars,
  readStoredHiddenCalendars,
  readViewChoice,
  writeHiddenCalendars,
  writeViewChoice,
} from '../src/utils/view-choice';

/** A `Storage` stand-in that can be told to fail at any of the three calls. */
function memoryStorage(fail: Partial<Record<keyof ChoiceStorage, boolean>> = {}) {
  const items = new Map<string, string>();
  const storage: ChoiceStorage & { items: Map<string, string> } = {
    items,
    getItem(key) {
      if (fail.getItem) throw new Error('SecurityError');
      return items.has(key) ? items.get(key)! : null;
    },
    setItem(key, value) {
      if (fail.setItem) throw new Error('QuotaExceededError');
      items.set(key, value);
    },
    removeItem(key) {
      if (fail.removeItem) throw new Error('SecurityError');
      items.delete(key);
    },
  };
  return storage;
}

afterEach(() => {
  localStorage.clear();
});

describe('the configuration fingerprint', () => {
  it('ignores the order of keys, at every depth', () => {
    const a = { type: 'custom:x', view: 'grid', toolbar: { show: true, add_event: false } };
    const b = { toolbar: { add_event: false, show: true }, view: 'grid', type: 'custom:x' };

    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(configFingerprint(a)).toBe(configFingerprint(b));
  });

  it('keeps the order of arrays, which carries meaning', () => {
    const a = { entities: ['calendar.anna', 'calendar.ben'] };
    const b = { entities: ['calendar.ben', 'calendar.anna'] };

    expect(configFingerprint(a)).not.toBe(configFingerprint(b));
  });

  it('changes with any value, nested ones included', () => {
    const base = { view: 'list', toolbar: { show: true } };

    expect(configFingerprint({ ...base, title: 'Family' })).not.toBe(configFingerprint(base));
    expect(configFingerprint({ ...base, toolbar: { show: false } })).not.toBe(
      configFingerprint(base),
    );
  });

  it('reads an absent key and an undefined one as the same configuration', () => {
    expect(configFingerprint({ view: 'list', title: undefined })).toBe(
      configFingerprint({ view: 'list' }),
    );
  });
});

describe('remembered choices', () => {
  it('reads back what was written, per fingerprint', () => {
    const storage = memoryStorage();
    writeViewChoice('a', 'grid', storage);
    writeViewChoice('b', 'column', storage);

    expect(readViewChoice('a', storage)).toBe('grid');
    expect(readViewChoice('b', storage)).toBe('column');
    expect(readViewChoice('c', storage)).toBeUndefined();
  });

  it('forgets a choice, and removes the entry once nothing is left in it', () => {
    const storage = memoryStorage();
    writeViewChoice('a', 'grid', storage);
    writeViewChoice('b', 'column', storage);

    writeViewChoice('a', undefined, storage);
    expect(readViewChoice('a', storage)).toBeUndefined();
    expect(readViewChoice('b', storage)).toBe('column');

    writeViewChoice('b', undefined, storage);
    expect(storage.items.has(VIEW_CHOICE_STORAGE_KEY)).toBe(false);
  });

  it('keeps only the newest choices once the cap is reached', () => {
    const storage = memoryStorage();
    for (let index = 0; index <= MAX_VIEW_CHOICES; index++) {
      writeViewChoice(`card-${index}`, 'grid', storage, 1_000 + index);
    }

    expect(readViewChoice('card-0', storage)).toBeUndefined();
    expect(readViewChoice('card-1', storage)).toBe('grid');
    expect(readViewChoice(`card-${MAX_VIEW_CHOICES}`, storage)).toBe('grid');
    const stored = JSON.parse(storage.items.get(VIEW_CHOICE_STORAGE_KEY)!);
    expect(Object.keys(stored.choices)).toHaveLength(MAX_VIEW_CHOICES);
  });

  it.each([
    ['text that is not JSON', '{not json'],
    [
      'another version',
      JSON.stringify({ version: 2, choices: { a: { view: 'time_grid', at: 1 } } }),
    ],
    ['no choices object', JSON.stringify({ version: 1, choices: [] })],
    [
      'a view that does not exist',
      JSON.stringify({ version: 1, choices: { a: { view: 'week', at: 1 } } }),
    ],
    ['a choice with no time', JSON.stringify({ version: 1, choices: { a: { view: 'month' } } })],
    [
      'a layout no build of this version draws',
      JSON.stringify({ version: 1, choices: { a: { view: 'grid', at: 1 } } }),
    ],
    [
      'a mode it doesn’t draw yet',
      JSON.stringify({ version: 1, choices: { a: { view: 'agenda', mode: 'summary', at: 1 } } }),
    ],
  ])('ignores %s', (_name, text) => {
    const storage = memoryStorage();
    storage.items.set(VIEW_CHOICE_STORAGE_KEY, text);

    expect(readViewChoice('a', storage)).toBeUndefined();
    // And writing over it replaces it rather than throwing.
    writeViewChoice('a', 'column', storage);
    expect(readViewChoice('a', storage)).toBe('column');
  });

  it.each(['getItem', 'setItem', 'removeItem'] as const)(
    'survives storage that refuses %s',
    (call) => {
      const storage = memoryStorage({ [call]: true });

      expect(() => writeViewChoice('a', 'grid', storage)).not.toThrow();
      expect(() => readViewChoice('a', storage)).not.toThrow();
      expect(() => writeViewChoice('a', undefined, storage)).not.toThrow();
    },
  );

  it('has nothing to do without storage at all', () => {
    expect(() => writeViewChoice('a', 'grid', null)).not.toThrow();
    expect(readViewChoice('a', null)).toBeUndefined();
  });

  it("uses the device's localStorage by default", () => {
    writeViewChoice('a', 'grid');

    expect(readViewChoice('a')).toBe('grid');
    expect(localStorage.getItem(VIEW_CHOICE_STORAGE_KEY)).toContain('"time_grid"');
  });
});

describe('the calendars the legend hides', () => {
  it('reads back what was written, per fingerprint, and nothing for another', () => {
    const storage = memoryStorage();
    writeHiddenCalendars('a', ['calendar.ben'], storage);

    expect(readHiddenCalendars('a', storage)).toEqual(['calendar.ben']);
    expect(readHiddenCalendars('b', storage)).toEqual([]);
  });

  it('shares the view choice’s entry, and changing one half keeps the other', () => {
    const storage = memoryStorage();
    writeViewChoice('a', 'grid', storage, 1);
    writeHiddenCalendars('a', ['calendar.ben'], storage, 2);

    expect(readViewChoice('a', storage)).toBe('grid');
    expect(readHiddenCalendars('a', storage)).toEqual(['calendar.ben']);
    expect(JSON.parse(storage.items.get(VIEW_CHOICE_STORAGE_KEY)!).choices).toEqual({
      a: { view: 'time_grid', hidden: ['calendar.ben'], at: 2 },
    });

    writeViewChoice('a', undefined, storage, 3);
    expect(readViewChoice('a', storage)).toBeUndefined();
    expect(readHiddenCalendars('a', storage)).toEqual(['calendar.ben']);

    writeHiddenCalendars('a', undefined, storage, 4);
    expect(storage.items.has(VIEW_CHOICE_STORAGE_KEY)).toBe(false);
  });

  // A card that starts a calendar hidden (`hidden_by_default`) tells nothing stored, the start,
  // from every calendar shown, chosen on this device.
  it('keeps an empty list apart from none, which reads as the start the caller passes', () => {
    const storage = memoryStorage();
    const start = ['calendar.ben'];

    expect(readHiddenCalendars('a', storage, start)).toEqual(start);
    expect(readStoredHiddenCalendars('a', storage, start)).toEqual(start);

    writeHiddenCalendars('a', [], storage, 1);
    expect(JSON.parse(storage.items.get(VIEW_CHOICE_STORAGE_KEY)!).choices).toEqual({
      a: { hidden: [], at: 1 },
    });
    expect(readHiddenCalendars('a', storage, start)).toEqual([]);
    expect(readStoredHiddenCalendars('a', storage, start)).toEqual([]);

    writeHiddenCalendars('a', undefined, storage, 2);
    expect(storage.items.has(VIEW_CHOICE_STORAGE_KEY)).toBe(false);
    expect(readStoredHiddenCalendars('a', storage, start)).toEqual(start);
  });

  it('reads another tab’s return to the start as a change to it', () => {
    const start = ['calendar.ben'];
    const entry = (hidden?: string[]) =>
      JSON.stringify({
        version: 1,
        choices: { a: { ...(hidden ? { hidden } : {}), view: 'time_grid', at: 1 } },
      });
    const change = (oldValue: string | null, newValue: string | null) =>
      hiddenCalendarsChange({ key: VIEW_CHOICE_STORAGE_KEY, oldValue, newValue }, 'a', start);

    expect(change(entry([]), entry())).toEqual(start);
    expect(change(entry(), entry([]))).toEqual([]);
    expect(change(entry(), entry(['calendar.ben']))).toBeUndefined();
    expect(
      hiddenCalendarsChange({ key: null, oldValue: null, newValue: null }, 'a', start),
    ).toEqual(start);
  });

  it('shows every calendar under a choice of a view alone', () => {
    const storage = memoryStorage();
    storage.items.set(
      VIEW_CHOICE_STORAGE_KEY,
      JSON.stringify({ version: 1, choices: { a: { view: 'agenda', mode: 'day_cards', at: 1 } } }),
    );

    expect(readViewChoice('a', storage)).toBe('column');
    expect(readHiddenCalendars('a', storage)).toEqual([]);
  });

  it('counts a choice holding only hidden calendars against the cap like any other', () => {
    const storage = memoryStorage();
    for (let index = 0; index <= MAX_VIEW_CHOICES; index++) {
      writeHiddenCalendars(`card-${index}`, ['calendar.ben'], storage, 1_000 + index);
    }

    expect(readHiddenCalendars('card-0', storage)).toEqual([]);
    expect(readHiddenCalendars(`card-${MAX_VIEW_CHOICES}`, storage)).toEqual(['calendar.ben']);
  });

  it('keeps every view the card can render, month included', () => {
    const storage = memoryStorage();
    for (const view of ['list', 'column', 'grid', 'month'] as const) {
      writeViewChoice('a', view, storage);
      expect(readViewChoice('a', storage)).toBe(view);
      // By the layout and the mode v8's configuration names.
      const stored = JSON.parse(storage.items.get(VIEW_CHOICE_STORAGE_KEY)!).choices.a;
      const { place } = OLD_BLOCKS[view];
      expect(stored).toEqual(
        place.layout === 'agenda'
          ? { view: 'agenda', mode: place.mode, at: stored.at }
          : { view: place.layout, at: stored.at },
      );
    }
  });

  it('drops what is not a calendar id, and repeats, and keeps the rest of the choice', () => {
    const storage = memoryStorage();
    storage.items.set(
      VIEW_CHOICE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        choices: {
          a: { view: 'time_grid', hidden: ['calendar.ben', 7, '', 'calendar.ben', null], at: 1 },
          b: { view: 'week', hidden: 'calendar.ben', at: 1 },
          c: { hidden: ['calendar.anna'], at: 1 },
        },
      }),
    );

    expect(readHiddenCalendars('a', storage)).toEqual(['calendar.ben']);
    expect(readViewChoice('a', storage)).toBe('grid');
    // Neither half valid: no choice at all.
    expect(readHiddenCalendars('b', storage)).toEqual([]);
    expect(readViewChoice('b', storage)).toBeUndefined();
    expect(readHiddenCalendars('c', storage)).toEqual(['calendar.anna']);
  });

  it.each(['getItem', 'setItem', 'removeItem'] as const)(
    'survives storage that refuses %s',
    (call) => {
      const storage = memoryStorage({ [call]: true });

      expect(() => writeHiddenCalendars('a', ['calendar.ben'], storage)).not.toThrow();
      expect(() => readHiddenCalendars('a', storage)).not.toThrow();
      expect(() => writeHiddenCalendars('a', [], storage)).not.toThrow();
    },
  );
});

describe('forgetting a choice', () => {
  it('drops both halves of one configuration in one write, and keeps every other', () => {
    const storage = memoryStorage();
    writeViewChoice('a', 'grid', storage, 1);
    writeHiddenCalendars('a', ['calendar.ben'], storage, 2);
    writeViewChoice('b', 'column', storage, 3);
    const writes: string[] = [];
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      writes.push(key);
      setItem(key, value);
    };

    forgetChoice('a', storage);

    expect(writes).toEqual([VIEW_CHOICE_STORAGE_KEY]);
    expect(readViewChoice('a', storage)).toBeUndefined();
    expect(readHiddenCalendars('a', storage)).toEqual([]);
    expect(readViewChoice('b', storage)).toBe('column');
  });

  it('removes the entry once nothing is left in it', () => {
    const storage = memoryStorage();
    writeHiddenCalendars('a', ['calendar.ben'], storage);

    forgetChoice('a', storage);

    expect(storage.items.has(VIEW_CHOICE_STORAGE_KEY)).toBe(false);
  });

  it('writes nothing for a configuration with no choice', () => {
    const storage = memoryStorage();
    writeViewChoice('b', 'column', storage);
    const before = storage.items.get(VIEW_CHOICE_STORAGE_KEY);
    // Counted rather than made to throw: a failing write is swallowed by design.
    const calls: string[] = [];
    storage.setItem = (key) => void calls.push(`set ${key}`);
    storage.removeItem = (key) => void calls.push(`remove ${key}`);

    forgetChoice('a', storage);
    // A name every plain object answers to, which is not a choice.
    forgetChoice('constructor', storage);

    expect(calls).toEqual([]);
    expect(storage.items.get(VIEW_CHOICE_STORAGE_KEY)).toBe(before);
  });

  it.each(['getItem', 'setItem', 'removeItem'] as const)(
    'survives storage that refuses %s',
    (call) => {
      const storage = memoryStorage();
      writeViewChoice('a', 'grid', storage);
      const refusing = memoryStorage({ [call]: true });
      refusing.items.set(VIEW_CHOICE_STORAGE_KEY, storage.items.get(VIEW_CHOICE_STORAGE_KEY)!);

      expect(() => forgetChoice('a', refusing)).not.toThrow();
    },
  );
});
