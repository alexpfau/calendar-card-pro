/**
 * `show_labels`: the label a calendar draws beside its events, switched per layout.
 *
 * The option defaults to true in every layout, Month included, so a card that never sets it
 * draws what it always did. These tests set it to false explicitly, because a test that only
 * passes with the default on proves nothing, and count what is drawn in all four layouts. The
 * calendar's name has to survive the switch: Grid's accessible name keeps it.
 */
import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import * as Grid from '../src/rendering/grid';
import * as Render from '../src/rendering/render';
import * as EventUtils from '../src/utils/events';

// Wednesday 17 June 2026, 08:00 UTC; the unit project runs under TZ=UTC.
const NOW = new Date('2026-06-17T08:00:00.000Z');

const EVENTS: Types.CalendarEventData[] = [
  {
    summary: 'Workshop',
    start: { dateTime: '2026-06-17T09:00:00.000Z' },
    end: { dateTime: '2026-06-17T10:00:00.000Z' },
    _entityId: 'calendar.anna',
  },
  {
    summary: 'Interview',
    start: { dateTime: '2026-06-17T11:00:00.000Z' },
    end: { dateTime: '2026-06-17T12:00:00.000Z' },
    _entityId: 'calendar.ben',
  },
  {
    summary: 'Holiday',
    start: { date: '2026-06-17' },
    end: { date: '2026-06-18' },
    _entityId: 'calendar.ben',
  },
];

const VIEWS: Types.EffectiveView[] = ['list', 'column', 'grid', 'month'];

const LABELS = '.calendar-label, .label-icon, .label-image';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

function draw(
  view: Types.EffectiveView,
  overrides: Partial<Types.Config> = {},
  entities: Types.Config['entities'] = [
    { entity: 'calendar.anna', label: '👩' },
    { entity: 'calendar.ben', label: '👨' },
  ],
): HTMLElement {
  const month = view === 'month' ? { start_date: '2026-06-01', days_to_show: 42 } : {};
  const config = buildConfig({
    view,
    days_to_show: 3,
    time_grid: { start_time: '08:00', end_time: '20:00' },
    entities,
    ...overrides,
    ...month,
  } as Partial<Types.Config>);
  const effective = ViewConfig.resolveEffectiveConfig(config, view);
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', view);
  const container = document.createElement('div');

  litRender(
    view === 'grid'
      ? Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, NOW)
      : view === 'column'
        ? Column.renderColumnGroupedEvents(days, effective, 'en', undefined, null, false)
        : view === 'month'
          ? Render.renderMonthGroupedEvents(days, new Date(2026, 5, 1), effective, 'en', 4, null)
          : Render.renderGroupedEvents(days, effective, 'en', undefined, null, false),
    container,
  );
  return container;
}

const drawn = (container: HTMLElement) => container.querySelectorAll(LABELS).length;

describe('show_labels', () => {
  it.each(VIEWS)('%s draws the labels by default and none once switched off', (view) => {
    expect(drawn(draw(view))).toBeGreaterThan(0);
    expect(drawn(draw(view, { show_labels: false }))).toBe(0);
  });

  it.each(VIEWS)('%s still draws the events when the labels are off', (view) => {
    const text = draw(view, { show_labels: false }).textContent ?? '';
    expect(text).toContain('Workshop');
    expect(text).toContain('Interview');
  });

  it.each(VIEWS)('%s hides an icon label too', (view) => {
    const entities = [{ entity: 'calendar.anna', label: 'mdi:swim' }];
    expect(draw(view, {}, entities).querySelectorAll('.label-icon').length).toBeGreaterThan(0);
    expect(
      draw(view, { show_labels: false }, entities).querySelectorAll('.label-icon'),
    ).toHaveLength(0);
  });

  it('is set under a view block for that layout alone', () => {
    const block = (view: Types.EffectiveView) => (view === 'grid' ? 'time_grid' : view);
    const only = (view: Types.EffectiveView) => ({ [block(view)]: { show_labels: false } });
    for (const hidden of VIEWS) {
      for (const view of VIEWS) {
        const count = drawn(draw(view, only(hidden) as Partial<Types.Config>));
        if (view === hidden) expect(count).toBe(0);
        else expect(count).toBeGreaterThan(0);
      }
    }
  });
});

describe('show_labels in Grid', () => {
  it('keeps the calendar name in a block’s accessible name', () => {
    const hass = {
      states: { 'calendar.anna': { attributes: { friendly_name: 'Anna calendar' } } },
    } as unknown as Types.Hass;
    const config = buildConfig({
      view: 'grid',
      days_to_show: 3,
      show_labels: false,
      entities: [{ entity: 'calendar.anna', label: 'Anna' }],
    } as Partial<Types.Config>);
    const effective = ViewConfig.resolveEffectiveConfig(config, 'grid');
    const events = EVENTS.slice(0, 1).map((event) => ({
      ...event,
      _matchedConfig: config.entities[0] as Types.EntityConfig,
    }));
    const container = document.createElement('div');
    litRender(
      Grid.renderGridGroupedEvents(
        EventUtils.groupEventsByDay(events, config, false, 'en', 'grid'),
        effective,
        'en',
        undefined,
        hass,
        NOW,
      ),
      container,
    );

    expect(container.querySelectorAll(LABELS)).toHaveLength(0);
    const name = container.querySelector('.grid-event-accessible')?.getAttribute('aria-label');
    expect(name).toContain('Workshop');
    expect(name).toContain('Anna');
  });
});
