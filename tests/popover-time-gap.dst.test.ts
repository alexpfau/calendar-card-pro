/**
 * A time typed into a popover on the day a clock change skips an hour. Both popovers move it to the
 * first time that exists and show it moved before it is saved, but only once its field is left:
 * given back while the field was still being typed in, the next key went into the hour it moved to.
 * Chromium sends `change` with every key and Safari `input`, so a key-by-key test sends both. Run
 * under every DST project, each of which skips an hour once in 2026, found here rather than written
 * per zone: the Azores skip midnight itself.
 */

import { describe, expect, it, vi } from 'vitest';

import { pickEventDate } from './helpers/event-date-picker';
import { details, useMoveCard } from './helpers/todo-move-card';
import type * as Types from '../src/config/types';
import type { PopoverParams } from '../src/interaction/popover-model';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { startTime } from '../src/todos/popover';
import { localIso } from '../src/todos/writes';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * The first wall time of 2026 that does not exist here, on the half hour.
 *
 * @returns Its day and time as the fields hold them, the time it moves to, and that instant
 */
function skipped(): { date: string; time: string; moved: string; at: number } {
  for (let day = 0; day < 365; day += 1) {
    for (let minutes = 0; minutes < 24 * 60; minutes += 30) {
      const [hours, minute] = [Math.floor(minutes / 60), minutes % 60];
      const at = new Date(2026, 0, 1 + day, hours, minute);
      if (at.getHours() === hours && at.getMinutes() === minute) continue;
      const noon = new Date(2026, 0, 1 + day, 12);
      return {
        date: `${noon.getFullYear()}-${pad(noon.getMonth() + 1)}-${pad(noon.getDate())}`,
        time: `${pad(hours)}:${pad(minute)}`,
        moved: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
        at: at.getTime(),
      };
    }
  }
  throw new Error('No skipped hour in 2026');
}

/**
 * Types a time as a browser reports it, key by key: `input`, then the `change` Chromium sends with
 * it.
 *
 * @param field - The time field
 * @param value - What it holds now
 */
function typeTime(field: HTMLInputElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  field.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
}

describe('a time a clock change skips', () => {
  it('runs under a zone that skips an hour', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
    const gap = skipped();
    expect(gap.moved).not.toBe(gap.time);
  });

  it('is where Time turned on starts when it is the next full hour, or the current one', () => {
    const gap = skipped();
    // Half an hour before the clocks skip, on that day: the next full hour is skipped.
    expect(startTime(gap.date, gap.at - 30 * 60_000)).toBe(gap.moved);
    // A quarter past the skipped hour on a plain day, for a to-do due on the day it is skipped.
    const hour = Number(gap.time.slice(0, 2));
    expect(startTime(gap.date, new Date(2026, 0, 15, hour, 15).getTime())).toBe(gap.moved);
  });

  it('is kept as typed in a to-do’s details until the field is left, then shown moved', async () => {
    const gap = skipped();
    const { at, root, draw, press } = await details('b1');
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    await pickEventDate(root.querySelector<HTMLButtonElement>('.todo-due .date-field')!, gap.date);
    await draw();
    const timeSwitch = root.querySelectorAll<HTMLInputElement>('.todo-due input[role="switch"]')[1];
    timeSwitch.checked = true;
    timeSwitch.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    await draw();
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    typeTime(time, gap.time);
    await draw();
    expect(time.value).toBe(gap.time);
    time.dispatchEvent(new Event('blur'));
    await draw();
    expect(time.value).toBe(gap.moved);
    await press('Save');
    expect(
      at.fake.calls
        .filter((call) => call.message.service === 'update_item')
        .map((call) => call.message.service_data),
    ).toEqual([{ item: 'b1', due_datetime: localIso(gap.at) }]);
  });

  it('is kept as typed in an event’s times until the field is left, then shown moved', async () => {
    const gap = skipped();
    const [y, m, d] = gap.date.split('-').map(Number);
    const callWS = vi.fn(async (message: Record<string, unknown>) =>
      message.type === 'map_tiles/access_token' ? { token: 'tok' } : undefined,
    );
    const el = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
      hass?: Types.Hass;
      showDialog(params: PopoverParams): void;
      readonly updateComplete: Promise<boolean>;
    };
    const [dtstart, dtend] = [12, 13].map((hour) =>
      localIso(new Date(y, m - 1, d, hour).getTime()),
    );
    const callApi = async () => [
      { summary: 'Swim', uid: 'u-swim', start: { dateTime: dtstart }, end: { dateTime: dtend } },
    ];
    el.hass = { states: {}, callWS, callApi, localize: () => '' } as unknown as Types.Hass;
    el.showDialog({
      mode: 'event',
      calendarId: 'calendar.ben',
      entry: { summary: 'Swim', dtstart, dtend, uid: 'u-swim' },
      display: { title: 'Swim', location: '', description: '' },
      canEdit: true,
      canDelete: true,
      color: 'rgb(51, 102, 204)',
      calendars: [{ id: 'calendar.ben', name: 'Ben', color: 'rgb(51, 102, 204)' }],
      language: 'en',
      hour24: true,
      dark: false,
      updated: vi.fn(),
    } as PopoverParams);
    document.body.appendChild(el);
    await el.updateComplete;
    await el.updateComplete;
    const root = el.shadowRoot!;
    root.querySelector<HTMLButtonElement>('button.time')!.click();
    await el.updateComplete;
    const [start, end] = root.querySelectorAll<HTMLInputElement>('.time.open input[type="time"]');
    // The end first, then put back, so the start's move below keeps the hour the event had.
    typeTime(end, gap.time);
    await el.updateComplete;
    expect(end.value).toBe(gap.time);
    end.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(end.value).toBe(gap.moved);
    typeTime(end, '13:00');
    await el.updateComplete;
    typeTime(start, gap.time);
    await el.updateComplete;
    expect([start.value, root.querySelector('.foot .btn.primary')]).toEqual([gap.time, null]);
    start.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(start.value).toBe(gap.moved);
    root.querySelector<HTMLButtonElement>('.foot .btn.primary')!.click();
    const updates = () =>
      callWS.mock.calls
        .map(([message]) => message)
        .filter((message) => message.type === 'calendar/event/update');
    await vi.waitFor(() => expect(updates()).toHaveLength(1));
    expect(updates()[0].event).toMatchObject({
      dtstart: `${new Date(gap.at).toISOString().slice(0, 19)}Z`,
    });
  });

  // The start's time is taken as it is left, which moves the end, and the end takes focus before
  // the step that follows is drawn: the end holds the step of its new time, not of the old one.
  it('holds the end’s step for the time the start’s move gave it (issue #1123)', async () => {
    const gap = skipped();
    const [y, m, d] = gap.date.split('-').map(Number);
    const hour = Number(gap.time.slice(0, 2));
    const typed = `${pad(hour)}:47`;
    const startAt = new Date(y, m - 1, d, hour, 47);
    expect(startAt.getHours(), `${typed} is skipped`).not.toBe(hour);
    const endAt = new Date(startAt.getTime() + 3600_000);
    const el = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
      hass?: Types.Hass;
      showDialog(params: PopoverParams): void;
      readonly updateComplete: Promise<boolean>;
    };
    el.hass = {
      states: {},
      callWS: vi.fn(async () => undefined),
      localize: () => '',
    } as unknown as Types.Hass;
    el.showDialog({
      mode: 'event',
      calendarId: 'calendar.ben',
      entry: {
        summary: 'Swim',
        dtstart: localIso(new Date(y, m - 1, d, 12).getTime()),
        dtend: localIso(new Date(y, m - 1, d, 13).getTime()),
        uid: 'u-swim',
      },
      display: { title: 'Swim', location: '', description: '' },
      canEdit: true,
      canDelete: true,
      calendars: [{ id: 'calendar.ben', name: 'Ben', color: 'rgb(51, 102, 204)' }],
      language: 'en',
      hour24: true,
      dark: false,
      minuteStep: 5,
      updated: vi.fn(),
    } as PopoverParams);
    document.body.appendChild(el);
    await el.updateComplete;
    await el.updateComplete;
    const root = el.shadowRoot!;
    root.querySelector<HTMLButtonElement>('button.time')!.click();
    await el.updateComplete;
    const [start, end] = root.querySelectorAll<HTMLInputElement>('.time.open input[type="time"]');
    expect(end.getAttribute('step')).toBe('300');
    start.dispatchEvent(new Event('focus'));
    typeTime(start, typed);
    await el.updateComplete;
    // Tab: the start is left and the end takes focus, with no draw between.
    start.dispatchEvent(new Event('blur'));
    end.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    const clock = (at: Date) => `${pad(at.getHours())}:${pad(at.getMinutes())}`;
    expect([start.value, end.value, end.getAttribute('step')]).toEqual([
      clock(startAt),
      clock(endAt),
      '60',
    ]);
  });
});
