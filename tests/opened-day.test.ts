/**
 * A day opened inside the card (backlog item 772): where a press opens it, how it is paged and
 * left, what it shows and what ends it. Under every DST project too, since the day shown, the page
 * it comes back to and its hours are all counted in local days (`opened-day.dst.test.ts`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

answerNullForFocusElsewhere();
beforeEach(startDays);
afterEach(stopDays);

const OPENS = { day_tap_action: { action: 'open-day' } };

describe('a press on a day', () => {
  it.each([
    ['list', 'Thursday, March 19'],
    ['column', 'Thursday, March 19'],
    ['time_grid', 'Thursday, March 19'],
    ['month', 'Thursday, March 19'],
  ])('opens it from %s, and the way back leads to it there', async (view, heading) => {
    const card = await cardWithDays({ view, ...OPENS });
    expect(card.day()).toBeNull();

    await card.pressDate(19);
    expect(card.day()).toBe('2026-03-19');
    expect(card.heading()).toBe(heading);
    expect(card.focused()).toMatch(/toolbar-month-button/);
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
    // The switcher goes on marking the view behind.
    expect(card.marked()).toBe(card.markedAtStart);

    await card.click('.day-way-back');
    expect(card.day()).toBeNull();
    expect(card.heading()).toBe('March 2026');
    expect(card.focusedDay()).toBe('Thursday, March 19, 2026');
  });

  it('loads nothing for a day of the page it is on', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    const before = card.loads();
    await card.pressDate(19);
    await card.click('.day-way-back');
    expect(card.loads()).toBe(before);
  });

  it('opens the narrow month’s day by the date over its list, after a press selected it', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS }, 380);
    await card.pressDate(19);
    expect(card.day()).toBeNull();
    await card.click('.month-day-list-header');
    expect(card.day()).toBe('2026-03-19');
    expect(card.heading()).toBe('Thursday, March 19');
    await card.click('.day-way-back');
    expect(card.focused()).toMatch(/month-day-list-header/);
  });

  it('leaves the press to the card’s tap where that runs, and wins over it once written', async () => {
    const tap = { tap_action: { action: 'navigate', navigation_path: '/there' } };
    const written = await cardWithDays({ view: 'list', ...tap, ...OPENS });
    await written.pressDate(19);
    expect(written.day()).toBe('2026-03-19');
    expect(written.actions()).toEqual([]);
  });

  it('adds on the empty space and opens by the number where the day tap adds', async () => {
    const card = await cardWithDays({ view: 'month', day_tap_action: { action: 'add-event' } });
    const number = card.root.querySelectorAll<HTMLElement>('.day-opens-apart');
    expect(number).toHaveLength(42);
    await card.clickOn([...number].find((each) => each.textContent?.trim() === '19')!);
    expect(card.day()).toBe('2026-03-19');
  });

  it('opens the panel where it is asked for, which ends in Open Day', async () => {
    const card = await cardWithDays({ view: 'list', day_tap_action: { action: 'day-panel' } });
    await card.pressDate(19);
    expect(card.day()).toBeNull();
    const params = card.dialogs()[0];
    const open = params.source.openDay();
    expect(open.name).toBe('Open Day');
    open.run(true);
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    // A day that is open leads no further.
    expect(params.source.openDay()).toBeUndefined();
  });

  it('does nothing while the card is edited', async () => {
    const card = await cardWithDays({ view: 'list', ...OPENS });
    card.element.preview = true;
    await card.settle();
    await card.pressDate(19).catch(() => undefined);
    expect(card.day()).toBeNull();
    expect(card.dialogs()).toEqual([]);
  });
});

describe('the keyboard', () => {
  it('opens by Enter and lists by Space in a wide month, and by both on a date', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    card.date(19).focus();
    await card.key(' ');
    expect(card.day()).toBeNull();
    expect(card.dialogs()).toHaveLength(1);

    card.date(19).focus();
    await card.key('Enter');
    expect(card.day()).toBe('2026-03-19');

    await card.key('Escape');
    expect(card.day()).toBeNull();
    expect(card.focusedDay()).toBe('Thursday, March 19, 2026');

    const list = await cardWithDays({ view: 'list', ...OPENS });
    list.date(19).focus();
    await list.key(' ');
    expect(list.day()).toBe('2026-03-19');
  });

  it('leaves the day last opened by Escape with focus on nothing', async () => {
    const first = await cardWithDays({ view: 'list', ...OPENS });
    const second = await cardWithDays({ view: 'list', ...OPENS });
    await first.pressDate(18);
    await second.pressDate(19);
    (second.root.activeElement as HTMLElement).blur();
    const escape = () =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    escape();
    await second.settle();
    expect([first.day(), second.day()]).toEqual(['2026-03-18', null]);
    (second.root.activeElement as HTMLElement | null)?.blur();
    escape();
    await first.settle();
    expect(first.day()).toBeNull();
    expect(
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })),
    ).toBe(true);
  });

  it('says the view and its range once on the way back', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    const said = () => card.root.querySelector('.toolbar-range-text')!.textContent!.trim();
    const range = said();
    await card.pressDate(19);
    expect(said()).toBe('Thursday, March 19, 2026');
    await card.key('Escape');
    expect(said()).toBe(`Month, ${range}`);
    await card.click('.date-navigation-segment[aria-label="Next"]');
    expect(said()).not.toMatch(/^Month/);
  });
});

describe('paging an opened day', () => {
  it('moves by a day and comes back to the page of the day last shown', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(31);
    for (let day = 0; day < 8; day += 1) {
      await card.click('.date-navigation-segment[aria-label="Next"]');
    }
    expect(card.day()).toBe('2026-04-08');
    await card.click('.day-way-back');
    expect(card.heading()).toBe('April 2026');
    expect(card.focusedDay()).toBe('Wednesday, April 8, 2026');
  });

  it('goes home by the home button and stays open', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    await card.click('.date-navigation-segment:nth-child(2)');
    expect(card.day()).toBe('2026-03-16');
  });

  it('comes back to the last weekday for a Saturday a working week leaves out', async () => {
    const card = await cardWithDays({
      view: 'time_grid',
      days_to_show: 5,
      start_date: 'start_of_week',
      ...OPENS,
    });
    await card.pressDate(20);
    await card.click('.date-navigation-segment[aria-label="Next"]');
    expect(card.day()).toBe('2026-03-21');
    await card.click('.day-way-back');
    expect(card.focusedDay()).toBe('Friday, March 20, 2026');
  });
});

describe('what an opened day shows', () => {
  it('is the whole date, ended events and hours outside the configured ones included', async () => {
    const card = await cardWithDays({
      view: 'month',
      show_past_events: false,
      time_grid: { start_time: '09:00', end_time: '17:00' },
      ...OPENS,
    });
    await card.pressDate(16);
    const text = card.root.querySelector('.grid-container')!.textContent!;
    expect(text).toContain('Early run');
    expect(text).toContain('Late film');
    const hours = [...card.root.querySelectorAll('.grid-axis-label')].map((each) =>
      each.textContent!.trim(),
    );
    expect(hours[0]).toMatch(/^6/);
    expect(hours[hours.length - 1]).toMatch(/^2[23]/);
  });

  it('says that a day holds nothing', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(24);
    expect(card.root.querySelector('.day-empty')!.textContent!.trim()).toBe('No events');
  });

  it('says what the filter hides, with the way out, as the Day Panel does', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    card.element._calendarFilter.setAllCalendars(false);
    await card.settle();
    expect(card.root.textContent).toContain('Every calendar is hidden by the filter.');
    expect(card.day()).toBe('2026-03-19');
    await card.click('.calendars-hidden-show');
    expect(card.root.querySelector('.grid-container')!.textContent).toContain('Dentist');
  });

  it('keeps its date row, with the way back over it, on a card without a heading', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: { show: false }, ...OPENS });
    await card.pressDate(19);
    expect(card.root.querySelector('.day-way-back')!.textContent!.trim()).toBe('List');
    expect(card.root.querySelector('.grid-day-header .day')!.textContent!.trim()).toBe('19');
    expect(card.focused()).toMatch(/day-way-back/);
  });

  it('gives + the day shown', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    const date: Date = card.element._newEventDate();
    expect([date.getMonth(), date.getDate()]).toEqual([2, 19]);
  });
});

describe('the end of an opened day', () => {
  it('is another view, which opens at the day', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(26);
    await card.click('.view-switcher-segment');
    expect(card.day()).toBeNull();
    expect(card.element.effectiveView).toBe('list');
    expect(card.element._pages.pageRequested).toBe('2026-03-26');
  });

  it('is the marked view, pressed again', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(26);
    await card.click('.view-switcher-segment.selected');
    expect(card.day()).toBeNull();
    expect(card.element.effectiveView).toBe('month');
  });

  it('is another configuration, and leaving the page, but no move on it', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(26);
    const parent = card.element.parentElement!;
    card.element.remove();
    parent.append(card.element);
    await card.settle();
    expect(card.day()).toBe('2026-03-26');

    const here = location.href;
    history.pushState(null, '', '/elsewhere');
    card.element.remove();
    history.pushState(null, '', here);
    parent.append(card.element);
    await card.settle();
    expect(card.day()).toBeNull();

    await card.pressDate(26);
    card.element.setConfig({ ...card.config, title: 'Home' });
    await card.settle();
    expect(card.day()).toBeNull();
  });

  it('is a reset', async () => {
    const card = await cardWithDays({
      view: 'month',
      ...OPENS,
      toolbar: { show: true, navigation: true, view_switcher: true, reset: true },
    });
    await card.pressDate(26);
    expect(card.element._differsFromConfiguration).toBe(true);
    await card.click('.reset-button');
    expect(card.day()).toBeNull();
    expect(card.heading()).toBe('March 2026');
  });

  it('stores nothing', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    const before = card.stored();
    await card.pressDate(26);
    await card.click('.date-navigation-segment[aria-label="Next"]');
    await card.click('.day-way-back');
    expect(card.stored()).toEqual(before);
  });
});
