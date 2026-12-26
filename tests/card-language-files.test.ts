/**
 * The card's languages, shipped as files of their own (backlog item 686).
 *
 * The built card holds English and loads any other language from `calendar-card-pro-<code>.js`
 * beside it, which holds the card's strings and the to-do strings together. Its first draw waits
 * for that file under the same hold as `todos.js` (`FIRST_PAINT_HOLD`), so a German card appears
 * once, in German. These tests take away the German the setup holds from the start
 * (`tests/setup/card-languages.ts`) and load it the way the card does: by a URL beside the card
 * carrying its query, from a file stamped with the card's version and both tables' key
 * fingerprints, read by position. Every way a file can fail leaves a card that works, in English.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import '../src/calendar-card-pro';
import { settle } from './helpers/zero-impact';
import * as RollupConfig from '../rollup.config.mjs';
import {
  BUILT_IN_CARD_LANGUAGES as BUILD_BUILT_IN,
  cardLanguageFileSource,
  cardTableValues,
  emitCardLanguages,
  relativeGrammarSource,
} from '../scripts/compact-payloads.mjs';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { TODO_STRINGS, todoStrings, useTodoLanguages } from '../src/todos/strings';
import {
  BUILT_IN_CARD_LANGUAGES,
  CARD_LANGUAGE_FILES,
  cardLanguageFileUrl,
  cardLanguageReady,
  decodeCardLanguageFile,
  forgetCardLanguage,
  keyFingerprint,
  loadCardLanguage,
  todoLanguageTable,
} from '../src/translations/card-language-files';
import {
  getNowString,
  getRelativeTimeString,
  getRelativeUnitString,
} from '../src/translations/dayjs';
import { loadIntlLocaleData } from '../src/translations/intl-locale-data';
import { CARD_LANGUAGES } from '../src/translations/language-codes';
import { LANGUAGE_FILE_TIMEOUT, setLanguageImporter } from '../src/translations/language-file';
import englishCard from '../src/translations/languages/en.json';
import { TRANSLATIONS, getTranslations } from '../src/translations/localize';
import { CARD_LANGUAGE_STRINGS } from '../src/translations/registry';
import { RELATIVE_GRAMMARS } from '../src/translations/relative-grammar';
import englishTodos from '../src/translations/todos/en.json';
import { TODO_LANGUAGE_STRINGS } from '../src/translations/todos/registry';
import * as TodosLoader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return { ...original, loadTodos: vi.fn(original.loadTodos) };
});

vi.mock('../src/translations/intl-locale-data', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/translations/intl-locale-data')>();
  return { ...original, loadIntlLocaleData: vi.fn(original.loadIntlLocaleData) };
});

const CARD_URL =
  'http://ha.local:8123/hacsfiles/calendar-card-pro/calendar-card-pro.js?hacstag=7001';
const GERMAN = CARD_LANGUAGE_STRINGS.de;
const GERMAN_TODOS = TODO_LANGUAGE_STRINGS.de;
const FRENCH = CARD_LANGUAGE_STRINGS.fr;
const GRAMMARS = { ...RELATIVE_GRAMMARS };
const GERMAN_TIMES = GRAMMARS.de!.relativeTime;

/** Three days ahead, as the card words it. */
const inThreeDays = (language: string) =>
  getRelativeTimeString(new Date(2026, 10, 23, 10), language, new Date(2026, 10, 20, 10));

/** Every way the card words a time from now: by Day.js, by `Intl` in digits and in words. */
const everyRelativeTime = (language: string) => [
  inThreeDays(language),
  getRelativeUnitString(-31, 'minute', language),
  getRelativeUnitString(1, 'day', language, 'auto'),
  getNowString(language),
];

/** A German file's grammar with these relative times. */
const relative = (relativeTime: unknown) => ({ r: { name: 'de', relativeTime } });

/** A language file's module, as the build writes it for this card. */
function fileFor(
  code: string,
  overrides: Record<string, unknown> = {},
): { default: Record<string, unknown> } {
  const card = { keys: Object.keys(englishCard), values: [] as unknown[] };
  card.values = cardTableValues(englishCard, CARD_LANGUAGE_STRINGS[code], code);
  const todos = {
    keys: Object.keys(englishTodos),
    values: cardTableValues(englishTodos, TODO_LANGUAGE_STRINGS[code], code),
  };
  const source = cardLanguageFileSource(
    Constants.VERSION.CURRENT,
    card,
    todos,
    relativeGrammarSource(code),
  );
  return { default: { ...moduleOf(source), ...overrides } };
}

/** The `default` export of a language file's source. */
function moduleOf(source: string): Record<string, unknown> {
  return new Function(`return ${source.replace(/^export default/, '').replace(/;\n$/, '')}`)();
}

/** Forgets every language a test may load, its to-do strings included. */
function forgetAll(): void {
  for (const code of ['de', 'fr']) {
    forgetCardLanguage(code);
    delete TODO_STRINGS[code];
  }
}

let restoreImporter: ReturnType<typeof setLanguageImporter>;
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  forgetAll();
  restoreImporter = setLanguageImporter(undefined);
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  setLanguageImporter(restoreImporter);
  useTodoLanguages(undefined);
  forgetAll();
  // Held again, as the setup file holds them for every other test.
  TRANSLATIONS.de = GERMAN;
  TRANSLATIONS.fr = FRENCH;
  Object.assign(RELATIVE_GRAMMARS, GRAMMARS);
  TODO_STRINGS.de = GERMAN_TODOS;
  TODO_STRINGS.fr = TODO_LANGUAGE_STRINGS.fr;
  errors.mockRestore();
  vi.useRealTimers();
  document.body.replaceChildren();
  localStorage.clear();
});

describe('a card language file', () => {
  it('sits beside the card and carries its query, so it busts when the card does', () => {
    expect(cardLanguageFileUrl('de', CARD_URL)).toBe(
      'http://ha.local:8123/hacsfiles/calendar-card-pro/calendar-card-pro-dev-de.js?hacstag=7001',
    );
  });

  it('exists for every card language but the built-in ones, which the build agrees on', () => {
    expect(BUILD_BUILT_IN.map((code: string) => code.toLowerCase())).toEqual(
      BUILT_IN_CARD_LANGUAGES,
    );
    expect(CARD_LANGUAGE_FILES).toEqual(
      CARD_LANGUAGES.filter((code) => !['en', 'en-gb'].includes(code)),
    );
    expect(RollupConfig.distFiles()).toEqual(
      expect.arrayContaining(CARD_LANGUAGE_FILES.map((code) => `calendar-card-pro-dev-${code}.js`)),
    );
  });

  it('is built anew when its strings or its relative times change', () => {
    const plugin = emitCardLanguages({ version: Constants.VERSION.CURRENT, prefix: 'p-' });
    const watched: string[] = [];
    plugin.buildStart.call({ addWatchFile: (id: string) => watched.push(id) });
    for (const part of ['languages/de.json', 'todos/de.json', 'dayjs/locale/de.js']) {
      expect(watched.filter((id) => id.endsWith(part))).toHaveLength(1);
    }
    expect(watched.filter((id) => id.includes('/dayjs/locale/'))).toHaveLength(
      CARD_LANGUAGE_FILES.length,
    );
  });

  it('is emitted by the build for every such language, each decoding to exactly its tables', () => {
    const emitted = new Map<string, string>();
    const plugin = emitCardLanguages({ version: Constants.VERSION.CURRENT, prefix: 'p-' });
    plugin.generateBundle.call({
      emitFile: ({ fileName, source }: { fileName: string; source: string }) =>
        emitted.set(fileName, source),
    });
    expect([...emitted.keys()].sort()).toEqual(
      CARD_LANGUAGE_FILES.map((code) => `p-${code}.js`).sort(),
    );

    const reader = { table: todoLanguageTable, fingerprint: keyFingerprint, error: vi.fn() };
    for (const code of CARD_LANGUAGE_FILES) {
      const file = moduleOf(emitted.get(`p-${code}.js`)!);
      expect(decodeCardLanguageFile(file), code).toEqual(CARD_LANGUAGE_STRINGS[code]);
      // The to-do table, read the way todos.js reads it.
      useTodoLanguages({ ...reader, table: () => ({ k: file.t, s: file.d }) });
      delete TODO_STRINGS[code];
      expect(todoStrings(code), code).toEqual(TODO_LANGUAGE_STRINGS[code]);
      TODO_STRINGS[code] = TODO_LANGUAGE_STRINGS[code];
    }
    expect(reader.error).not.toHaveBeenCalled();
  });
});

describe('loading a language', () => {
  it('words every relative time in English until its file is in, and then all of them in it', async () => {
    const german = ['in 3 Tagen', 'vor 31 Minuten', 'morgen', 'Jetzt'];
    const files = heldFiles();
    const loading = loadCardLanguage('de', CARD_URL);
    expect(everyRelativeTime('de')).toEqual(['in 3 days', '31 minutes ago', 'tomorrow', 'Now']);
    await files.release('de');
    await loading;
    expect(everyRelativeTime('de')).toEqual(german);
  });

  it('asks for nothing in English or British English', async () => {
    const importer = vi.fn();
    setLanguageImporter(importer);
    await loadCardLanguage('en', CARD_URL);
    await loadCardLanguage('en-GB', CARD_URL);
    expect(importer).not.toHaveBeenCalled();
    expect(cardLanguageReady('en-gb')).toBe(true);
  });

  it("holds the language's card and to-do strings once its file loads, asking once", async () => {
    const importer = vi.fn(async () => fileFor('de'));
    setLanguageImporter(importer);
    expect(cardLanguageReady('de')).toBe(false);
    expect(getTranslations('de')).toBe(englishCard);

    await Promise.all([loadCardLanguage('de', CARD_URL), loadCardLanguage('DE', CARD_URL)]);
    expect(importer).toHaveBeenCalledOnce();
    expect(importer).toHaveBeenCalledWith(cardLanguageFileUrl('de', CARD_URL));
    expect(getTranslations('de')).toEqual(GERMAN);
    expect(inThreeDays('de')).toBe('in 3 Tagen');

    useTodoLanguages({ table: todoLanguageTable, fingerprint: keyFingerprint, error: vi.fn() });
    expect(todoStrings('de')).toEqual(GERMAN_TODOS);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing file', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a file from another version', async () => fileFor('de', { v: '0.0.1' })],
    ['a file for other card strings', async () => fileFor('de', { k: '00000000' })],
    ['a file with a value shaped unlike English', async () => fileFor('de', { s: [] })],
    ['a file without its relative times', async () => fileFor('de', { r: undefined })],
    ['a file whose relative times are null', async () => fileFor('de', relative(null))],
    ['a file with no relative time in it', async () => fileFor('de', relative({}))],
    ['a file short of one', async () => fileFor('de', relative({ ...GERMAN_TIMES, dd: null }))],
  ])('settles %s in English, saying so once', async (_, importer) => {
    setLanguageImporter(importer);
    await loadCardLanguage('de', CARD_URL);
    expect(cardLanguageReady('de')).toBe(true);
    expect(getTranslations('de')).toBe(englishCard);
    expect(everyRelativeTime('de')).toEqual(everyRelativeTime('en'));
    expect(errors).toHaveBeenCalledOnce();
    expect(String(errors.mock.calls[0])).toContain("'de'");
  });

  it('settles a file that never answers in English, once the wait is up', async () => {
    vi.useFakeTimers();
    setLanguageImporter(() => new Promise(() => undefined));
    let done = false;
    void loadCardLanguage('de', CARD_URL).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(LANGUAGE_FILE_TIMEOUT - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(getTranslations('de')).toBe(englishCard);
  });

  it('refuses a to-do table built for other keys, showing those to-dos in English once', async () => {
    setLanguageImporter(async () => fileFor('de', { t: '00000000' }));
    await loadCardLanguage('de', CARD_URL);
    const error = vi.fn();
    useTodoLanguages({ table: todoLanguageTable, fingerprint: keyFingerprint, error });
    expect(getTranslations('de')).toEqual(GERMAN);
    expect(todoStrings('de')).toBe(todoStrings('en'));
    expect(todoStrings('de')).toBe(todoStrings('en'));
    expect(error).toHaveBeenCalledOnce();
  });
});

//-----------------------------------------------------------------------------
// THE CARD
//-----------------------------------------------------------------------------

const ANNA = 'calendar.anna';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  updated(changed: Map<string, unknown>): void;
};

/** Home Assistant in a language, with one calendar and no events. */
function home(language: string): Types.Hass {
  return {
    states: { [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } } },
    locale: { language, time_format: '24' },
    language,
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/** Whether a frame drew the card's empty day in German, in English, or not at all. */
function wording(card: Card): string {
  const text = card.shadowRoot!.textContent ?? '';
  if (text.includes(GERMAN.noEvents)) return 'de';
  if (text.includes(FRENCH.noEvents)) return 'fr';
  if (text.includes(englishCard.noEvents)) return 'en';
  return 'none';
}

/** A card that records the language of every frame it draws. */
function recorded(config: Record<string, unknown>, hass: Types.Hass) {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  const frames: string[] = [];
  const updated = card.updated.bind(card);
  card.updated = (changed) => {
    updated(changed);
    frames.push(wording(card));
  };
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass;
  return { card, frames };
}

/** Each language's file, held back until the test lets that one in. */
function heldFiles(): {
  importer: ReturnType<typeof vi.fn>;
  release: (code: string) => Promise<void>;
} {
  const gates = new Map<string, () => void>();
  const waits = new Map<string, Promise<void>>();
  const gate = (code: string) => {
    if (!waits.has(code)) waits.set(code, new Promise<void>((resolve) => gates.set(code, resolve)));
    return waits.get(code)!;
  };
  const importer = vi.fn((url: string) => {
    const code = /calendar-card-pro-dev-([a-z-]+)\.js/.exec(url)![1];
    return gate(code).then(() => fileFor(code));
  });
  setLanguageImporter(importer);
  return {
    importer,
    release: async (code) => {
      gate(code);
      gates.get(code)!();
      await loadCardLanguage(code);
    },
  };
}

/** The German file, held back until the test lets it in. */
function heldGerman(): { importer: ReturnType<typeof vi.fn>; release: () => Promise<void> } {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const importer = vi.fn((url: string) =>
    gate.then(() => fileFor(url.includes('-fr.js') ? 'fr' : 'de')),
  );
  setLanguageImporter(importer);
  return {
    importer,
    release: async () => {
      release();
      await loadCardLanguage('de');
    },
  };
}

/** Refuse `todos.js` only when the test tells it to, independent of module resolution. */
function heldTodosFailure(): () => void {
  let refuse!: () => void;
  const pending = new Promise<never>((_, reject) => {
    refuse = () => reject(new Error('todos.js refused'));
  });
  const load = vi.mocked(TodosLoader.loadTodos);
  load.mockReturnValue(pending);
  onTestFinished(() => {
    load.mockReset();
  });
  return refuse;
}

describe('a card in a language it loads', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  });

  it('in English, asks for nothing and draws at once', async () => {
    const importer = vi.fn();
    setLanguageImporter(importer);
    const { card, frames } = recorded({}, home('en'));
    document.body.appendChild(card);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(importer).not.toHaveBeenCalled();
    expect(frames.length).toBeGreaterThan(0);
    expect(wording(card)).toBe('en');
  });

  it('waits for its file and draws once, in German, never English first', async () => {
    const { importer, release } = heldGerman();
    const { card, frames } = recorded({}, home('de'));
    document.body.appendChild(card);
    await settle([]);
    expect(importer).toHaveBeenCalledOnce();
    expect(card.shadowRoot!.childElementCount).toBe(0);
    expect(frames).toEqual([]);

    await release();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.filter((frame) => frame !== 'none')).toEqual(
      frames.filter((frame) => frame !== 'none').map(() => 'de'),
    );
    expect(wording(card)).toBe('de');
  });

  it('asks from `language:` before Home Assistant is set, with the card’s own URL', async () => {
    const { importer } = heldGerman();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'de' });
    expect(importer).toHaveBeenCalledOnce();
    expect(importer.mock.calls[0][0]).toMatch(/\/calendar-card-pro-dev-de\.js$/);
  });

  it('draws in English once the hold has passed, then in German when the file lands', async () => {
    const { release } = heldGerman();
    const { card, frames } = recorded({}, home('de'));
    document.body.appendChild(card);
    await settle([]);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD - 1);
    expect(frames).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    await settle([card]);
    expect(frames.length).toBeGreaterThan(0);

    await release();
    await settle([card]);
    expect(wording(card)).toBe('de');
  });

  it('loads the language of a future-config notice, but not the to-do module', async () => {
    const importer = vi.fn(async () => fileFor('de'));
    setLanguageImporter(importer);
    const { card } = recorded(
      { config_version: 9, language: 'de', todo_lists: ['todo.chores'] },
      home('en'),
    );
    document.body.appendChild(card);
    await settle([card]);

    expect(card.shadowRoot!.querySelector('.error')!.textContent).toBe(GERMAN.futureConfig);
    expect(importer).toHaveBeenCalledOnce();
    expect(TodosLoader.loadTodos).not.toHaveBeenCalled();
  });

  it('keeps its language when it changes, until the next one’s file is in, then redraws', async () => {
    setLanguageImporter(async () => fileFor('de'));
    const { card, frames } = recorded({}, home('de'));
    document.body.appendChild(card);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(wording(card)).toBe('de');

    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const importer = vi.fn(() => gate.then(() => fileFor('fr')));
    setLanguageImporter(importer);
    const before = frames.length;
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'fr' });
    await settle([card]);
    expect(importer).toHaveBeenCalledOnce();
    expect(frames.slice(before).every((frame) => frame === 'de' || frame === 'none')).toBe(true);

    release();
    await loadCardLanguage('fr');
    await settle([card]);
    expect(wording(card)).toBe('fr');
    expect(frames.slice(before)).not.toContain('en');
  });

  it('asks for the language a late Home Assistant names while it waits for todos.js', async () => {
    const refuseTodos = heldTodosFailure();
    const files = heldFiles();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const frames: string[] = [];
    const updated = card.updated.bind(card);
    card.updated = (changed) => {
      updated(changed);
      frames.push(wording(card));
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: ['todo.chores'],
    });
    document.body.appendChild(card);
    await settle([]);
    expect(files.importer).not.toHaveBeenCalled();

    card.hass = home('de');
    await settle([]);
    expect(files.importer).toHaveBeenCalledOnce();
    // Refusing to-dos leaves German as the only part holding the draw.
    refuseTodos();
    await settle([]);
    expect(frames).toEqual([]);

    await files.release('de');
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(wording(card)).toBe('de');
    expect(frames).not.toContain('en');
  });

  it('waits for the language it moved to before drawing, not for the one it left', async () => {
    const files = heldFiles();
    const { card, frames } = recorded({ language: 'de' }, home('en'));
    document.body.appendChild(card);
    await settle([]);
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'fr' });
    await settle([]);

    await files.release('de');
    await settle([]);
    expect(frames).toEqual([]);

    await files.release('fr');
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(wording(card)).toBe('fr');
    expect(frames).not.toContain('en');
    expect(frames).not.toContain('de');
  });

  it('draws at once when it moves to English, not waiting for the file it left', async () => {
    const files = heldFiles();
    const { card, frames } = recorded({ language: 'de' }, home('en'));
    document.body.appendChild(card);
    await settle([]);
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'en' });
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(frames.length).toBeGreaterThan(0);
    expect(wording(card)).toBe('en');
    expect(files.importer).toHaveBeenCalledOnce();
  });

  it("teaches Home Assistant's Intl polyfill the language it moves to, once its file is in", async () => {
    setLanguageImporter(async () => fileFor('de'));
    const { card } = recorded({}, home('en'));
    document.body.appendChild(card);
    await settle([card]);
    const asked = vi.mocked(loadIntlLocaleData);
    asked.mockClear();

    const files = heldFiles();
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'fr' });
    await settle([card]);
    expect(asked.mock.calls.map((call) => call[0])).not.toContain('fr');

    await files.release('fr');
    await settle([card]);
    expect(wording(card)).toBe('fr');
    expect(asked.mock.calls.map((call) => call[0])).toContain('fr');
  });

  it('holds for a language Home Assistant names after todos.js has settled', async () => {
    const refuseTodos = heldTodosFailure();
    const files = heldFiles();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const frames: string[] = [];
    const updated = card.updated.bind(card);
    card.updated = (changed) => {
      updated(changed);
      frames.push(wording(card));
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: ['todo.chores'],
    });
    // End the to-do hold before Home Assistant is set, while the card is still off the page.
    refuseTodos();
    await settle([]);
    card.hass = home('de');
    document.body.appendChild(card);
    await settle([]);
    expect(files.importer).toHaveBeenCalledOnce();
    expect(frames).toEqual([]);

    await files.release('de');
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(wording(card)).toBe('de');
    expect(frames).not.toContain('en');
  });

  it('holds for a language set in the same configuration that drops its lists', async () => {
    vi.mocked(TodosLoader.loadTodos).mockImplementation(() => new Promise(() => undefined));
    onTestFinished(() => {
      vi.mocked(TodosLoader.loadTodos).mockReset();
    });
    const files = heldFiles();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const frames: string[] = [];
    const updated = card.updated.bind(card);
    card.updated = (changed) => {
      updated(changed);
      frames.push(wording(card));
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: ['todo.chores'],
    });
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'de' });
    card.hass = home('en');
    document.body.appendChild(card);
    await settle([]);
    expect(files.importer).toHaveBeenCalledOnce();
    expect(frames).toEqual([]);

    await files.release('de');
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(wording(card)).toBe('de');
    expect(frames).not.toContain('en');
  });

  it('holds for a language asked for after a move to English ended the wait', async () => {
    const files = heldFiles();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const frames: string[] = [];
    const updated = card.updated.bind(card);
    card.updated = (changed) => {
      updated(changed);
      frames.push(wording(card));
    };
    for (const language of ['de', 'en', 'fr']) {
      card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language });
    }
    card.hass = home('en');
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toEqual([]);

    await files.release('fr');
    await settle([card]);
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(wording(card)).toBe('fr');
    expect(frames).not.toContain('en');
  });

  it('never holds past the one timeout, however many holds begin', async () => {
    const files = heldFiles();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const frames: string[] = [];
    const updated = card.updated.bind(card);
    card.updated = (changed) => {
      updated(changed);
      frames.push(wording(card));
    };
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'de' });
    card.hass = home('en');
    document.body.appendChild(card);
    await settle([]);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD / 2);
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'en' });
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], language: 'fr' });
    await settle([]);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD / 2 - 1);
    expect(frames).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    await settle([card]);
    expect(frames.length).toBeGreaterThan(0);
    void files;
  });

  it('lets go of its update at once when removed during its hold, arming nothing new', async () => {
    heldFiles();
    const { card, frames } = recorded({ language: 'de' }, home('en'));
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toEqual([]);
    const timers = vi.getTimerCount();

    let done = false;
    card.remove();
    void card.updateComplete.then(() => (done = true));
    for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
    expect(done).toBe(true);
    // Its hold is gone, and no hold took its place: not the promise, not its release, not a timer.
    const held = card as unknown as { _firstPaintHold?: unknown; _releaseFirstPaint?: unknown };
    expect(held._firstPaintHold).toBeUndefined();
    expect(held._releaseFirstPaint).toBeUndefined();
    expect(vi.getTimerCount()).toBeLessThan(timers);
  });

  it('draws nothing off the page, and waits for its file once put back after that update ran', async () => {
    const { release } = heldGerman();
    const { card, frames } = recorded({}, home('de'));
    document.body.appendChild(card);
    await settle([]);
    card.remove();
    await card.updateComplete;
    document.body.appendChild(card);
    await settle([]);
    expect({ frames, wording: wording(card) }).toEqual({ frames: [], wording: 'none' });

    await release();
    await settle([card]);
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.filter((frame) => frame !== 'none'))).toEqual(new Set(['de']));
  });

  it('holds on through a move, never past the one timeout in all', async () => {
    const files = heldFiles();
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);
    const { card, frames } = recorded({ language: 'de' }, home('en'));
    first.appendChild(card);
    await settle([]);
    for (const into of [second, first]) {
      await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD / 3);
      into.appendChild(card);
      await settle([]);
      expect(frames).toEqual([]);
    }
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD / 3 - 1);
    expect(frames).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    await settle([card]);
    expect(frames.length).toBeGreaterThan(0);
    // Asked for once, and redrawn in German once it is in.
    expect(files.importer).toHaveBeenCalledOnce();
    await files.release('de');
    await settle([card]);
    expect(wording(card)).toBe('de');
  });
});
