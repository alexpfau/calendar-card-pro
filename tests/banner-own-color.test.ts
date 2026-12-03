/**
 * A calendar's own `color` sets the title of every banner it draws: Grid's all-day and timed
 * banners, and the wide Month's bars, as it sets a row's title and a Month line's. Without one
 * the title reads the card's Event Color through the stylesheet, as it always has, so no inline
 * color is written and the markup is unchanged.
 *
 * Happy-dom paints nothing, so what is asserted is what a title writes on itself.
 */

import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';

interface Card extends HTMLElement {
  config: Types.Config;
  hass: unknown;
  events: Types.CalendarEventData[];
  isInitialLoad: boolean;
  setConfig(config: Record<string, unknown>): void;
  render(): unknown;
  updateEvents(force?: boolean): Promise<void>;
  readonly updateComplete: Promise<boolean>;
}

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const OWN = '#c2410c';

/** A local time in November 2026: the 1st is a Sunday. */
const at = (date: number, hour: number, minute = 0) => new Date(2026, 10, date, hour, minute);

function timed(start: Date, end: Date, summary: string, entityId: string) {
  return {
    summary,
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    _entityId: entityId,
  } as Types.CalendarEventData;
}

function allDay(from: string, until: string, summary: string, entityId: string) {
  return {
    summary,
    start: { date: from },
    end: { date: until },
    _entityId: entityId,
  } as Types.CalendarEventData;
}

const GRID_EVENTS = [
  allDay('2026-11-02', '2026-11-04', 'Offsite', ANNA),
  allDay('2026-11-02', '2026-11-04', 'Retreat', BEN),
  timed(at(2, 10), at(6, 16), 'On call', ANNA),
];

type Entities = Array<Partial<Types.EntityConfig> & { entity: string }>;

/** A Grid card's DOM, drawn from events the card's own pipeline processed. */
function grid(entities: Entities, options: Record<string, unknown> = {}): HTMLElement {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    view: 'grid',
    start_date: '2026-11-01',
    days_to_show: 7,
    time_24h: true,
    entities,
    ...options,
  });
  card.hass = { states: {}, locale: { language: 'en', time_format: '24' } };
  card.events = EventUtils.processEvents(GRID_EVENTS, card.config);
  card.isInitialLoad = false;
  const container = document.createElement('div');
  render(card.render(), container);
  return container;
}

/** The title of the banner that carries `text`, by the selector for its kind. */
function titleOf(root: ParentNode, banner: string, text: string): HTMLElement {
  const found = [...root.querySelectorAll<HTMLElement>(`${banner} .grid-banner-title`)].find(
    (title) => title.textContent?.includes(text),
  );
  expect(found, `no ${banner} titled ${text}`).toBeDefined();
  return found!;
}

/** The inline color a title writes on itself, if any. */
const ownColor = (element: HTMLElement): string | undefined =>
  element.style.color === '' ? undefined : element.style.color;

describe('a calendar’s own color on Grid’s banners', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(at(4, 8, 30));
  });

  afterEach(() => vi.useRealTimers());

  it('colors an all-day banner’s title, and no other calendar’s', () => {
    const container = grid([{ entity: ANNA, color: OWN }, { entity: BEN }]);
    expect(ownColor(titleOf(container, '.grid-banner:not(.grid-banner-timed)', 'Offsite'))).toBe(
      OWN,
    );
    expect(
      ownColor(titleOf(container, '.grid-banner:not(.grid-banner-timed)', 'Retreat')),
    ).toBeUndefined();
  });

  it('colors a timed banner’s title and leaves its times in the card’s color', () => {
    const container = grid([{ entity: ANNA, color: OWN }, { entity: BEN }]);
    const banner = container.querySelector<HTMLElement>('.grid-banner-timed')!;
    expect(ownColor(banner.querySelector<HTMLElement>('.grid-banner-title')!)).toBe(OWN);
    const times = [...banner.querySelectorAll<HTMLElement>('.grid-banner-time')];
    expect(times.length).toBeGreaterThan(0);
    for (const time of times) expect(ownColor(time)).toBeUndefined();
  });

  it('colors the title where a duration sits beside it, and not the duration', () => {
    const container = grid([{ entity: ANNA, color: OWN }, { entity: BEN }], {
      show_duration: true,
    });
    const lasting = container.querySelector<HTMLElement>(
      '.grid-banner-lasts:not(.grid-banner-timed)',
    );
    expect(lasting).not.toBeNull();
    expect(ownColor(lasting!.querySelector<HTMLElement>('.grid-banner-title')!)).toBe(OWN);
    const durations = [...lasting!.querySelectorAll<HTMLElement>('.grid-banner-duration')];
    expect(durations.length).toBeGreaterThan(0);
    for (const duration of durations) expect(ownColor(duration)).toBeUndefined();
  });

  it('colors the lock of a private banner with the title', () => {
    const container = grid([{ entity: ANNA, color: OWN, private: true }, { entity: BEN }]);
    const title = titleOf(container, '.grid-banner:not(.grid-banner-timed)', 'Private');
    const lock = title.querySelector<HTMLElement>('.private-lock');
    expect(lock).not.toBeNull();
    expect(lock!.style.color).toBe(OWN);
    expect(ownColor(title)).toBe(OWN);
  });

  it.each([
    ['is not set', undefined],
    ['is empty', ''],
    ['is the accent', 'accent'],
  ])('writes no inline color where color %s', (_name, color) => {
    const container = grid([{ entity: ANNA, ...(color === undefined ? {} : { color }) }]);
    for (const title of container.querySelectorAll<HTMLElement>('.grid-banner-title')) {
      expect(title.hasAttribute('style')).toBe(false);
    }
  });
});

describe('a calendar’s own color on the wide Month’s bars', () => {
  const EVENTS = [allDay('2026-11-20', '2026-11-25', 'Offsite', ANNA)];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
    vi.stubGlobal('localStorage', memoryStorage());
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function mount(entity: Record<string, unknown>): Promise<HTMLElement> {
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      view: 'month',
      entities: [{ entity: ANNA, ...entity }],
      first_day_of_week: 'monday',
      time_24h: true,
    });
    card.hass = {
      states: {
        [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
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
      callApi: vi.fn(() =>
        Promise.resolve(EVENTS.map(({ summary, start, end }) => ({ summary, start, end }))),
      ),
      callService: vi.fn(),
    };
    document.body.appendChild(card);
    await card.updateEvents(true);
    await card.updateComplete;
    return card.shadowRoot!.querySelector<HTMLElement>('.month-container')!;
  }

  it('colors every bar’s title of a calendar with a color', async () => {
    const month = await mount({ color: OWN });
    const titles = [...month.querySelectorAll<HTMLElement>('.month-bar .grid-banner-title')];
    expect(titles.length).toBeGreaterThan(1);
    for (const title of titles) expect(ownColor(title)).toBe(OWN);
  });

  it('writes no inline color on a bar of a calendar without one', async () => {
    const month = await mount({});
    const titles = [...month.querySelectorAll<HTMLElement>('.month-bar .grid-banner-title')];
    expect(titles.length).toBeGreaterThan(1);
    for (const title of titles) expect(title.hasAttribute('style')).toBe(false);
  });
});
