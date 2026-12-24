/**
 * Recognizing an edited card by what vanished from a dashboard and what appeared on it.
 *
 * The situations one by one are in `card-memory.test.ts`, where a person's choices show whether a
 * card was recognized. Here is what they rest on, and how often it goes wrong over dashboards
 * nobody chose: cards alike in every way people make them alike, edited at random.
 */

import { describe, expect, it } from 'vitest';

import { type KnownCard, outlineOf, pairCards } from '../src/utils/card-pairing';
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
    const lines = (config: Config) => outlineOf(config).lines.match(/.{4}/g)!.sort();
    expect(lines({ view: 'month', title: 'Home' })).toEqual(
      lines({ title: 'Home', view: 'month' }),
    );
  });

  it('changes by one line for one edit deep inside a block', () => {
    const before = outlineOf({ month: { weather: { position: 'event' }, rows: 2 }, view: 'month' });
    const after = outlineOf({ month: { weather: { position: 'date' }, rows: 2 }, view: 'month' });
    const own = new Set(before.lines.match(/.{4}/g));
    expect(after.lines.match(/.{4}/g)!.filter((line) => !own.has(line))).toHaveLength(1);
  });

  it('changes by an entry’s own lines where one is put in front of a list', () => {
    const [anna, ben] = ['anna', 'ben'].map((n) => ({ entity: `calendar.${n}`, color: n }));
    const own = outlineOf({ entities: [anna] }).lines;
    expect(outlineOf({ entities: [ben, anna] }).lines.endsWith(own)).toBe(true);
  });

  it('names each calendar and list once, wherever it stands', () => {
    const { sources } = outlineOf({
      profiles: [{ calendars: ['calendar.anna'], todo_lists: [{ entity: 'todo.anna' }] }],
      year: { sources: ['calendar.anna'] },
      title: 'calendar.anna and more',
    });
    expect(sources).toHaveLength(2 * 4);
  });
});

describe('pairing', () => {
  const anna = { entities: ['calendar.anna'], view: 'agenda', title: 'Anna' };
  const ben = { entities: ['calendar.ben'], view: 'agenda', title: 'Ben' };

  it('knows nothing of a card with other calendars', () => {
    expect(pair([anna], [ben])).toEqual([NONE]);
  });

  it('takes half of the calendars of the card that has fewer, and no less', () => {
    const three = { ...anna, entities: ['calendar.anna', 'calendar.a', 'calendar.b'] };
    expect(pair([anna], [three])).toEqual([0]);
    expect(pair([three], [{ ...anna, entities: ['calendar.anna', 'calendar.x'] }])).toEqual([0]);
    expect(
      pair([three], [{ ...anna, entities: ['calendar.anna', 'calendar.x', 'calendar.y'] }]),
    ).toEqual([NONE]);
  });

  it('pairs no two cards for having no calendar at all', () => {
    expect(pair([{ title: 'a', view: 'month' }], [{ title: 'b', view: 'month' }])).toEqual([NONE]);
  });

  it('leaves a card that is still there out of it', () => {
    expect(pair([anna], [anna, { ...anna, title: 'Copy' }])).toEqual([NONE, NONE]);
  });

  it('counts a card that stood there twice as often as it is gone', () => {
    expect(pair([anna, anna], [{ ...anna, title: 'z' }, anna])).toEqual([0, NONE]);
    expect(
      pair(
        [anna, anna],
        [
          { ...anna, title: 'y' },
          { ...anna, title: 'z' },
        ],
      ),
    ).toEqual([0, 0]);
  });

  it('gives one vanished card to one card only, the most like it', () => {
    const near = { ...anna, title: 'Anna 2' };
    const far = { ...anna, title: 'Far', view: 'month', height: '300px', days_to_show: 3 };
    expect(pair([anna], [far, near])).toEqual([NONE, 0]);
  });

  it('decides between cards nearly alike by their place', () => {
    const twin = { ...anna, days_to_show: 5 };
    const edit = (config: Config) => ({ ...config, title: 'New', days_to_show: 9 });
    expect(
      pair(
        [anna, twin],
        [
          { ...edit(anna), a: 1 },
          { ...edit(twin), b: 1 },
        ],
      ),
    ).toEqual([0, 1]);
    expect(
      pair(
        [twin, anna],
        [
          { ...edit(twin), a: 1 },
          { ...edit(anna), b: 1 },
        ],
      ),
    ).toEqual([0, 1]);
  });

  it('lets being alike win over the place, for cards that changed places and were edited', () => {
    const month = { ...anna, title: 'Month', view: 'month', height: '300px', show_time: false };
    const agenda = { ...anna, days_to_show: 5, show_location: false };
    const now = [
      { ...month, color: 'red' },
      { ...agenda, color: 'red' },
    ];
    expect(pair([agenda, month], now)).toEqual([1, 0]);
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

  /** The share of edited cards that got their own past, and that of another card, in percent. */
  const measure = (kind: string, edits: number, all: boolean) => {
    let cards = 0;
    let own = 0;
    let anothers = 0;
    for (let run = 0; run < 400; run++) {
      const before = DASHBOARDS[kind](2 + Math.floor(random() * 3));
      const now = before.map((config, i) => (all || i === 0 ? times(edits, config) : config));
      const distinct = new Set([...before, ...now].map(configFingerprint));
      // A card edited into what another one was is that one as far as anyone can tell.
      if (distinct.size < before.length + (all ? now.length : 1)) continue;
      pair(before, now).forEach((from, i) => {
        if (!all && i > 0) return;
        cards++;
        if (from === i) own++;
        else if (from !== NONE) anothers++;
      });
    }
    return { cards, own: (own / cards) * 100, anothers: (anothers / cards) * 100 };
  };

  it.each(Object.keys(DASHBOARDS))('finds one edited card among %s', (kind) => {
    for (const edits of [1, 5]) {
      const { cards, own, anothers } = measure(kind, edits, false);
      expect(cards).toBeGreaterThan(250);
      expect(anothers).toBe(0);
      expect(own).toBeGreaterThanOrEqual(edits === 1 ? 100 : 99);
    }
  });

  it.each(Object.keys(DASHBOARDS))('finds them all edited at once: %s', (kind) => {
    const { cards, own } = measure(kind, 5, true);
    expect(cards).toBeGreaterThan(800);
    expect(own).toBeGreaterThanOrEqual(98);
  });

  it('still finds most of them after fifteen edits each', () => {
    const [people, same, copies] = Object.keys(DASHBOARDS).map((kind) => measure(kind, 15, true));
    expect(people.own).toBeGreaterThanOrEqual(83);
    expect(same.own).toBeGreaterThanOrEqual(98);
    expect(copies.own).toBeGreaterThanOrEqual(94);
  });
});
