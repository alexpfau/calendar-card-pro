/**
 * Recognizing an edited card by what vanished from a dashboard and what appeared on it.
 *
 * The situations one by one are in `card-memory.test.ts`, where a person's choices show whether a
 * card was recognized. Here is what they rest on, and how often it goes wrong over dashboards
 * nobody chose: cards alike in every way people make them alike, edited at random.
 */

import { describe, expect, it } from 'vitest';

import { type KnownCard, hashText, outlineOf, pairCards } from '../src/utils/card-pairing';
import { hashString } from '../src/utils/helpers';
import { configFingerprint } from '../src/utils/view-choice';

type Config = Record<string, unknown>;

const known = (config: Config): KnownCard => ({
  key: configFingerprint(config),
  outline: outlineOf(config),
});
const pair = (before: Config[], now: Config[]) => {
  const pairs = pairCards(before.map(known), now.map(known));
  const place = (key: string | undefined) => before.findIndex((c) => configFingerprint(c) === key);
  return now.map((config) => place(pairs.get(configFingerprint(config))));
};
const NONE = -1;

describe('the outline of a configuration', () => {
  it('says the same whatever the order of keys', () => {
    const lines = (config: Config) => outlineOf(config).lines.match(/.{6}/g)!.sort();
    expect(lines({ view: 'month', title: 'Home' })).toEqual(
      lines({ title: 'Home', view: 'month' }),
    );
  });

  it('changes by one line for one edit deep inside a block', () => {
    const before = outlineOf({ month: { weather: { position: 'event' }, rows: 2 }, view: 'month' });
    const after = outlineOf({ month: { weather: { position: 'date' }, rows: 2 }, view: 'month' });
    const own = new Set(before.lines.match(/.{6}/g));
    expect(after.lines.match(/.{6}/g)!.filter((line) => !own.has(line))).toHaveLength(1);
  });

  it('changes by an entry’s own lines where one is put in front of a list', () => {
    const [anna, ben] = ['anna', 'ben'].map((n) => ({ entity: `calendar.${n}`, color: n }));
    const own = outlineOf({ entities: [anna] }).lines;
    expect(outlineOf({ entities: [ben, anna] }).lines.endsWith(own)).toBe(true);
  });

  it('takes no title or other text for a calendar', () => {
    const { sources } = outlineOf({ title: 'calendar.anna', year: { sources: ['calendar.ben'] } });
    expect(sources).toBe('');
  });

  it('tells apart what the short hash of the caches does not', () => {
    const names = ['calendar.an', 'calendar.c0'];
    expect(new Set(names.map(hashString)).size).toBe(1);
    expect(new Set(names.map(hashText)).size).toBe(2);
    expect(new Set(names.map((n) => outlineOf({ entities: [n] }).sources)).size).toBe(2);
  });

  it('gives none of 200,000 names the same hash', () => {
    const hashes = new Set<string>();
    for (let i = 0; i < 200_000; i++) hashes.add(hashText(`calendar.${i.toString(36)}`));
    expect(hashes.size).toBe(200_000);
  });

  it('names each calendar and list once, wherever it stands', () => {
    const { sources } = outlineOf({
      profiles: [{ calendars: ['calendar.anna'], todo_lists: [{ entity: 'todo.anna' }] }],
      todo_lists: ['todo.anna'],
    });
    expect(sources).toHaveLength(2 * 6);
  });

  it('counts a list written as its id alone, as one in a list of its own', () => {
    const profile = (todo_lists: unknown) => ({ profiles: [{ id: 'anna', todo_lists }] });
    expect(outlineOf(profile('todo.anna'))).toEqual(outlineOf(profile(['todo.anna'])));
  });
});

describe('pairing', () => {
  const anna = {
    entities: ['calendar.anna'],
    view: 'agenda',
    title: 'Anna',
    days_to_show: 5,
    height: '300px',
    show_location: false,
  };
  const ben = { ...anna, entities: ['calendar.ben'], title: 'Ben' };
  const titled = (config: Config, title: string) => ({ ...config, title });

  it('knows nothing of a card with other calendars', () => {
    expect(pair([anna], [ben])).toEqual([NONE]);
  });

  it('takes half of the calendars of the card that has fewer, and no less', () => {
    const holding = (...names: string[]) => ({
      ...anna,
      entities: names.map((n) => `calendar.${n}`),
    });
    expect(pair([anna], [holding('anna', 'a', 'b')])).toEqual([0]);
    expect(pair([holding('anna', 'a', 'b')], [holding('anna', 'x')])).toEqual([0]);
    expect(pair([holding('anna', 'a', 'b')], [holding('anna', 'x', 'y')])).toEqual([NONE]);
  });

  it('takes half of the lines of the card that has fewer, and no less', () => {
    const lines = (n: number) =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, i]));
    const few = { entities: ['calendar.anna'], ...lines(5) };
    expect(pair([few], [{ entities: ['calendar.anna'], k0: 0, k1: 1, a: 1, b: 2, c: 3 }])).toEqual([
      0,
    ]);
    expect(pair([few], [{ entities: ['calendar.anna'], k0: 0, a: 1, b: 2, c: 3, d: 4 }])).toEqual([
      NONE,
    ]);
  });

  it('pairs no two cards for having no calendar at all', () => {
    expect(pair([{ title: 'a', view: 'month' }], [{ title: 'b', view: 'month' }])).toEqual([NONE]);
  });

  it('leaves a card that is still there out of it', () => {
    expect(pair([anna], [anna, titled(anna, 'Copy')])).toEqual([NONE, NONE]);
  });

  it('leaves a card out of it that the device knew before', () => {
    const before = [anna].map(known);
    const now = [titled(anna, 'Known')].map(known);
    expect(pairCards(before, now, (key) => key === now[0].key).size).toBe(0);
    expect(pairCards(before, now).size).toBe(1);
  });

  it('counts a card that stood there twice as often as it is gone', () => {
    expect(pair([anna, anna], [titled(anna, 'z'), anna])).toEqual([0, NONE]);
    expect(pair([anna, anna], [titled(anna, 'y'), titled(anna, 'z')])).toEqual([0, 0]);
    // One is gone, and either of two could be it.
    const two = [titled(anna, 'y'), titled(anna, 'z')];
    expect(pair([anna, anna], [...two, anna])).toEqual([NONE, NONE, NONE]);
    const three = ['x', 'y', 'z'].map((title) => titled(anna, title));
    expect(pair([anna, anna], three)).toEqual([NONE, NONE, NONE]);
  });

  it('gives one vanished card to the one clearly nearest, and in doubt to none', () => {
    const far = { ...anna, title: 'Far', view: 'month', days_to_show: 3 };
    expect(pair([anna], [far, titled(anna, 'Near')])).toEqual([NONE, 0]);
    expect(pair([anna], [titled(anna, 'One'), titled(anna, 'Two')])).toEqual([NONE, NONE]);
  });

  it('gives a card the clearly nearest past, and in doubt none', () => {
    const other = { ...anna, title: 'Other', view: 'month', days_to_show: 3 };
    expect(pair([anna, other], [titled(anna, 'x')])).toEqual([0]);
    expect(pair([titled(anna, 'One'), titled(anna, 'Two')], [titled(anna, 'x')])).toEqual([NONE]);
  });

  it('does not take the place alone for a sign', () => {
    const [work, home] = [titled(anna, 'Work'), titled(anna, 'Home')];
    const stayed = [titled(work, 'Work 2'), titled(home, 'Home 2')];
    expect(pair([work, home], stayed)).toEqual([NONE, NONE]);
    expect(pair([work, home], [...stayed].reverse())).toEqual([NONE, NONE]);
  });

  it('asks for less where the place agrees and no card came or went', () => {
    const work = titled(anna, 'Work');
    const home = { ...titled(anna, 'Home'), days_to_show: 9 };
    const now = [titled(work, 'x'), titled(home, 'y')];
    expect(pair([work, home], now)).toEqual([0, 1]);
    expect(pair([work, home], [...now].reverse())).toEqual([NONE, NONE]);
    const added = [titled(ben, 'New'), ...now];
    expect(pair([work, home], added)).toEqual([NONE, NONE, NONE]);
    expect(pair([work, home], [...now, titled(ben, 'New')])).toEqual([NONE, NONE, NONE]);
  });
});

describe('over random dashboards', () => {
  // A generator of its own, so that a run says the same on every machine.
  let state = 20261224;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(from: ReadonlyArray<T>): T => from[Math.floor(random() * from.length)];
  const color = () => `#${Math.floor(random() * 0xffffff).toString(16)}`;

  const CALENDARS = ['anna', 'ben', 'leo', 'family', 'work', 'trash'].map((n) => `calendar.${n}`);
  const OPTIONS: Record<string, unknown[]> = {
    title: ['Home', 'Week', 'Kitchen', 'Hall'],
    view: ['agenda', 'time_grid', 'month', 'year'],
    days_to_show: [3, 5, 7, 14],
    show_location: [true, false],
    show_past_events: [true, false],
    start_date: ['today', 'start_of_week'],
    card_height: ['300px', '500px'],
    show_week_numbers: ['iso', 'simple'],
    split_multiday_events: [true, false],
    filter_duplicates: [true, false],
    title_font_size: ['20px', '24px'],
    tap_action: [{ action: 'expand' }, { action: 'overlay' }],
    toolbar: [{ show: true }, { show: true, legend: 'chips' }, { show: true, add_event: true }],
    month: [{ min_rows: 2 }, { min_rows: 2, weather: { position: 'event' } }],
  };
  type Entity = { entity: string; accent_color?: string };
  const make = (calendars: string[]): Config => ({
    type: 'custom:x',
    entities: calendars.map((entity) => ({ entity, accent_color: color() })),
    ...Object.fromEntries(
      Object.entries(OPTIONS)
        .filter(() => random() < 0.4)
        .map(([key, values]) => [key, pick(values)]),
    ),
  });
  const edit = (config: Config): Config => {
    const next = structuredClone(config);
    const entities = next.entities as Entity[];
    const what = random();
    if (what < 0.18) pick(entities).accent_color = color();
    else if (what < 0.24) entities.push({ entity: pick(CALENDARS) });
    else if (what < 0.3 && entities.length > 1) entities.pop();
    else {
      const key = pick(Object.keys(OPTIONS));
      if (key in next && random() < 0.3) delete next[key];
      else next[key] = pick(OPTIONS[key]);
    }
    return next;
  };
  const times = (count: number, config: Config) => {
    let next = config;
    for (let i = 0; i < count; i++) next = edit(next);
    return next;
  };

  const DASHBOARDS: Record<string, (count: number) => Config[]> = {
    'cards of different people': (count) =>
      Array.from({ length: count }, (_, i) => make([CALENDARS[i], 'calendar.family'])),
    'cards with the same calendars': (count) =>
      Array.from({ length: count }, () => make(CALENDARS.slice(0, 4))),
    'a card and its copies, two settings apart': (count) => {
      const first = make(CALENDARS.slice(0, 4));
      return Array.from({ length: count }, (_, i) => (i ? times(2, first) : first));
    },
  };

  type Change = (before: Config[]) => Array<[now: Config, was: number]>;
  const each =
    (edits: number): Change =>
    (before) =>
      before.map((config, i) => [times(edits, config), i]);
  const first =
    (edits: number): Change =>
    (before) =>
      before.map((config, i) => [i ? config : times(edits, config), i]);
  const reversed =
    (change: Change): Change =>
    (before) =>
      change(before).reverse();

  /** The share of edited cards that got their own past, and that of another card, in percent. */
  const measure = (kind: string, change: Change) => {
    let cards = 0;
    let own = 0;
    let anothers = 0;
    for (let run = 0; run < 400; run++) {
      const before = DASHBOARDS[kind](2 + Math.floor(random() * 3));
      const now = change(before);
      const edited = now.filter(([config]) => !before.includes(config));
      const all = [...before, ...edited.map(([config]) => config)];
      // A card edited into what another one was is that one as far as anyone can tell.
      if (new Set(all.map(configFingerprint)).size < all.length) continue;
      const found = pair(
        before,
        now.map(([config]) => config),
      );
      now.forEach(([config, was], i) => {
        if (before.includes(config)) return;
        cards++;
        if (found[i] === was) own++;
        else if (found[i] !== NONE) anothers++;
      });
    }
    expect(cards).toBeGreaterThan(250);
    return { own: (own / cards) * 100, anothers: (anothers / cards) * 100 };
  };
  const [PEOPLE, SAME, COPIES] = Object.keys(DASHBOARDS);

  it.each(Object.keys(DASHBOARDS))('finds one edited card among %s', (kind) => {
    expect(measure(kind, first(1))).toEqual({ own: 100, anothers: 0 });
    const { own, anothers } = measure(kind, first(5));
    expect(anothers).toBe(0);
    expect(own).toBeGreaterThanOrEqual(99);
  });

  it.each([PEOPLE, SAME])('finds them all, edited at once, reordered or not: %s', (kind) => {
    for (const change of [each(5), reversed(each(5))]) {
      const { own, anothers } = measure(kind, change);
      expect(anothers).toBe(0);
      expect(own).toBeGreaterThanOrEqual(99);
    }
  });

  it('forgets rather than guesses where near copies are all edited at once', () => {
    for (const [change, least] of [
      [each(1), 60],
      [each(5), 25],
      [each(15), 0],
      [reversed(each(5)), 0],
    ] as const) {
      const { own, anothers } = measure(COPIES, change);
      expect(anothers).toBeLessThan(1);
      expect(own).toBeGreaterThanOrEqual(least);
    }
  });

  it('gives no card another’s past where all were given a new title and changed places', () => {
    const retitled: Change = (before) =>
      before.map((config, i) => [{ ...config, title: `New ${i}` }, i]);
    for (const kind of [PEOPLE, SAME, COPIES]) {
      expect(measure(kind, reversed(retitled)).anothers).toBe(0);
    }
  });
});
