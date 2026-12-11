/**
 * A calendar's own `color` sets the title of every banner it draws: Grid's all-day and timed
 * banners, and the wide Month's bars, as it sets a row's title and a Month line's. A banner sits
 * on a tint of the calendar's accent, so the color is the source of the title's ink, which the
 * stylesheet derives by the rule the accent's ink follows, rather than the ink itself. Without a
 * color the title reads the card's Event Color through the stylesheet, as it always has, so
 * nothing is written and the markup is unchanged.
 *
 * Happy-dom paints nothing and resolves no color-mix(), so what is asserted is what a title
 * writes on itself, and the contrast of the mix the stylesheet's own rule computes.
 */

import { readFileSync } from 'node:fs';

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

const SOURCE = '--calendar-card-title-ink-source';

/** The color a title names as the source of its ink, if any. */
const ownColor = (element: HTMLElement): string | undefined => {
  const value = element.style.getPropertyValue(SOURCE);
  return value === '' ? undefined : value;
};

/** Whether a title is marked as in its calendar's own color. */
const isOwn = (element: HTMLElement): boolean => element.classList.contains('own-color');

/** Nothing about the title is written inline, as it was before a calendar could set a color. */
const unmarked = (element: HTMLElement): boolean =>
  !element.hasAttribute('style') && !isOwn(element) && element.className === 'grid-banner-title';

describe('a calendar’s own color on Grid’s banners', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(at(4, 8, 30));
  });

  afterEach(() => vi.useRealTimers());

  it('colors an all-day banner’s title, and no other calendar’s', () => {
    const container = grid([{ entity: ANNA, color: OWN }, { entity: BEN }]);
    const own = titleOf(container, '.grid-banner:not(.grid-banner-timed)', 'Offsite');
    expect(ownColor(own)).toBe(OWN);
    expect(isOwn(own)).toBe(true);
    expect(unmarked(titleOf(container, '.grid-banner:not(.grid-banner-timed)', 'Retreat'))).toBe(
      true,
    );
  });

  // Backlog item 732: a banner washes under the pointer in its calendar's color. It draws no bar,
  // so it names that color itself; without it the wash fell back to the card's accent.
  it('writes its calendar’s color for its washes, every banner its own', () => {
    const container = grid([{ entity: ANNA, accent_color: OWN }, { entity: BEN }]);
    const banner = (text: string) =>
      titleOf(container, '.grid-banner', text).closest<HTMLElement>('.grid-banner')!;
    const washColor = (text: string) =>
      banner(text).style.getPropertyValue('--calendar-card-state-color');
    expect(banner('Offsite').classList.contains('event-interactive')).toBe(true);
    expect(washColor('Offsite')).toBe(OWN);
    expect(washColor('On call')).toBe(OWN);
    // A calendar without an accent of its own takes the card's, as its events' bars do.
    expect(washColor('Retreat')).toBe('var(--primary-color, #03a9f4)');
  });

  it('colors a timed banner’s title and leaves its times in the card’s color', () => {
    const container = grid([{ entity: ANNA, color: OWN }, { entity: BEN }]);
    const banner = container.querySelector<HTMLElement>('.grid-banner-timed')!;
    const title = banner.querySelector<HTMLElement>('.grid-banner-title')!;
    expect(ownColor(title)).toBe(OWN);
    expect(isOwn(title)).toBe(true);
    const times = [...banner.querySelectorAll<HTMLElement>('.grid-banner-time')];
    expect(times.length).toBeGreaterThan(0);
    for (const time of times) expect(time.hasAttribute('style')).toBe(false);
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
    for (const duration of durations) expect(duration.hasAttribute('style')).toBe(false);
  });

  it('leaves the lock of a private banner to inherit the title’s ink', () => {
    const container = grid([{ entity: ANNA, color: OWN, private: true }, { entity: BEN }]);
    const title = titleOf(container, '.grid-banner:not(.grid-banner-timed)', 'Private');
    const lock = title.querySelector<HTMLElement>('.private-lock');
    expect(lock).not.toBeNull();
    expect(lock!.hasAttribute('style')).toBe(false);
    expect(ownColor(title)).toBe(OWN);
    expect(isOwn(title)).toBe(true);
  });

  it.each([
    ['is not set', undefined],
    ['is empty', ''],
    ['is the accent', 'accent'],
  ])('writes nothing on a title where color %s', (_name, color) => {
    const container = grid([{ entity: ANNA, ...(color === undefined ? {} : { color }) }]);
    const titles = [...container.querySelectorAll<HTMLElement>('.grid-banner-title')];
    expect(titles.length).toBeGreaterThan(1);
    for (const title of titles) expect(unmarked(title)).toBe(true);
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

  it('colors every bar’s title and label of a calendar with a color', async () => {
    const month = await mount({ color: OWN, label: 'Work' });
    const titles = [...month.querySelectorAll<HTMLElement>('.month-bar .grid-banner-title')];
    expect(titles.length).toBeGreaterThan(1);
    for (const title of titles) {
      expect(ownColor(title)).toBe(OWN);
      expect(isOwn(title)).toBe(true);
      const label = title.parentElement?.querySelector<HTMLElement>('.month-bar-start-label');
      expect(label).toBeDefined();
      expect(ownColor(label!)).toBe(OWN);
      expect(isOwn(label!)).toBe(true);
    }
  });

  it('writes nothing on a bar of a calendar without one', async () => {
    const month = await mount({});
    const titles = [...month.querySelectorAll<HTMLElement>('.month-bar .grid-banner-title')];
    expect(titles.length).toBeGreaterThan(1);
    for (const title of titles) expect(unmarked(title)).toBe(true);
  });
});

/** An sRGB triple of 0-255 channels from a six-digit hex color. */
const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** WCAG relative luminance. */
function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio of two colors. */
function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A mix of `a` at `share` percent with `b`, as color-mix(in srgb, a share%, b) computes it. */
function mix(
  a: [number, number, number],
  b: [number, number, number],
  share: number,
): [number, number, number] {
  return a.map((c, i) => (c * share) / 100 + (b[i] * (100 - share)) / 100) as [
    number,
    number,
    number,
  ];
}

describe('a banner title’s ink stays legible on the banner’s tint', () => {
  const css = readFileSync('src/rendering/styles.ts', 'utf8');
  const rule = css.slice(css.indexOf('.grid-banner-title.own-color {'));
  const base =
    /color-mix\(\s*in srgb,\s*var\(--calendar-card-title-ink-source\)\s+(\d+)%,\s*var\(--primary-text-color\)\s*\)/.exec(
      rule,
    );

  // The card's banner is a 20% tint of the accent over the theme's background.
  const TINT = 20;
  const themes = {
    light: { text: '#212121', ground: '#ffffff', hard: '#fde68a' },
    dark: { text: '#e1e1e1', ground: '#1c1c1c', hard: '#1e3a8a' },
  };

  it('derives the ink from the stylesheet’s own mix, toward the theme’s text color', () => {
    expect(base, 'no srgb mix of the title ink source in the stylesheet').not.toBeNull();
    expect(Number(base![1])).toBeLessThanOrEqual(30);
    expect(rule.slice(0, rule.indexOf('@supports not'))).toContain(
      'color: var(--calendar-card-title-ink)',
    );
    expect(rule).toMatch(
      /@supports not \(color: color-mix\(in srgb, red, blue\)\) \{\s*\.month-bar-start-label\.own-color,\s*\.grid-banner-title\.own-color \{\s*--calendar-card-title-ink: var\(--primary-text-color\);/,
    );
  });

  it.each([
    ['a light color on a light theme', 'light', '#fde68a'],
    ['a dark color on a dark theme', 'dark', '#1e3a8a'],
    ['a dark color on a light theme', 'light', '#1e3a8a'],
    ['a light color on a dark theme', 'dark', '#fde68a'],
  ] as const)('%s', (_name, theme, color) => {
    const { text, ground } = themes[theme];
    const tint = mix(rgb(color), rgb(ground), TINT);
    const ink = mix(rgb(color), rgb(text), Number(base![1]));
    expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5);
  });

  it('is what the raw color was not: the mismatched colors read under 3:1 unmixed', () => {
    for (const theme of ['light', 'dark'] as const) {
      const { ground, hard } = themes[theme];
      expect(contrast(rgb(hard), mix(rgb(hard), rgb(ground), TINT))).toBeLessThan(3);
    }
  });

  it('falls back to the theme’s own text color, which the tint always clears', () => {
    for (const theme of ['light', 'dark'] as const) {
      const { text, ground, hard } = themes[theme];
      expect(contrast(rgb(text), mix(rgb(hard), rgb(ground), TINT))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
