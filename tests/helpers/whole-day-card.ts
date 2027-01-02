/**
 * A card whose Grid scrolls through the whole day, laid out as a browser would (backlog item 1051):
 * hours a pixel a minute, under dates 60 px high that stay at the top of an area of 600.
 */
import { vi } from 'vitest';

import { shiftOf } from './motions';
import { relayEnds } from './relay-ends';
import * as Constants from '../../src/config/constants';
import type * as Types from '../../src/config/types';
import type { EventTimes } from '../../src/interaction/event-times';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../../src/utils/head-pin';
import '../../src/calendar-card-pro';

/** The card under test, whose private members these tests read by name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Card = any;

export const HEAD = 60;
export const AREA = 600;
export const LINE = 20;
/** What an empty day says so in, under its date. */
export const EMPTY_LINE = 25;
const BLOCK_HEIGHT = '--calendar-card-grid-block-height';
const ANNA = 'calendar.anna';

/** A calendar that never answers. */
export const DOWN = 'calendar.down';

export interface HourEvent {
  readonly summary: string;
  readonly start: Date;
  readonly end: Date;
  /** The one calendar that holds it, where not every one does. */
  readonly calendar?: string;
}

/** How a pointer goes, each place in the window. */
export type Spot = readonly [x: number, y: number];

/** The middle of a day's column. */
export const column = (day: number): number => 100 + day * 100;

/** The numbers a pattern takes out of a style. */
const numbersIn = (pattern: RegExp, style: string): number[] =>
  (pattern.exec(style) ?? []).slice(1).map(Number);

/**
 * Mounts it.
 *
 * @param events - Its events
 * @param config - Lines beside the usual ones
 * @param isDone - Whether to wait for what it draws after its first paint
 * @param areaPx - How high its events area is
 * @returns The card, and what a person does with it
 */
export async function wholeDayCard(
  events: ReadonlyArray<HourEvent>,
  config: object = {},
  isDone = true,
  areaPx = AREA,
) {
  // happy-dom notes each style it works out in the document, and forgets them only as something in the
  // document itself changes: some thirty megabytes a card.
  document.appendChild(document.createComment('')).remove();
  const card: Card = document.createElement('calendar-card-pro-dev');
  card.setConfig({
    config_version: 8,
    profiles: [{ id: 'anna', name: 'Anna', calendars: [ANNA] }],
    view: 'time_grid',
    days_to_show: 3,
    toolbar: { show: true },
    event_tap_action: { action: 'details' },
    day_tap_action: { action: 'add-event' },
    card_height: '700px',
    time_grid: { mode: 'days', days: { min_days_to_show: 3, min_days_fallback: 'cramp' } },
    ...config,
  });
  /** What the dates and the all-day rows take over the hours, and how much of the area is seen. */
  const size = { head: HEAD, area: areaPx };
  const tops = new WeakMap<Element, number>();
  const lefts = new WeakMap<Element, number>();
  const root = (): ShadowRoot => card.shadowRoot;
  const area = () => root().querySelector<HTMLElement>('.content-container')!;
  const isArea = (at: Element) => at.classList.contains('content-container');
  /** Whether the card reads from the right, its hour axis at that side. */
  const isRtl = () => card.style.direction === 'rtl';
  const isHead = (at: Element) => at.matches('.grid-head, .grid-allday-row');
  const bodies = () => [...root().querySelectorAll('.grid-day-body')];
  /** Which line of its event's words an element is, each a line high. */
  const lineOf = (at: Element) =>
    at.parentElement?.classList.contains('event-content')
      ? [...at.parentElement.children].indexOf(at)
      : -1;
  /** The minutes of the hours drawn, a pixel each. */
  const drawn = () => (card.effectiveConfig._gridWholeDay ? 1440 : 900);
  const most = () => size.head + drawn() - size.area;
  /** Where a day of a grid whose days slide is on screen, and how wide, by its column and how far it is shifted. */
  const slidTo = (at: HTMLElement): readonly [left: number, width: number] | null => {
    const style = at.closest('.grid-container.slides')?.getAttribute('style');
    if (!style) return null;
    const [start] = numbersIn(/margin-inline-start: calc\((-?[\d.]+)px/, style);
    const [axis, day] = numbersIn(/columns: ([\d.]+)px repeat\(\d+, ([\d.]+)px\)/, style);
    const [gap] = numbersIn(/column-gap: ([\d.]+)px/, style);
    const [on] = numbersIn(/(\d+)/, at.style.gridColumn);
    const from = start + axis + gap + (on - 2) * (day + gap);
    return [(isRtl() ? 350 - from - day : 40 + from) + shiftOf(at) - area().scrollLeft, day];
  };
  const own = (
    name:
      | 'offsetWidth'
      | 'clientWidth'
      | 'offsetTop'
      | 'clientHeight'
      | 'scrollHeight'
      | 'offsetHeight',
    of: (at: Element) => number,
  ) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return of(this);
    });
  own('clientHeight', (at) => (isArea(at) ? size.area : 0));
  own('scrollHeight', (at) => (isArea(at) ? size.head + drawn() : 0));
  own('offsetHeight', (at) =>
    at.classList.contains('grid-day-body')
      ? drawn()
      : isHead(at)
        ? size.head
        : isArea(at)
          ? size.area
          : lineOf(at) >= 0
            ? LINE
            : at.matches('.grid-event, .grid-event-disclosure')
              ? (parseFloat(
                  at.closest<HTMLElement>('.grid-event')!.style.getPropertyValue(BLOCK_HEIGHT),
                ) /
                  100) *
                drawn()
              : at.matches('.day-empty')
                ? EMPTY_LINE
                : 0,
  );
  own('offsetTop', (at) => Math.max(0, lineOf(at)) * LINE);
  own('clientWidth', (at) => (isArea(at) ? 10 + 300 : 100));
  own('offsetWidth', (at) => (isArea(at) ? 10 + 300 : at.matches('.grid-axis') ? 10 : 100));
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return lefts.get(this) ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'set').mockImplementation(function (
    this: HTMLElement,
    to: number,
  ) {
    const was = lefts.get(this) ?? 0;
    lefts.set(this, isRtl() ? Math.min(0, to) : Math.max(0, to));
    if (lefts.get(this) !== was) {
      requestAnimationFrame(() => this.dispatchEvent(new Event('scroll')));
    }
  });
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return tops.get(this) ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'set').mockImplementation(function (
    this: HTMLElement,
    to: number,
  ) {
    const was = tops.get(this) ?? 0;
    tops.set(this, isArea(this) ? Math.max(0, Math.min(most(), to)) : 0);
    // Heard in the next frame, as a browser tells of it.
    if (tops.get(this) !== was) {
      requestAnimationFrame(() => this.dispatchEvent(new Event('scroll')));
    }
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === card || this.localName === 'ha-card') return new DOMRect(40, 0, 320, 700);
    if (isArea(this)) return new DOMRect(40, 0, 310, size.area);
    if (this.matches('.grid-axis'))
      return new DOMRect(40, size.head - area().scrollTop, 10, drawn());
    if (isHead(this)) return new DOMRect(50, 0, 300, size.head);
    const day = bodies().indexOf(this);
    const header = [...root().querySelectorAll('.grid-day-header')].indexOf(this);
    if (header < 0 && day < 0) return new DOMRect();
    const [left, width] = slidTo(this as HTMLElement) ?? [50 + Math.max(header, day) * 100, 100];
    return header >= 0
      ? new DOMRect(left, 0, width, size.head)
      : new DOMRect(left, size.head - area().scrollTop, width, drawn());
  });
  Element.prototype.scrollTo = function (this: Element, to?: ScrollToOptions | number) {
    this.scrollTop = (to as ScrollToOptions).top!;
  };
  card.hass = {
    states: {
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { supported_features: 7 } },
      [DOWN]: { entity_id: DOWN, state: 'off', attributes: {} },
    },
    locale: { language: 'en', time_format: '24' },
    callApi: async (_method: string, path: string) => {
      if (path.includes(DOWN)) throw new Error('unavailable');
      const asked = new URLSearchParams(path.split('?')[1]);
      return events
        .filter(
          ({ start, end, calendar }) =>
            (!calendar || path.includes(calendar)) &&
            +start < +new Date(asked.get('end')!) &&
            +end > +new Date(asked.get('start')!),
        )
        .map(({ summary, start, end }) => ({
          summary,
          uid: `uid-${summary}`,
          start: { dateTime: start.toISOString() },
          end: { dateTime: end.toISOString() },
        }));
    },
    callService: vi.fn(),
    callWS: vi.fn(),
    localize: () => '',
  } as unknown as Types.Hass;
  const settle = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    if (card._relay?.runs) {
      await relayEnds(card);
      await vi.advanceTimersByTimeAsync(ms);
    }
    for (let turn = 0; turn < 4; turn += 1) {
      await vi.advanceTimersByTimeAsync(0);
      await card.updateComplete;
    }
  };
  document.body.append(card);
  await settle();
  // What the card's resize observer writes, which happy-dom never calls.
  area().style.setProperty(PINNED_HEAD_HEIGHT_PROPERTY, `${HEAD}px`);
  // In pixels, where happy-dom reads its 100% as 100 of them.
  area().style.width = '310px';
  card.requestUpdate();
  if (isDone) await settle(100);
  else await card.updateComplete;

  const came: EventTimes[] = [];
  vi.spyOn(card._edits, 'dropMove').mockImplementation((...args) => {
    came.push((args[1] as { times: EventTimes }).times);
  });
  vi.spyOn(card, '_openCreateEventDialog').mockImplementation((...args) => {
    came.push(args[0] as EventTimes);
  });
  const block = (title: string) =>
    [...root().querySelectorAll<HTMLElement>('.grid-event')].find((each) =>
      each.querySelector('.event-title')?.textContent?.includes(title),
    );
  return {
    card,
    came,
    settle,
    block,
    area,
    top: () => area().scrollTop,
    /** Has the rows over the hours take more or less, and says so as the card's observer does. */
    over: async (px: number) => {
      size.head = px;
      card.requestUpdate();
      await settle();
      area().style.setProperty(PINNED_HEAD_HEIGHT_PROPERTY, `${px}px`);
      card.requestUpdate();
      await settle();
    },
    /** The hour at the top of what is seen, under the dates. */
    hour: () => area().scrollTop / 60 + (drawn() === 900 ? 7 : 0),
    /** Scrolls the hours by hand. */
    scroll: async (to: number) => {
      area().dispatchEvent(new Event('wheel'));
      area().scrollTop = to;
      await settle(40);
    },
    /** The counts shown. */
    counts: () => [...root().querySelectorAll<HTMLElement>('.grid-past-mark:not([hidden])')],
    /** Presses and holds with a mouse, and says how to go on. */
    press: async (on: Element, [clientX, clientY]: Spot, holds = true) => {
      const send = (type: string, x: number, y: number) =>
        on.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
            pointerId: 1,
            button: 0,
            isPrimary: true,
            pointerType: 'mouse',
            clientX: x,
            clientY: y,
          }),
        );
      send('pointerdown', clientX, clientY);
      if (holds) await settle(Constants.TIMING.HOLD_THRESHOLD + 1);
      let at: Spot = [clientX, clientY];
      return {
        move: async (...to: Spot) => {
          at = to;
          send('pointermove', ...to);
          await card.updateComplete;
        },
        /** Holds it there for a while. */
        hold: (ms: number) => settle(ms),
        /** What the grid shows of it. */
        shown: (): EventTimes | undefined => card._edits.newShown?.times,
        release: async () => {
          send('pointerup', ...at);
          await settle();
          return came[came.length - 1];
        },
      };
    },
  };
}
