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
import { CHANGED_DEFAULTS } from '../scripts/v7-oracle/changed-defaults.mjs';
import type {
  Answer,
  Candidate,
  Card,
  ChoiceStorage,
  Raw,
  Surface,
} from '../scripts/v7-oracle/comparison.mjs';
import { compare, groups, report } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';

const root = resolve(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

/** The docs' own cards at the frozen commit, and one in fifty of the unit tests'. */
const CARDS: Card[] = (readCorpus() as Card[]).filter(
  ({ from }, at) => from.some((each) => each.endsWith('.md@1192c1f0')) || at % 50 === 0,
);

/** Fewer, for what is run once a planted fault. */
const FEW = CARDS.filter((_, at) => at % 4 === 0);

/**
 * A storage that takes all of a load's changes or none: the next reader keeps an old record it has
 * no room to move, which v7.3 loses.
 */
function allOrNothing<T>(storage: ChoiceStorage, load: (staged: ChoiceStorage) => T): T {
  const changes = new Map<string, string | null>();
  const result = load({
    getItem: (key) => (changes.has(key) ? changes.get(key)! : storage.getItem(key)),
    setItem: (key, text) => void changes.set(key, text),
    removeItem: (key) => void changes.set(key, null),
  });
  const before = [...changes.keys()].map((key) => [key, storage.getItem(key)] as const);
  const put = ([key, text]: readonly [string, string | null]) =>
    text === null ? storage.removeItem(key) : storage.setItem(key, text);
  try {
    [...changes].forEach(put);
  } catch {
    before.forEach(put);
  }
  return result;
}

/** v7.3 as a candidate of its own: the one reader that has no difference to explain. */
const ITSELF: Candidate = {
  migrate: (raw) => v7.migrate(raw).config,
  read: (config, at) => v7.read(config, at),
  remember: (raw, storage, at) => allOrNothing(storage, (staged) => v7.remember(raw, staged, at)),
  forget: (raw, storage, at) => v7.forget(raw, storage, at),
};

/** The candidate with one answer of a surface replaced. */
const answering = (
  where: 'card' | 'full',
  change: (surface: Surface) => Partial<Surface>,
): Candidate => ({
  ...ITSELF,
  read(config, at) {
    const answer: Answer = v7.read(config, at);
    const surface = answer[where];
    if ('newer' in surface) return answer;
    return { ...answer, [where]: { ...surface, ...change(surface) } };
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
  month: ({ month }) => ({ month: { ...month, weeks: (month.weeks ?? 6) - 1 } }),
  option: ({ options }) => ({
    options: { ...options, grid: { ...options.grid, hour_height: '1px' } },
  }),
  weather: ({ weather }) => ({
    weather: { ...weather, list: weather.list === 'none' ? { position: 'date' } : 'none' },
  }),
  card: ({ card }) => ({ card: { ...card, title: 'Another title' } }),
  toolbar: ({ toolbar }) => ({ toolbar: { ...toolbar, search: !toolbar.search } }),
  sources: ({ sources }) => ({ sources: { ...sources, entities: [] } }),
};

const causes = (result: ReturnType<typeof compare>) => groups(result).map(({ cause }) => cause);

describe('the frozen reader', () => {
  const fixture = read('tests/fixtures/v7-oracle/reader.mjs');
  const [, header, body] = /^(\/\*\*[\s\S]*?\*\/\n)([\s\S]*)$/.exec(fixture)!;
  const stated = (tag: string) => new RegExp(`@${tag} (\\S+)`).exec(header)![1];

  it('is what its generator wrote, for the entry beside the generator', () => {
    expect(stated('body')).toBe(digest(body));
    expect(stated('entry')).toBe(digest(read('scripts/v7-oracle/reader-entry.mjs')));
    expect(stated('commit')).toMatch(/^[0-9a-f]{40}$/);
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
    expect(card.month).toEqual({ start: 'week', weeks: 3 });
    expect([full.start, full.options.column.days_to_show]).toEqual(['column', 5]);
  });
});

describe('the comparison', () => {
  const control = compare(ITSELF, CARDS);

  it('finds nothing where v7.3 is compared with itself', () => {
    expect(control.compared).toBeGreaterThan(150);
    expect(report(control, CARDS)).toContain('No difference left unexplained.');
    expect(control.differences).toEqual([]);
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

  it.each([
    ['size', { size: 'nowhere' }],
    ['opens', { opensFullSize: 'never' }],
  ])('finds a wrong full-size %s', (what, change) => {
    const candidate = {
      ...ITSELF,
      read: (config: Raw) => ({ ...v7.read(config), ...change }) as Answer,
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
          entities: [{ entity: 'calendar.anna' }, { entity: 'calendar.ben' }],
          todo_lists: ['todo.anna'],
          toolbar: { show: true, legend: 'menu' },
        },
        from: ['a card of its own'],
      },
    ];
    const { remember } = ITSELF as Required<Candidate>;
    /** The storage with one of its writes gone wrong. */
    const through = (storage: ChoiceStorage, change: Partial<ChoiceStorage>): ChoiceStorage => ({
      getItem: (key) => storage.getItem(key),
      setItem: (key, text) => storage.setItem(key, text),
      removeItem: (key) => storage.removeItem(key),
      ...change,
    });

    it('finds nothing where v7.3 is compared with itself', () => {
      expect(compare(ITSELF, cards).differences).toEqual([]);
    });

    it.each<[string, Partial<Candidate>, string]>([
      [
        'forgets a layout',
        { remember: (...load) => ({ ...remember(...load), view: undefined }) },
        'a device that ran v7.3: the first load',
      ],
      [
        'never looks under the key of the card as written',
        { remember: (raw, storage, at) => remember(ITSELF.migrate(raw), storage, at) },
        'a device that has not loaded it since v7.1: the first load',
      ],
      [
        'takes a device that shows everything for one that chose nothing',
        {
          remember(...load) {
            const { hidden, ...memory } = remember(...load);
            return hidden?.length ? { ...memory, hidden } : memory;
          },
        },
        'a device that shows every calendar: the first load',
      ],
      [
        'drops Only where it stands alone',
        {
          remember(...load) {
            const { only, ...memory } = remember(...load);
            return Object.keys(memory).length > 0 ? { ...memory, only } : {};
          },
        },
        'a device with Only alone: the first load',
      ],
      [
        "gives every page this page's sidebar width",
        { remember: (raw, storage) => remember(raw, storage, { path: '/dashboard/home' }) },
        'a device that ran v7.3: the same card on another page',
      ],
      [
        'starts afresh with the save',
        { remember: (raw, ...at) => (raw.config_version === 7 ? {} : remember(raw, ...at)) },
        'a device that ran v7.3: after the save',
      ],
      [
        'moves choices for the preview',
        { remember: (raw, storage, { path }) => remember(raw, storage, { path }) },
        "a device that has not loaded it since v7.1: the editor's preview",
      ],
      [
        'loses a choice it has no room to move',
        { remember: (raw, storage, at) => v7.remember(raw, storage, at) },
        'a device that has not loaded it since v7.1: a full storage',
      ],
      [
        "clears another card's choices",
        {
          remember(raw, storage, at) {
            const memory = remember(raw, storage, at);
            if (!at.preview) storage.removeItem('calendar_card_pro_view_choice');
            return memory;
          },
        },
        "a device that ran v7.3: another card's choices",
      ],
      [
        'brings choices back after a Reset',
        { forget() {} },
        'a device that ran v7.3: after a Reset',
      ],
      [
        'reads nothing',
        {
          remember: (_raw, storage) =>
            remember({}, through(storage, { getItem: () => null }), { path: '' }),
        },
        'a device that ran v7.3: the first load',
      ],
    ])('finds a reader that %s', (_name, fault, cause) => {
      expect(causes(compare({ ...ITSELF, ...fault }, cards))).toContain(`device, ${cause}`);
    });
  });
});

describe('the changed defaults', () => {
  const alone = (card: Raw): Card[] => [{ card, from: ['a card of its own'] }];
  const calendar = { entities: ['calendar.anna'] };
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
  ])('name the days of each layout full size, for %s', (_name, lines, overlay, days) => {
    const raw = { ...calendar, ...lines, overlay };
    const context = { raw, profiles: v7.migrate(raw).config, was: v7.read(raw) };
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
