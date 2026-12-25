/**
 * v8's reader against v7.3's frozen one (`scripts/v7-oracle/README.md`): every card in the corpus,
 * upgraded, opens in, offers, resolves and remembers what it did, but for the changes v8.0 makes on
 * purpose, by number. A fault planted in each step of the upgrade has to show.
 *
 * What the candidate answers is what the card draws: it runs `setConfig`'s steps, through the
 * card's own modules, over what `config/v8/runtime.ts` hands them.
 */
import { describe, expect, it } from 'vitest';

import * as v8 from './helpers/v8-candidate';
import type { Raw } from './helpers/v8-cards';
import type { Candidate, Card } from '../scripts/v7-oracle/comparison.mjs';
import { compare, report } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';

const CARDS = readCorpus() as Card[];
/** The docs' own cards at the frozen commit, and one in forty of the rest. */
const SOME = CARDS.filter(
  ({ from }, at) => from.some((each) => each.endsWith('.md@1192c1f0')) || at % 40 === 0,
);

/** The changes v8.0 makes on purpose that reach what this reads. */
const ALLOW = [2, 9, 10, 14, 35, 'E2', 'E4', 'S7'];

describe('every card draws what it drew', () => {
  const holds = (cards: Card[], memory: boolean) => {
    const result = compare(v8, cards, { allow: ALLOW, memory, strict: memory });
    expect(result.unanswered.filter((each) => memory || !each.includes('device'))).toEqual([]);
    expect(result.differences.length === 0 ? '' : report(result, cards)).toBe('');
    return result.compared;
  };

  // In two halves, so that neither comes near its limit on CI's slower runner.
  const halfOf = (cards: Card[], half: number) => cards.filter((_, at) => at % 2 === half - 1);

  it.each([1, 2])(
    'on the dashboard and full size, half %i of the corpus',
    (half) => {
      expect(holds(halfOf(CARDS, half), false)).toBeGreaterThan(2000);
    },
    120_000,
  );

  it.each([1, 2])(
    'whatever values it holds, wherever they stand, half %i',
    (half) => {
      const cards = halfOf(generatedCards({ every: 60 }) as Card[], half);
      expect(holds(cards, false)).toBeGreaterThan(1000);
    },
    120_000,
  );

  it('and every device remembers what it did', () => {
    holds(SOME, true);
  }, 120_000);
});

describe('a fault in a step shows', () => {
  const PROFILES = [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }];
  /** Cards that need every step, whatever the corpus holds. */
  const CASES: Card[] = (
    [
      { event_font_size: '15px', list: { event_gap: '9px' }, column: { day_header_gap: '3px' } },
      { view: 'column', toolbar: { show: true, view_switcher_layouts: ['column', 'grid'] } },
      { view: 'column', overlay: { view: 'list' } },
      { view: 'todos', toolbar: { show: true, view_switcher_layouts: ['month', 'list'] } },
      { todos: { view_in: 'full_size' }, toolbar: { show: true, overlay: true } },
      {
        month: { start: 'week', weeks: 2, narrow_card_height: '300px' },
        overlay: { view: 'month' },
      },
      { weather: { entity: 'weather.home' }, overlay: { weather: null } },
      { overlay: { view: 'grid', days_to_show: 1 } },
      { column: { event_gap: '1px' }, overlay: { event_background_opacity: 40 } },
      { list: { event_color: 'red' }, column: { event_color: 'red' }, overlay: { list: null } },
      { time_grid: { min_day_width: 200, hour_height: '60px' } },
    ] as Raw[]
  ).map((card, at) => ({ card: { profiles: PROFILES, ...card }, from: ['case ' + (at + 1)] }));

  const differs = (candidate: Candidate) =>
    compare(candidate, CASES, { allow: ALLOW, memory: false }).differences.length > 0;

  it('and none does without one', () => {
    expect(differs(v8)).toBe(false);
  });

  it('reads the changed defaults alike in whatever order they are named', () => {
    // A retired `overlay` on a day is spoken of twice: its line is dropped, then a day opens.
    const day_tap_action = { action: 'overlay' };
    const retired = [
      { card: { profiles: PROFILES, day_tap_action, overlay: { day_tap_action } }, from: ['one'] },
    ];
    for (const allow of [ALLOW, [...ALLOW].reverse()]) {
      expect(compare(v8, retired, { allow, memory: false }).differences).toEqual([]);
    }
  });

  /** The upgrade with something changed in what it returns. */
  const spoiled =
    (spoil: (config: Raw) => void): Candidate['migrate'] =>
    (raw) => {
      if (raw.config_version === 8) return v8.migrate(raw);
      const config = structuredClone(v8.migrate(raw)) as Raw;
      spoil(config);
      return config;
    };
  const drop = (block: Raw | undefined, key: string) => {
    if (block) delete block[key];
  };

  it.each<[string, (config: Raw) => void]>([
    ['a block that is not moved', (config) => drop(config.agenda, 'day_cards')],
    [
      'a mode’s own option that stays with the layout',
      ({ time_grid: grid }) => {
        if (!grid?.days) return;
        Object.assign(grid, grid.days);
        delete grid.days;
      },
    ],
    [
      'a default the card relied on, not written',
      ({ time_grid: grid }) => drop(grid, 'event_font_size'),
    ],
    [
      'the same in full size',
      ({ overlay }) => drop(overlay?.time_grid, 'event_background_opacity'),
    ],
    [
      'a value folded into Agenda that full size takes back',
      ({ overlay }) => drop(overlay?.agenda, 'list'),
    ],
    ['the start', (config) => drop(config, 'view')],
    ['the mode it opens in', ({ agenda }) => drop(agenda, 'mode')],
    [
      'the modes on offer',
      ({ agenda }) => {
        drop(agenda, 'mode');
        drop(agenda, 'modes');
      },
    ],
    ['the author’s order', ({ views }) => views?.sort()],
    ['To-dos’ place', (config) => drop(config, 'views')],
    ['the weeks', ({ month }) => drop(month, 'mode')],
    ['their count', ({ month }) => drop(month, 'weeks')],
    ['the narrow month’s height', ({ month }) => drop(month, 'day_list')],
    ['what full size opens in', ({ overlay }) => drop(overlay, 'view')],
    ['the modes full size offers', ({ overlay }) => drop(overlay?.agenda, 'modes')],
    ['the forecast', ({ agenda }) => drop(agenda?.list, 'weather')],
    ['full size’s forecast', ({ overlay }) => drop(overlay?.agenda?.list, 'weather')],
    ['full size’s one day', ({ overlay }) => drop(overlay?.time_grid, 'mode')],
    ['the days beside it', ({ overlay }) => drop(overlay, 'days_to_show')],
  ])('%s', (_name, spoil) => {
    expect(differs({ ...v8, migrate: spoiled(spoil) })).toBe(true);
  });

  it('or in how it is read: v7’s order, where a default beats the card', () => {
    // The upgrade is not to blame here: a v8 card with nothing but a line for the whole card.
    const read = v8.read({ config_version: 8, profiles: PROFILES, event_font_size: '15px' }, {});
    expect('card' in read && 'options' in read.card && read.card.options.grid.event_font_size).toBe(
      '15px',
    );
  });
});
