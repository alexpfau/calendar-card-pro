import { render as litRender } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import * as ViewConfig from '../src/config/view';
import * as Grid from '../src/rendering/grid';
import * as EventUtils from '../src/utils/events';

/**
 * The now pill reads the wall clock, under zones off UTC.
 *
 * Under the suite's UTC a local reading and a UTC one are the same number on every day, so a pill
 * built from `getUTCHours()` would pass every test there and read the wrong hour for every user
 * outside UTC. The oracle is `Intl.DateTimeFormat` in the runner's zone, not the `Date` getters the
 * pill is built from. No zone here is the only one able to see that defect: any zone off UTC is.
 * January and July both, so a zone's two offsets are each read once, and the same instants place
 * the line where the local clock says.
 */

afterEach(() => {
  vi.useRealTimers();
});

const INSTANTS = ['2026-01-14T13:50:00Z', '2026-07-15T13:50:00Z', '2026-07-15T23:05:00Z'];

/** The local wall clock, from the runtime's own time-zone data. */
function wallClock(at: Date): { text: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '';
  return { text: `${hour}:${minute}`, minutes: hour * 60 + Number(minute) };
}

function render(at: Date): HTMLElement {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.useFakeTimers();
  vi.setSystemTime(at);
  const config = buildConfig({
    view: 'grid',
    days_to_show: 1,
    time_24h: true,
    time_grid: { start_time: '00:00', end_time: '24:00' },
  });
  const days = EventUtils.groupEventsByDay([], config, false, 'en', 'grid');
  const container = document.createElement('div');
  litRender(
    Grid.renderGridGroupedEvents(
      days,
      ViewConfig.resolveEffectiveConfig(config, 'grid'),
      'en',
      undefined,
      null,
      at,
    ),
    container,
  );
  return container;
}

describe('the now pill under a zone off UTC', () => {
  it('runs under a zone whose January and July offsets differ', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  it.each(INSTANTS)('reads the local time at %s, where the line is placed', (iso) => {
    const at = new Date(iso);
    const container = render(at);
    const pill = container.querySelector('.grid-now-pill')?.textContent?.trim();
    const clock = wallClock(at);

    expect(pill?.replace(/[\u2066-\u2069]/g, '')).toBe(clock.text);
    expect(
      (container.querySelector('.grid-axis') as HTMLElement).style.getPropertyValue(
        '--calendar-card-grid-now-top',
      ),
    ).toBe(`${(clock.minutes / 1440) * 100}%`);
  });
});
