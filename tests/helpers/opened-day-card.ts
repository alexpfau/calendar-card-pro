/** A card on a Monday in March 2026, and what a person does with its days (backlog item 772). */
import { vi } from 'vitest';

import { TIMING } from '../../src/config/constants';
import type * as Types from '../../src/config/types';
import { dayControlOn } from '../../src/rendering/activation';
import * as EventUtils from '../../src/utils/events';
import { memoryStorage } from '../memory-storage';
import '../../src/calendar-card-pro';

/** The card under test, whose private members these tests read by name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MountedCard = any;

const ANNA = 'calendar.anna';

/** Monday, March 16, 2026, 10:00. */
const NOW = new Date(2026, 2, 16, 10);

/**
 * `[day of March, from hour, to hour, title]`, a half hour as `.5`; days past 31 fall in April, and
 * to 0 is all day.
 */
export type DayEvents = ReadonlyArray<readonly [number, number, number, string]>;

const EVENTS: DayEvents = [
  [16, 6, 7, 'Early run'],
  [16, 11, 12, 'Call'],
  [16, 21, 22, 'Late film'],
  [17, 9, 10, 'Standup'],
  [18, 9, 10, 'Standup'],
  [19, 14, 15, 'Dentist'],
  [20, 9, 10, 'Standup'],
  [21, 10, 11, 'Market'],
  [21, 10, 11, 'Florist'],
  [22, 0, 0, 'Fair'],
  [29, 1, 4, 'Night train'],
  [31, 9, 10, 'Standup'],
  [39, 9, 10, 'Standup'],
];

class ReportingResizeObserver {
  static readonly instances: ReportingResizeObserver[] = [];
  readonly watched: Element[] = [];
  constructor(readonly callback: (entries: ReadonlyArray<unknown>) => void) {
    ReportingResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.watched.push(target);
  }
  unobserve(): void {}
  disconnect(): void {}
}

let calls = 0;
let actions: unknown[] = [];
/** What a dialog was handed, as far as these tests read it. */
interface DialogParams {
  [name: string]: unknown;
  source: { openDay?: () => { name: string; run(keyboard: boolean): void } | undefined };
}

let dialogs: Array<{ tag: string; params: DialogParams }> = [];

const onAction = (ev: Event) => actions.push((ev as CustomEvent).detail);
const onDialog = (ev: Event) => {
  const { dialogTag, dialogParams } = (ev as CustomEvent).detail;
  dialogs.push({ tag: dialogTag, params: dialogParams });
};

/** An hour of a day of March, on the wall clock. */
const moment = (day: number, hour: number) =>
  new Date(2026, 2, day, Math.floor(hour), 0, Math.round((hour % 1) * 3600));

function hass(events: DayEvents): Types.Hass {
  return {
    states: {
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', supported_features: 7 },
      },
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    connection: {
      subscribeMessage: vi.fn((_callback: unknown, message: { type: string }) =>
        message.type === 'calendar/event/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => {}),
      ),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
    },
    callWS: vi.fn().mockResolvedValue({}),
    localize: (key: string) => key,
    formatEntityState: (_stateObj: unknown, value?: string) => String(value ?? ''),
    callApi: vi.fn(async () => {
      calls += 1;
      return events.map(([day, from, to, summary], index) => ({
        uid: `e${index}`,
        summary,
        ...(to === 0
          ? { start: { date: `2026-03-${day}` }, end: { date: `2026-03-${day + 1}` } }
          : {
              start: { dateTime: moment(day, from).toISOString() },
              end: { dateTime: moment(day, to).toISOString() },
            }),
      }));
    }),
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

const original = globalThis.ResizeObserver;

export function startDays(): void {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubGlobal('localStorage', memoryStorage());
  EventUtils.clearPageStore();
  ReportingResizeObserver.instances.length = 0;
  globalThis.ResizeObserver = ReportingResizeObserver as unknown as typeof ResizeObserver;
  calls = 0;
  actions = [];
  dialogs = [];
  document.addEventListener('hass-action', onAction);
  document.addEventListener('show-dialog', onDialog);
}

/** Takes the page's cards away, and lets a draw one of them had waiting for a frame run while there is a page. */
export async function stopDays(): Promise<void> {
  document.body.replaceChildren();
  await vi.advanceTimersByTimeAsync(TIMING.FRAME_WAIT);
  document.removeEventListener('hass-action', onAction);
  document.removeEventListener('show-dialog', onDialog);
  globalThis.ResizeObserver = original;
  vi.unstubAllGlobals();
  vi.useRealTimers();
}

/** One mounted card, and its days as a person finds them. */
export async function cardWithDays(
  over: Record<string, unknown>,
  width = 900,
  events: DayEvents = EVENTS,
) {
  const config = {
    entities: [ANNA],
    days_to_show: 7,
    first_day_of_week: 'monday',
    toolbar: { show: true, navigation: true, view_switcher: true },
    ...over,
  };
  const before = ReportingResizeObserver.instances.length;
  const element = document.createElement('calendar-card-pro-dev') as MountedCard;
  element.setConfig(config);
  element.hass = hass(events);
  document.body.append(element);
  const root: ShadowRoot = element.shadowRoot;

  const settle = async () => {
    for (let pass = 0; pass < 4; pass += 1) {
      await vi.advanceTimersByTimeAsync(0);
      // A view that parts, or closes, has its next draw wait for a frame.
      while (element._relay.held) await vi.advanceTimersByTimeAsync(TIMING.FRAME);
      await element.updateComplete;
    }
  };
  await element.updateEvents(true);
  await element.updateComplete;
  for (const observer of ReportingResizeObserver.instances.slice(before)) {
    observer.callback(
      observer.watched.map((target) => ({ target, contentRect: { width, height: 600 } })),
    );
  }
  await settle();

  /** The control a view draws for a day of March. */
  const date = (day: number): HTMLElement => {
    const wanted = new Date(2026, 2, day).toDateString();
    const found = [...root.querySelectorAll<HTMLElement>('.content-container *')].find((each) => {
      const at = dayControlOn(each);
      return at !== undefined && new Date(at).toDateString() === wanted;
    });
    if (!found) throw new Error(`no control for March ${day}`);
    return found;
  };

  /** A press and its release, then the click a browser derives from them. */
  const clickOn = async (target: HTMLElement) => {
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', pointer));
    target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    await vi.advanceTimersByTimeAsync(350);
    await settle();
  };

  const active = () => root.activeElement as HTMLElement | null;
  const marked = () =>
    root.querySelector('.view-switcher-segment.selected')?.textContent?.trim() ?? '';

  return {
    element,
    root,
    config,
    settle,
    date,
    clickOn,
    marked,
    markedAtStart: marked(),
    pressDate: async (day: number) => clickOn(date(day)),
    click: async (selector: string) => {
      const target = root.querySelector<HTMLElement>(selector);
      if (!target) throw new Error(`nothing at ${selector}`);
      await clickOn(target);
    },
    key: async (key: string) => {
      const target = active()!;
      const init = { key, bubbles: true, composed: true, cancelable: true };
      target.dispatchEvent(new KeyboardEvent('keydown', init));
      target.dispatchEvent(new KeyboardEvent('keyup', init));
      await settle();
    },
    /** Tells what watches an element that its size changed. */
    resized: (target: Element, to = width) => {
      for (const { watched, callback } of ReportingResizeObserver.instances) {
        if (watched.includes(target)) callback([{ target, contentRect: { width: to, height: 0 } }]);
      }
    },
    day: (): string | null => element._day._drawn,
    heading: () => root.querySelector('.toolbar-month-text')?.textContent?.trim(),
    focused: () => active()?.className ?? '',
    focusedDay: () =>
      active()
        ?.getAttribute('aria-label')
        ?.match(/\w+, \w+ \d+, \d{4}/)?.[0],
    loads: () => calls,
    actions: () => actions,
    dialogs: () => dialogs.map((each) => each.params),
    dialogTags: () => dialogs.map((each) => each.tag),
    stored: () => Object.entries({ ...localStorage }),
  };
}
