import { expect, it, onTestFinished } from 'vitest';

import { EVENT_POPOVER_TAG, EventPopover } from '../src/rendering/event-popover';
import { getLocalDateKey } from '../src/utils/dates';

it('keeps the end clock time when the start-date input moves an event across a clock change', async () => {
  const atTen = (day: number) => new Date(2026, 0, day, 10);
  const crossing = Array.from({ length: 364 }, (_, i) => i + 1).find(
    (day) => atTen(day).getTimezoneOffset() !== atTen(day + 1).getTimezoneOffset(),
  );
  expect(crossing).toBeDefined();
  const day = crossing!;
  const start = atTen(day + 7);
  const end = atTen(day + 8);
  expect(start.getTimezoneOffset()).toBe(end.getTimezoneOffset());

  const calendar = { id: 'calendar.ben', name: 'Ben', color: 'blue' };
  const popover = document.createElement(EVENT_POPOVER_TAG) as EventPopover;
  popover.showDialog({
    mode: 'event',
    calendarId: calendar.id,
    entry: { uid: 'swim', summary: 'Swim', dtstart: start.toISOString(), dtend: end.toISOString() },
    display: { title: 'Swim', location: '', description: '' },
    canEdit: true,
    canDelete: false,
    color: calendar.color,
    calendars: [calendar],
    language: 'en',
    hour24: true,
    dark: false,
    updated: () => undefined,
  });
  document.body.appendChild(popover);
  onTestFinished(() => popover.remove());
  await popover.updateComplete;

  const root = popover.shadowRoot!;
  root.querySelector<HTMLButtonElement>('button.time')!.click();
  await popover.updateComplete;
  const [startDate, endDate] = root.querySelectorAll<HTMLInputElement>('input[type="date"]');
  startDate.value = getLocalDateKey(atTen(day));
  startDate.dispatchEvent(new Event('input'));
  await popover.updateComplete;

  expect(endDate.value).toBe(getLocalDateKey(atTen(day + 1)));
  expect(root.querySelectorAll<HTMLInputElement>('input[type="time"]')[1].value).toBe('10:00');
});
