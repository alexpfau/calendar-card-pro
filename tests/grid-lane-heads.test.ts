/**
 * Grid's lane headers (`lane_headers`, backlog item 773): each lane's avatar or label and its name
 * under every date, whose events then leave out what the header shows, and on one day alone what a
 * screen reader hears of a lane that holds nothing. On the mounted card, since which lanes are drawn and whether
 * their calendars answered is the card's to say.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayEvents, cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import * as GridDraft from '../src/interaction/grid-draft';
import { findDayHit } from '../src/rendering/activation';
import { ringedMoreColumn } from '../src/rendering/grid';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

beforeEach(startDays);
afterEach(stopDays);

/** March 16, today, and March 17. */
const EVENTS: DayEvents = [
  [16, 10, 11, 'Swimming'],
  [17, 14, 15, 'Dentist'],
];

/** Anna's calendar and Ben's, which hold the same events; `free` leaves Ben's out. */
const lanes = (over: Record<string, unknown> = {}, free = false) => ({
  view: 'grid',
  lanes: true,
  days_to_show: 2,
  entities: [
    { entity: 'calendar.anna', name: 'Anna', label: 'A!' },
    { entity: 'calendar.ben', name: 'Ben', label: 'B!', ...(free && { allowlist: 'nothing' }) },
  ],
  ...over,
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

/** Each date's lanes: their names, and what is read out after them. */
const heads = (card: Card) =>
  [...card.root.querySelectorAll('.grid-lane-heads')].map((day) =>
    [...day.querySelectorAll('.lane-header')].map((head) =>
      ['.lane-label', '.lane-name', '.label-name']
        .map((part) => head.querySelector(part)?.textContent?.trim())
        .filter(Boolean)
        .join(' '),
    ),
  );

/** What a block draws, for the eye and for a screen reader. */
const blocks = (card: Card) =>
  [...card.root.querySelectorAll('.grid-event')].map((block) => ({
    seen: block.querySelector('.grid-event-disclosure .summary')!.textContent!.trim(),
    heard: block.querySelector('.grid-event-accessible')!.getAttribute('aria-label')!,
  }));

describe('the names of Grid’s lanes', () => {
  it('stand under every date, and their events leave out what they show', async () => {
    const card = await cardWithDays(lanes(), 900, EVENTS);
    expect(heads(card)).toEqual([
      ['A! Anna', 'B! Ben'],
      ['A! Anna', 'B! Ben'],
    ]);
    const [first] = blocks(card);
    expect(first.seen).toBe('Swimming');
    // Heard, the event still says whose it is: no header is read with it.
    expect(first.heard).toContain('Anna');
  });

  it('are left off by `lane_headers: never`, and each event says whose it is again', async () => {
    const card = await cardWithDays(lanes({ time_grid: { lane_headers: 'never' } }), 900, EVENTS);
    expect(heads(card)).toEqual([]);
    expect(card.root.querySelector('.grid-day-named')).toBeNull();
    expect(blocks(card)[0].seen).toMatch(/^A!\s*Swimming$/);
  });

  it('are not drawn where Grid draws no lanes', async () => {
    const card = await cardWithDays(lanes({ lanes: false }), 900, EVENTS);
    expect(card.root.querySelector('.grid-day-named')).toBeNull();
  });

  it('open their day as its date does', async () => {
    const card = await cardWithDays(lanes({ day_tap_action: { action: 'open-day' } }), 900, EVENTS);
    const second = card.root.querySelectorAll<HTMLElement>('.grid-lane-heads')[1];
    await card.clickOn(second.querySelector<HTMLElement>('.lane-name')!);
    expect(card.element._day.dayIsOpen).toBe(true);
    expect(card.root.querySelectorAll('.grid-lane-heads')).toHaveLength(1);
  });
});

describe('beside the names', () => {
  it('focus comes back to the date, whose button it is', async () => {
    const card = await cardWithDays(lanes({ day_tap_action: { action: 'open-day' } }), 900, EVENTS);
    const date = card.date(17);
    date.focus();
    const from = card.focused();
    await card.key('Enter');
    expect(card.element._day.dayIsOpen).toBe(true);
    await card.key('Escape');
    expect(card.focused()).toBe(from);
    await card.key('Enter');
    expect(card.element._day.dayIsOpen).toBe(true);
  });

  it('events say whose they are while the names scroll out of view', async () => {
    const card = await cardWithDays(lanes({ days_to_show: 1 }), 900, EVENTS);
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    const lay = async (visible: number, head: number) => {
      Object.defineProperty(area, 'clientHeight', { configurable: true, value: visible });
      Object.defineProperty(area, 'scrollHeight', { configurable: true, value: 600 });
      for (const row of ['.grid-head', '.grid-allday-row']) {
        vi.spyOn(card.root.querySelector(row)!, 'getBoundingClientRect').mockReturnValue({
          height: head,
        } as DOMRect);
      }
      card.resized(card.root.querySelector('.grid-head')!);
      await card.settle();
    };
    const drawn = vi.spyOn(card.element, 'render');
    await lay(227, 201);
    expect(blocks(card)[0].seen).toMatch(/^A!\s*Swimming$/);
    expect(heads(card)).toEqual([['A! Anna', 'B! Ben']]);
    expect(drawn.mock.calls.length).toBeLessThan(4);
    // Low enough to stay, the names say it again. So they do in an area that doesn't scroll.
    await lay(227, 90);
    expect(blocks(card)[0].seen).toBe('Swimming');
    await lay(600, 500);
    expect(blocks(card)[0].seen).toBe('Swimming');
  });
});

describe('a lane that holds nothing', () => {
  it('says so once on one day alone, and never on several', async () => {
    expect(heads(await cardWithDays(lanes({}, true), 900, EVENTS))).toEqual([
      ['A! Anna', 'B! Ben'],
      ['A! Anna', 'B! Ben'],
    ]);
    const one = await cardWithDays(lanes({ days_to_show: 1 }, true), 900, EVENTS);
    expect(heads(one)).toEqual([['A! Anna', 'B! Ben Nothing scheduled']]);
  });

  it.each([
    ['could not be loaded', { _failedEntities: ['calendar.ben'] }],
    ['has yet to answer', { _pagePartial: true }],
  ])('says nothing while a calendar %s', async (_what, state) => {
    const card = await cardWithDays(lanes({ days_to_show: 1 }, true), 900, EVENTS);
    Object.assign(card.element, state);
    card.element.requestUpdate();
    await card.settle();
    expect(heads(card)).toEqual([['A! Anna', 'B! Ben']]);
  });

  it('is not one whose calendar shares an all-day event drawn once for several', async () => {
    const card = await cardWithDays(lanes({ days_to_show: 1, filter_duplicates: true }), 900, [
      [16, 0, 0, 'Family Trip'],
    ]);
    expect(card.root.querySelectorAll('.grid-banner')).toHaveLength(1);
    expect(heads(card)).toEqual([['A! Anna', 'B! Ben']]);
  });

  it('leaves it to the day to say where an opened day holds nothing at all', async () => {
    const card = await cardWithDays(
      lanes({ day_tap_action: { action: 'open-day' }, days_to_show: 3 }, true),
      900,
      EVENTS,
    );
    await card.pressDate(18);
    expect(card.root.querySelector('.day-empty')?.textContent?.trim()).toBe('No events');
    expect(heads(card)).toEqual([['A! Anna', 'B! Ben']]);
  });
});

describe('the all-day events of one day in lanes', () => {
  const FAIR: DayEvents = [
    [16, 0, 0, 'Fair'],
    [16, 0, 0, 'Picnic'],
  ];
  /** Three calendars that hold the same events, each as its entry adds. */
  const three = (anna = {}, ben = {}, cleo = {}, over = {}) =>
    lanes({
      days_to_show: 1,
      entities: [
        { entity: 'calendar.anna', name: 'Anna', label: 'A!', ...anna },
        { entity: 'calendar.ben', name: 'Ben', label: 'B!', ...ben },
        { entity: 'calendar.cleo', name: 'Cleo', label: 'C!', ...cleo },
      ],
      ...over,
    });
  /** Each piece of the band: its lanes, its row and its text, whose it is heard before its title. */
  const band = (card: Card) =>
    [...card.root.querySelectorAll<HTMLElement>('.grid-band-lanes > *')].map(
      (piece) =>
        `${piece.style.gridColumn} | ${piece.style.gridRow} | ${piece
          .textContent!.replace(/[\u2068\u2069]/g, '')
          .replace(/\s+/g, ' ')
          .trim()}`,
    );

  it('stand in their own lanes, without what the names say', async () => {
    const card = await cardWithDays(
      three({ allowlist: 'Fair' }, { allowlist: 'nothing' }, { allowlist: 'Picnic' }),
      900,
      FAIR,
    );
    expect(band(card)).toEqual(['1 / span 1 | 1 | Anna, Fair', '3 / span 1 | 1 | Cleo, Picnic']);
  });

  it('cross the lanes of neighbors who share one, and stand apart where another lane is between', async () => {
    const shared = { filter_duplicates: true };
    const neighbors = await cardWithDays(
      three({}, {}, { allowlist: 'nothing' }, shared),
      900,
      FAIR.slice(0, 1),
    );
    expect(band(neighbors).map((piece) => piece.slice(0, 14))).toEqual(['1 / span 2 | 1']);
    expect(band(neighbors)[0]).toContain('A!');
    const apart = await cardWithDays(
      three({}, { allowlist: 'nothing' }, {}, shared),
      900,
      FAIR.slice(0, 1),
    );
    expect(band(apart).map((piece) => piece.slice(0, 14))).toEqual([
      '1 / span 1 | 1',
      '3 / span 1 | 1',
    ]);
  });

  it('leave their owner’s face to the name in one lane, and show every owner’s across several', async () => {
    const person = (id: string, over = {}) => ({ id, calendars: [`calendar.${id}`], ...over });
    const card = await cardWithDays(
      lanes({
        days_to_show: 1,
        filter_duplicates: true,
        entities: undefined,
        config_version: 7,
        profiles: [person('anna'), person('ben')],
      }),
      900,
      FAIR.slice(0, 1),
    );
    const faces = () => card.root.querySelectorAll('.grid-banner .ccp-avatar').length;
    expect(band(card)[0]).toContain('1 / span 2');
    expect(faces()).toBe(2);
    card.element.setConfig({ ...card.element._config, filter_duplicates: false });
    await card.settle();
    expect(faces()).toBe(0);
  });

  it('cross every lane where their calendar has none', async () => {
    const card = await cardWithDays(
      three({}, { allowlist: 'nothing' }, { event_type: 'all_day', allowlist: 'Fair' }, {}),
      900,
      [[16, 0, 0, 'Fair']],
    );
    expect(heads(card)[0]).toHaveLength(2);
    expect(band(card)).toEqual([
      '1 / span 2 | 1 | Cleo, C!, C! Fair',
      '1 / span 1 | 2 | Anna, Fair',
    ]);
  });

  it('cross every lane where a calendar without one holds the event with someone’s', async () => {
    const card = await cardWithDays(
      three({}, {}, { event_type: 'all_day' }, { filter_duplicates: true }),
      900,
      FAIR.slice(0, 1),
    );
    expect(heads(card)[0]).toHaveLength(2);
    expect(band(card)).toHaveLength(1);
    expect(band(card)[0]).toContain('1 / span 2 | 1');
  });

  it('count those without a row lane by lane, in the lane’s name', async () => {
    const card = await cardWithDays(
      three(
        {},
        { allowlist: 'Fair' },
        { allowlist: 'nothing' },
        {
          time_grid: { allday_band_max_rows: 1 },
        },
      ),
      900,
      FAIR,
    );
    expect(band(card)).toEqual(['2 / span 1 | 1 | Ben, Fair', '1 | 1 | +2 more']);
    expect(card.root.querySelector('.grid-more')!.getAttribute('aria-label')).toBe(
      '+2 more, Anna, Monday, March 16',
    );
  });

  it('are found by a search behind the count that is drawn, their lane’s or a low card’s one', async () => {
    const card = await cardWithDays(three(), 900, FAIR.slice(0, 1));
    const { element } = card;
    const heads = element._lanes.laneHeadings(element._lanes.lanesDrawn);
    const columns = (config: object) =>
      element.events.map((event: { _entityId: string }) =>
        ringedMoreColumn(
          [
            {
              weekday: 'Mon',
              day: 16,
              month: 'Mar',
              timestamp: new Date(2026, 2, 16).getTime(),
              events: [{ ...event, _searchRing: true }],
            },
          ] as never,
          0,
          config as never,
          heads,
        ),
      );
    expect(columns(element.effectiveConfig).sort()).toEqual(['1', '2', '3']);
    expect(columns({ ...element.effectiveConfig, _gridLow: true })).toEqual(['2', '2', '2']);
  });

  it('share one band over several days and under unnamed lanes', async () => {
    for (const over of [{ days_to_show: 2 }, { time_grid: { lane_headers: 'never' } }]) {
      const card = await cardWithDays(three({}, {}, {}, over), 900, FAIR);
      expect(card.root.querySelector('.grid-band-lanes')).toBeNull();
      expect(card.root.querySelector<HTMLElement>('.grid-banner')!.style.gridColumn).toBe(
        '2 / span 1',
      );
    }
  });
});

describe('the mark on a band in lanes', () => {
  // What a finger may do over the band goes by it (ha-card.swipe-head in styles.ts).
  it('is there with the lanes, and only with them', async () => {
    for (const config of [
      lanes({ days_to_show: 1 }),
      lanes({ days_to_show: 2 }),
      lanes({ days_to_show: 1, time_grid: { lane_headers: 'never' } }),
    ]) {
      for (const events of [[[16, 0, 0, 'Fair']], []] as [number, number, number, string][][]) {
        const { root } = await cardWithDays(config, 900, events);
        const row = root.querySelector('.grid-allday-row')!;
        expect(row.matches('.band-in-lanes')).toBe(row.querySelector('.grid-band-lanes') !== null);
      }
    }
  });
});

describe('a press in one day’s all-day lanes', () => {
  it('is in the lane under it, on the band around the lanes as on them', async () => {
    const card = await cardWithDays(lanes({ days_to_show: 1 }), 900, [[16, 0, 0, 'Fair']]);
    const row = card.root.querySelector<HTMLElement>('.grid-band-lanes')!;
    const boxed = (element: Element, left: number, width: number) =>
      vi
        .spyOn(element, 'getBoundingClientRect')
        .mockReturnValue({ left, right: left + width, width, top: 0, height: 20 } as DOMRect);
    boxed(row, 100, 400);
    boxed(card.root.querySelector('.grid-day-header')!, 100, 400);
    // The band reaches over the hour axis before them.
    boxed(row.parentElement!, 0, 500);
    const around = [row.parentElement!, row.closest('.grid-allday-row')!];
    for (const path of [[row, ...around], around]) {
      const at = (x: number) => findDayHit(path, null, { x, y: 10 });
      expect(at(150)).toMatchObject({ allDay: true, lane: 'profile:anna' });
      expect(at(450)).toMatchObject({ allDay: true, lane: 'profile:ben' });
    }
  });

  it('draws its new event over every lane once its calendar is one without a lane', async () => {
    const card = await cardWithDays(
      lanes({
        days_to_show: 1,
        day_tap_action: { action: 'add-event' },
        entities: [
          { entity: 'calendar.anna', name: 'Anna' },
          { entity: 'calendar.ben', name: 'Ben' },
          { entity: 'calendar.fairs', name: 'Fairs', event_type: 'all_day' },
        ],
      }),
      900,
      [[16, 0, 0, 'Fair']],
    );
    const edits = card.element._edits;
    const drawn = async (calendarId: string) => {
      const start = new Date(2026, 2, 16).getTime();
      edits.newShown = {
        times: GridDraft.allDayDraft(start, start),
        title: 'Picnic',
        calendarId,
        lane: 'profile:ben',
        context: edits.draftContext(),
        inPopover: true,
      };
      edits.paintNew();
      await card.settle();
      return card.root.querySelector<HTMLElement>('.grid-new-event .grid-banner')!.style.gridColumn;
    };
    expect(await drawn('calendar.ben')).toBe('2 / span 1');
    expect(await drawn('calendar.fairs')).toBe('1 / span 2');
  });
});

describe('the focus on a “+N more” that goes', () => {
  /** One row a lane, so each lane of two all-day events counts both. */
  const crowded = async (over = {}) =>
    cardWithDays(lanes({ days_to_show: 1, time_grid: { allday_band_max_rows: 1 }, ...over }), 900, [
      [16, 0, 0, 'Fair'],
      [16, 0, 0, 'Picnic'],
    ]);
  const mores = (card: Card) => [...card.root.querySelectorAll<HTMLElement>('.grid-more')];

  it('is handed to the next lane’s, then to the one before, then to the heading', async () => {
    const card = await crowded({ day_tap_action: { action: 'add-event' } });
    const [annas, bens] = mores(card);
    annas.focus();
    const keep = async (calendars: string[]) => {
      card.element.events = card.element.events.filter((event: { _entityId: string }) =>
        calendars.includes(event._entityId),
      );
      card.element.requestUpdate();
      await card.settle();
    };
    await keep(['calendar.ben']);
    expect(annas.isConnected).toBe(false);
    expect(card.root.activeElement!.getAttribute('aria-label')).toBe(
      bens.getAttribute('aria-label'),
    );
    await keep([]);
    // The week over the day says its date, and the heading its month.
    expect(card.focused()).toContain('toolbar-month-button');
  });

  it('is handed to the card where nothing else in it takes focus', async () => {
    const card = await crowded({ toolbar: { enabled: false } });
    mores(card)[0].focus();
    card.element.events = [];
    await card.settle();
    expect(card.root.activeElement!.localName).toBe('ha-card');
  });
});
