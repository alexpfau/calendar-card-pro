/**
 * The frozen v7.3 reader and the comparison built on it (`scripts/v7-oracle/README.md`): that the
 * fixture is what its generator wrote, and that the comparison finds a fault planted in each thing
 * it compares. A comparison that cannot fail proves nothing about the reader it passes.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import { ITSELF, carry } from './helpers/v7-oracle-candidate';
import { CHANGED_DEFAULTS } from '../scripts/v7-oracle/changed-defaults.mjs';
import type {
  Answer,
  Candidate,
  Card,
  ChoiceStorage,
  Memory,
  Newer,
  Raw,
  Surface,
} from '../scripts/v7-oracle/comparison.mjs';
import { compare, groups, report } from '../scripts/v7-oracle/comparison.mjs';
import { countSources, readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';

/**
 * The commit whose reader the card has to go on reading as. Kept apart from the fixture, which
 * names it too, so that neither changes alone: a new freeze changes both.
 */
const FROZEN = '1192c1f017f58bd1347d446e69151be013a33f14';

const root = resolve(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

/** The docs' own cards at the frozen commit, one in fifty of the unit tests', and generated ones. */
const CARDS: Card[] = [
  ...(readCorpus() as Card[]).filter(
    ({ from }, at) => from.some((each) => each.endsWith('.md@1192c1f0')) || at % 50 === 0,
  ),
  ...(generatedCards({ every: 997 }) as Card[]),
  ...(generatedCards() as Card[]).filter(({ from }) => from[0] === 'generated, address 10'),
];

/** Fewer, for what is run once a planted fault. */
const FEW = CARDS.filter((_, at) => at % 5 === 0);

/** The candidate with one answer of a surface replaced. */
const answering = (
  where: 'card' | 'full',
  change: (surface: Surface) => Partial<Surface>,
): Candidate => ({
  ...ITSELF,
  read(config, at) {
    const answer: Answer | Newer = v7.read(config, at);
    if ('newer' in answer) return answer;
    const surface = answer[where];
    if ('newer' in surface) return answer;
    const changed = change(surface);
    // One that asks for a newer version answers nothing else.
    return { ...answer, [where]: 'newer' in changed ? changed : { ...surface, ...changed } };
  },
});

/** Every kind of answer the comparison takes from a surface, each with a fault in it. */
const SURFACE_FAULTS: Record<string, (surface: Surface) => Partial<Surface>> = {
  newer: () => ({ newer: true }) as unknown as Partial<Surface>,
  kind: () => ({ kind: 'todo-only' }),
  start: ({ start }) => ({ start: start === 'list' ? 'column' : 'list' }),
  back: ({ back }) => ({ back: back === 'month' ? 'list' : 'month' }),
  offers: ({ offers }) => ({ offers: offers.slice(1) }),
  switcher: ({ switcher }) => ({ switcher: switcher.slice(1) }),
  month: ({ month }) => ({ month: { ...month, count: 5.5 } }),
  option: ({ options }) => ({
    options: { ...options, grid: { ...options.grid, hour_height: '1px' } },
  }),
  weather: ({ weather }) => ({
    weather: { ...weather, list: weather.list === 'none' ? { position: 'date' } : 'none' },
  }),
  card: ({ card }) => ({ card: { ...card, title: 'Another title' } }),
  sidebar: ({ sidebar }) => ({ sidebar: { ...sidebar!, mode: 'today', width: 1 } }),
  todoText: ({ todoText }) => ({ todoText: { ...todoText, time_font_size: '1px' } }),
  toolbar: ({ toolbar }) => ({ toolbar: { ...toolbar, search: !toolbar.search } }),
  sources: ({ sources }) => ({ sources: { ...sources, entities: [] } }),
};

const calendar = { entities: ['calendar.anna'] };
const causes = (result: ReturnType<typeof compare>) => groups(result).map(({ cause }) => cause);

describe('the frozen reader', () => {
  const fixture = read('tests/fixtures/v7-oracle/reader.mjs');
  const [, header, body] = /^(\/\*\*[\s\S]*?\*\/\n)([\s\S]*)$/.exec(fixture)!;
  const stated = (tag: string) => new RegExp(`@${tag} (\\S+)`).exec(header)![1];

  it('is what its generator wrote, for the entry beside the generator', () => {
    expect(stated('body')).toBe(digest(body));
    expect(stated('entry')).toBe(digest(read('scripts/v7-oracle/reader-entry.mjs')));
    expect(stated('commit'), 'a new freeze changes FROZEN as well').toBe(FROZEN);
  });

  it('stands alone: it imports nothing, and nothing in src/ reads it', () => {
    expect(body).not.toMatch(/^\s*import\b|\bimport\(|\brequire\(/m);
    const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' });
    const reading = sources.filter(
      (path) => path.endsWith('.ts') && read(join('src', path)).includes('v7-oracle'),
    );
    expect(sources.length).toBeGreaterThan(100);
    expect(reading).toEqual([]);
  });

  it('reads any card, not only those of the corpus', () => {
    const { card, full } = v7.read({
      entities: ['calendar.anna'],
      event_font_size: '15px',
      month: { start: 'week', weeks: 3 },
      overlay: { view: 'column', column: { days_to_show: 5 } },
    });
    expect(card.options.list.event_font_size).toBe('15px');
    // Grid's own default beats a line for the whole card: v7's precedence, which v8.0 changes.
    expect(card.options.grid.event_font_size).toBe('12px');
    expect(card.month).toEqual({ start: 'week', weeks: 3, count: 3 });
    expect([full.start, full.options.column.days_to_show]).toEqual(['column', 5]);
  });
});

describe('the corpus', () => {
  it('holds as many cards of each source as it did, so that none leaves it unnoticed', () => {
    expect(countSources()).toEqual({
      'configured by a unit test': 3533,
      'option examples, 1192c1f0': 258,
      'option examples, b20ad5587': 259,
      'option examples, v7.0.0': 237,
      'option examples, v7.1.0': 244,
      'option examples, v7.2.0-beta.3': 257,
      'whole cards, 1192c1f0': 101,
      'whole cards, b20ad5587': 102,
      'whole cards, v7.0.0': 89,
      'whole cards, v7.1.0': 93,
      'whole cards, v7.2.0-beta.3': 100,
    });
  });

  it('holds the very cards it did', () => {
    // Sorted by its generator, so the same cards are the same list.
    expect(digest(JSON.stringify(readCorpus()))).toBe(
      '40f51d3994594f71a0d5e5d80e1b9b66f1ad975e75a838679fb3d96b0b512fd5',
    );
  });

  it('is joined by generated cards, the same on every run', () => {
    const sets = (generatedCards() as Card[]).map(({ from }) => from[0].split(' ')[1]);
    const count = (set: string) => sets.filter((each) => each === set).length;
    expect(Object.fromEntries([...new Set(sets)].map((set) => [set, count(set)]))).toEqual({
      random: 13500,
      folds: 4000,
      places: 114870,
      weather: 6000,
      days: 5832,
      address: 64,
      forecasts: 6240,
      emptied: 3648,
      found: 16,
      newer: 3,
    });
    // Their options are the frozen reader's, so a freeze that brings one changes this as well.
    expect(digest(JSON.stringify(generatedCards()))).toBe(
      '78712048547ca18885a2e384df427c30662cac6aaa52d9da68a4b90b132c2891',
    );
  });
});

describe('the comparison', () => {
  const control = compare(ITSELF, CARDS, { strict: true });

  it('finds nothing where v7.3 is compared with itself', () => {
    expect(control.compared).toBeGreaterThan(300);
    expect(report(control, CARDS)).toContain('No difference left unexplained.');
    expect(control.differences).toEqual([]);
    expect(control.unanswered).toEqual([]);
  });

  it('has a planted fault for every kind of answer it compares', () => {
    const surfaces = ['card', 'full'].flatMap((where) =>
      Object.keys(SURFACE_FAULTS).map((what) => `${where} ${what}`),
    );
    expect(Object.keys(control.points).sort()).toEqual(
      [...surfaces, 'full size', 'full opens', 'device memory'].sort(),
    );
  });

  it.each(
    (['card', 'full'] as const).flatMap((where) =>
      Object.entries(SURFACE_FAULTS).map(([what, fault]) => ({ where, what, fault })),
    ),
  )('finds a wrong $what on the $where, and calls it that', ({ where, what, fault }) => {
    const { differences } = compare(answering(where, fault), FEW, { memory: false });
    expect(differences.length).toBeGreaterThan(0);
    expect(new Set(differences.map((each) => `${each.where} ${each.what}`))).toEqual(
      new Set([`${where} ${what}`]),
    );
  });

  it('says where a card is, once it holds it to everything', () => {
    const cards = CARDS.slice(0, 5);
    const without: Candidate = { migrate: ITSELF.migrate, read: ITSELF.read };
    expect(compare(without, cards).unanswered).toEqual(['remember()', 'forget()']);
    expect(causes(compare(without, cards))).toEqual([]);
    expect(causes(compare(without, cards, { strict: true }))).toEqual([
      'card, not answered: forget()',
      'card, not answered: remember()',
    ]);
    expect(causes(compare(ITSELF, cards, { strict: true, memory: false }))).toEqual([
      'card, not answered: what a device remembers',
    ]);
  });

  it.each<[string, (surface: Surface) => Partial<Surface>, string]>([
    ['sidebar', () => ({ sidebar: undefined }), 'not answered: sidebar.mode'],
    ['todoText', () => ({ todoText: undefined }), 'not answered: todoText.event_font_size'],
    [
      'month.count',
      ({ month: { start, weeks } }) => ({ month: { start, weeks } }),
      'not answered: month.count',
    ],
    [
      'dayList',
      ({ options: { list, column, grid, month } }) => ({ options: { list, column, grid, month } }),
      'not answered: dayList.event_gap',
    ],
  ])('names what is left unanswered: %s', (name, change, cause) => {
    const candidate = answering('card', change);
    const lenient = compare(candidate, FEW, { memory: false });
    expect(lenient.unanswered).toContain(name);
    expect(causes(lenient)).toEqual([]);
    expect(report(lenient, FEW)).toContain(name);
    expect(causes(compare(candidate, FEW, { strict: true }))).toContain(`card, ${cause}`);
  });

  it('finds an option lost only in the narrow Month’s Day List', () => {
    const candidate = answering('full', ({ options }) => ({
      options: { ...options, dayList: { ...options.dayList, location_color: 'red' } },
    }));
    const { differences } = compare(candidate, FEW, { memory: false });
    expect(new Set(differences.map(({ layout, option }) => `${layout}.${option}`))).toEqual(
      new Set(['dayList.location_color']),
    );
  });

  it('finds a count of weeks lost while it waits for `start: week`', () => {
    const cards = [{ card: { ...calendar, month: { weeks: 3 } }, from: ['a card of its own'] }];
    const candidate = answering('card', ({ month }) => ({ month: { ...month, count: 6 } }));
    expect(causes(compare(candidate, cards, { memory: false }))).toEqual([
      'card, month count: 3 became 6',
    ]);
  });

  it('finds a page’s date that is not read, one that is wrong, and one no day answers to', () => {
    const cards = [{ card: { ...calendar, start_date: 'url' }, from: ['a card of its own'] }];
    const reading = (search: (given: string) => string): Candidate => ({
      ...ITSELF,
      read: (config, at) => v7.read(config, { search: search(at.search ?? '') }),
    });
    const pages = (candidate: Candidate) =>
      compare(candidate, cards, { memory: false }).differences.map((each) => each.search);
    expect(pages(reading((given) => given))).toEqual([]);
    // On the card, and full size.
    expect(pages(reading(() => ''))).toEqual(['?date=2026-12-24', '?date=2026-12-24']);
    // A date no calendar has counts as none, rather than as the day it would roll over to.
    expect(pages(reading((given) => given.replace('13-45', '12-30')))).toEqual([
      '?date=2026-13-45',
      '?date=2026-13-45',
    ]);
  });

  it('finds an authored line lost whose value is empty', () => {
    const cards = [{ card: { ...calendar, card_mod: null }, from: ['a card of its own'] }];
    const candidate = answering('card', ({ card: own }) => ({
      card: { ...own, card_mod: undefined },
    }));
    expect(causes(compare(candidate, cards, { memory: false }))).toEqual([
      'card, an option of the whole card',
    ]);
  });

  it('takes the Day List’s own answers, not Month’s, and its forecast with them', () => {
    const month = { weather: { position: 'event', event: { max_lines: 4 } } };
    const card = { ...calendar, weather_entity: 'weather.home', month };
    const cards = [{ card, from: ['a card of its own'] }];
    const { options, weather } = v7.read(card).card;
    expect([options.month.time_max_lines, options.dayList.time_max_lines]).toEqual([0, 1]);
    expect([weather.month, weather.dayList].map(({ event }) => event.max_lines)).toEqual([4, 1]);
    const aliasing = answering('card', (surface) => ({
      options: { ...surface.options, dayList: surface.options.month },
      weather: { ...surface.weather, dayList: surface.weather.month },
    }));
    const { differences } = compare(aliasing, cards, { memory: false });
    const names = differences.map(({ layout, option }) => `${layout}.${option}`);
    expect(names).toEqual(expect.arrayContaining(['dayList.time_max_lines', 'dayList.weather']));
    expect(names.filter((name) => !name.startsWith('dayList.'))).toEqual([]);
  });

  it.each<[string, unknown, string]>([
    ['a flag as text', { newer: 'false' }, 'card.newer'],
    ['a flag that is false', { newer: false }, 'card.newer'],
    ['no options', { options: undefined }, 'card.options'],
    ['a layout without any', { options: { list: {}, column: {}, month: {} } }, 'card.options'],
    ['views as text', { offers: 'list' }, 'card.offers'],
  ])('refuses an answer of the wrong shape: %s', (_name, change, member) => {
    const cards = CARDS.slice(0, 3);
    const candidate: Candidate = {
      ...ITSELF,
      read(config, at) {
        const answer = v7.read(config, at);
        return { ...answer, card: { ...answer.card, ...(change as object) } };
      },
    };
    expect(causes(compare(candidate, cards, { memory: false }))).toEqual([
      `card, an answer of the wrong shape: ${member}`,
    ]);
  });

  it('fails where fewer answers were compared than v7.3 gives', () => {
    const candidate: Candidate = {
      ...ITSELF,
      read(config, at) {
        const answer = v7.read(config, at);
        // Says it needs a newer version without saying so where its shape is checked.
        const card = Object.assign(Object.create({ newer: undefined }), answer.card);
        return { ...answer, card };
      },
    };
    const found = compare(candidate, CARDS.slice(0, 1), { memory: false });
    expect(causes(found)).toContain('card, fewer answers compared than v7.3 gives');
  });

  it.each(['migrate', 'read', 'remember', 'forget'])('refuses a %s that is no function', (name) => {
    for (const value of [null, {}, 'yes']) {
      const candidate = { ...ITSELF, [name]: value } as unknown as Candidate;
      expect(() => compare(candidate, CARDS.slice(0, 1))).toThrow(`${name} is no function`);
    }
  });

  it('holds a later version’s card to its prompt, and leaves version 8 to its reader', () => {
    const later = { card: { ...calendar, config_version: 9 }, from: ['a later card'] };
    const own = { card: { ...calendar, config_version: 8 }, from: ['a card of version 8'] };
    const cards = [...CARDS.slice(0, 1), later, own];
    const kept = compare(ITSELF, cards, { memory: false });
    expect([kept.compared, kept.newer, kept.ownFormat]).toEqual([1, 1, 1]);
    expect(kept.differences).toEqual([]);
    const reads: Candidate = {
      ...ITSELF,
      read: (config, at) => v7.read({ ...config, config_version: 7 }, at),
    };
    expect(causes(compare(reads, cards, { memory: false }))).toEqual([
      'card, a card that needs a newer version still, read as if it did not',
    ]);
  });

  it('is a fault itself where no card was compared', () => {
    for (const cards of [[], [{ card: { config_version: 9 }, from: ['a newer card'] }]]) {
      const result = compare(ITSELF, cards);
      expect(causes(result)).toEqual(['card, no card was compared']);
      expect(report(result, cards)).toContain('no card was compared');
    }
  });

  it.each([
    ['size', () => ({ size: 'nowhere' })],
    ['opens', (answer: Answer) => ({ opensFullSize: !answer.opensFullSize })],
  ])('finds a wrong full-size %s', (what, change) => {
    const candidate = {
      ...ITSELF,
      read: (config: Raw, at: { search?: string }) =>
        'newer' in v7.read(config, at)
          ? (v7.read(config, at) as Newer)
          : ({ ...v7.read(config, at), ...change(v7.read(config, at)) } as Answer),
    };
    const { differences } = compare(candidate, FEW, { memory: false });
    expect(new Set(differences.map((each) => each.what))).toEqual(new Set([what]));
  });

  it('finds an option wrong in one layout of one card, and says what v7.3 took it from', () => {
    const card = { entities: ['calendar.anna'], event_font_size: '15px', toolbar: { show: true } };
    // The rule v8.0 brings, without the migration that keeps an old card's look.
    const nearest = answering('card', ({ options }) => ({
      options: { ...options, grid: { ...options.grid, event_font_size: '15px' } },
    }));
    const cards = [{ card, from: ['a card of its own'] }];
    const result = compare(nearest, cards, { memory: false });
    expect(result.differences).toMatchObject([
      { where: 'card', layout: 'grid', option: 'event_font_size', was: '12px', now: '15px' },
    ]);
    expect(result.differences[0].shown).toBe(true);
    expect(causes(result)).toEqual([
      "card, the layout's own default, over a line for the whole card",
    ]);
    expect(report(result, cards)).toContain('grid.event_font_size 1');
  });

  it.each<[string, (raw: Raw) => Raw, string]>([
    [
      'changes the card it is given',
      (raw) => ITSELF.migrate(Object.assign(raw, { title: 'Changed' })),
      'the card was changed',
    ],
    [
      'writes an undefined key',
      (raw) => ({ ...ITSELF.migrate(raw), agenda: undefined }),
      'the migration: undefined keys',
    ],
    [
      'changes its own output on a second run',
      (raw) => ({ ...ITSELF.migrate(raw), index: Number(raw.index ?? 0) + 1 }),
      'the migration: a second run',
    ],
    [
      'throws',
      () => {
        throw new Error('no such block');
      },
      'threw Error: no such block',
    ],
  ])('finds a migration that %s', (_name, migrate, cause) => {
    const result = compare({ ...ITSELF, migrate }, CARDS.slice(0, 20), { memory: false });
    expect(causes(result)).toContain(`card, ${cause}`);
  });

  describe('on what a device remembers', () => {
    const cards: Card[] = [
      {
        // Written before profiles, so that its choices move.
        card: {
          // Mia starts hidden, so a device that shows everything chose to.
          entities: [
            { entity: 'calendar.anna' },
            { entity: 'calendar.mia', hidden_by_default: true },
            { entity: 'calendar.ben' },
          ],
          todo_lists: ['todo.anna'],
          toolbar: { show: true, legend: 'menu' },
        },
        from: ['a card of its own'],
      },
    ];
    const { remember, forget } = ITSELF;
    const VIEWS = 'calendar_card_pro_view_choice';
    type Load = NonNullable<Candidate['remember']>;
    /** What it remembers, changed on the way out. */
    const recalling =
      (change: (memory: Memory) => Memory): Load =>
      (...load) =>
        change(remember(...load));
    /** Another card's stored choice, changed in place, its key kept. */
    const changesAnother = (storage: ChoiceStorage) => {
      const text = storage.getItem(VIEWS);
      if (text) storage.setItem(VIEWS, text.replace('"view":"month"', '"view":"list"'));
    };
    /** v7.3's own memory, on v7.3's own stores. */
    const asBefore: Partial<Candidate> = {
      remember: (...load) => v7.remember(...load),
      forget: (...at) => v7.forget(...at),
    };

    it('finds nothing where v7.3 is compared with itself', () => {
      expect(compare(ITSELF, cards, { strict: true }).differences).toEqual([]);
    });

    it.each<[string, Partial<Candidate>, string]>([
      [
        'forgets a layout',
        { remember: recalling((memory) => ({ ...memory, view: undefined })) },
        'that ran v7.3: the first load',
      ],
      [
        'never looks under the key of the card as written',
        { remember: (raw, storage, at) => remember(ITSELF.migrate(raw), storage, at) },
        'that has not loaded it since v7.1: the first load',
      ],
      [
        'takes a device that shows everything for one that chose nothing',
        {
          remember: recalling(({ hidden, ...memory }) =>
            hidden?.length ? { ...memory, hidden } : memory,
          ),
        },
        'that shows every calendar: the first load',
      ],
      [
        'drops Only where it stands alone',
        {
          remember: recalling(({ only, ...memory }) =>
            Object.keys(memory).length > 0 ? { ...memory, only } : {},
          ),
        },
        'with Only alone: the first load',
      ],
      [
        'takes the older of two records in one store',
        {
          remember(raw, storage, at) {
            const older = v7.fingerprint(raw);
            const text = storage.getItem(VIEWS);
            const { choices } = JSON.parse(text ?? '{"choices":{}}');
            if (choices[older] && !at.preview) {
              choices[v7.fingerprint(ITSELF.migrate(raw))] = choices[older];
              try {
                storage.setItem(VIEWS, JSON.stringify({ version: 1, choices }));
              } catch {
                // A full storage takes none of it.
              }
            }
            return remember(raw, storage, at);
          },
        },
        'with another choice under each key: the first load',
      ],
      [
        "writes v7.3's later choice over its own",
        {
          remember(raw, storage, at) {
            const key = v7.fingerprint(ITSELF.migrate(raw));
            const { choices } = JSON.parse(storage.getItem(VIEWS) ?? '{"choices":{}}');
            const own = JSON.parse(storage.getItem(`${VIEWS}_v8`) ?? '{"choices":{}}');
            if (choices[key] && own.choices[key] && !at.preview) {
              own.choices[key] = choices[key];
              storage.setItem(`${VIEWS}_v8`, JSON.stringify(own));
            }
            return remember(raw, storage, at);
          },
        },
        'that ran v7.3: a choice stored before',
      ],
      [
        'moves the sidebar’s width on the page it is on alone',
        {
          remember(raw, storage, at) {
            const name = 'calendar_card_pro_sidebar_width';
            const before = JSON.parse(storage.getItem(name) ?? '{"choices":{}}');
            const memory = remember(raw, storage, at);
            const others = Object.entries(before.choices).filter(([key]) => !key.includes(at.path));
            if (!at.preview && others.length > 0) {
              const choices = Object.fromEntries(others);
              storage.setItem(name, JSON.stringify({ version: 1, choices }));
            }
            return memory;
          },
        },
        "that has not loaded it since v7.1: a record left in v7.3's stores",
      ],
      [
        "gives every page this page's sidebar width",
        {
          remember: (raw, storage, at) =>
            remember(raw, storage, { ...at, path: '/dashboard/home' }),
        },
        'that ran v7.3: the same card on another page',
      ],
      [
        'starts afresh with the save',
        { remember: (raw, ...at) => (raw.config_version === 7 ? {} : remember(raw, ...at)) },
        'that ran v7.3: after the save',
      ],
      [
        'moves choices for the preview',
        { remember: (raw, storage, { path }) => remember(raw, storage, { path }) },
        "that has not loaded it since v7.1: the editor's preview",
      ],
      [
        'draws stored choices in the preview, and moves nothing',
        {
          remember: (raw, storage, at) =>
            at.preview
              ? v7.remember(raw, { ...storage, setItem() {}, removeItem() {} }, { path: at.path })
              : remember(raw, storage, at),
        },
        'that ran v7.3: what the preview draws',
      ],
      ["keeps to v7.3's stores", asBefore, "that ran v7.3: a record left in v7.3's stores"],
      [
        'leaves the old record behind',
        {
          remember(raw, storage, at) {
            const before = storage.getItem(VIEWS);
            const memory = remember(raw, storage, at);
            if (!at.preview && before) storage.setItem(VIEWS, before);
            return memory;
          },
        },
        "that ran v7.3: a record left in v7.3's stores",
      ],
      [
        'deletes before it writes',
        {
          remember(raw, storage, at) {
            if (!at.preview) carry(raw, storage, true);
            return remember(raw, storage, at);
          },
        },
        'that ran v7.3: a load cut short',
      ],
      [
        'loses a choice it has no room to move',
        {
          remember(raw, storage, at) {
            if (!at.preview) carry(raw, storage, true);
            return remember(raw, storage, at);
          },
        },
        'that has not loaded it since v7.1: a full storage',
      ],
      [
        "clears another card's choices",
        {
          remember(raw, storage, at) {
            const memory = remember(raw, storage, at);
            if (!at.preview) storage.removeItem(VIEWS);
            return memory;
          },
        },
        "that ran v7.3: another card's choices",
      ],
      [
        "changes another card's choice and keeps its key",
        {
          remember(raw, storage, at) {
            const memory = remember(raw, storage, at);
            if (!at.preview) changesAnother(storage);
            return memory;
          },
        },
        "that ran v7.3: another card's choices",
      ],
      [
        "changes another card's choice in a Reset",
        {
          forget(raw, storage, at) {
            forget(raw, storage, at);
            changesAnother(storage);
          },
        },
        "that ran v7.3: another card's choices after a Reset",
      ],
      ['brings choices back after a Reset', { forget() {} }, 'that ran v7.3: after a Reset'],
      [
        'forgets the sidebar’s width on every page in a Reset',
        {
          forget(raw, storage) {
            for (const path of ['/dashboard/home', '/dashboard/kitchen']) {
              forget(raw, storage, { path });
            }
          },
        },
        'that ran v7.3: after a Reset',
      ],
      ['reads nothing', { remember: () => ({}) }, 'that ran v7.3: the first load'],
    ])('finds a reader that %s', (_name, fault, cause) => {
      expect(causes(compare({ ...ITSELF, ...fault }, cards))).toContain(
        `device, a device ${cause}`,
      );
    });
  });
});

/**
 * Faults an independent run of v8's upgrade found where the comparison had been quiet, each as the
 * frozen reader over a card changed the way that upgrade read it.
 */
describe('the generated forecasts and emptied blocks', () => {
  const sets = new Map<string, Card[]>();
  for (const each of generatedCards() as Card[]) {
    const set = each.from[0].split(' ')[1];
    sets.set(set, [...(sets.get(set) ?? []), each]);
  }
  /** One card in seven of a large set, a step that meets every place and every `overlay` in turn. */
  const some = (set: string) => sets.get(set)!.filter((_, at) => set === 'found' || at % 7 === 0);
  const isBlock = (value: unknown): value is Raw =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  const misread = (change: (config: Raw) => void): Candidate => ({
    ...ITSELF,
    read(config, at) {
      const changed = structuredClone(config);
      change(changed);
      return v7.read(changed, at);
    },
  });
  const options = { memory: false };
  const surfaces = (config: Raw) => [config, config.overlay].filter(isBlock);
  const block = (of: Raw, key: string) => (isBlock(of[key]) ? of[key] : {});

  it('hold nothing against v7.3 itself', () => {
    for (const set of ['forecasts', 'emptied', 'found']) {
      expect(compare(ITSELF, some(set), options).differences, set).toEqual([]);
    }
  });

  it.each<[string, string[], (config: Raw) => void]>([
    [
      'a layout’s forecast on the card that colors the one full size has',
      ['forecasts', 'found'],
      ({ time_grid, overlay }) => {
        const [mine, full] = [
          block({ time_grid }, 'time_grid').weather,
          block({ overlay }, 'overlay'),
        ];
        if (!isBlock(mine) || !isBlock(full.weather)) return;
        for (const part of ['date', 'event']) {
          full.weather[part] = { ...block(mine, part), ...block(full.weather, part) };
        }
      },
    ],
    [
      'a layout’s forecast that stays asleep once full size clears the one over it',
      ['forecasts', 'found'],
      ({ overlay }) => {
        const full = block({ overlay }, 'overlay');
        if (full.weather === null) delete full.weather;
      },
    ],
    [
      'a position that is no word, taken for the date’s',
      ['forecasts', 'found'],
      (config) => {
        for (const { weather } of surfaces(config)) {
          if (isBlock(weather) && weather.position === true) weather.position = 'date';
        }
      },
    ],
    [
      'the place of Today’s mark, written out where it was open',
      ['emptied', 'found'],
      ({ overlay }) => {
        const full = block({ overlay }, 'overlay');
        if (full.list === null) full.list = { today_indicator_position: '15% 50%' };
      },
    ],
    [
      'a color someone emptied, given the shipped one',
      ['emptied', 'found'],
      (config) => {
        if (config.now_color === '') delete config.now_color;
      },
    ],
    [
      'a block full size empties, taken for one it leaves alone',
      ['emptied', 'found'],
      ({ overlay }) => {
        const full = block({ overlay }, 'overlay');
        for (const key of ['list', 'column', 'time_grid', 'month']) {
          if (full[key] === null) delete full[key];
        }
      },
    ],
  ])('find %s', (_name, where, change) => {
    for (const set of where) {
      const { differences } = compare(misread(change), some(set), options);
      expect(differences.length, set).toBeGreaterThan(0);
    }
  });

  it('take two texts for one where v7.3 draws them alike, and no more', () => {
    const on = (lines: Raw): Card[] => [{ card: { ...calendar, ...lines }, from: ['a card'] }];
    const saying = (position: unknown, days: unknown) =>
      misread((config) => {
        if (isBlock(config.weather)) config.weather.position = position;
        if (isBlock(config.column)) config.column.min_days_to_show = days;
      });
    const cards = on({
      weather: { entity: 'weather.home', position: true },
      column: { min_days_to_show: null },
    });
    for (const [position, days] of [
      ['none', 'null'],
      ['off', ''],
    ]) {
      expect(compare(saying(position, days), cards, options).differences).toEqual([]);
    }
    const faults = compare(saying('date', 3), cards, options).differences;
    expect(new Set(faults.map(({ option }) => option))).toEqual(
      new Set(['weather', 'min_days_to_show']),
    );
  });

  it('find a text size for the whole card moved into its layouts, which the to-dos then lose', () => {
    const lines = { todo_lists: ['todo.anna'], event_font_size: '20px' };
    const cards: Card[] = [{ card: { ...calendar, ...lines }, from: ['a card of its own'] }];
    const moving = misread((config) => {
      const { event_font_size: size } = config;
      delete config.event_font_size;
      for (const key of ['list', 'column', 'time_grid', 'month']) {
        config[key] = { ...block(config, key), event_font_size: size };
      }
    });
    const { differences } = compare(moving, cards, options);
    expect(new Set(differences.map(({ what, option }) => `${what} ${option}`))).toContain(
      'todoText event_font_size',
    );
    expect(differences.some(({ what }) => what === 'option' || what === 'card')).toBe(true);
  });

  it('tell week numbers that are off from an answer that is missing', () => {
    const cards: Card[] = [{ card: calendar, from: ['a card of its own'] }];
    const missing = answering('card', ({ options: { month, ...others } }) => ({
      options: { ...others, month: { ...month, show_week_numbers: undefined } },
    }));
    const { differences } = compare(missing, cards, options);
    expect(differences.map(({ layout, option }) => [layout, option])).toEqual([
      ['month', 'show_week_numbers'],
    ]);
  });

  it('find any one key of a forecast lost, on the card and full size', () => {
    const { date, event } = v7.DEFAULTS.weather as Record<'date' | 'event', Raw>;
    const keys = [
      ...Object.keys({ ...date, color: '' }).map((key) => ['date', key]),
      ...Object.keys({ ...event, color: '' }).map((key) => ['event', key]),
    ];
    expect(keys.length).toBeGreaterThan(15);
    for (const [part, key] of keys) {
      const cards = sets
        .get('forecasts')!
        .filter(({ card }) => JSON.stringify(card).includes(`"${part}":{"${key}":`));
      const forgets = misread((config) => {
        for (const surface of surfaces(config)) {
          for (const place of [
            surface,
            ...['list', 'column', 'time_grid', 'month'].map((each) => block(surface, each)),
          ]) {
            delete block(block(place, 'weather'), part)[key];
          }
        }
      });
      const { differences } = compare(
        forgets,
        cards.filter((_, at) => at % 3 === 0),
        options,
      );
      expect(new Set(differences.map(({ where }) => where)), `${part}.${key}`).toEqual(
        new Set(['card', 'full']),
      );
    }
  });

  it('judge a full size with an obsolete version by the rest of it', () => {
    const cards = sets
      .get('emptied')!
      .filter(({ card }) => 'config_version' in block(card, 'overlay'))
      .filter((_, at) => at % 2 === 0);
    const allowed = { ...options, allow: ['E4'] };
    const ignoring = misread(({ overlay }) => delete block({ overlay }, 'overlay').config_version);
    const right = compare(ignoring, cards, allowed);
    expect(right.differences).toEqual([]);
    expect(right.applied.E4.applied).toBeGreaterThan(100);
    // One that leaves the block out with its version.
    const dropping = misread((config) => {
      if (Number(block(config, 'overlay').config_version) > 7) delete config.overlay;
    });
    expect(compare(dropping, cards, allowed).differences.length).toBeGreaterThan(100);
  });
});

describe('the changed defaults', () => {
  const alone = (card: Raw): Card[] => [{ card, from: ['a card of its own'] }];
  const withYear = (views: Surface['offers']) => [
    ...views.filter((view) => view !== 'todos'),
    'year' as const,
    ...views.filter((view) => view === 'todos'),
  ];
  const offeringYear = answering('card', ({ offers }) => ({ offers: withYear(offers) }));

  it('explain a difference only by number, and only the one each names', () => {
    const cards = alone(calendar);
    const without = compare(offeringYear, cards, { memory: false });
    expect(causes(without)).toEqual(['card, offers: gains year']);

    const named = compare(offeringYear, cards, { memory: false, allow: [2] });
    expect(named.differences).toEqual([]);
    expect(named.applied['2'].applied).toBe(1);

    const other = answering('card', () => ({ offers: ['list', 'year'] }));
    expect(compare(other, cards, { memory: false, allow: [2] }).differences).toHaveLength(1);

    // A list the author wrote is kept as written, so Year in it is a fault under the number too.
    const written = alone({ ...calendar, toolbar: { view_switcher_layouts: ['list', 'grid'] } });
    expect(compare(offeringYear, written, { memory: false, allow: [2] }).differences).toHaveLength(
      1,
    );

    expect(() => compare(ITSELF, cards, { allow: [99] })).toThrow('no changed default 99');
  });

  it('split an event over several days in List where nobody wrote a line for it', () => {
    const splitting = {
      ...ITSELF,
      read(config, at) {
        const answer = v7.read(config, at) as Answer;
        const split = (surface: Surface): Surface => ({
          ...surface,
          options: {
            ...surface.options,
            list: { ...surface.options.list, split_multiday_events: true },
            grid: { ...surface.options.grid, split_multiday_events: true },
          },
        });
        return {
          ...answer,
          card: split(answer.card as Surface),
          full: split(answer.full as Surface),
        };
      },
    } satisfies Candidate;
    const differences = (card: Raw) =>
      compare(splitting, alone({ ...calendar, ...card }), {
        memory: false,
        allow: [33],
      }).differences.length;
    expect(differences({})).toBe(0);
    // Written off, it stays off: for the card, for List alone, and in full size.
    expect(differences({ split_multiday_events: false })).toBe(4);
    expect(differences({ list: { split_multiday_events: false } })).toBe(2);
    expect(differences({ overlay: { list: { split_multiday_events: false } } })).toBe(1);
    expect(differences({ time_grid: { split_multiday_events: false } })).toBe(2);
    expect(differences({ column: { split_multiday_events: false } })).toBe(0);
  });

  it('have to have happened, where the candidate is held to everything', () => {
    const cards = alone(calendar);
    const lenient = compare(ITSELF, cards, { memory: false, allow: [2] });
    expect(lenient.differences).toEqual([]);
    expect(lenient.applied['2'].applied).toBe(0);
    expect(lenient.applied['2'].notApplied).toBeGreaterThan(0);
    expect(causes(compare(ITSELF, cards, { strict: true, allow: [2] }))).toEqual([
      expect.stringMatching(/^card, changed default 2 didn't happen: Year is offered/),
      expect.stringMatching(/^full, changed default 2 didn't happen: Year is offered/),
    ]);
  });

  it('let full size off its obsolete version alone, and hold the rest of it to v7.3', () => {
    const raw = { ...calendar, overlay: { config_version: 99, view: 'month', event_gap: '7px' } };
    const cards = alone(raw);
    const reads = (change: Partial<Surface>): Candidate => ({
      ...ITSELF,
      read(config, at) {
        const overlay = { ...(config.overlay as Raw), config_version: undefined };
        const { full, ...answer }: Answer = v7.read({ ...config, overlay }, at);
        return { ...answer, full: { ...full, ...change } as Surface };
      },
    });
    const options = { memory: false, allow: ['E4'] };
    expect(compare(reads({}), cards, options).differences).toEqual([]);
    expect(causes(compare(reads({}), cards, { memory: false }))).toEqual([
      'full, newer: true became false',
    ]);
    const broken = { start: 'list', offers: [], weather: {}, sources: {} } as unknown as Surface;
    const { differences } = compare(reads(broken), cards, options);
    expect(new Set(differences.map(({ what }) => what))).toEqual(
      new Set(['start', 'offers', 'weather', 'sources']),
    );
    // Asking for a newer version still, as v7.3 does, is a fault once held to everything.
    expect(causes(compare(ITSELF, cards, { ...options, strict: true }))).toContainEqual(
      expect.stringMatching(/^full, changed default E4 didn't happen/),
    );
  });

  it('judge full size without its obsolete version, where two of them meet', () => {
    const overlay = { config_version: 99, day_tap_action: { action: 'overlay' } };
    const candidate: Candidate = {
      ...ITSELF,
      migrate(raw) {
        const config = { ...ITSELF.migrate(raw) };
        if (raw.overlay) config.overlay = {};
        return config;
      },
    };
    const cards = alone({ ...calendar, overlay });
    const result = compare(candidate, cards, { memory: false, allow: ['E4', 'S7'] });
    expect(result.differences).toEqual([]);
    expect(result.applied).toEqual({
      E4: { applied: 1, notApplied: 0 },
      S7: { applied: 1, notApplied: 0 },
    });
  });

  it('drop a day tap that opens full size, and take no other from it', () => {
    const tap = { day_tap_action: { action: 'overlay' } };
    const dropping = (left: Raw = {}): Candidate => ({
      ...ITSELF,
      migrate(raw) {
        const config = { ...ITSELF.migrate(raw) };
        delete config.day_tap_action;
        const overlay = { ...(config.overlay as Raw) };
        delete overlay.day_tap_action;
        return { ...config, ...left, ...(raw.overlay ? { overlay } : {}) };
      },
    });
    const options = { memory: false, allow: ['S7'] };
    for (const card of [
      { ...calendar, ...tap },
      { ...calendar, overlay: tap },
    ]) {
      expect(compare(dropping(), alone(card), { memory: false }).differences).toHaveLength(1);
      expect(compare(dropping(), alone(card), options).differences).toEqual([]);
      const other = { day_tap_action: { action: 'more-info' } };
      expect(compare(dropping(other), alone(card), options).differences).not.toEqual([]);
    }
    const kept = { ...calendar, day_tap_action: { action: 'add-event' } };
    expect(compare(dropping(), alone(kept), options).differences).toHaveLength(1);
  });

  // Each row is the card's own lines and its `overlay:`, then List's, Columns' and Grid's days
  // there. A view shows one day only where that is set for that view; the others show the card's.
  it.each<[string, Raw, Raw, Array<number | undefined>]>([
    ['a day opened large', { view: 'month' }, { view: 'grid', days_to_show: 1 }, [3, 3, 1]],
    ['14 days on the card', { days_to_show: 14 }, { view: 'grid', days_to_show: 1 }, [14, 14, 1]],
    ['no view named', {}, { days_to_show: 1 }, [3, 3, 1]],
    [
      'List with a week of its own there',
      {},
      { days_to_show: 1, list: { days_to_show: 7 } },
      [undefined, 3, 1],
    ],
    [
      'one day for Grid alone',
      {},
      { time_grid: { days_to_show: 1 } },
      [undefined, undefined, undefined],
    ],
    [
      'five days of Grid',
      {},
      { days_to_show: 1, time_grid: { days_to_show: 5 } },
      [3, 3, undefined],
    ],
    ['one day of List', { days_to_show: 5 }, { view: 'list', days_to_show: 1 }, [1, 5, 5]],
    ['one day of Columns', { days_to_show: 5 }, { view: 'column', days_to_show: 1 }, [5, 1, 5]],
    [
      'Month, which reads no count',
      { days_to_show: 5 },
      { view: 'month', days_to_show: 1 },
      [5, 5, 5],
    ],
    ['no single day', {}, { days_to_show: 4 }, [undefined, undefined, undefined]],
    ['no count at all', {}, { days_to_show: true }, [undefined, undefined, undefined]],
    [
      'a card of lists alone',
      { entities: [], todo_lists: ['todo.anna'], days_to_show: 14 },
      { days_to_show: 1 },
      [14, 14, 1],
    ],
    ['a count written as text', {}, { days_to_show: '1' }, [3, 3, 1]],
  ])('name the days of each layout full size, for %s', (_name, lines, overlay, days) => {
    const raw = { ...calendar, ...lines, overlay };
    const context = { raw, profiles: v7.migrate(raw).config, was: v7.read(raw), oracle: v7 };
    const expected = (['list', 'column', 'grid'] as const).map((layout) => {
      const was = context.was.full.options[layout].days_to_show;
      const point = {
        where: 'full',
        what: 'option',
        layout,
        option: 'days_to_show',
        was,
        now: was,
      };
      return CHANGED_DEFAULTS[35].expects(point, context);
    });
    expect(expected).toEqual(days);
  });
});
