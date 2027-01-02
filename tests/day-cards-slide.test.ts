/**
 * Day Cards on the strip Grid's days slide on (backlog item 1137): they follow the finger, rest on any day,
 * and hold as little as they can beside those in view.
 */
import { describe, expect, it, vi } from 'vitest';

import { shiftOf } from './helpers/motions';
import {
  DONE,
  EACH_DAY,
  FRAME,
  Finger,
  type Mounted,
  days,
  name,
  on,
  slidCards,
} from './helpers/slid-card';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { getLocalDateKey as localKey } from '../src/utils/dates';
import '../src/calendar-card-pro';

vi.hoisted(() => {
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => true });
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

slidCards();

/** The card under test, whose private members these tests read by name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Card = any;

/** Three days and the room between them fill it: each 100 px wide, 10 px apart. */
const WIDTH = 320;
const DAY = 110;

const LANES = {
  profiles: ['Anna', 'Ben'].map((each) => ({
    name: each,
    calendars: [`calendar.${each.toLowerCase()}`],
  })),
};

/** What `agenda.day_cards` says of three days side by side. */
const THREE = { min_day_width: 50, min_days_to_show: 3, min_days_fallback: 'cramp' };

/** Mounts Day Cards, each with an event named after its day, in an area of that width. */
async function cards(config: object = {}, agenda: object = {}, width = WIDTH) {
  const card: Card = document.createElement('calendar-card-pro-dev');
  card.setConfig({
    config_version: 8,
    profiles: [{ name: 'Anna', calendars: ['calendar.anna'] }],
    view: 'agenda',
    days_to_show: 3,
    show_past_events: true,
    day_spacing: '10px',
    toolbar: { show: true },
    agenda: { mode: 'day_cards', day_cards: THREE, ...agenda },
    ...config,
  });
  const area = (): HTMLElement => card.shadowRoot.querySelector('.content-container');
  for (const each of ['clientWidth', 'offsetWidth'] as const) {
    vi.spyOn(HTMLElement.prototype, each, 'get').mockImplementation(function (this: HTMLElement) {
      return this.matches('.content-container') ? width : 0;
    });
  }
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, this.matches('.content-container, ha-card') ? width : 0, 400);
  });
  card.hass = {
    states: Object.fromEntries(
      ['calendar.anna', 'calendar.ben'].map((id) => [id, { entity_id: id, attributes: {} }]),
    ),
    locale: { language: 'en', time_format: '24' },
    callApi: async (_method: string, path: string) => {
      const asked = new URLSearchParams(path.split('?')[1]);
      return EACH_DAY.filter(
        ({ start, end }) =>
          +start < +new Date(asked.get('end')!) && +end > +new Date(asked.get('start')!),
      ).map(({ summary, start, end }) => ({
        summary,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
      }));
    },
    callService: vi.fn(),
    callWS: vi.fn(),
    localize: () => '',
  } as unknown as Types.Hass;
  const settle = async (ms = 0): Promise<void> => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let turn = 0; turn < 4; turn += 1) {
      await vi.advanceTimersByTimeAsync(0);
      await card.updateComplete;
    }
  };
  document.body.append(card);
  await settle();
  // In pixels, where happy-dom reads its 100% as 100 of them.
  area().style.width = `${width}px`;
  card.requestUpdate();
  await settle(DONE);
  return { card, area, settle } as unknown as Mounted;
}
type Cards = Awaited<ReturnType<typeof cards>>;

const grid = ({ card }: Cards): HTMLElement => card.shadowRoot.querySelector('.column-grid');
const columns = ({ card }: Cards): HTMLElement[] => [
  ...card.shadowRoot.querySelectorAll('.day-column'),
];
const says = (each: Element) => each.querySelector('.event-title')?.textContent?.trim() ?? '';
/** The days drawn that are read, those in view, and all of them. */
const read = (card: Cards) =>
  columns(card)
    .filter((each) => !each.hasAttribute('aria-hidden'))
    .map(says);
const drawn = (card: Cards) => columns(card).map(says);
/** Those the card is as high as. */
const tall = (card: Cards) =>
  columns(card)
    .filter((each) => !each.hasAttribute('data-beside'))
    .map(says);

describe('Day Cards at rest', () => {
  it('keep their focus as they come to slide, just after they were first drawn', async () => {
    const card = await cards();
    // As before that: a page whose days don't slide yet.
    const run = card.card._gridRun;
    const waits = vi.spyOn(run, 'may', 'get').mockReturnValue(false);
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(grid(card).classList.contains('slides')).toBe(false);
    const [day] = columns(card);
    day.tabIndex = 0;
    day.focus();
    waits.mockRestore();
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(grid(card).classList.contains('slides')).toBe(true);
    expect(columns(card)).toContain(day);
    expect(card.card.shadowRoot.activeElement).toBe(day);
  });

  it('draw the days in view alone, until a finger touches them', async () => {
    const card = await cards();
    expect(drawn(card)).toEqual(days(0));
    const finger = new Finger(card);
    await card.settle();
    expect(drawn(card)).toEqual(days(-1, 5));
    expect(read(card)).toEqual(days(0));
    finger.lifts();
    await card.settle(DONE);
    expect(read(card)).toEqual(days(0));
  });

  it.each([
    ['told to', { scroll: 'off' }, {}],
    ['told to for them alone', {}, { day_cards: { ...THREE, scroll: 'off' } }],
    ['without their empty days', { show_empty_days: false }, {}],
    ['without the arrows', { toolbar: { show: false } }, {}],
  ])('keep pages %s', async (_why, config, agenda) => {
    const card = await cards(config, agenda);
    expect(grid(card).matches('.slides')).toBe(false);
    expect(drawn(card)).toEqual(days(0));
  });
});

describe('Day Cards under a finger', () => {
  it('go along to the pixel, and rest on the day it leaves them for, which starts the page', async () => {
    const card = await cards();
    const finger = new Finger(card);
    await finger.goes(70, 12);
    for (const each of columns(card)) expect(shiftOf(each)).toBeCloseTo(-70);
    finger.lifts();
    await card.settle(DONE);
    expect(read(card)).toEqual(days(1));
    expect(card.card._pages.pageRequested).toBe(localKey(on(1)));
    for (const each of columns(card)) expect(each.style.transform).toBe('');
    // The next ones are there for the finger that comes.
    expect(drawn(card)).toEqual(expect.arrayContaining(days(0, 5)));
  });

  it('go without the day line’s anchors, which would leave them to a busy page in Safari', async () => {
    const card = await cards();
    const [day] = columns(card);
    day.insertAdjacentHTML('beforeend', '<div class="event todo-cell"></div>');
    const without = () =>
      columns(card).filter(({ style }) => style.getPropertyValue('--calendar-card-moving-anchor'));
    const finger = new Finger(card);
    await finger.goes(30);
    expect(without()).toEqual([day]);
    finger.lifts();
    await card.settle(DONE);
    expect(without()).toEqual([]);
  });

  it('stay as far down as they were', async () => {
    const card = await cards({ card_height: '300px' });
    const tops: number[] = [];
    let top = 80;
    vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(() => top);
    vi.spyOn(HTMLElement.prototype, 'scrollTop', 'set').mockImplementation(function (
      this: HTMLElement,
      to: number,
    ) {
      if (!this.matches('.content-container')) return;
      top = to;
      tops.push(to);
    });
    const finger = new Finger(card);
    await finger.goes(70, 12);
    finger.lifts();
    await card.settle(DONE);
    expect(read(card)).toEqual(days(1));
    expect(top).toBe(80);
    expect(tops).toEqual([]);
  });

  it.each(['from the first touch on', 'once it lifts'])(
    'never leave their place empty on a card that is slow to draw: %s',
    async (since) => {
      const card = await cards();
      const begins = drawn(card).indexOf(days(0)[0]);
      const slow = () => vi.spyOn(card.card, 'requestUpdate').mockImplementation(() => undefined);
      let draws = since.startsWith('from') ? slow() : null;
      const finger = new Finger(card);
      await finger.goes(70, 3);
      draws ??= slow();
      finger.lifts();
      const at = () => drawn(card).indexOf(days(0)[0]) - shiftOf(columns(card)[0]) / DAY;
      for (let frame = 0; frame < 40; frame += 1) {
        await card.settle(FRAME);
        expect(at() + 3).toBeLessThanOrEqual(columns(card).length + 0.001);
      }
      expect(begins).toBe(0);
      // And go on to where they were sent once it has drawn.
      draws.mockRestore();
      card.card.requestUpdate();
      await card.settle(DONE);
      expect(read(card)).toEqual(days(3));
      expect(card.card._pages.pageRequested).toBe(localKey(on(3)));
    },
  );

  it('have more drawn before it gets to them', async () => {
    const card = await cards();
    const finger = new Finger(card);
    for (let went = 0; went < 4; went += 1) {
      await finger.goes(DAY / 2, 5);
      const last = Math.floor(((went + 1) * (DAY / 2)) / DAY) + 3;
      expect(drawn(card)).toContain(name(last));
    }
    finger.lifts();
    await card.settle(DONE);
  });

  it('make the card higher only once it has left them, and lower only once they stand', async () => {
    const card = await cards();
    const finger = new Finger(card);
    await finger.goes(70, 12);
    expect(tall(card)).toEqual(days(0));
    finger.lifts();
    await card.settle(5 * FRAME);
    expect(card.card._gridRun._track.glides).toBe(true);
    expect(tall(card)).toEqual(days(0, 4));
    const next = new Finger(card);
    await card.settle(DONE);
    // Nor while another one is on them.
    expect(tall(card)).toEqual(days(0, 4));
    next.lifts();
    await card.settle(DONE);
    expect(tall(card)).toEqual(days(1));
  });
});

describe('Day Cards on their way to days still to be drawn', () => {
  const press = (card: Cards, at: number) =>
    card.card.shadowRoot.querySelectorAll('.date-navigation-segment')[at].click();

  /** What touches them meanwhile, and the first day in view once they stand, as where all is drawn. */
  const CONTACTS: ReadonlyArray<[string, (card: Cards) => Promise<void>, number]> = [
    ['nothing', async () => undefined, 3],
    ['a tap', async (card) => new Finger(card).lifts(), 3],
    [
      'a finger that only rests on them',
      async (card) => {
        const finger = new Finger(card);
        await card.settle(400);
        finger.lifts();
      },
      3,
    ],
    [
      'a stroke down the page',
      async (card) => {
        const finger = new Finger(card);
        await finger.goes(0, 4, 60);
        finger.lifts('touchcancel');
      },
      3,
    ],
    [
      'another fast swipe',
      async (card) => {
        const finger = new Finger(card);
        await finger.goes(70, 3);
        finger.lifts();
      },
      6,
    ],
    [
      'a short one',
      async (card) => {
        const finger = new Finger(card);
        await finger.goes(40, 5);
        finger.lifts();
      },
      4,
    ],
    [
      'a short one back',
      async (card) => {
        const finger = new Finger(card);
        await finger.goes(-40, 5);
        finger.lifts();
      },
      2,
    ],
    ['›', async (card) => press(card, 2), 6],
    ['‹', async (card) => press(card, 0), 0],
  ];

  describe.each([
    ['as they glide', 3 * FRAME],
    ['as they wait for the rest', 600],
  ])('%s', (_when, ms) => {
    it.each(CONTACTS)('go on as if all were drawn after %s', async (_what, touches, first) => {
      for (const isSlow of [false, true]) {
        const card = await cards();
        const draws = vi.spyOn(card.card, 'requestUpdate');
        if (isSlow) draws.mockImplementation(() => undefined);
        const finger = new Finger(card);
        await finger.goes(70, 3);
        finger.lifts();
        await card.settle(ms);
        await touches(card);
        await card.settle(2 * FRAME);
        draws.mockRestore();
        card.card.requestUpdate();
        await card.settle(DONE);
        expect([isSlow, read(card)]).toEqual([isSlow, days(first)]);
        expect(card.card._pages.pageRequested ?? localKey(on(0))).toBe(localKey(on(first)));
        card.card.remove();
      }
    });
  });

  it('stay where a finger that took them lets go of them', async () => {
    const card = await cards();
    const draws = vi.spyOn(card.card, 'requestUpdate').mockImplementation(() => undefined);
    const first = new Finger(card);
    await first.goes(70, 3);
    first.lifts();
    await card.settle(600);
    const finger = new Finger(card);
    await finger.goes(15);
    await card.settle(200);
    const at = -shiftOf(columns(card)[0]) / DAY;
    finger.lifts();
    draws.mockRestore();
    card.card.requestUpdate();
    await card.settle(DONE);
    expect(at).toBeLessThan(2);
    expect(read(card)).toEqual(days(Math.floor(at)));
  });

  it('go on by a page for each of many swipes', async () => {
    const card = await cards();
    const draws = vi.spyOn(card.card, 'requestUpdate').mockImplementation(() => undefined);
    for (let swipe = 0; swipe < 8; swipe += 1) {
      const finger = new Finger(card);
      await finger.goes(70, 3);
      finger.lifts();
      await card.settle(2 * FRAME);
    }
    draws.mockRestore();
    card.card.requestUpdate();
    await card.settle(2 * DONE);
    expect(card.card._pages.pageRequested).toBe(localKey(on(24)));
    expect(columns(card).filter((each) => !each.hasAttribute('aria-hidden'))).toHaveLength(3);
  });

  it.each([
    ['nothing', async () => undefined, 24],
    ['a tap', async (card: Cards) => new Finger(card).lifts(), 24],
    [
      'a finger that only rests on them',
      async (card: Cards) => {
        const finger = new Finger(card);
        await card.settle(400);
        finger.lifts();
      },
      24,
    ],
    [
      'another fast swipe',
      async (card: Cards) => {
        const finger = new Finger(card);
        await finger.goes(70, 3);
        finger.lifts();
      },
      27,
    ],
    ['›', async (card: Cards) => press(card, 2), 27],
  ] as const)(
    'go on from the day they are for, as the page before it is drawn alone: %s',
    async (_what, touches, first) => {
      const card = await cards();
      const run = card.card._gridRun;
      const draws = vi.spyOn(card.card, 'requestUpdate').mockImplementation(() => undefined);
      for (let swipe = 0; swipe < 8; swipe += 1) {
        const finger = new Finger(card);
        await finger.goes(70, 3);
        finger.lifts();
        await card.settle(2 * FRAME);
      }
      // That one draw, and what touches them right after it, before they set off.
      const put = vi.spyOn(run._track, 'put');
      draws.mockRestore();
      card.card.requestUpdate();
      await card.card.updateComplete;
      expect(put).toHaveBeenCalledTimes(1);
      await touches(card);
      await card.settle(2 * DONE);
      expect(card.card._pages.pageRequested).toBe(localKey(on(first)));
      expect(read(card)).toEqual(days(first));
    },
  );

  it('come to them though their events can’t be loaded', async () => {
    const card = await cards();
    card.card.hass.callApi = () => Promise.reject(new Error('no answer'));
    for (let swipe = 1; swipe <= 4; swipe += 1) {
      const finger = new Finger(card);
      await finger.goes(70, 3);
      finger.lifts();
      await card.settle(DONE);
    }
    const [first] = columns(card).filter((each) => !each.hasAttribute('aria-hidden'));
    expect(first.querySelector('.column-day-header')?.textContent).toContain(
      String(on(12).getDate()),
    );
    expect(card.card._gridRun._track.glides).toBe(false);
  });
});

describe('‹ and › in Day Cards', () => {
  it('lead on by as many days as are in view, from any of them', async () => {
    const card = await cards();
    const finger = new Finger(card);
    await finger.goes(70, 12);
    finger.lifts();
    await card.settle(DONE);
    const press = async (at: number) => {
      card.card.shadowRoot.querySelectorAll('.date-navigation-segment')[at].click();
      await card.settle(DONE);
    };
    await press(2);
    expect(read(card)).toEqual(days(4));
    await press(0);
    expect(read(card)).toEqual(days(1));
    await press(1);
    expect(read(card)).toEqual(days(0));
  });
});

describe('Day Cards with lanes', () => {
  it('pass under the names, which stay', async () => {
    const card = await cards(LANES, { lanes: true }, WIDTH + Constants.UI.LANE_TRACK + 10);
    expect(grid(card).matches('.slides.with-lanes')).toBe(true);
    const finger = new Finger(card);
    await finger.goes(70, 12);
    const stays = grid(card).querySelectorAll<HTMLElement>(
      '.lane-header, .lane-band, .lane-rule, .lane-corner',
    );
    expect(stays.length).toBeGreaterThan(4);
    for (const each of stays) expect(each.style.transform).toBe('');
    for (const each of columns(card)) expect(shiftOf(each)).toBeCloseTo(-70);
    finger.lifts();
    await card.settle(DONE);
    expect(read(card)).toEqual(days(1));
  });
});
