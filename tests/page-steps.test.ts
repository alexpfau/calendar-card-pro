/**
 * ‹ and › on a page of List that is higher than the card (`rendering/page-steps.ts`), on the card itself:
 * the rest of a page comes before the next one, and its end before its start on the way back.
 *
 * Days are 100px here, five to a page, in an events area of 250px: a page rests at 0, at 200 with its
 * third day at the top, and at its end, 250.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';

interface Card extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  readonly updateComplete: Promise<boolean>;
  readonly _pages: { pageRequested: string | null; pageShown: string | null };
  readonly _reading: { readonly row: { readonly day: string } | null };
}

const DAY = 100;
const ROOM = 250;
let restore: Array<() => void> = [];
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
    ...config,
  });
  document.body.append(card);
  card.hass = hass;
  await settle(card, 50);
  return card;
}

async function press(card: Card, direction: -1 | 1): Promise<void> {
  arrow(card, direction).click();
  await settle(card, 250);
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 5, 17, 6) });
  waits = () => null;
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
      return isArea(this) ? ROOM : 0;
    },
  });
  define(HTMLElement.prototype, 'scrollHeight', {
    get(this: HTMLElement) {
      return isArea(this) ? this.querySelectorAll('.day-table').length * DAY : 0;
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
      if (!day || !list) return new DOMRect(0, 0, 800, isArea(this) ? ROOM : 0);
      const at = [...list.querySelectorAll('.day-table')].indexOf(day);
      return new DOMRect(0, at * DAY - list.scrollTop, 800, DAY);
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
    await settle(card, 250);
    expect(said(card)).toBe('Jun 22 – 26');
  });

  it('has the arrow keep focus, and another layout go on with the day it brought to the top', async () => {
    const card = await mount();
    arrow(card, 1).focus();
    await press(card, 1);
    expect(card.shadowRoot!.activeElement).toBe(arrow(card, 1));
    expect(card._reading.row?.day).toBe('2026-06-19');
  });

  it('goes on from where a press before leads, though the scroll there is still under way', async () => {
    const card = await mount();
    const calls = vi.fn();
    area(card).scrollTo = calls as never;
    arrow(card, 1).click();
    arrow(card, 1).click();
    expect(calls.mock.calls.map(([{ top }]) => top)).toEqual([200, 250]);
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
    await settle(card, 250);
    expect(stands()).toEqual(['2026-06-22', null, 250]);
    for (const answer of asked) answer();
    await settle(card, 300);
    expect(stands()).toEqual(['2026-06-22', '2026-06-22', 200]);

    await press(card, -1);
    await press(card, -1);
    expect(stands()).toEqual([null, null, 250]);
    presses();
    await settle(card, 250);
    expect(stands()).toEqual(['2026-06-22', '2026-06-22', 200]);
  });
});

it('turns at once on a card as tall as its days', async () => {
  const card = await mount({ card_height: 'auto' });
  arrow(card, 1).click();
  arrow(card, 1).click();
  await settle(card, 250);
  expect(card._pages.pageRequested).toBe('2026-06-27');
});
