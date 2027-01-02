/**
 * Weeks that scroll in a wide month, week by week and without an end (backlog item 776): the week on
 * top is the card's page once they rest, the arrows count from it, and those around it are loaded as
 * they come near. And a card's own number of weeks over a list that runs on.
 *
 * The page is `month-run-lab.ts`'s. The weeks' box is 432 px tall: four of 100 px and what is seen of
 * those around them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { movedBy, recordArrivals } from './helpers/arrivals';
import { watchDraws } from './helpers/draws';
import {
  $,
  CONFIG,
  type CardUnderTest,
  DAY,
  REST,
  cellOf,
  cells,
  eventsFrom,
  key,
  keyOf,
  lab,
  list,
  mount,
  read,
  setUpLab,
  settle,
  swipeOn,
  turn,
  words,
} from './helpers/month-run-lab';
import { measureEdges } from '../src/rendering/edge-fade';
import { setZoneImporter } from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

setUpLab();

/** What a test leaves to be put right, before the lab goes. */
let atEnd: (() => Promise<void>) | null = null;
afterEach(async () => {
  await atEnd?.();
  atEnd = null;
});

const wide = (month: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => {
  lab.trackPx = 432;
  return mount({ mode: 'weeks', weeks: 4, ...month }, 900, rest);
};
const track = (card: CardUnderTest) => $(card, '[data-scrolls] > .month-track');
/** The first and last day a screen reader finds, and how far down the first week is. */
const shown = (card: CardUnderTest) => {
  const days = cells(card, '.month-week:not([aria-hidden]) .month-day');
  const from = Number(
    $(card, '.month-track-weeks').style.getPropertyValue('--calendar-card-month-from'),
  );
  const first = cells(card).indexOf(days[0]) / 7;
  const down = (from + first) * 100 - track(card).scrollTop;
  return [keyOf(days[0]), keyOf(days[days.length - 1]), down];
};
const said = (card: CardUnderTest) => [
  words($(card, '.toolbar-month-text')),
  words($(card, '.toolbar-range-text')),
];
/** A hand's scroll, in steps of half a week at most, as the browser reports one. */
const scroll = async (card: CardUnderTest, px: number, rest = REST) => {
  for (let left = px; left !== 0;) {
    const step = Math.sign(left) * Math.min(50, Math.abs(left));
    left -= step;
    track(card).scrollTop += step;
    track(card).dispatchEvent(new Event('scroll'));
    await settle(card, 16);
  }
  await settle(card, rest);
};
/** How many days Home Assistant was asked for again. */
const askedTwice = () => {
  const days = lab.spans.flatMap(([from, to]) =>
    Array.from({ length: to - from }, (_day, at) => from + at),
  );
  return days.length - new Set(days).size;
};
const day = (date: Date | null | undefined) => date?.toISOString().slice(0, 10);
const focused = (card: CardUnderTest) => keyOf(card.shadowRoot!.activeElement!);

describe('weeks that scroll', () => {
  it('open where they did, with a screen before and after them loaded', async () => {
    const card = await wide();
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    expect(said(card)).toEqual(['November 2026', 'Nov 16 – Dec 13']);
    // From the first week of the month, which a viewer can go to by the mode button, then from where
    // that load ends, and the eight weeks before the page as far as they are not in it.
    expect(lab.asked).toEqual(['2026-10-26', '2026-12-14', '2026-09-21']);
    expect(card._cardSize('month').height).toBe(
      'min(760px, 100svh - var(--calendar-card-screen-chrome, 72px))',
    );
  });

  it('rest where a hand leaves them, part of a week and all, the one mostly in view the card’s page', async () => {
    const card = await wide();
    const from = track(card).scrollTop;
    // Stopping just short of a week: nothing takes them on to it (backlog item 1077).
    await scroll(card, 90, 0);
    expect(said(card)).toEqual(['November 2026', 'Nov 16 – Dec 13']);
    expect(card._pages.pageShown).toBeNull();
    await settle(card, REST);
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-20', -90]);
    expect(track(card).scrollTop).toBe(from + 90);
    expect(said(card)).toEqual(['November 2026', 'Nov 23 – Dec 20']);
    expect(card._pages.pageShown).toBe('2026-11-23');
    await scroll(card, 60, 0);
    // November 30's week ends in December.
    expect(said(card)[0]).toBe('December 2026');
    await settle(card, REST);
    expect(track(card).scrollTop).toBe(from + 150);
    await scroll(card, -150);
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    expect(card._pages.pageShown).toBeNull();
  });

  it('rest where a finger’s movement ends, with the week mostly in view as the card’s page', async () => {
    const card = await wide();
    const box = track(card);
    const finger = (type: string) =>
      box.dispatchEvent(
        Object.assign(new Event(type), { changedTouches: [{ identifier: 1, target: box }] }),
      );
    const moves = async (...frames: number[]) => {
      for (const by of frames) {
        box.scrollTop += by;
        box.dispatchEvent(new Event('scroll'));
        await settle(card, 16);
      }
    };
    const from = box.scrollTop;
    finger('touchstart');
    await moves(30, 30, 30);
    finger('touchend');
    // The browser's own movement, dying down half a week past a week's start.
    await moves(25, 15, 10, 6, 4);
    await settle(card, REST);
    expect(box.scrollTop - from).toBe(150);
    expect(box.style.overflow).toBe('');
    // A week and a half down: the second is more in view than the first.
    expect(card._pages.pageShown).toBe('2026-11-30');
    expect(said(card)).toEqual(['December 2026', 'Nov 30 – Dec 27']);
  });

  it('stay where a finger’s movement left them, within a week, as the card gets another height', async () => {
    const card = await wide();
    const box = track(card);
    const finger = (type: string) =>
      box.dispatchEvent(
        Object.assign(new Event(type), { changedTouches: [{ identifier: 1, target: box }] }),
      );
    const moves = async (...frames: number[]) => {
      for (const by of frames) {
        box.scrollTop += by;
        box.dispatchEvent(new Event('scroll'));
        await settle(card, 16);
      }
    };
    finger('touchstart');
    await moves(30, 30, 30);
    finger('touchend');
    await moves(25, 15, 10, 6, 4);
    await settle(card, REST);
    // How many weeks down the box is, as the track reads it from the height a week has.
    const { _track: weeks } = (
      card._month as unknown as {
        _weeks: { _track: { _weeksDown(box: HTMLElement): number } };
      }
    )._weeks;
    const reads = () => weeks._weeksDown(box);
    const at = reads();
    // Within a week, which nothing pulls to its start.
    expect(Math.min(at % 1, 1 - (at % 1))).toBeGreaterThan(0.25);
    lab.trackPx = 600;
    for (const heard of lab.widths) heard(900);
    await settle(card, REST);
    expect(reads()).toBeCloseTo(at, 1);
    lab.trackPx = 432;
    for (const heard of lab.widths) heard(900);
    await settle(card, REST);
    expect(reads()).toBeCloseTo(at, 1);
    expect(card._pages.pageShown).toBe('2026-11-30');
  });

  it('ask for each week once, as part of the few loads they are counted into', async () => {
    const card = await wide();
    await scroll(card, 800);
    expect(shown(card)[0]).toBe('2027-01-11');
    expect(lab.asked.length).toBeLessThanOrEqual(5);
    expect(new Set(lab.asked).size).toBe(lab.asked.length);
    const asked = lab.asked.length;
    await scroll(card, -200);
    await scroll(card, 200);
    // The page of the week rested on alone.
    expect(lab.asked.length - asked).toBeLessThanOrEqual(1);
    expect(words($(card, '.month-week:not([aria-hidden])'))).toContain('Swim 2027-01-13');
  });

  it('ask for no day twice however far a reader goes, the arrows and the way back included', async () => {
    const card = await wide();
    for (let week = 0; week < 20; week += 1) await scroll(card, 100);
    await turn(card, 'next');
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2027-05-03');
    await scroll(card, -300);
    await turn(card, 'home');
    await settle(card, REST);
    expect(askedTwice()).toBe(0);
    expect(lab.spans.length).toBeLessThanOrEqual(10);
  });

  it('nor for days that are on their way as the arrows are pressed on', async () => {
    const card = await wide();
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    for (let page = 0; page < 5; page += 1) await turn(card, 'next');
    open();
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2027-04-05');
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(0);
    expect(askedTwice()).toBe(0);
  });

  it('name their month as they scroll, and draw the card for weeks not drawn yet alone', async () => {
    const card = await wide();
    const watched = watchDraws(card);
    const at = (px: number) => scroll(card, px, 0);
    await at(150);
    // November 30's week, one of four drawn past those in view.
    expect([watched.draws(), said(card)]).toEqual([0, ['December 2026', 'Nov 16 – Dec 13']]);
    await at(-150);
    expect([watched.draws(), said(card)[0]]).toEqual([0, 'November 2026']);
    await at(1200);
    // Twelve weeks on, three to a draw, and their events on their way before any of them is drawn.
    expect([watched.draws(), said(card)[0]]).toEqual([4, 'February 2027']);
    await settle(card, REST);
    // At rest the toolbar's dates, and then the card's page.
    expect(watched.draws()).toBeLessThanOrEqual(6);
    expect(said(card)).toEqual(['February 2027', 'Feb 8 – Mar 7, 2027']);
    expect(watched.heard()).toEqual(['Feb 8 – Mar 7, 2027: unsaid']);
  });

  it('ask for the weeks a reader goes toward before they are drawn', async () => {
    const card = await wide();
    const watched = watchDraws(card);
    const asked = lab.asked.length;
    track(card).scrollTop += 100;
    track(card).dispatchEvent(new Event('scroll'));
    for (let tick = 0; tick < 20; tick += 1) await Promise.resolve();
    expect([watched.draws(), lab.asked.slice(asked)]).toEqual([0, ['2027-01-11']]);
  });

  it('take one draw at rest where their page is at hand, its dates and its days in it', async () => {
    const card = await wide();
    await scroll(card, 100);
    await scroll(card, -100);
    const watched = watchDraws(card);
    await scroll(card, 100);
    expect([watched.draws(), card._pages.pageShown]).toEqual([1, '2026-11-23']);
    expect(watched.heard()).toEqual(['Nov 23 – Dec 20: unsaid']);
  });

  it('slide the month’s name in as it changes, without a draw as with one', async () => {
    const card = await wide();
    const text = $(card, '.toolbar-month-text');
    const slides: string[] = [];
    text.animate = ((frames: Array<{ transform: string }>) => {
      slides.push(frames[0].transform);
      return { cancel: () => undefined };
    }) as unknown as typeof text.animate;
    await scroll(card, 150, 0);
    expect(slides).toEqual(['translateY(0.8em)']);
    await scroll(card, -150);
    expect(slides).toEqual(['translateY(0.8em)', 'translateY(-0.8em)']);
  });

  it('fade over what is seen of the weeks around them, without a draw as with one', async () => {
    const card = await wide();
    const watched = watchDraws(card);
    /** How long the fades are at the top and the foot, where there is one. */
    const fades = () => {
      const mask = track(card).style.getPropertyValue('mask-image');
      return [/#0000 0px, #000 (\d+)px/, /100% - (\d+)px/].map((end) => end.exec(mask)?.[1]);
    };
    Object.defineProperty(track(card), 'scrollHeight', { value: 120_000 });
    measureEdges(track(card));
    const home = fades();
    await scroll(card, 60, 0);
    const away = fades();
    await scroll(card, -60, 0);
    expect([home, away, fades()]).toEqual([
      [undefined, '32'],
      ['8', '24'],
      [undefined, '32'],
    ]);
    expect(watched.draws()).toBe(0);
  });

  describe('ask for a page of its own where what is held may be wrong:', () => {
    const TRIP = { start: { date: '2027-01-06' }, end: { date: '2027-01-16' } };
    const trip = (summary: string, uid?: string) => ({ ...TRIP, summary, ...(uid && { uid }) });
    const BOTH = {
      profiles: [{ id: 'us', name: 'Us', calendars: ['calendar.anna', 'calendar.ben'] }],
    };
    /** What is said of the trip, whose days two loads hold: one ends and one starts on January 11. */
    const trips = (card: CardUnderTest) => [
      ...new Set(
        cells(card, '.month-week:not([aria-hidden])').flatMap(
          (week) => week.textContent!.match(/Oslo|Rome/g) ?? [],
        ),
      ),
    ];
    const KINDS: Array<[string, unknown[], unknown[], string[]]> = [
      ['a renamed event', [trip('Oslo', 'a')], [trip('Rome', 'a')], ['Rome']],
      ['a renamed one nobody can identify', [trip('Oslo')], [trip('Rome')], ['Rome']],
      ['a deleted event', [trip('Oslo', 'a')], [], []],
      [
        'one nobody can identify moved over the border',
        [{ ...trip('Oslo'), start: { date: '2027-01-05' }, end: { date: '2027-01-08' } }],
        [{ ...trip('Rome'), start: { date: '2027-01-08' } }],
        ['Rome'],
      ],
    ];

    it.each(KINDS)('%s, after a refresh', async (_name, before, after, said) => {
      lab.ben = before;
      const card = await wide({}, BOTH);
      await scroll(card, 800);
      expect(shown(card)[0]).toBe('2027-01-11');
      lab.ben = after;
      await card.refreshEvents();
      await settle(card, REST);
      expect(trips(card)).toEqual(said);
      await scroll(card, -100);
      expect([shown(card)[0], card._pages.pageShown]).toEqual(['2027-01-04', '2027-01-04']);
      expect(trips(card)).toEqual(said);
      await turn(card, 'home');
      await settle(card, REST);
      await scroll(card, 700);
      expect([shown(card)[0], trips(card)]).toEqual(['2027-01-04', said]);
    });

    it('an event one load alone holds, that of the page the card opens with too, after a refresh', async () => {
      const days = (summary: string) => [
        { summary, start: { date: '2026-11-24' }, end: { date: '2026-11-25' } },
        { summary, start: { date: '2027-01-05' }, end: { date: '2027-01-06' } },
      ];
      lab.ben = days('Oslo');
      const card = await wide({}, BOTH);
      expect(trips(card)).toEqual(['Oslo']);
      await scroll(card, 700);
      await scroll(card, 1200);
      lab.ben = days('Rome');
      await card.refreshEvents();
      await settle(card, REST);
      let open = () => {};
      lab.gate = new Promise((resolve) => (open = resolve));
      await scroll(card, -1200);
      // Rested on before, and yet its days wait rather than say what was so then.
      expect([shown(card)[0], trips(card)]).toEqual(['2027-01-04', []]);
      open();
      await settle(card, REST);
      expect(trips(card)).toEqual(['Rome']);
      await scroll(card, -600);
      expect([shown(card)[0], trips(card)]).toEqual(['2026-11-23', ['Rome']]);
      await turn(card, 'home');
      await settle(card, REST);
      expect(trips(card)).toEqual(['Rome']);
    });

    it.each(KINDS)(
      '%s, changed elsewhere between two loads',
      async (_name, before, after, said) => {
        lab.ben = before;
        const card = await wide({}, BOTH);
        lab.ben = after;
        await scroll(card, 700);
        expect([shown(card)[0], card._pages.pageShown]).toEqual(['2027-01-04', '2027-01-04']);
        expect(trips(card)).toEqual(said);
      },
    );

    const on = (summary: string, date: string, rest: Record<string, unknown> = {}) => ({
      summary,
      start: { date },
      end: { date: new Date(Date.parse(date) + DAY).toISOString().slice(0, 10) },
      ...rest,
    });

    it.each([
      ['an event', { uid: 'a' }, 'ben'],
      ['one occurrence of a series', { uid: 'a', recurrence_id: '20270108' }, 'ben'],
      ['an event that changed calendars too', { uid: 'a' }, 'anna'],
    ] as const)(
      '%s, moved elsewhere from one load’s days to the next one’s',
      async (_name, id, to) => {
        lab.ben = [on('Oslo', '2027-01-08', id)];
        const card = await wide({}, BOTH);
        lab.ben = [];
        lab[to] = [on('Rome', '2027-01-12', id)];
        await scroll(card, 700);
        expect([shown(card)[0], card._pages.pageShown]).toEqual(['2027-01-04', '2027-01-04']);
        expect(trips(card)).toEqual(['Rome']);
      },
    );

    it.each([
      ['tells apart by nothing', 7, {}],
      ['gives its rule with', 56, { rrule: 'FREQ=WEEKLY;INTERVAL=8' }],
    ])('but not for a series whose occurrences the calendar %s', async (_name, every, rest) => {
      lab.ben = Array.from({ length: 30 }, (_each, index) =>
        on('Oslo', new Date(Date.UTC(2026, 9, 27 + every * index)).toISOString().slice(0, 10), {
          uid: 'a',
          ...rest,
        }),
      );
      const card = await wide({}, BOTH);
      for (let week = 0; week < 12; week += 1) await scroll(card, 100);
      expect(card._pages.pageShown).toBe('2027-02-08');
      expect(askedTwice()).toBe(0);
    });

    it('now and then for a series each load holds once, which looks like a moved event', async () => {
      lab.ben = Array.from({ length: 12 }, (_each, index) =>
        on('Oslo', new Date(Date.UTC(2026, 9, 27 + 56 * index)).toISOString().slice(0, 10), {
          uid: 'a',
        }),
      );
      const card = await wide({}, BOTH);
      for (let week = 0; week < 30; week += 1) await scroll(card, 100);
      // A few pages in thirty weeks: only where an older load's date would show against a newer one's.
      expect(askedTwice()).toBeLessThanOrEqual(120);
    });

    it('any, once a calendar has told of a change', async () => {
      lab.pushes = new Map();
      const card = await wide();
      await scroll(card, 2000);
      expect(shown(card)[0]).toBe('2027-04-05');
      // Long enough for the weeks left behind not to be followed any more.
      await settle(card, 120_000);
      lab.title = 'Row';
      const [from, push] = [...lab.pushes].slice(-1)[0];
      push(eventsFrom(Date.parse(from), Date.parse(from) + 7 * DAY));
      await settle(card, REST);
      // Nor can those be followed anew, so nothing else tells of it.
      lab.pushes = undefined;
      await scroll(card, -1200);
      expect(shown(card)[0]).toBe('2027-01-11');
      expect(words($(card, '.month-week:not([aria-hidden])'))).toContain('Row 2027-01-13');
      expect(words($(card, '.month-week:not([aria-hidden])'))).not.toContain('Swim');
    });
  });

  it('are what Add, the picker and the way back go by while their events are on their way', async () => {
    const card = await wide();
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    expect(day(card._newEventDate())).toBe('2026-11-18');
    await scroll(card, 1200);
    expect(card._pages.pageShown).toBeNull();
    expect(day(card._newEventDate())).toBe('2027-02-08');
    expect(day(card._pages.dateInView())).toBe('2027-02-08');
    expect(day(card._drawnRange.start)).toBe('2027-02-08');
    expect(card._month.monthSelectionAway).toBe(true);
    const close = vi.fn();
    const picked: Array<string | undefined> = [];
    card.addEventListener('show-dialog', (event) => {
      const { date, attach } = (event as CustomEvent).detail.dialogParams;
      picked.push(day(date));
      attach(close);
    });
    $(card, '.toolbar-month-button').click();
    await settle(card);
    expect(picked).toEqual(['2027-02-08']);
    // Their events come, and the picker is still that of the page.
    open();
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2027-02-08');
    expect(close).not.toHaveBeenCalled();
  });

  it('stay in view as the month turns page by page before their events are there', async () => {
    const card = await wide();
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    await scroll(card, 1200);
    card.setConfig({
      ...CONFIG,
      month: { mode: 'weeks', weeks: { count: 4, scroll: 'off' } },
    });
    await settle(card, REST);
    expect($(card, '[data-scrolls]')).toBeNull();
    expect(card._pages.pageRequested).toBe('2027-02-08');
    open();
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2027-02-08');
  });

  const located = (card: CardUnderTest, locale: Record<string, unknown>, config = {}) => {
    card.hass = {
      ...card.hass,
      locale: { ...card.hass.locale, ...locale },
      config: { ...card.hass.config, ...config },
    } as typeof card.hass;
  };

  /** A card scrolled to weeks whose events are on their way, and what lets them come. */
  const onTheWay = async (first = '2027-02-08', px = 1192, start_date?: string) => {
    const card = await wide({}, { first_day_of_week: 'system', ...(start_date && { start_date }) });
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    // Whatever becomes of the test: the next one shares the browser's zone and every answer.
    atEnd = async () => {
      open();
      located(card, { time_zone: 'local' });
      await settle(card, REST);
      setZoneImporter(undefined);
    };
    await scroll(card, px);
    expect(shown(card)[0]).toBe(first);
    expect(card._pages.pageRequested).toBeNull();
    return {
      card,
      come: async () => {
        open();
        // Those asked for before the change come first, and then those asked for after it.
        await settle(card, REST);
        await settle(card, REST);
      },
    };
  };

  it.each<[string, string, (card: CardUnderTest) => void | Promise<void>]>([
    ['the week starts another day', '2027-02-07', (c) => located(c, { first_weekday: 'sunday' })],
    [
      'the time zone moves west',
      '2027-02-08',
      (c) => located(c, { time_zone: 'server' }, { time_zone: 'America/Los_Angeles' }),
    ],
    [
      'the time zone moves east',
      '2027-02-08',
      (c) => located(c, { time_zone: 'server' }, { time_zone: 'Asia/Tokyo' }),
    ],
    [
      'the card is moved on the page',
      '2027-02-08',
      (card) => {
        const { parentElement } = card;
        card.remove();
        parentElement!.append(card);
      },
    ],
  ])('stay where they are when %s before their events are there', async (_what, first, change) => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const { card, come } = await onTheWay();
    await change(card);
    await settle(card, 100);
    const firstDay = () =>
      cells(card, '.month-week:not([aria-hidden]) .month-day')[0].getAttribute('aria-label');
    const name = new Date(`${first}T12:00Z`).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    expect(firstDay()).toContain(name);
    await come();
    expect(firstDay()).toContain(name);
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(0);
    expect(card._pages.pageShown).toBe(first);
  });

  it('say what every day holds in another time zone, and ask for none of them twice', async () => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const { card, come } = await onTheWay();
    await come();
    const asked = lab.spans.length;
    located(card, { time_zone: 'server' }, { time_zone: 'America/Phoenix' });
    await settle(card, REST);
    await settle(card, REST);
    // One event at noon in London, before dawn in Phoenix, whose clocks never change, on every day.
    const days = cells(card).map((cell) => cell.getAttribute('aria-label')!);
    expect(days.length).toBeGreaterThan(28);
    expect(days.filter((name) => name.includes('No events'))).toEqual([]);
    expect(days.filter((name) => name.includes('1 event')).length).toBeGreaterThanOrEqual(42);
    const spans = lab.spans.slice(asked).sort(([one], [other]) => one - other);
    expect(spans.map(([from, to]) => Math.round((to - from) * 24) % 24)).toEqual(
      spans.map(() => 0),
    );
    expect(spans.filter(([from], at) => at > 0 && from < spans[at - 1][1])).toEqual([]);
  });

  it('stay where they were scrolled to from another page when the time zone moves', async () => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const { card, come } = await onTheWay();
    await come();
    expect(card._pages.pageShown).toBe('2027-02-08');
    lab.gate = new Promise(() => {});
    await scroll(card, 1200);
    expect(shown(card)[0]).toBe('2027-05-03');
    lab.gate = null;
    located(card, { time_zone: 'server' }, { time_zone: 'Asia/Tokyo' });
    await settle(card, REST);
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2027-05-03');
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(0);
  });

  it('don’t wait for what was asked for in another time zone', async () => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const { card } = await onTheWay();
    // The answers from before never come, and those from now on at once.
    lab.gate = null;
    located(card, { time_zone: 'server' }, { time_zone: 'Asia/Tokyo' });
    await settle(card, REST);
    await settle(card, REST);
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(0);
    expect(card._pages.pageShown).toBe('2027-02-08');
  });

  it('don’t wait for it either where those days begin alike and only end at another moment', async () => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    // The Azores are at UTC until October 25 and an hour behind it from then on.
    const { card } = await onTheWay('2026-10-19', -908, '2026-12-21');
    lab.gate = null;
    located(card, { time_zone: 'server' }, { time_zone: 'Atlantic/Azores' });
    await settle(card, REST);
    await settle(card, REST);
    expect(shown(card).slice(0, 2)).toEqual(['2026-10-19', '2026-11-15']);
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(0);
    expect(card._pages.pageShown).toBe('2026-10-19');
  });

  it.each<[string, (card: CardUnderTest) => void]>([
    ['the week starts another day', (card) => located(card, { first_weekday: 'sunday' })],
    [
      'the time zone moves west',
      (card) => located(card, { time_zone: 'server' }, { time_zone: 'America/Phoenix' }),
    ],
    [
      'the time zone moves east',
      (card) => located(card, { time_zone: 'server' }, { time_zone: 'Asia/Tokyo' }),
    ],
    [
      'the card is put back on the page',
      (card) => {
        const { parentElement } = card;
        card.remove();
        parentElement!.append(card);
      },
    ],
  ])('have the toolbar say the days they show when %s', async (_what, change) => {
    setZoneImporter(() => Promise.resolve(ZoneModule));
    const { card, come } = await onTheWay();
    // Once more while a hand has them, whose scroll then never comes to rest.
    const at = track(card);
    at.scrollTop += 200;
    at.dispatchEvent(new Event('scroll'));
    await settle(card, 16);
    expect($(card, '#toolbar-range-text').textContent).toContain('Feb');
    const dated = () => {
      const seen = cells(card, '.month-week:not([aria-hidden]) .month-day');
      return [seen[0], seen[seen.length - 1]].map((cell) => {
        const [, date] = /, (\w+ \d+)/.exec(cell.getAttribute('aria-label')!)!;
        return date.replace(/^(\w{3})\w*/, '$1');
      });
    };
    // What is read out and names the arrows' group, and what the month's name is described with.
    const ranges = () =>
      [
        $(card, '#toolbar-range-text').textContent,
        $(card, '.toolbar-month-button').getAttribute('title'),
      ].map((range) => range!.trim().replace(/\s/g, ' '));
    change(card);
    for (const wait of [100, 0]) {
      await settle(card, wait);
      const range = `${dated().join(' – ')}, 2027`;
      expect(ranges()).toEqual([range, range]);
      await come();
    }
  });

  it('go home as the card is edited before their events are there, and stay there after', async () => {
    const { card, come } = await onTheWay();
    const edited = card as CardUnderTest & { editMode: boolean };
    edited.editMode = true;
    await settle(card, REST);
    expect(shown(card)[0]).toBe('2026-11-16');
    edited.editMode = false;
    await come();
    expect(shown(card)[0]).toBe('2026-11-16');
    expect(card._pages.pageShown).toBeNull();
    expect(askedTwice()).toBe(0);
  });

  it('say a day waits rather than that it is free, until its events are there', async () => {
    const card = await wide();
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    await scroll(card, 1192);
    expect(shown(card)[0]).toBe('2027-02-08');
    const name = () => cellOf(card, '2027-02-10').getAttribute('aria-label');
    expect(name()).toBe('Wednesday, February 10, 2027');
    expect(cells(card, '.month-week:not([aria-hidden]) .month-waits')).toHaveLength(28);
    // The card's page is still the one before.
    expect(card._pages.pageShown).toBeNull();
    expect(said(card)[1]).toBe('Feb 8 – Mar 7, 2027');
    open();
    await settle(card, REST);
    expect(name()).toBe('Wednesday, February 10, 2027, 1 event, Swim 2027-02-10');
    expect(cells(card, '.month-waits')).toHaveLength(0);
    expect(card._pages.pageShown).toBe('2027-02-08');
  });

  it('turn by a page from the one on top, and home from anywhere', async () => {
    const card = await wide();
    await scroll(card, 90);
    await turn(card, 'next');
    expect(shown(card)).toEqual(['2026-12-21', '2027-01-17', 8]);
    // Where the page has not gone along, back to the very one it still is.
    lab.gate = new Promise(() => {});
    await scroll(card, 1600);
    expect(card._pages.pageShown).toBe('2026-12-21');
    for (let page = 0; page < 4; page += 1) await turn(card, 'previous');
    expect(shown(card)[0]).toBe('2026-12-21');
    await turn(card, 'home');
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    // At home the home button leads back from a hand's scroll too.
    await scroll(card, 700, 0);
    await turn(card, 'home');
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
  });

  it('slide up and down to a page asked for, from the side it lies on', async () => {
    const arrived = recordArrivals();
    const slid = vi.spyOn(Element.prototype, 'animate');
    /** How far the weeks slid last. */
    const by = () => {
      const at = slid.mock.contexts.lastIndexOf($(card, '.month-track-weeks'));
      return movedBy(slid.mock.calls[at][0] as Keyframe[]).by;
    };
    const card = await wide();
    await turn(card, 'next');
    expect(arrived()).toEqual(['month-track-weeks from below']);
    // All of the way, with what is seen of the week before; and as far back, from no such week.
    expect(by()).toBe(392);
    await turn(card, 'home');
    expect([arrived(), by()]).toEqual([['month-track-weeks from above'], -392]);
    await turn(card, 'previous');
    expect([arrived(), by()]).toEqual([['month-track-weeks from above'], -408]);
    await turn(card, 'previous');
    arrived();
    await turn(card, 'home');
    // Two pages as well.
    expect([arrived(), by()]).toEqual([['month-track-weeks from below'], 808]);
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
    // A hand still has them.
    await scroll(card, 200, 0);
    await turn(card, 'home');
    expect(arrived()).toEqual(['month-track-weeks from above']);
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
  });

  it('slide out beside those of a page too far off to go through what lies between', async () => {
    const arrived = recordArrivals();
    const card = await wide();
    const pages = card._pages as unknown as {
      slidePage(go: () => void): void;
      goToPickedDate(day: string): void;
    };
    const goes = async (day: string, ms: number) => {
      pages.slidePage(() => pages.goToPickedDate(day));
      await settle(card, ms);
    };
    /** How much is drawn beside the weeks, and whether any of these is kept out of sight. */
    const aside = () => [
      card.shadowRoot!.querySelectorAll('.month-track .month-gone').length,
      cells(card, '.month-week').some(({ style }) => style.visibility !== ''),
    ];
    for (const [day, from] of [
      ['2028-02-16', 'below'],
      ['2026-11-18', 'above'],
    ]) {
      await goes(day, 100);
      expect(arrived()).toEqual([`month-track-weeks from ${from}`, `month-gone from ${from}`]);
      expect(aside()[0]).toBe(1);
      await settle(card, REST);
      expect(aside()).toEqual([0, false]);
      expect(cells(card, '.month-week:not([aria-hidden]) .month-day').map(keyOf)).toContain(day);
    }
    // Another one on the way goes on: what left stays where it is seen, and what came follows it out.
    await goes('2028-02-16', 100);
    const track = card.shadowRoot!.querySelector<HTMLElement>('.month-track')!;
    const left = track.querySelector<HTMLElement>('.month-gone')!;
    const seenAt = () => Math.round(Number(left.style.top.slice(0, -2)) - track.scrollTop);
    const was = seenAt();
    arrived();
    await goes('2030-06-12', 30);
    expect(arrived()).toEqual(['month-track-weeks from below', 'month-gone from below']);
    expect([aside()[0], left.isConnected, seenAt()]).toEqual([2, true, was]);
    // And back on the way it has.
    await goes('2026-11-18', 3 * REST);
    expect(aside()).toEqual([0, false]);
    expect(shown(card)).toEqual(['2026-11-16', '2026-12-13', 0]);
  });

  it('have their month’s name come in once, as it is asked for, however long they take', async () => {
    const card = await wide();
    const text = card.shadowRoot!.querySelector<HTMLElement>('.toolbar-month-text')!;
    const comes = vi.spyOn(text, 'animate');
    let answer = () => {};
    lab.gate = new Promise((resolve) => (answer = resolve));
    const pages = card._pages as unknown as { goToPickedDate(day: string): void };
    pages.goToPickedDate('2031-03-12');
    await settle(card, 16);
    expect(text.textContent).toContain('March');
    expect(comes).toHaveBeenCalledTimes(1);
    answer();
    lab.gate = null;
    await settle(card, 3 * REST);
    expect(cells(card, '.month-week:not([aria-hidden]) .month-day').map(keyOf)).toContain(
      '2031-03-12',
    );
    expect(comes).toHaveBeenCalledTimes(1);
  });

  it('slide up after a swipe sideways too, and the arrows go on from there', async () => {
    const arrived = recordArrivals();
    const card = await wide();
    await swipeOn(card);
    // Up as by the arrows, and nothing sideways.
    expect(arrived()).toEqual(['month-track-weeks from below']);
    expect(shown(card)).toEqual(['2026-12-14', '2027-01-10', 8]);
    await turn(card, 'next');
    expect(arrived()).toEqual(['month-track-weeks from below']);
    expect(shown(card)).toEqual(['2027-01-11', '2027-02-07', 8]);
  });

  it('are there at once for who wants less motion', async () => {
    const arrived = recordArrivals(true);
    const card = await wide();
    const drawn = card.shadowRoot!.querySelectorAll('.month-week').length;
    for (const to of ['next', 'next', 'home', 'previous'] as const) await turn(card, to, 0);
    expect(arrived()).toEqual([]);
    // And none of the weeks it passed stay drawn.
    expect(card.shadowRoot!.querySelectorAll('.month-week')).toHaveLength(drawn);
    expect(shown(card)).toEqual(['2026-10-19', '2026-11-15', 8]);
  });

  it('turn up and down where they don’t scroll', async () => {
    const arrived = recordArrivals();
    const card = await wide({ scroll: 'off' });
    await turn(card, 'next');
    // What comes and what goes, as one.
    expect(arrived()).toEqual(['month-sheet from below', 'month-gone from below']);
    await turn(card, 'home');
    expect(arrived()).toEqual(['month-sheet from above', 'month-gone from above']);
  });

  it('are there at once where they don’t scroll, before a page’s events are, and the next is asked for ahead', async () => {
    const card = await wide({ scroll: 'off' });
    const named = (at = 0) =>
      card.shadowRoot!.querySelectorAll('.month-week .month-day')[at].getAttribute('aria-label');
    let open = () => {};
    lab.gate = new Promise((resolve) => (open = resolve));
    await turn(card, 'next', 0);
    // None is said to be free yet.
    expect(named()).toBe('Monday, December 14, 2026');
    open();
    lab.gate = null;
    await settle(card, 1500);
    expect(named()).toBe('Monday, December 14, 2026, 1 event, Swim 2026-12-14');
    const asked = lab.asked.length;
    lab.gate = new Promise(() => {});
    await turn(card, 'next', 0);
    expect(named()).toBe('Monday, January 11, 2027, 1 event, Swim 2027-01-11');
    expect(lab.asked).toHaveLength(asked);
  });

  it('go on a week at a time with the arrow keys, and a page with Page Down', async () => {
    const card = await wide();
    cellOf(card, '2026-12-09').focus();
    await key(card, 'ArrowDown');
    expect([focused(card), ...shown(card)]).toEqual(['2026-12-16', '2026-11-23', '2026-12-20', 8]);
    await key(card, 'PageDown');
    await settle(card, REST);
    expect([focused(card), shown(card)[0]]).toEqual(['2027-01-13', '2026-12-21']);
    for (let up = 0; up < 4; up += 1) await key(card, 'ArrowUp');
    expect([focused(card), shown(card)[0]]).toEqual(['2026-12-16', '2026-12-14']);
    expect(cells(card, '[tabindex="0"]').map(keyOf)).toEqual(['2026-12-16']);
    // Scrolled away from, the first day in view has the focus.
    await scroll(card, 200);
    expect(focused(card)).toBe('2026-12-28');
    await scroll(card, 1200);
    expect(focused(card)).toBe(shown(card)[0]);
    // Nor does a key wait for events.
    lab.gate = new Promise(() => {});
    for (let down = 0; down < 12; down += 1) await key(card, 'ArrowDown');
    expect(focused(card)).toBe('2027-06-14');
  });

  it('leave out the number of the week the card opens on, wherever that stands', async () => {
    const card = await wide({}, { show_week_numbers: 'iso', show_current_week_number: false });
    const numbers = () => cells(card, '.month-week-number').map(words);
    expect(numbers()).toEqual(expect.arrayContaining(['46', '48']));
    expect(numbers()).not.toContain('47');
    await scroll(card, 100);
    expect(numbers()).not.toContain('47');
  });

  it.each([
    ['off', { scroll: 'off' }, {}, 660],
    ['no date navigation', {}, { toolbar: { show: true, navigation: false } }, 660],
    ['too little height', {}, {}, 300],
  ])('are a page of weeks as before with %s', async (_name, month, rest, areaPx) => {
    lab.areaPx = areaPx;
    const card = await wide(month, rest);
    expect($(card, '[data-scrolls]')).toBeNull();
    expect(card.shadowRoot!.querySelectorAll('.month-week')).toHaveLength(4);
    expect(lab.asked).toHaveLength(1);
  });

  it('scroll on a lower card too where it was given its height, as long as all of them fit', async () => {
    Object.assign(lab, { areaPx: 280, linePx: 20 });
    expect(track(await wide({ weeks: { count: 4 } }))).toBeNull();
    const given = { card_height: '400px' };
    expect(track(await wide({ ...given, weeks: { count: 4 } }))).not.toBeNull();
    // Six of 40 px and what is seen of those around them don't.
    const card = await wide({ ...given, weeks: { count: 6 } });
    expect($(card, '[data-scrolls]')).toBeNull();
    expect(said(card)[1]).toBe('Nov 16 – Dec 27');
    await turn(card, 'next');
    expect(said(card)[1]).toBe('Dec 28 – Feb 7');
  });
});

describe('weeks a dozen years from home', () => {
  it.each(['2039-02-01', '2012-04-01'])('are drawn where they stand, on %s', async (date) => {
    const card = await wide();
    card._pages.goToDay(new Date(`${date}T12:00`));
    await settle(card, REST);
    const [first, last, down] = shown(card);
    expect([first <= date && date <= last, down]).toEqual([true, 8]);
  });
});

describe('a card’s own number of weeks over a list that runs on', () => {
  const ON = { mode: 'weeks', weeks: 3, day_list: { narrow_card_height: '760px' } };
  const over = (card: CardUnderTest) => [
    $(card, '.month-fold')?.getAttribute('aria-label') ?? null,
    ...cells(card, '.month-week:not([aria-hidden])').map((week) =>
      keyOf(week.querySelector('.month-day')!),
    ),
  ];

  it('shows them, none of their days dimmed, and follows the day read', async () => {
    lab.areaPx = 900;
    // No other mode can be picked, so no load is a whole month's.
    const card = await mount({ ...ON, modes: ['weeks'] }, 390);
    expect(over(card)).toEqual(['Show week', '2026-11-16', '2026-11-23', '2026-11-30']);
    await read(card, '2026-11-19', '2026-12-02');
    await settle(card, REST);
    expect(over(card)).toEqual(['Show week', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(said(card)).toEqual(['December 2026', 'Nov 23 – Dec 13']);
    expect(cells(card, '.other-month')).toHaveLength(0);
    expect(list(card).querySelectorAll('[data-waits]')).toHaveLength(0);
    // The weeks in view are the card's page, once its own load is there.
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-11-23');
    await turn(card, 'next');
    expect(over(card)[1]).toBe('2026-12-14');
  });

  it('lists one day under a page of weeks where these are not to scroll', async () => {
    lab.areaPx = 900;
    const card = await mount({ ...ON, weeks: { count: 3, scroll: 'off' } }, 390);
    expect([list(card), $(card, '.month-fold')]).toEqual([null, null]);
    expect(card.shadowRoot!.querySelectorAll('.month-week')).toHaveLength(3);
    await turn(card, 'next');
    expect(said(card)[1]).toBe('Dec 7 – 27');
  });

  it('folds to the week read and shows those of its page again', async () => {
    lab.areaPx = 900;
    const card = await mount(ON, 390);
    const toggle = async () => {
      $(card, '.month-fold').click();
      await settle(card, REST);
    };
    await toggle();
    expect(over(card)).toEqual(['Show weeks', '2026-11-16']);
    await read(card, '2026-11-19', '2026-11-25');
    await settle(card, REST);
    expect(over(card)).toEqual(['Show weeks', '2026-11-23']);
    expect(card._pages.pageShown).toBeNull();
    await toggle();
    expect(over(card)).toEqual(['Show week', '2026-11-16', '2026-11-23', '2026-11-30']);
  });
});
