/**
 * A time chosen in a popover on the day a clock change skips an hour. The time picker doesn't offer
 * the hour, and moves one typed to the first time that exists, which the form shows before it is
 * saved. Run
 * under every DST project, each of which skips an hour once in 2026, found here rather than written
 * per zone: the Azores skip midnight itself.
 */

import { describe, expect, it, vi } from 'vitest';

import { pickEventDate } from './helpers/event-date-picker';
import {
  choicesOf,
  openTimePicker,
  pickTime,
  pressDone,
  typeInPicker,
} from './helpers/time-picker';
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

  it('is shown moved in a to-do’s details before it is saved', async () => {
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
    const time = root.querySelector<HTMLButtonElement>('.todo-due .time-field')!;
    await pickTime(time, gap.time);
    await draw();
    expect(time.value).toBe(gap.moved);
    await press('Save');
    expect(
      at.fake.calls
        .filter((call) => call.message.service === 'update_item')
        .map((call) => call.message.service_data),
    ).toEqual([{ item: 'b1', due_datetime: localIso(gap.at) }]);
  });

  it('is not offered for an event, and shown moved where it is typed', async () => {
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
    const start = root.querySelector<HTMLButtonElement>('.time-field')!;
    const picker = await openTimePicker(start);
    const [hour, minute] = gap.time.split(':').map(Number);
    const offered = choicesOf(picker, 'Hour').filter((choice) => !choice.disabled);
    expect(offered).toHaveLength(23);
    expect(offered.map((choice) => choice.textContent?.trim())).not.toContain(String(hour));
    const typed = await typeInPicker(picker, gap.time);
    // As typed while it is typed in: given back under the caret, the next key would go wrong.
    expect(typed.value).toBe(gap.time);
    typed.dispatchEvent(new Event('blur'));
    await picker.updateComplete;
    expect(typed.value).toBe(gap.moved.replace(/^0/, ''));
    expect(minute).toBe(0);
    await pressDone(picker);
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
});
