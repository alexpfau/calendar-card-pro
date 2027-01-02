/**
 * ‹ and › on a page of List that is higher than the card (`rendering/page-steps.ts`), on the card itself:
 * the rest of a page comes before the next one, and its end before its start on the way back.
 *
 * Days are 100px here, five to a page, in an events area of 250px: a page rests at 0, at 200 with its
 * third day at the top, and at its end, 250.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordArrivals, swipeAcross } from './helpers/arrivals';
import { relayEnds } from './helpers/relay-ends';
import '../src/calendar-card-pro';

interface Card extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  requestUpdate(): void;
  _returnToStart(parts: ReadonlySet<string>, reload: boolean): void;
  readonly updateComplete: Promise<boolean>;
  refreshEvents(): Promise<void>;
  readonly _day: { openDay(day: Date): void; leaveDay(): void };
  readonly _pages: {
    pageRequested: string | null;
    pageShown: string | null;
    goToPickedDate(day: string): void;
  };
  readonly _reading: { readonly row: { readonly day: string } | null };
}

const DAY = 100;
const ROOM = 250;
let room = ROOM;
let restore: Array<() => void> = [];
/** The days with nothing on them, how high a day is, and how the browser rounds what it is scrolled to. */
let empty: string[] = [];
let high = DAY;
let round = (y: number) => y;
/** What a request waits for. */
let waits: () => Promise<void> | null = () => null;

const area = (card: Card) => card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
const days = (card: Card) => [...area(card).querySelectorAll('.day-table')];
const said = (card: Card) =>
  card
    .shadowRoot!.querySelector('[aria-live]')!
    .textContent!.normalize('NFKC')
    .replace(/[\u2066-\u2069]/g, '')
    .trim();
const arrow = (card: Card, direction: -1 | 1) => {
  const buttons = card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation button');
  return buttons[direction > 0 ? buttons.length - 1 : 0];
};

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

const hass = {
  states: Object.fromEntries(
    ['calendar.anna', 'calendar.ben'].map((id) => [
      id,
      { entity_id: id, state: 'off', attributes: {} },
    ]),
  ),
  connection: {
    connected: true,
    subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
    subscribeEvents: async () => () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
  locale: { language: 'en' },
  translationMetadata: { translations: { en: { isRTL: false } } },
  language: 'en',
  user: { id: 'me' },
  localize: (key: string) => key,
  callApi: async (_method: string, path: string) => {
    const query = new URLSearchParams(path.split('?')[1]);
    const [day, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    await waits();
    const events: unknown[] = [];
    for (; day < to; day.setDate(day.getDate() + 1)) {
      if (empty.includes(keyOf(day))) continue;
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9);
      events.push({
        summary: keyOf(day),
        uid: keyOf(day),
        start: { dateTime: start.toISOString() },
        end: { dateTime: new Date(+start + 3_600_000).toISOString() },
      });
    }
    return events;
  },
};

async function settle(card: Card, ms = 0): Promise<void> {
  for (let round = 0; round < 10; round += 1) {
    await vi.advanceTimersByTimeAsync(round === 5 ? ms : 0);
    await card.updateComplete;
  }
}

async function mount(config: Record<string, unknown> = {}): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    entities: ['calendar.anna'],
    days_to_show: 5,
    toolbar: { show: true, navigation: true },
    card_height: '350px',
    // One with a height goes on past its days otherwise.
    scroll: 'off',
    ...config,
  });
  document.body.append(card);
  card.hass = hass;
  await settle(card, 50);
  return card;
}

async function press(card: Card, direction: -1 | 1): Promise<void> {
  arrow(card, direction).click();
  await settle(card, 300);
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 5, 17, 6) });
  waits = () => null;
  room = ROOM;
  empty = [];
  high = DAY;
  round = (y) => y;
  const isArea = (each: Element) => each.matches('.content-container');
  const define = (on: object, name: string, descriptor: PropertyDescriptor) => {
    const was = Object.getOwnPropertyDescriptor(on, name);
    Object.defineProperty(on, name, { configurable: true, ...descriptor });
    restore.push(() => {
      if (was) Object.defineProperty(on, name, was);
      else Reflect.deleteProperty(on, name);
    });
  };
  define(HTMLElement.prototype, 'clientHeight', {
    get(this: HTMLElement) {
      return isArea(this) ? room : 0;
    },
  });
  define(HTMLElement.prototype, 'scrollHeight', {
    get(this: HTMLElement) {
      return isArea(this) ? this.querySelectorAll('.day-table').length * high : 0;
    },
  });
  const { get, set } = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
  define(Element.prototype, 'scrollTop', {
    get,
    set(this: Element, to: number) {
      set!.call(this, isArea(this) ? round(to) : to);
    },
  });
  define(Element.prototype, 'scrollTo', {
    value(this: HTMLElement, { top = 0 }: ScrollToOptions) {
      this.scrollTop = top;
      this.dispatchEvent(new Event('scroll'));
    },
  });
  define(Element.prototype, 'getBoundingClientRect', {
    value(this: Element) {
      const day = this.closest('.day-table');
      const list = this.closest('.content-container');
      if (!day || !list) return new DOMRect(0, 0, 800, isArea(this) ? room : 0);
      const at = [...list.querySelectorAll('.day-table')].indexOf(day);
      return new DOMRect(0, at * high - list.scrollTop, 800, high);
    },
  });
});

afterEach(() => {
  document.body.replaceChildren();
  for (const undo of restore.splice(0).reverse()) undo();
  vi.useRealTimers();
  localStorage.clear();
});

describe('a page higher than its card', () => {
  it('is shown to its end before › turns it', async () => {
    const card = await mount();
    expect(days(card)).toHaveLength(5);
    const stands: unknown[] = [];
    for (let presses = 0; presses < 4; presses += 1) {
      stands.push([card._pages.pageRequested, area(card).scrollTop]);
      await press(card, 1);
    }
    expect(stands).toEqual([
      [null, 0],
      [null, 200],
      [null, 250],
      ['2026-06-22', 0],
    ]);
  });

  it('is shown from its end as ‹ comes back to it', async () => {
    const card = await mount();
    const stands: unknown[] = [];
    for (let presses = 0; presses < 4; presses += 1) {
      await press(card, -1);
      stands.push([card._pages.pageRequested, area(card).scrollTop]);
    }
    expect(stands).toEqual([
      ['2026-06-12', 250],
      ['2026-06-12', 100],
      ['2026-06-12', 0],
      ['2026-06-07', 250],
    ]);
  });

  it('says the days an arrow brought into view, and the page again once a hand scrolls on', async () => {
    const card = await mount();
    expect(said(card)).toBe('Jun 17 – 21');
    await press(card, 1);
    expect(said(card)).toBe('Jun 19 – 20');
    await press(card, 1);
    await press(card, 1);
    expect(said(card)).toBe('Jun 22 – 23');
    area(card).dispatchEvent(new Event('wheel'));
    area(card).scrollTop = 60;
    area(card).dispatchEvent(new Event('scroll'));
    // Once it has come to rest, where the hand left it (backlog item 1077).
    await settle(card, 400);
    expect([area(card).scrollTop, said(card)]).toEqual([60, 'Jun 22 – 26']);
  });

  it('is not pulled back by a wheel that a browser says only once it has scrolled', async () => {
    const card = await mount();
    area(card).scrollTop = DAY + 20;
    for (const heard of ['wheel', 'scroll']) area(card).dispatchEvent(new Event(heard));
    await settle(card, 400);
    expect(area(card).scrollTop).toBe(DAY + 20);
  });

  it('has the arrow keep focus, and another layout go on with the day it brought to the top', async () => {
    const card = await mount();
    arrow(card, 1).focus();
    await press(card, 1);
    expect(card.shadowRoot!.activeElement).toBe(arrow(card, 1));
    expect(card._reading.row?.day).toBe('2026-06-19');
  });

  /** Has a step get about half of its way. */
  const halfway = async (card: Card) => {
    await vi.advanceTimersByTimeAsync(60);
    expect(area(card).scrollTop % DAY).not.toBe(0);
  };

  it('goes on from where a press before leads, though the scroll there is still under way', async () => {
    const card = await mount();
    arrow(card, 1).click();
    await halfway(card);
    await press(card, 1);
    expect([card._pages.pageRequested, area(card).scrollTop]).toEqual([null, 250]);
  });

  it('ends a scroll still under way as the page turns, and as Today leads back', async () => {
    const card = await mount();
    arrow(card, 1).click();
    await halfway(card);
    arrow(card, 1).click();
    await vi.advanceTimersByTimeAsync(30);
    await press(card, 1);
    expect([card._pages.pageRequested, area(card).scrollTop]).toEqual(['2026-06-22', 0]);

    await press(card, -1);
    arrow(card, -1).click();
    await halfway(card);
    card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation button')[1].click();
    await settle(card, 300);
    expect([card._pages.pageRequested, area(card).scrollTop]).toEqual([null, 0]);
  });

  it('ends one as the card goes back by itself, left alone', async () => {
    const card = await mount();
    arrow(card, 1).click();
    await halfway(card);
    card._returnToStart(new Set(['today']), false);
    card.requestUpdate();
    await settle(card, 300);
    expect(area(card).scrollTop).toBe(0);
  });

  it('aims at a day, which stays at the top as one above it goes, under way or after', async () => {
    const card = await mount({ show_empty_days: false, days_to_show: 9 });
    const read = () => {
      const top = Math.round(area(card).scrollTop / high);
      return [days(card)[top].querySelector('.event-title')!.textContent!.trim(), said(card)];
    };
    const without = async (...gone: string[]) => {
      empty = gone;
      await card.refreshEvents();
      await settle(card, 300);
      return read();
    };
    arrow(card, 1).click();
    await halfway(card);
    expect(await without('2026-06-17')).toEqual(['2026-06-19', 'Jun 19 – 20']);
    expect(await without('2026-06-17', '2026-06-18')).toEqual(['2026-06-19', 'Jun 19 – 20']);
    // Its own day gone, the next one stands there.
    expect(await without('2026-06-19')).toEqual(['2026-06-20', 'Jun 20 – 21']);
  });

  it('keeps to a day whose events go, where it is still drawn', async () => {
    const card = await mount({ show_empty_days: true, days_to_show: 7 });
    await press(card, 1);
    empty = ['2026-06-19', '2026-06-20'];
    high = 90;
    await card.refreshEvents();
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([180, 'Jun 19 – 20']);
  });

  it('gets there though the card was hidden on the way', async () => {
    const card = await mount();
    arrow(card, 1).click();
    await halfway(card);
    room = 0;
    round = () => 0;
    await settle(card, 300);
    room = ROOM;
    round = (y) => y;
    card.requestUpdate();
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([200, 'Jun 19 – 20']);
  });

  it('opens a page asked for otherwise at its top, whatever a step stood at', async () => {
    const card = await mount();
    await press(card, 1);
    card._pages.goToPickedDate('2026-07-14');
    await settle(card, 300);
    expect(card._pages.pageRequested).not.toBeNull();
    expect(area(card).scrollTop).toBe(0);
  });

  it('keeps that day as the days are another height, and says those in view then', async () => {
    const card = await mount();
    arrow(card, 1).click();
    await halfway(card);
    high = 60;
    card.requestUpdate();
    await settle(card, 300);
    // As far as five days of 60 go in 250px.
    expect([area(card).scrollTop, said(card)]).toEqual([50, 'Jun 18 – 21']);
    high = 110;
    card.requestUpdate();
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([220, 'Jun 19 – 20']);
  });

  it.each([
    // A hand's scroll keeps the day it came to and the part of it, as the days are another height.
    ['wheel', 27],
    // Something else in the card scrolled it, which is let be.
    ['find', 30],
  ])('holds the step there no longer once scrolled: %s', async (by, stays) => {
    const card = await mount();
    await press(card, 1);
    if (by === 'wheel') area(card).dispatchEvent(new Event(by));
    area(card).scrollTop = 30;
    area(card).dispatchEvent(new Event('scroll'));
    high = 90;
    card.requestUpdate();
    await settle(card, 300);
    expect(area(card).scrollTop).toBe(stays);
  });

  it('stops as focus goes into the days, and leaves them where the browser brings it', async () => {
    const card = await mount();
    arrow(card, 1).click();
    await halfway(card);
    const stood = area(card).scrollTop;
    days(card)[0].dispatchEvent(new Event('focusin', { bubbles: true }));
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([stood, 'Jun 17 – 21']);
  });

  it('takes where a browser that rounds has it for where it was put', async () => {
    round = (y) => Math.max(0, Math.floor(y) - 2);
    const card = await mount();
    await press(card, 1);
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([198, 'Jun 19 – 20']);
    high = 110;
    card.requestUpdate();
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([218, 'Jun 19 – 20']);
  });

  it('goes the way pressed in a card too low for what fades', async () => {
    room = 40;
    const card = await mount();
    for (const from of [85, 5 * DAY - room]) {
      area(card).scrollTop = from;
      await press(card, -1);
      const back = area(card).scrollTop;
      expect(back).toBeLessThanOrEqual(from - 15);
      await press(card, -1);
      expect(area(card).scrollTop).toBeLessThanOrEqual(back - 15);
    }
    area(card).scrollTop = 110;
    await press(card, 1);
    expect(area(card).scrollTop).toBeGreaterThanOrEqual(125);
  });

  it('says the page again after Today, and steps again after a day was opened and left', async () => {
    const card = await mount();
    await press(card, 1);
    card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation button')[1].click();
    await settle(card, 300);
    expect([area(card).scrollTop, said(card)]).toEqual([0, 'Jun 17 – 21']);

    card._day.openDay(new Date(2026, 5, 18));
    await relayEnds(card);
    await settle(card, 300);
    card._day.leaveDay();
    await relayEnds(card);
    await settle(card, 300);
    expect(said(card)).toBe('Agenda, Jun 17 – 21');
    await press(card, 1);
    expect(said(card)).toBe('Jun 19 – 20');
  });

  it('says only days it draws, though a limit ends the page before', async () => {
    const card = await mount({ compact_events_to_show: 4 });
    expect(days(card)).toHaveLength(4);
    await press(card, 1);
    expect([area(card).scrollTop, said(card)]).toEqual([150, 'Jun 18 – 20']);
  });

  it('counts quick presses from the page they turn to, still on its way or at hand', async () => {
    // A calendar no test before it has loaded a page of.
    const card = await mount({ entities: ['calendar.ben'] });
    const asked: Array<() => void> = [];
    waits = () => new Promise((done) => asked.push(done));
    const presses = () => {
      for (const direction of [1, 1, 1, -1] as const) arrow(card, direction).click();
    };
    const stands = () => [card._pages.pageRequested, card._pages.pageShown, area(card).scrollTop];
    await press(card, 1);
    await press(card, 1);
    presses();
    await settle(card, 300);
    expect(stands()).toEqual(['2026-06-22', null, 250]);
    for (const answer of asked) answer();
    await settle(card, 300);
    expect(stands()).toEqual(['2026-06-22', '2026-06-22', 200]);

    await press(card, -1);
    await press(card, -1);
    expect(stands()).toEqual([null, null, 250]);
    presses();
    await settle(card, 300);
    expect(stands()).toEqual(['2026-06-22', '2026-06-22', 200]);
  });
});

it.each([
  ['in one column', {}],
  ['in lanes', { lanes: true, entities: [{ entity: 'calendar.anna', lane: 'Anna' }] }],
])(
  'goes on from below and back from above where the page is scrolled through: %s',
  async (_name, more) => {
    const arrived = recordArrivals();
    const card = await mount(more);
    expect(card.shadowRoot!.querySelector('.lane-matrix') !== null).toBe('lanes' in more);
    /** Presses an arrow until the page turns. */
    const turn = async (direction: -1 | 1): Promise<string[]> => {
      const page = card._pages.pageRequested;
      for (let at = 0; at < 9 && card._pages.pageRequested === page; at += 1) {
        await press(card, direction);
      }
      return arrived();
    };
    expect(await turn(1)).toEqual(['content-container from below']);
    expect(await turn(-1)).toEqual(['content-container from above']);
  },
);

it('goes on sideways where a page is as tall as its days', async () => {
  const arrived = recordArrivals();
  const tall = await mount({ card_height: 'auto' });
  await press(tall, 1);
  expect(arrived()).toEqual(['content-container from right']);
  await press(tall, -1);
  expect(arrived()).toEqual(['content-container from left']);
});

it('scrolls on in its page after a swipe as an arrow does', async () => {
  const arrived = recordArrivals();
  const reference = await mount();
  await press(reference, 1);
  const there = area(reference).scrollTop;
  expect(there).toBeGreaterThan(0);
  const card = await mount();
  arrived();
  const swipe = async (to: number, other = false) => {
    swipeAcross(area(card), 300, to, other);
    expect(area(card).scrollTop).toBe(to < 300 ? 0 : there);
    await settle(card, 600);
    return area(card).scrollTop;
  };
  expect(await swipe(120)).toBe(there);
  expect(await swipe(480)).toBe(0);
  // Nor is it taken from there as another finger lifts before the one that swiped.
  expect(await swipe(120, true)).toBe(there);
  expect(await swipe(480)).toBe(0);
  // Nothing comes in for it.
  expect(arrived()).toEqual([]);
});

it('turns at once on a card as tall as its days', async () => {
  const card = await mount({ card_height: 'auto' });
  arrow(card, 1).click();
  arrow(card, 1).click();
  await settle(card, 300);
  expect(card._pages.pageRequested).toBe('2026-06-27');
});
