/**
 * `filter_match` decides how `blocklist` and `allowlist` match: anywhere, as whole words, or as
 * whole words at the start (backlog item 818).
 *
 * A word is letters, the marks on them and digits, in any script, so the boundaries are tested on
 * accented titles where `\b`, which knows only ASCII without the `u` flag, gets them wrong. Under
 * `TZ=UTC` and on one frozen day, since nothing here depends on the clock: the filter judges text.
 *
 * Anywhere is how the lists always matched and stays the default, built exactly as before, so a
 * card that sets nothing filters as it did.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { fetchEventData, groupEventsByDay } from '../src/utils/events';
import { filterMatchOf, wordPattern } from '../src/utils/word-match';

describe('wordPattern', () => {
  const matches = (pattern: string, match: Types.FilterMatch | undefined, text: string) =>
    wordPattern(pattern, match).test(text);

  it.each([
    ['T', 'T: Dentist', true],
    ['T', 'Lunch with T', true],
    ['T', 'Tennis', true],
    ['T', 'Art class', true],
  ])('anywhere: %s in “%s” is %s', (pattern, text, expected) => {
    expect(matches(pattern, undefined, text)).toBe(expected);
    expect(matches(pattern, 'anywhere', text)).toBe(expected);
  });

  it.each([
    ['T', 'T: Dentist', true],
    ['T', 'T Dentist', true],
    ['T', 'Lunch with T', true],
    ['T', 'Anna, T and Ben', true],
    ['T', '(T) Swim', true],
    ['T', 'Tennis', false],
    ['T', 'Art class', false],
    ['t', 'T: Dentist', true],
    ['2', 'Room 2', true],
    ['2', 'Room 20', false],
    ['Piano lesson', 'Ben: piano lesson', true],
    ['Piano lesson', 'Piano lessons', false],
  ])('whole words: %s in “%s” is %s', (pattern, text, expected) => {
    expect(matches(pattern, 'whole_words', text)).toBe(expected);
  });

  it.each([
    ['T', 'T: Dentist', true],
    ['T', '  T Dentist', true],
    ['T', 'T', true],
    ['T', 'Lunch with T', false],
    ['T', 'Tennis', false],
    ['Anna', 'Anna’s birthday', true],
    ['Anna', 'Annabel', false],
  ])('at the start: %s in “%s” is %s', (pattern, text, expected) => {
    expect(matches(pattern, 'start', text)).toBe(expected);
  });

  it.each([
    ['UB:', 'start', 'UB:Lunch', true],
    ['UB:', 'start', 'UB: Lunch', true],
    ['UB:', 'start', 'Call UB:Ben', false],
    ['UB:', 'whole_words', 'Call UB:Ben', true],
    ['UB:', 'whole_words', 'SUB:Lunch', false],
    ['#gym', 'whole_words', 'Ben#gym', true],
    ['#gym', 'whole_words', 'Ben#gymnastics', false],
    ['❤\uFE0F', 'start', '❤\uFE0FDate', true],
    ['\\[A\\]', 'whole_words', 'Swim[A]now', true],
    ['T\\.', 'start', 'T.Swim', true],
    ['T\\.', 'start', 'Tennis', false],
    ['(UB|T):', 'start', 'UB:Lunch', true],
    // Each alternative by its own edges: the code takes a letter after it, `T` does not.
    ['UB:|T', 'start', 'UB:Lunch', true],
    ['UB:|T', 'start', 'Tennis', false],
    ['[|:]|T', 'start', 'Tennis', false],
    // Only a literal character opens a side: a group, a quantifier or a `|` in one does not.
    ['(UB:|T)', 'start', 'UB:Lunch', false],
    ['UB:?', 'start', 'UBahn', false],
    ['#?gym', 'whole_words', 'Bengym', false],
    ['Anna|', 'start', 'Lunch with Ben', false],
    // Neighbors share a boundary only where they need the same one.
    ['Anna|#gym|Ben', 'whole_words', 'Swim#gym', true],
    ['Anna|#gym|Ben', 'whole_words', 'Lunch with Ben', true],
    ['Anna|#gym|Ben', 'whole_words', 'Reuben', false],
    ['Anna|#gym|Ben', 'whole_words', 'Annabel', false],
  ] as const)('a code ending in punctuation: %s, %s in “%s” is %s', (pattern, mode, text, is) => {
    expect(matches(pattern, mode, text)).toBe(is);
  });

  it('leaves a list whole where every alternative needs both boundaries', () => {
    // Rebuilt per alternative, a long list is many times slower on text it does not match.
    for (const mode of ['whole_words', 'start']) {
      expect(wordPattern('Anna|Ben|(T|A)', mode).source).toContain('(?:Anna|Ben|(T|A))');
    }
  });

  it('keeps the numbers of capturing groups across alternatives', () => {
    expect(matches('(U)B:|(T)\\2:', 'start', 'TT:Lunch')).toBe(true);
  });

  it('treats letters with accents as letters, in either Unicode form', () => {
    // `\b` without `u` sees é as a boundary: `Caf\b` matches inside “Café”.
    expect(/Caf\b/i.test('Café')).toBe(true);
    expect(matches('Caf', 'whole_words', 'Café')).toBe(false);
    expect(matches('Café', 'whole_words', 'Café with Anna')).toBe(true);
    expect(matches('Café', 'whole_words', 'Cafés in town')).toBe(false);
    // The decomposed form: e followed by a combining acute accent is still one letter.
    expect(matches('Cafe', 'whole_words', 'Cafe\u0301 with Anna')).toBe(false);
    expect(matches('Ärzte', 'whole_words', 'Termin: Ärzte am Markt')).toBe(true);
    expect(matches('ärzte', 'start', 'Ärzte am Markt')).toBe(true);
    expect(matches('Ärzte', 'start', 'Ärztehaus')).toBe(false);
    expect(matches('rzte', 'whole_words', 'Ärzte')).toBe(false);
    expect(matches('Ä', 'start', 'Ä: Ärztin')).toBe(true);
  });

  it('ends a word at an emoji’s variation selector, a mark that belongs to no word', () => {
    // U+FE0F asks for the emoji form; `\p{M}` counts it as a mark like an accent.
    expect(matches('Flight', 'whole_words', '✈\uFE0FFlight to Rome')).toBe(true);
    expect(matches('Flight', 'whole_words', '✈Flight to Rome')).toBe(true);
    expect(matches('Training', 'whole_words', '⚽\uFE0FTraining')).toBe(true);
    expect(matches('❤', 'whole_words', '❤\uFE0F Date')).toBe(true);
    expect(matches('❤', 'start', '❤\uFE0F Date')).toBe(true);
    // The supplementary selectors, U+E0100 to U+E01EF, end a word the same way.
    expect(matches('Anna', 'start', 'Anna\u{E0100} Swim')).toBe(true);
    // An accent still belongs to its word.
    expect(matches('Cafe', 'whole_words', 'Cafe\u0301')).toBe(false);
  });

  it('keeps an expression whole, so every alternative takes the boundaries', () => {
    // Ungrouped, the first alternative would carry the leading boundary and the last the
    // trailing one, and “Ten” would match through `^T`.
    expect(matches('T|A', 'whole_words', 'Ten pins')).toBe(false);
    expect(matches('T|A', 'whole_words', 'A: Swim')).toBe(true);
    expect(matches('T|A', 'start', 'Ten pins')).toBe(false);
    expect(matches('T|A', 'start', 'T Dentist')).toBe(true);
  });

  it('builds anywhere exactly as before, and the other modes with `u` and no lookbehind', () => {
    expect(wordPattern('A\\-B', undefined)).toEqual(/A\-B/i);
    expect(wordPattern('A\\-B', 'anywhere').flags).toBe('i');
    expect(wordPattern('T', 'whole_words').flags).toBe('iu');
    expect(wordPattern('T', 'start').flags).toBe('iu');
    // Safari before 16.4 cannot parse a lookbehind.
    expect(wordPattern('T', 'whole_words').source).not.toMatch(/\(\?<[=!]/);
    expect(wordPattern('T', 'start').source).not.toMatch(/\(\?<[=!]/);
    // An escape `u` refuses is a pattern the card cannot read in those modes.
    expect(() => wordPattern('A\\-B', 'whole_words')).toThrow(SyntaxError);
  });

  it('reads anything but the two named modes as anywhere', () => {
    expect(filterMatchOf(undefined)).toBe('anywhere');
    expect(filterMatchOf('whole_words')).toBe('whole_words');
    expect(filterMatchOf('start')).toBe('start');
    expect(filterMatchOf('words')).toBe('anywhere');
    expect(filterMatchOf(true)).toBe('anywhere');
  });
});

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
}

/**
 * A timed event later on the frozen day.
 *
 * @param summary - Event title
 * @param hour - Start hour
 * @param location - Its location, where a case reads it
 * @returns One event as Home Assistant returns it
 */
function event(summary: string, hour: number, location?: string) {
  return {
    summary,
    start: { dateTime: `2026-06-17T${hour}:00:00Z` },
    end: { dateTime: `2026-06-17T${hour}:30:00Z` },
    ...(location ? { location } : {}),
  };
}

const EVENTS = [
  event('T: Dentist', 11, 'Café Anna'),
  event('Tennis with Ben', 12, 'Cafés'),
  event('Lunch with T', 13),
  event('Ärzte am Markt', 14),
  event('Café Anna', 15),
];

function hassReturning(events: unknown[]): Types.Hass {
  return {
    states: {},
    callService: () => {},
    locale: { language: 'en' },
    callApi: async (_method: string, path: string) => (path.startsWith('calendars/') ? events : []),
  } as unknown as Types.Hass;
}

let instance = 0;

/**
 * Titles the card would draw, through `fetchEventData` and `groupEventsByDay`.
 *
 * @param entities - The card's calendars
 * @param events - What the calendar returns
 * @returns Each drawn event's title
 */
async function shown(entities: Types.EntityConfig[], events = EVENTS): Promise<string[]> {
  const config = buildConfig({ entities }) as Types.Config;
  const result = await fetchEventData(hassReturning(events), config, `filter-match-${instance++}`);
  return groupEventsByDay(result.events, config, false, 'en')
    .flatMap((day) => day.events)
    .filter((each) => !each._isEmptyDay)
    .map((each) => each.summary ?? '');
}

describe('filter_match on the card', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const work = 'calendar.work';

  it('keeps, for one letter, every title with a t anywhere, and only the words otherwise', async () => {
    expect(await shown([{ entity: work, allowlist: 'T' }])).toEqual([
      'T: Dentist',
      'Tennis with Ben',
      'Lunch with T',
      'Ärzte am Markt',
    ]);
    expect(await shown([{ entity: work, allowlist: 'T', filter_match: 'whole_words' }])).toEqual([
      'T: Dentist',
      'Lunch with T',
    ]);
    expect(await shown([{ entity: work, allowlist: 'T', filter_match: 'start' }])).toEqual([
      'T: Dentist',
    ]);
  });

  it('hides by the same rule', async () => {
    expect(await shown([{ entity: work, blocklist: 'T', filter_match: 'start' }])).toEqual([
      'Tennis with Ben',
      'Lunch with T',
      'Ärzte am Markt',
      'Café Anna',
    ]);
    expect(
      await shown([{ entity: work, blocklist: 'ärzte', filter_match: 'whole_words' }]),
    ).toEqual(['T: Dentist', 'Tennis with Ben', 'Lunch with T', 'Café Anna']);
  });

  it('matches in the field Match Against names', async () => {
    expect(
      await shown([
        { entity: work, allowlist: 'Café', filter_field: 'location', filter_match: 'whole_words' },
      ]),
    ).toEqual(['T: Dentist']);
  });

  it('finds a code that ends in punctuation, with or without a space after it', async () => {
    const events = [
      event('UB: Lunch', 11),
      event('UB:Dentist', 12),
      event('Call UB:Ben', 13),
      event('T Swim', 14),
      event('Tennis', 15),
    ];
    expect(
      await shown([{ entity: work, allowlist: 'UB:|T', filter_match: 'start' }], events),
    ).toEqual(['UB: Lunch', 'UB:Dentist', 'T Swim']);
    expect(
      await shown([{ entity: work, blocklist: 'UB:|T', filter_match: 'whole_words' }], events),
    ).toEqual(['Tennis']);
  });

  it('splits a calendar into two entries that keep every event once', async () => {
    const split = await shown([
      { entity: work, allowlist: 'T', filter_match: 'whole_words', label: 'T' },
      { entity: work, blocklist: 'T', filter_match: 'whole_words' },
    ]);
    expect([...split].sort()).toEqual(EVENTS.map((each) => each.summary).sort());
  });

  it('leaves a list it cannot read in that mode unapplied, as for any unreadable pattern', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      await shown([{ entity: work, allowlist: 'A\\-B', filter_match: 'whole_words' }]),
    ).toHaveLength(EVENTS.length);
    warn.mockRestore();
  });
});
