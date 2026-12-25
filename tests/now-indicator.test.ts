/**
 * The "Now" indicator: a running timed event in list and column view gets a localized
 * "Now" label before its time and an `event-now` class that colors the time row.
 *
 * The time the label depends on is the time the card renders at, not the time it fetched,
 * so the card also needs a repaint at each event boundary; the timer that provides it is
 * pinned at the bottom of this file.
 */
import { readFileSync } from 'node:fs';

import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVENTS, FROZEN_NOW, buildConfig } from './fixtures';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import * as Grid from '../src/rendering/grid';
import * as Presentation from '../src/rendering/presentation';
import * as Render from '../src/rendering/render';
import * as Styles from '../src/rendering/styles';
import { getNowString } from '../src/translations/dayjs';
import * as EventUtils from '../src/utils/events';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

const RUNNING = EVENTS.find((event) => event.summary === 'Currently running review')!;
const UPCOMING = EVENTS.find((event) => event.summary === 'Upcoming one-to-one')!;
const PAST = EVENTS.find((event) => event.summary === 'Past standup')!;
const ALL_DAY_TODAY = EVENTS.find((event) => event.summary === 'Public holiday')!;

describe('the word', () => {
  it('comes from Intl, capitalized, in the card language', () => {
    expect(getNowString('en')).toBe('Now');
    expect(getNowString('de')).toBe('Jetzt');
    expect(getNowString('fr')).toBe('Maintenant');
    expect(getNowString('zh-cn')).toBe('现在');
  });

  it('maps a regional code through the same reduction as relative times', () => {
    expect(getNowString('en-GB')).toBe('Now');
  });
});

describe('what the editor and the reference say it marks', () => {
  /**
   * A three-week vacation would read "Now" on every day of it, so an event a full day or longer is
   * never marked (`tests/day-counter.test.ts`). The helper under the switch says so, as the
   * option's reference row does, so nobody reads a long event left unmarked as a bug.
   */
  it('says events shorter than a full day, in the helper and in the reference row', () => {
    const row = readFileSync('docs/reference/configuration.md', 'utf8')
      .split('\n')
      .find((line) => line.startsWith('| `show_now_indicator` '));

    expect(row).toContain('shorter than a full day');
    expect(EDITOR_STRINGS['show_now_indicator.helper']).toContain('shorter than a full day');
  });
});

describe('which events are "now"', () => {
  const present = (event: Types.CalendarEventData, overrides: Partial<Types.Config> = {}) =>
    Presentation.buildEventPresentation(event, buildConfig(overrides), 'en');

  it('labels a timed event between its start and its end', () => {
    const presentation = present(RUNNING);

    expect(presentation.isNow).toBe(true);
    expect(presentation.contentParts.nowLabel).toBe('Now');
  });

  it.each([
    ['a finished event', PAST],
    ['an event yet to start', UPCOMING],
    // All-day events never run in this sense, or a day of them would read "Now" all day.
    ['an all-day event today', ALL_DAY_TODAY],
  ])('leaves %s unlabeled', (_label, event) => {
    const presentation = present(event);

    expect(presentation.isNow).toBe(false);
    expect(presentation.contentParts.nowLabel).toBeNull();
  });

  it('labels nothing when show_now_indicator is off', () => {
    const presentation = present(RUNNING, { show_now_indicator: false });

    expect(presentation.isNow).toBe(false);
    expect(presentation.contentParts.nowLabel).toBeNull();
  });

  it('labels nothing on an empty-day placeholder', () => {
    const placeholder: Types.CalendarEventData = {
      ...RUNNING,
      summary: 'No events',
      _isEmptyDay: true,
    };

    expect(present(placeholder).contentParts.nowLabel).toBeNull();
  });
});

function renderView(view: Types.EffectiveView, overrides: Partial<Types.Config> = {}): HTMLElement {
  const config = buildConfig({ view, days_to_show: 1, show_past_events: true, ...overrides });
  const effective = ViewConfig.resolveEffectiveConfig(config, view);
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', view);
  const container = document.createElement('div');
  const template =
    view === 'grid'
      ? Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, new Date(FROZEN_NOW))
      : view === 'column'
        ? Column.renderColumnGroupedEvents(days, effective, 'en', undefined, null)
        : Render.renderGroupedEvents(days, effective, 'en', undefined, null);
  litRender(template, container);
  return container;
}

/** Titles of the events marked `event-now`, and the text of every "Now" label drawn. */
function nowMarks(container: HTMLElement) {
  return {
    events: [...container.querySelectorAll('.event-now')].map((event) =>
      event.querySelector('.event-title')?.textContent?.trim(),
    ),
    labels: [...container.querySelectorAll('.now-indicator')].map((label) => label.textContent),
  };
}

describe.each(['list', 'column'] as const)('in %s view', (view) => {
  it('marks the running event, and only it', () => {
    expect(nowMarks(renderView(view))).toEqual({
      events: ['Currently running review'],
      labels: ['Now'],
    });
  });

  it('keeps the clock in its place, filled, with "Now" and the time as one run after it', () => {
    const container = renderView(view);
    const row = container.querySelector('.event-now .time-actual')!;

    // The clock stays the row's first child, in line with every other row's icons; only
    // its glyph changes. The label and the time are one run, so they wrap as a sentence.
    expect([...row.children].map((child) => child.tagName.toLowerCase())).toEqual([
      'ha-icon',
      'span',
    ]);
    expect(row.children[0].getAttribute('icon')).toBe('mdi:clock');
    const run = row.children[1];
    expect(run.className).toBe('now-time');
    expect([...run.children].map((child) => child.className)).toEqual(['now-indicator', '']);
    // Each 12-hour reading is drawn inside invisible bidi isolates (clock-reading-bidi.test.ts).
    expect(run.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Now\u20689:30 AM\u2069 - \u206811:00 AM\u2069',
    );

    const idle = container.querySelector('.event:not(.event-now) .time-actual > ha-icon');
    expect(idle?.getAttribute('icon')).toBe('mdi:clock-outline');
  });

  it('marks nothing when show_now_indicator is off', () => {
    expect(nowMarks(renderView(view, { show_now_indicator: false }))).toEqual({
      events: [],
      labels: [],
    });
  });

  it("honors the view's own block over the card-level value", () => {
    const block = view === 'list' ? 'list' : 'column';
    const off = renderView(view, { [block]: { show_now_indicator: false } });
    const on = renderView(view, {
      show_now_indicator: false,
      [block]: { show_now_indicator: true },
    });

    expect(nowMarks(off).labels).toEqual([]);
    expect(nowMarks(on).labels).toEqual(['Now']);
  });
});

describe('in grid view', () => {
  it('draws no label: the now line already runs through the block', () => {
    const container = renderView('grid');

    // The control: the running event is on the grid, so a missing label is a decision and
    // not an event that never rendered.
    expect(container.textContent).toContain('Currently running review');
    expect(nowMarks(container)).toEqual({ events: [], labels: [] });
  });

  it('says "Now" in the accessible name of a running block, as the hidden now line shows it', () => {
    const names = (overrides: Partial<Types.Config> = {}) =>
      [...renderView('grid', overrides).querySelectorAll('.grid-event-accessible')].map((node) =>
        (node.getAttribute('aria-label') ?? '')
          .split(', ')
          .map((word) => word.replace(/[\u2068\u2069]/g, '')),
      );

    const running = names().filter((words) => words.includes('Now'));
    expect(running.map((words) => words.slice(0, 3))).toEqual([
      ['Currently running review', 'Now', '9:30 AM - 11:00 AM'],
    ]);
    expect(
      names().length,
      'only one block to name, so the filter above proves little',
    ).toBeGreaterThan(1);

    // No line, nothing to say on its behalf.
    expect(
      names({ time_grid: { show_now_line: false } }).filter((words) => words.includes('Now')),
    ).toEqual([]);
  });

  it('draws none even when the grid block asks for one', () => {
    expect(nowMarks(renderView('grid', { time_grid: { show_now_indicator: true } }))).toEqual({
      events: [],
      labels: [],
    });
  });
});

describe('now_color', () => {
  it('is the one color for "now", which every view draws as the now ink', () => {
    const config = buildConfig({ view: 'grid', now_color: 'rgb(1, 2, 3)' });
    expect(Styles.generateCustomPropertiesObject(config)['--calendar-card-now-color']).toBe(
      'rgb(1, 2, 3)',
    );

    // Every part of Grid's indicator paints the ink mixed from the color the grid writes on its
    // container, and the pill writes its time in the card's own color, which the ink stands off.
    const rule = (selector: string) =>
      Styles.cardStyles.cssText.match(
        new RegExp(`\\n\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`),
      )?.[1];
    for (const selector of ['.grid-now-dot', '.grid-now-pill']) {
      expect(rule(selector), selector).toContain('background: var(--calendar-card-grid-now-ink);');
    }
    expect(rule('.grid-now-line')).toContain('solid var(--calendar-card-grid-now-ink);');
    // The page's background first, as the filled all-day pill's ink: on a transparent card the
    // card's color would draw the time in nothing.
    expect(rule('.grid-now-pill')?.replace(/\s+/g, ' ')).toContain(
      'color: var( --primary-background-color, var(--calendar-card-background-color, var(--card-background-color)) );',
    );
  });

  it("mixes Grid's ink exactly as a list row's, tier for tier, from the grid's own color", () => {
    // The two inks are declared side by side in the same @supports blocks. Each tier that mixes is
    // the list row's with the source swapped, so the two cannot drift apart: a tier changed on one
    // side only, or added to one side only, fails here.
    const text = Styles.cardStyles.cssText.replace(/\s+/g, ' ');
    const decl = (selector: string, property: string) =>
      [
        ...text.matchAll(
          new RegExp(`${selector}(?:, \\.now-next)? \\{ ${property}: ([^;]*);`, 'g'),
        ),
      ].map((m) => m[1]);
    const list = decl('\\.event-now', '--calendar-card-now-ink');
    const grid = decl('\\.grid-container', '--calendar-card-grid-now-ink');
    const swap = (value: string) =>
      value
        .split('var(--calendar-card-now-color, #34d399)')
        .join('var(--calendar-card-grid-now-color, var(--calendar-card-now-color, #34d399))');
    // In order: the srgb mix, the tier without color-mix(), the oklab mix, the relative color.
    expect(list).toHaveLength(4);
    expect(grid).toHaveLength(4);
    for (const tier of [0, 2, 3]) expect(grid[tier]).toBe(swap(list[tier]));
    // Without color-mix() a list row writes "Now" in the theme's text color; Grid draws a color
    // the card sets as written, and the theme's text color only where none is set.
    expect(list[1]).toBe('var(--primary-text-color)');
    expect(grid[1]).toBe('var(--calendar-card-grid-now-own, var(--primary-text-color))');
  });

  describe("Grid's now color", () => {
    const gridColor = (config: Partial<Types.Config>) => {
      const grid = renderView('grid', config);
      expect(grid.querySelector('.grid-now-line')).not.toBeNull();
      return (grid.querySelector('.grid-container') as HTMLElement).style.getPropertyValue(
        '--calendar-card-grid-now-color',
      );
    };

    it("is the card's now_color where the card sets none, as in List and Columns", () => {
      expect(gridColor({})).toBe('#34d399');
      expect(ViewConfig.resolveEffectiveConfig(buildConfig({}), 'list').now_color).toBe('#34d399');
    });

    it('is a now_color the card sets at the top level', () => {
      expect(gridColor({ now_color: 'rgb(1, 2, 3)' })).toBe('rgb(1, 2, 3)');
    });

    it("is time_grid's now_color over the card's", () => {
      expect(
        gridColor({ now_color: 'rgb(1, 2, 3)', time_grid: { now_color: 'rgb(4, 5, 6)' } }),
      ).toBe('rgb(4, 5, 6)');
      expect(gridColor({ time_grid: { now_color: '#34d399' } })).toBe('#34d399');
    });

    it("reads a cleared time_grid color as the card's, as the editor leaves one", () => {
      for (const blank of ['', '  ', null]) {
        expect(
          gridColor({ now_color: 'rgb(1, 2, 3)', time_grid: { now_color: blank as never } }),
        ).toBe('rgb(1, 2, 3)');
        expect(gridColor({ time_grid: { now_color: blank as never } })).toBe('#34d399');
      }
    });

    it('is written again as its own color only where the card sets one, for engines without color-mix()', () => {
      const own = (config: Partial<Types.Config>) =>
        (
          renderView('grid', config).querySelector('.grid-container') as HTMLElement
        ).style.getPropertyValue('--calendar-card-grid-now-own');
      expect(own({})).toBe('');
      expect(own({ now_color: '#34D399 ' })).toBe('');
      expect(own({ now_color: 'rgb(1, 2, 3)' })).toBe('rgb(1, 2, 3)');
      expect(own({ time_grid: { now_color: 'var(--error-color)' } })).toBe('var(--error-color)');
      expect(own({ time_grid: { now_color: 'rgb(4, 5, 6)', show_now_line: false } })).toBe('');
    });

    it('is not written where the now line is off', () => {
      const grid = renderView('grid', { time_grid: { show_now_line: false } });
      expect(
        (grid.querySelector('.grid-container') as HTMLElement).style.getPropertyValue(
          '--calendar-card-grid-now-color',
        ),
      ).toBe('');
    });
  });

  it('can be set for grid view alone, in the time_grid block', () => {
    const config = buildConfig({ view: 'grid', time_grid: { now_color: 'rgb(4, 5, 6)' } });
    const nowColor = (view: Types.EffectiveView) =>
      Styles.generateCustomPropertiesObject(ViewConfig.resolveEffectiveConfig(config, view))[
        '--calendar-card-now-color'
      ];
    expect(nowColor('grid')).toBe('rgb(4, 5, 6)');
    expect(nowColor('list')).toBe('#34d399');
  });

  it('has no grid-only twin', () => {
    expect(ViewConfig.TIME_GRID_ONLY_KEYS as readonly string[]).not.toContain('now_line_color');
  });

  it("can differ per view, like the indicator's switch", () => {
    const config = buildConfig({ view: 'column', column: { now_color: 'rgb(7, 8, 9)' } });
    expect(ViewConfig.resolveEffectiveConfig(config, 'column').now_color).toBe('rgb(7, 8, 9)');
    expect(ViewConfig.resolveEffectiveConfig(config, 'list').now_color).toBe('#34d399');
  });
});

describe('the next event boundary', () => {
  const at = (iso: string) => new Date(iso).getTime();

  it('is the earliest start or end still ahead', () => {
    // 10:00: the review ends at 11:00, before the one-to-one starts at 14:00.
    expect(EventUtils.nextEventBoundary(EVENTS, at('2026-06-17T10:00:00Z'))).toBe(
      at('2026-06-17T11:00:00Z'),
    );
    // 11:30: nothing running, so the next start.
    expect(EventUtils.nextEventBoundary(EVENTS, at('2026-06-17T11:30:00Z'))).toBe(
      at('2026-06-17T14:00:00Z'),
    );
  });

  it('skips all-day events and empty-day placeholders', () => {
    const placeholder: Types.CalendarEventData = {
      summary: 'No events',
      start: { dateTime: '2026-06-17T12:00:00Z' },
      end: { dateTime: '2026-06-17T13:00:00Z' },
      _isEmptyDay: true,
    };

    expect(EventUtils.nextEventBoundary([ALL_DAY_TODAY, placeholder], FROZEN_NOW.getTime())).toBe(
      null,
    );
  });

  it('includes the next midnight while a timed event runs through it', () => {
    // Split across days, its segments hand over there: the first ends, the next begins.
    const overnight: Types.CalendarEventData = {
      summary: 'Overnight shift',
      start: { dateTime: '2026-06-17T23:00:00Z' },
      end: { dateTime: '2026-06-19T10:00:00Z' },
    };

    expect(EventUtils.nextEventBoundary([overnight], at('2026-06-17T23:30:00Z'))).toBe(
      at('2026-06-18T00:00:00Z'),
    );
    expect(EventUtils.nextEventBoundary([overnight], at('2026-06-18T12:00:00Z'))).toBe(
      at('2026-06-19T00:00:00Z'),
    );
    expect(EventUtils.nextEventBoundary([overnight], at('2026-06-19T05:00:00Z'))).toBe(
      at('2026-06-19T10:00:00Z'),
    );
    // A midnight the event does not reach is no boundary of its own.
    expect(EventUtils.nextEventBoundary(EVENTS, at('2026-06-17T10:00:00Z'))).toBe(
      at('2026-06-17T11:00:00Z'),
    );
  });

  it('is null once every timed event is over', () => {
    expect(EventUtils.nextEventBoundary(EVENTS, at('2026-06-20T00:00:00Z'))).toBe(null);
  });
});

describe('the card repaints at each boundary', () => {
  interface CardUnderTest extends HTMLElement {
    setConfig(config: Record<string, unknown>): void;
    hass: Types.Hass;
    readonly updateComplete: Promise<boolean>;
    updateEvents(force?: boolean): Promise<void>;
    _nowBoundaryTimerId: number | null;
    _nowBoundaryAt: number | null;
    requestUpdate(): void;
  }

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });

  /** Mounted against a hass that serves the fixture, so the card draws its own events. */
  async function mounted(
    view: Types.EffectiveView,
    events: Types.CalendarEventData[] = EVENTS,
    timeGrid: Record<string, unknown> = {},
  ): Promise<CardUnderTest> {
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig({
      view,
      entities: ['calendar.personal'],
      days_to_show: 3,
      show_past_events: true,
      time_grid: { show_past_events: true, ...timeGrid },
    });
    const served = events.map(({ _entityId: _omit, ...event }) => event);
    card.hass = {
      states: {
        'calendar.personal': { entity_id: 'calendar.personal', state: 'on', attributes: {} },
      },
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      callApi: vi.fn().mockResolvedValue(served),
      callService: vi.fn(),
    } as unknown as Types.Hass;
    document.body.appendChild(card);
    await card.updateEvents(true);
    await card.updateComplete;
    return card;
  }

  const labels = (card: CardUnderTest) =>
    [...card.shadowRoot!.querySelectorAll('.now-indicator')].length;

  it.each(['list', 'column'] as const)(
    'arms a timer for the next boundary in %s view',
    async (view) => {
      const card = await mounted(view);

      expect(card._nowBoundaryAt).toBe(new Date('2026-06-17T11:00:00Z').getTime());
      expect(card._nowBoundaryTimerId).not.toBeNull();
    },
  );

  it('arms none in grid view, whose now-line tick already repaints', async () => {
    const card = await mounted('grid');

    expect(card._nowBoundaryTimerId).toBeNull();
  });

  it('arms one in grid view once the now line, and its tick, is off', async () => {
    // Nothing else would repaint a finished block dim, or away under show_past_events off.
    const card = await mounted('grid', EVENTS, { show_now_line: false });

    expect(card._nowBoundaryAt).toBe(new Date('2026-06-17T11:00:00Z').getTime());
    expect(card._nowBoundaryTimerId).not.toBeNull();
  });

  it('keeps its boundary through an unrelated update instead of rescanning', async () => {
    const card = await mounted('list');
    const armed = card._nowBoundaryAt;
    const scan = vi.spyOn(EventUtils, 'nextEventBoundary');

    // A render that changes neither the events nor the config. A new `hass` alone would not
    // render at all any more (`shouldUpdate`), and would prove nothing here.
    card.requestUpdate();
    await card.updateComplete;

    // The timer itself is set again with a fresh delay (see the sleep case in
    // `tests/clock-repaint.test.ts`); the boundary it waits for is reused, not rescanned.
    expect(card._nowBoundaryAt).toBe(armed);
    expect(card._nowBoundaryTimerId).not.toBeNull();
    expect(scan).not.toHaveBeenCalled();
    scan.mockRestore();
  });

  it('takes the label off when the event ends, with nothing else changing', async () => {
    const card = await mounted('list');
    expect(labels(card)).toBe(1);

    // The boundary plus the timer's one-second margin; no hass update, no refetch.
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 + 1000);
    await card.updateComplete;

    expect(labels(card)).toBe(0);
    // And it walks on to the next one rather than stopping.
    expect(card._nowBoundaryAt).toBe(new Date('2026-06-17T14:00:00Z').getTime());
  });

  it("hands a split event's label over at midnight, with nothing else changing", async () => {
    // Column view splits by default: a row today from 23:00, then one tomorrow until 10:00.
    // Without the midnight boundary the timer waited for the event's own end, and today's
    // segment kept "Now" after midnight had passed it. Shorter than a full day, so it is marked
    // at all: an event a full day or longer never is (tests/day-counter.test.ts).
    vi.setSystemTime(new Date('2026-06-17T23:30:00Z'));
    const card = await mounted('column', [
      {
        summary: 'Overnight shift',
        start: { dateTime: '2026-06-17T23:00:00Z' },
        end: { dateTime: '2026-06-18T10:00:00Z' },
      },
    ]);
    const marked = () =>
      [...card.shadowRoot!.querySelectorAll('.now-time')].map((el) =>
        (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
      );
    expect(marked()).toEqual([expect.stringContaining('23:00, ends tomorrow at 10:00')]);
    expect(card._nowBoundaryAt).toBe(new Date('2026-06-18T00:00:00Z').getTime());

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 1000);
    await card.updateComplete;

    expect(marked()).toEqual([expect.stringContaining('Until 10:00')]);
  });

  it('releases the timer when the card is disconnected', async () => {
    const card = await mounted('list');
    card.remove();

    expect(card._nowBoundaryTimerId).toBeNull();
  });
});
