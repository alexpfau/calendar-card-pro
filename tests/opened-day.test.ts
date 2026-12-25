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
    ['grid', 'Thursday, March 19'],
    ['month', 'Thursday, March 19'],
  ])('opens it from %s, and the way back leads to it there', async (view, heading) => {
    const card = await cardWithDays({ view, ...OPENS });
    expect(card.element.effectiveView).toBe(view);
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
    const open = params.source.openDay!()!;
    expect(open.name).toBe('Open Day');
    open.run(true);
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    // A day that is open leads no further.
    expect(params.source.openDay!()!).toBeUndefined();
  });

  it('takes one tap, and the click and the second tap it still sends reach nothing', async () => {
    const card = await cardWithDays({ view: 'list', ...OPENS });
    const heard: string[] = [];
    const body = card.root.querySelector('ha-card')!;
    for (const type of ['pointerdown', 'click']) {
      body.addEventListener(type, () => heard.push(type));
    }
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
    const target = card.date(19);
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', pointer));
    await card.settle();
    expect(card.day()).toBe('2026-03-19');

    heard.length = 0;
    const event = card.root.querySelector<HTMLElement>('.grid-event')!;
    event.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    event.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    expect(heard).toEqual([]);
    // Assistive technology's own click counts no press, and is one of its own.
    event.dispatchEvent(new MouseEvent('click', { ...at, detail: 0 }));
    expect(heard).toEqual(['click']);

    await vi.advanceTimersByTimeAsync(400);
    event.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    event.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    expect(heard).toEqual(['click', 'pointerdown', 'click']);
  });

  it('is what a "+N" in the hours leads to, through the Day Panel', async () => {
    const grid = { view: 'grid', time_grid: { max_simultaneous_events: 1 } };
    const card = await cardWithDays({ ...grid, ...OPENS });
    const more = card.root.querySelector('button.grid-event-overflow-label')!;
    expect(more.getAttribute('aria-label')).toBe('+1 more, Saturday, March 21');
    await card.click('button.grid-event-overflow-label');
    expect(card.day()).toBeNull();
    expect(card.dialogs().slice(-1)[0].source.openDay).toBeTypeOf('function');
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

describe('a card in a column of its own that scrolls', () => {
  it('takes the column’s height, and scrolls the column rather than the page', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    const page = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const column = document.createElement('div');
    column.style.overflowY = 'auto';
    card.element.before(column);
    column.append(card.element);
    await card.settle();
    const body = card.root.querySelector<HTMLElement>('ha-card')!;
    Object.defineProperty(column, 'clientHeight', { value: 500 });
    Object.defineProperty(column, 'scrollHeight', { value: 2000 });
    Object.defineProperty(body, 'offsetHeight', { value: 2000 });
    vi.spyOn(column, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 60, 900, 500));
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -340, 900, 2000));

    await card.pressDate(19);
    expect(page).not.toHaveBeenCalled();
    expect(column.scrollTop).toBe(-408);
    expect(card.element._day._held).toBe(484);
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

  it('comes back to the month of the day paged to, and to the page a day was pressed on', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    // March's page shows April 1 too.
    await card.pressDate(31);
    await card.click('.date-navigation-segment[aria-label="Next"]');
    await card.click('.day-way-back');
    expect(card.heading()).toBe('April 2026');
    expect(card.focusedDay()).toBe('Wednesday, April 1, 2026');

    await card.pressDate(31);
    await card.click('.day-way-back');
    expect(card.heading()).toBe('April 2026');
    expect(card.focusedDay()).toBe('Tuesday, March 31, 2026');
  });

  it('holds back what is drawn while another day loads', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    const waiting: Array<() => void> = [];
    const load = card.element.hass.callApi;
    card.element.hass.callApi = async (...args: unknown[]) => {
      await new Promise<void>((resolve) => waiting.push(resolve));
      return load(...args);
    };
    card.element._day.showDay(new Date(2026, 5, 19));
    await card.settle();
    expect([card.day(), area.hasAttribute('inert')]).toEqual(['2026-03-19', true]);

    for (const go of waiting) go();
    await card.settle();
    expect([card.day(), area.hasAttribute('inert')]).toEqual(['2026-06-19', false]);
  });

  it('goes home by the home button and stays open', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    await card.click('.date-navigation-segment:nth-child(2)');
    expect(card.day()).toBe('2026-03-16');
  });

  it('comes back to the last weekday for a Saturday a working week leaves out', async () => {
    const card = await cardWithDays({
      view: 'grid',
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
