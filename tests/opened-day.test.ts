/**
 * A day opened inside the card (backlog item 772): where a press opens it, how it is paged and
 * left, what it shows and what ends it. Under every DST project too, since the day shown, the page
 * it comes back to and its hours are all counted in local days (`opened-day.dst.test.ts`).
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { type DayEvents, cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { holdView } from './helpers/relay-held';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import * as EventUtils from '../src/utils/events';
import * as GridModel from '../src/utils/grid';
import { SERVER_ZONE, setZoneImporter } from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';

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
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

describe('a press on a day', () => {
  it.each(['list', 'column', 'grid', 'month'])(
    'opens it from %s, and the way back leads to it there',
    async (view) => {
      const card = await cardWithDays({ view, ...OPENS });
      expect(card.element.effectiveView).toBe(view);
      expect(card.day()).toBeNull();

      await card.pressDate(19);
      expect(card.day()).toBe('2026-03-19');
      expect(card.heading()).toBe('March 2026');
      expect(card.focused()).toMatch(/toolbar-month-button/);
      expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
      // The switcher goes on marking the view behind.
      expect(card.marked()).toBe(card.markedAtStart);

      await card.click('.day-way-back');
      expect(card.day()).toBeNull();
      expect(card.heading()).toBe('March 2026');
      expect(card.focusedDay()).toBe('Thursday, March 19, 2026');
    },
  );

  it.each(['list', 'column', 'grid', 'month'])(
    'opens it from %s on a card that writes nothing of a day’s tap',
    async (view) => {
      const card = await cardWithDays({ view });
      await card.pressDate(19);
      expect(card.day()).toBe('2026-03-19');
    },
  );

  it('stays the card’s where its own tap runs something, or a day’s is turned off', async () => {
    const tap = { action: 'navigate', navigation_path: '/there' };
    const tapped = await cardWithDays({ view: 'list', tap_action: tap });
    expect(() => tapped.date(19)).toThrow('no control');
    const off = await cardWithDays({ view: 'list', day_tap_action: { action: 'none' } });
    expect(() => off.date(19)).toThrow('no control');
  });

  it('finds Grid’s events as they lay, one over another, on the way back', async () => {
    const card = await cardWithDays(
      {
        view: 'grid',
        scroll: 'off',
        time_grid: { start_time: '08:00', end_time: '18:00' },
        ...OPENS,
      },
      900,
      [
        [18, 9, 11, 'Workshop'],
        [18, 9.5, 11, 'Call'],
      ],
    );
    // The ten hours are drawn lower in the opened day than in the week.
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() =>
      card.day() ? 520 : 585,
    );
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-scale-probe')
        ? ({ fontSize: '14px', height: '3px' } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    onTestFinished(() => void vi.restoreAllMocks());
    const laid = () =>
      [...card.root.querySelectorAll('.grid-event')].map(
        (event) => event.getAttribute('style')?.match(/inset-inline-start: ?calc\((\d+)%/)?.[1],
      );
    const before = laid();
    expect(before).toEqual(['0', '6']);

    await card.pressDate(18);
    expect(laid()).toEqual(['0', '50']);
    await card.click('.day-way-back');
    expect(laid()).toEqual(before);
    // Nor does the next measurement move them.
    card.element.requestUpdate();
    await card.settle();
    expect(laid()).toEqual(before);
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
    expect(card.heading()).toBe('March 2026');
    await card.click('.day-way-back');
    expect(card.focused()).toMatch(/month-day-list-header/);
  });

  it.each([true, false, null])(
    'keeps the same month title ink on both legs with navigation %s (null hides the toolbar)',
    async (navigation) => {
      const card = await cardWithDays({
        view: 'month',
        ...OPENS,
        toolbar: {
          show: navigation !== null,
          navigation: navigation === true,
          view_switcher: navigation !== null,
        },
      });
      const ink = () => card.root.querySelector('.toolbar-month-text');
      const before = ink();
      // Without a toolbar the card draws no date of its own, before or after.
      expect(before?.textContent?.trim() ?? null).toBe(navigation === null ? null : 'March 2026');
      await card.pressDate(19);
      expect(ink()).toBe(before);
      expect(card.root.querySelector('.content-container')?.getAttribute('aria-label')).toContain(
        'Thursday, March 19, 2026',
      );
      await card.click('.day-way-back');
      expect(ink()).toBe(before);
    },
  );

  it('names the date of a configured Day grid without its week row or toolbar', async () => {
    const card = await cardWithDays({
      view: 'grid',
      time_grid: { mode: 'day' },
      toolbar: { show: false },
    });
    expect(card.root.querySelector('.week-row')).toBeNull();
    expect(card.heading()).toBeUndefined();
    expect(card.root.querySelector('.content-container')?.getAttribute('aria-label')).toContain(
      'Monday, March 16, 2026',
    );
  });

  describe('on the day a narrow month has selected already', () => {
    const narrow = (rest: Record<string, unknown>) => cardWithDays({ view: 'month', ...rest }, 380);
    const later = () => vi.advanceTimersByTimeAsync(500);

    it.each([
      ['at once', 0],
      ['later', 2000],
    ])('opens the day, %s after the press that selected it', async (_when, wait) => {
      const card = await narrow({});
      await card.pressDate(19);
      expect([card.day(), card.dialogs()]).toEqual([null, []]);
      expect(card.root.querySelector('.month-selected')!.getAttribute('aria-label')).toContain(
        'March 19',
      );
      if (wait) await vi.advanceTimersByTimeAsync(wait);
      await card.pressDate(19);
      expect(card.day()).toBe('2026-03-19');
      await later();
      await card.click('.day-way-back');
      // Another day is selected first, however soon.
      await card.pressDate(20);
      expect(card.day()).toBeNull();
    });

    it('keeps a third tap as soon off the day a double tap opened', async () => {
      const card = await narrow({});
      await card.pressDate(19);
      await card.pressDate(19);
      expect(card.day()).toBe('2026-03-19');
      const heard: string[] = [];
      card.root.querySelector('ha-card')!.addEventListener('click', () => heard.push('click'));
      const third = card.root.querySelector<HTMLElement>('.content-container')!;
      // `clickOn` lets 350 ms pass after each press.
      await card.clickOn(third);
      await card.clickOn(third);
      expect(heard).toEqual([]);
      await later();
      await card.clickOn(third);
      expect(heard).toEqual(['click']);
    });

    it('opens the day the month came up with, on the first press', async () => {
      const card = await narrow({});
      await card.pressDate(16);
      expect(card.day()).toBe('2026-03-16');
    });

    it('runs what it is set to once, however many quick taps follow', async () => {
      const go = { action: 'navigate', navigation_path: '/trip/{date}' };
      const card = await narrow({ day_tap_action: go });
      for (let tap = 0; tap < 3; tap += 1) await card.pressDate(16);
      expect(card.actions()).toHaveLength(1);
      await later();
      await card.pressDate(16);
      expect(card.actions()).toHaveLength(2);
    });

    it('takes no key for the first half of a double tap', async () => {
      const card = await narrow({});
      card.date(16).focus();
      await card.key('Enter');
      expect(card.day()).toBeNull();
      await card.pressDate(16);
      expect(card.day()).toBe('2026-03-16');
    });

    it('does nothing where the author turned a day’s tap off', async () => {
      const card = await narrow({ day_tap_action: { action: 'none' } });
      await card.pressDate(19);
      await later();
      await card.pressDate(19);
      expect([card.day(), card.dialogs(), card.actions()]).toEqual([null, [], []]);
    });

    it('opens the panel where a day’s tap is the panel', async () => {
      const card = await narrow({ day_tap_action: { action: 'day-panel' } });
      await card.pressDate(19);
      expect(card.dialogs()).toEqual([]);
      await later();
      await card.pressDate(19);
      expect([card.day(), card.dialogs().length]).toEqual([null, 1]);
    });

    it('opens the day where a day’s tap adds, as the date over the list does', async () => {
      const card = await narrow({ day_tap_action: { action: 'add-event' } });
      await card.pressDate(19);
      await later();
      await card.pressDate(19);
      expect([card.day(), card.dialogs()]).toEqual(['2026-03-19', []]);
    });

    it('selects it again from the keyboard, as before', async () => {
      const card = await narrow({});
      await card.pressDate(19);
      await later();
      card.date(19).focus();
      for (const key of ['Enter', ' ']) {
        await card.key(key);
        expect([card.day(), card.dialogs()]).toEqual([null, []]);
      }
    });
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

  it('keeps the second tap of a double tap off the panel that came up under it', async () => {
    const card = await cardWithDays({ view: 'list', day_tap_action: { action: 'day-panel' } });
    await card.pressDate(19);
    const panel = document.createElement(DAY_PANEL_TAG) as HTMLElement & {
      hass: unknown;
      showDialog(params: unknown): void;
    };
    panel.hass = card.element.hass;
    panel.showDialog(card.dialogs()[0]);
    document.body.append(panel);
    await card.settle();
    const rows = panel.shadowRoot!.querySelector('.day-panel-rows')!;
    let heard = 0;
    rows.addEventListener('click', () => (heard += 1));
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const press = () =>
      rows.dispatchEvent(
        new PointerEvent('pointerdown', { ...at, pointerId: 1, isPrimary: true, button: 0 }),
      );
    const click = (detail = 1) => rows.dispatchEvent(new MouseEvent('click', { ...at, detail }));
    press();
    click(0);
    expect(heard).toBe(1);
    click();
    expect(heard).toBe(1);
    // A third as soon is one more of them. One that scrolled instead sends no click, and leaves a
    // later tap alone.
    press();
    await vi.advanceTimersByTimeAsync(400);
    press();
    click();
    expect(heard).toBe(1);
    press();
    await vi.advanceTimersByTimeAsync(600);
    press();
    click();
    expect(heard).toBe(2);
    panel.remove();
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

    // One more tap as soon after that belongs to the same run, and so does its click.
    await vi.advanceTimersByTimeAsync(250);
    event.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    await vi.advanceTimersByTimeAsync(900);
    event.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    expect(heard).toEqual(['click']);

    event.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    event.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    expect(heard).toEqual(['click', 'pointerdown', 'click']);
  });

  // A browser sends a tap's mouse events and click up to 80 ms after it, by then to what the opened
  // day has under the finger.
  const OPENINGS: ReadonlyArray<readonly [string, Record<string, unknown>, number, string?]> = [
    ['the day a narrow month has selected', { view: 'month' }, 380],
    ['the date over its list', { view: 'month' }, 380, '.month-day-list-header'],
    ['a wide month’s day', { view: 'month' }, 900],
    ['List’s date', { view: 'list' }, 900],
    ['Day Cards’ date', { view: 'column' }, 900],
    ['Grid’s date', { view: 'grid' }, 900],
    [
      'a date in the list beside a month',
      { config_version: 8, view: 'month', month: { mode: 'day_list', scroll: 'on' } },
      1000,
      '[data-day="2026-03-16"] .month-day-list-header',
    ],
  ];
  it.each(
    OPENINGS.flatMap(([name, over, width, selector]) =>
      ['touch', 'mouse', 'pen'].map((pointerType) => ({
        name,
        over,
        width,
        selector,
        pointerType,
      })),
    ),
  )('keeps the late click of a $pointerType on $name off the day it opens', async (opening) => {
    const { over, width, selector, pointerType } = opening;
    const events: DayEvents = [[16, 9, 11, 'Workshop']];
    const card = await cardWithDays({ ...over, start_date: '2026-03-16' }, width, events);
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType };
    const target = selector ? card.root.querySelector<HTMLElement>(selector)! : card.date(16);
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', pointer));
    await vi.advanceTimersByTimeAsync(80);
    await card.settle();
    expect(card.day()).toBe('2026-03-16');

    const event = () => card.root.querySelector<HTMLElement>('.grid-event')!;
    event().dispatchEvent(new MouseEvent('mousedown', { ...at, detail: 1 }));
    event().dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    await card.settle();
    expect(card.dialogs()).toEqual([]);
    // The next press is one of its own.
    await vi.advanceTimersByTimeAsync(250);
    await card.clickOn(event());
    expect(card.dialogs()).toHaveLength(1);
  });

  it.each(['list', 'grid', 'month'])(
    'keeps its click from a link around the card, in %s, where the panel opens instead too',
    async (view) => {
      for (const low of [false, true]) {
        const card = await cardWithDays({ view, card_height: '140px' });
        const area = card.root.querySelector<HTMLElement>('.content-container')!;
        Object.defineProperty(area, 'clientHeight', { value: low ? 90 : 600 });
        const link = document.createElement('a');
        link.href = '#linked';
        const heard: boolean[] = [];
        link.addEventListener('click', (ev) => heard.push(ev.defaultPrevented));
        card.element.replaceWith(link);
        link.append(card.element);
        await card.settle();

        const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
        const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
        const press = async (target: HTMLElement) => {
          target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
          target.dispatchEvent(new PointerEvent('pointerup', pointer));
          // The card holds the pointer, so the browser aims the click at the card itself.
          const click = new MouseEvent('click', { ...at, detail: 1 });
          card.root.querySelector('ha-card')!.dispatchEvent(click);
          // A month that opens a day has its next draw wait for a frame (`Relay.held`).
          await vi.advanceTimersByTimeAsync(50);
          await card.settle();
          return click.defaultPrevented;
        };
        expect(await press(card.date(19))).toBe(true);
        expect(heard).toEqual([]);
        expect(card.day()).toBe(low ? null : '2026-03-19');
        expect(card.dialogs()).toHaveLength(low ? 1 : 0);

        // What is no day keeps its click, which the link follows.
        await vi.advanceTimersByTimeAsync(1000);
        await press(card.root.querySelector<HTMLElement>('ha-card')!);
        expect(heard).toEqual([false]);
        link.remove();
        card.dialogs().length = 0;
        await stopDays();
        startDays();
      }
    },
  );

  it('is what a "+N" in the hours leads to, through the Day Panel', async () => {
    const grid = { view: 'grid', time_grid: { max_simultaneous_events: 1 } };
    const card = await cardWithDays({ ...grid, ...OPENS });
    const more = card.root.querySelector('button.grid-event-overflow-label')!;
    expect(more.getAttribute('aria-label')).toBe('+1 more, Saturday, March 21');
    await card.click('button.grid-event-overflow-label');
    expect(card.day()).toBeNull();
    expect(card.dialogs().slice(-1)[0].source.openDay).toBeTypeOf('function');
  });

  it('lays a day’s blocks out once a render, whoever asks what they are', async () => {
    const laid = vi.spyOn(GridModel, 'layoutCascade');
    const card = await cardWithDays({ view: 'grid', event_tap_action: { action: 'none' } });
    const days = card.root.querySelectorAll('.grid-day-body').length;
    laid.mockClear();
    card.element.requestUpdate();
    await card.settle();
    expect(laid.mock.calls.length).toBeLessThanOrEqual(days);
    laid.mockRestore();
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

  it.each(['list', 'column', 'grid'])(
    'puts focus on a date nothing happens on, this once: %s',
    async (view) => {
      const nothing = { day_tap_action: { action: 'none' }, toolbar: { show: false } };
      const card = await cardWithDays({ view, ...nothing });
      card.element._day.openDay(new Date(2026, 2, 19), true);
      await card.settle();
      await card.key('Escape');
      const date = card.root.activeElement as HTMLElement;
      expect(date.className).toMatch(/date-column|day-header/);
      expect(date.textContent).toContain('19');
      expect(date.getAttribute('tabindex')).toBe('-1');
      date.blur();
      expect(date.hasAttribute('tabindex')).toBe(false);
    },
  );

  it('comes back to the day on screen while another one loads', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    card.element.hass.callApi = () => new Promise(() => {});
    card.element._day.showDay(new Date(2026, 7, 19));
    await card.settle();
    await card.key('Escape');
    expect(card.day()).toBeNull();
    expect(card.heading()).toBe('March 2026');
    expect(card.focusedDay()).toBe('Thursday, March 19, 2026');
  });

  it('says the view and its range once on the way back', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    const said = () => card.root.querySelector('.toolbar-range-text')!.textContent!.trim();
    const range = said();
    await card.pressDate(19);
    expect(said()).toBe('Thursday, March 19, 2026, Day');
    await card.key('Escape');
    expect(said()).toBe(`Month, ${range}`);
    await card.click('.date-navigation-segment[aria-label="Next"]');
    expect(said()).not.toMatch(/^Month/);
  });
});

describe('a finger’s press', () => {
  const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
  const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
  const lift = (target: HTMLElement) => {
    target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    target.dispatchEvent(new PointerEvent('pointerup', pointer));
  };

  it('leaves the next finger’s press whole, since its own end reaches nothing it drew over', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    lift(card.date(19));
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    const next = new Event('touchend', { bubbles: true, composed: true, cancelable: true });
    card.root.querySelector('.day-way-back')!.dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });

  it('keeps the second press of a double tap on the way back off the month’s name', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    const back = card.root.querySelector<HTMLElement>('.day-way-back')!;
    back.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
    back.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
    await card.settle();
    expect(card.day()).toBeNull();
    const name = card.root.querySelector<HTMLElement>('.toolbar-month-button')!;
    const second = [
      new PointerEvent('pointerdown', { ...pointer, buttons: 1 }),
      new MouseEvent('mousedown', { ...at, detail: 1 }),
      new MouseEvent('click', { ...at, detail: 1 }),
    ];
    for (const event of second) name.dispatchEvent(event);
    expect(second.map((event) => event.defaultPrevented)).toEqual([true, true, true]);
  });
});

describe('the dashboard', () => {
  /** A card whose top the page has scrolled to -100 px, opened and left; where it stands each time. */
  const visit = async (meanwhile: (scroll: (by: number) => void) => void = () => {}) => {
    const card = await cardWithDays({ view: 'list', ...OPENS });
    let top = -100;
    const scroll = (by: number) => {
      top -= by;
    };
    vi.spyOn(window, 'scrollBy').mockImplementation(((to: ScrollToOptions) =>
      scroll(to.top ?? 0)) as typeof window.scrollBy);
    const body = card.root.querySelector<HTMLElement>('ha-card')!;
    Object.defineProperty(body, 'offsetHeight', { value: 400 });
    vi.spyOn(body, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, top, 900, 400));
    await card.pressDate(19);
    const open = top;
    meanwhile(scroll);
    await card.key('Escape');
    return [open, top];
  };

  it('goes back where it was as the day closes, once opening it moved it', async () => {
    const [open, closed] = await visit();
    expect(open).toBeGreaterThanOrEqual(0);
    expect(closed).toBe(-100);
  });

  it('stays where the reader moved it since', async () => {
    const [open, closed] = await visit((scroll) => scroll(30));
    expect(closed).toBe(open - 30);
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

  it('puts the events area back where it was scrolled, and brings another day into it', async () => {
    const card = await cardWithDays({ view: 'grid', ...OPENS });
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    const place = Element.prototype.getBoundingClientRect;
    // A date the scroll has taken partly out of the area, above its top.
    let top = 60;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === area) return new DOMRect(0, 100, 900, 400);
      if (this.matches('.day-add-button')) return new DOMRect(0, top, 100, 40);
      return place.call(this);
    });
    const at = () => card.root.querySelector<HTMLElement>('.content-container')!.scrollTop;
    area.scrollTop = 53;
    await card.pressDate(19);
    await card.click('.day-way-back');
    expect(at()).toBe(53);

    // Nor where a deeper scroll leaves the header over the screen until it is pinned again.
    top = -130;
    const brought = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: brought,
    });
    area.scrollTop = 190;
    await card.pressDate(19);
    await card.click('.day-way-back');
    expect(at()).toBe(190);
    expect(brought).not.toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    top = 60;
    area.scrollTop = 53;

    await card.pressDate(19);
    await card.click('.date-navigation-segment[aria-label="Next"]');
    await card.click('.day-way-back');
    expect(at()).toBe(13);
    vi.restoreAllMocks();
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

  it('draws the hours of a day outside the events held at once, and says when its own are in', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    const waiting: Array<() => void> = [];
    const load = card.element.hass.callApi;
    card.element.hass.callApi = async (...args: unknown[]) => {
      await new Promise<void>((resolve) => waiting.push(resolve));
      return load(...args);
    };
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    const drawn = () => [
      card.day(),
      card.heading(),
      card.root.querySelector('.day-loads')?.textContent?.trim() ?? null,
      card.root.querySelectorAll('.grid-day-body').length,
      card.root.querySelectorAll('.day-empty').length,
      card.root.querySelector('.page-pending') !== null,
    ];
    // No word that the day is empty before that is known, and nothing dimmed.
    expect(drawn()).toEqual([
      '2026-09-14',
      'September 2026',
      'Loading calendar events...',
      1,
      0,
      false,
    ]);

    for (const go of waiting) go();
    await card.settle();
    expect(drawn()).toEqual(['2026-09-14', 'September 2026', null, 1, 1, false]);
  });

  it('keeps a far day opened from Year waiting until every calendar has answered', async () => {
    const card = await cardWithDays({ view: 'year', ...OPENS, entities: [ANNA, BEN] });
    const held: Array<[string, () => void]> = [];
    const at = (hour: number) => new Date(2026, 8, 14, hour).toISOString();
    card.element.hass.callApi = async (_method: string, path: string) => {
      const id = path.includes(BEN) ? BEN : ANNA;
      await new Promise<void>((resolve) => held.push([id, resolve]));
      // Anna's call first; then Ben's trips, which add a row over the hours.
      return id === ANNA
        ? [{ uid: 'a', summary: 'Call', start: { dateTime: at(10) }, end: { dateTime: at(11) } }]
        : [1, 2, 3].map((n) => ({
            uid: `b${n}`,
            summary: `Trip ${n}`,
            start: { date: '2026-09-14' },
            end: { date: '2026-09-15' },
          }));
    };
    const answer = async (id: string) => {
      for (const [, go] of held.filter(([each]) => each === id)) go();
      await card.settle();
    };
    const waits = () => [
      card.root.querySelector('.day-loads') !== null,
      card.root.querySelectorAll('.grid-day-body').length,
    ];
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    expect(waits()).toEqual([true, 1]);
    await answer(ANNA);
    expect(card.element._pagePartial).toBe(true);
    expect(waits()).toEqual([true, 1]);
    await answer(BEN);
    expect(waits()).toEqual([false, 1]);
  });

  const WAITS_CONFIG = {
    entities: [ANNA, BEN],
    days_to_show: 7,
    first_day_of_week: 'monday',
    toolbar: { show: true, navigation: true, view_switcher: true },
    view: 'year',
    ...OPENS,
  };
  type Mounted = Awaited<ReturnType<typeof cardWithDays>>['element'];
  it.each<[string, (card: Mounted) => void, 'waits' | 'closes']>([
    ['a scheduled refresh', (card) => void card.updateEvents('cache'), 'waits'],
    [
      'reconnecting',
      (card) => {
        const parent = card.parentNode as ParentNode;
        card.remove();
        parent.append(card);
      },
      'waits',
    ],
    [
      'a change of time zone',
      (card) => {
        const shipped = SERVER_ZONE.enabled;
        SERVER_ZONE.enabled = true;
        setZoneImporter(() => Promise.resolve(ZoneModule));
        onTestFinished(() => {
          SERVER_ZONE.enabled = shipped;
          setZoneImporter(undefined);
        });
        card.hass = {
          ...card.hass,
          locale: { ...card.hass.locale, time_zone: 'server' },
          config: { ...card.hass.config, time_zone: 'Pacific/Honolulu' },
        };
      },
      'waits',
    ],
    [
      'a configuration that loads again',
      (card) => card.setConfig({ ...WAITS_CONFIG, refresh_interval: 45 }),
      'closes',
    ],
    [
      'a calendar edited in place',
      (card) =>
        card.setConfig({ ...WAITS_CONFIG, entities: [{ entity: ANNA, color: 'red' }, BEN] }),
      'closes',
    ],
  ])(
    'keeps a far day waiting through %s while a calendar has not answered',
    async (_, replace, then) => {
      const card = await cardWithDays(WAITS_CONFIG);
      const held: Array<[string, () => void]> = [];
      const at = (hour: number) => new Date(2026, 8, 14, hour).toISOString();
      card.element.hass.callApi = async (_method: string, path: string) => {
        const id = path.includes(BEN) ? BEN : ANNA;
        await new Promise<void>((resolve) => held.push([id, resolve]));
        return id === ANNA
          ? [{ uid: 'a', summary: 'Call', start: { dateTime: at(10) }, end: { dateTime: at(11) } }]
          : [
              {
                uid: 'b',
                summary: 'Trip',
                start: { date: '2026-09-14' },
                end: { date: '2026-09-15' },
              },
            ];
      };
      const answer = async (id: string) => {
        for (const [, go] of held.filter(([each]) => each === id)) go();
        await card.settle();
      };
      const waits = () => [
        card.root.querySelector('.day-loads') !== null,
        card.root.querySelectorAll('.grid-day-body').length,
      ];
      card.element._day.openDay(new Date(2026, 8, 14));
      await card.settle();
      await answer(ANNA);
      expect(waits()).toEqual([true, 1]);
      const asked = card.element._eventRequestGeneration;
      replace(card.element);
      await card.settle();
      card.element.requestUpdate();
      await card.settle();
      if (then === 'closes') {
        // A new configuration closes the day, so there is nothing left to wait for or to draw.
        expect(card.day()).toBeNull();
        expect(waits()).toEqual([false, 0]);
        await answer(ANNA);
        await answer(BEN);
        expect(card.day()).toBeNull();
        return;
      }
      expect(card.day()).toBe('2026-09-14');
      // A request of its own replaced the one out, and the wait carried over to it.
      expect(card.element._eventRequestGeneration).toBeGreaterThan(asked);
      expect(waits()).toEqual([true, 1]);
      await answer(ANNA);
      await answer(BEN);
      expect(waits()).toEqual([false, 1]);
    },
  );

  it('draws a held day at once, left for while a far one still waits', async () => {
    const card = await cardWithDays(WAITS_CONFIG);
    const held: Array<[string, () => void]> = [];
    const at = (hour: number) => new Date(2026, 8, 14, hour).toISOString();
    const answers = card.element.hass.callApi;
    let holding = true;
    card.element.hass.callApi = async (method: string, path: string) => {
      if (!holding) return answers(method, path);
      const id = path.includes(BEN) ? BEN : ANNA;
      await new Promise<void>((resolve) => held.push([id, resolve]));
      return [
        { uid: 'a', summary: 'Call', start: { dateTime: at(10) }, end: { dateTime: at(11) } },
      ];
    };
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    for (const [, go] of held.filter(([id]) => id === ANNA)) go();
    await card.settle();
    expect(card.element._pagePartial).toBe(true);
    expect(card.root.querySelector('.day-loads')).not.toBeNull();
    holding = false;
    card.element._day.openDay(new Date(2026, 2, 19));
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    expect(card.root.querySelector('.day-loads')).toBeNull();
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
    for (const [, go] of held) go();
    await card.settle();
  });

  /** A card of two calendars whose answers are held until each is released, as they came. */
  async function heldCard() {
    const card = await cardWithDays(WAITS_CONFIG);
    const held: Array<[string, () => void]> = [];
    card.element.hass.callApi = async (_method: string, path: string) => {
      const id = path.includes(BEN) ? BEN : ANNA;
      const from = new URLSearchParams(path.split('?')[1]).get('start') ?? '';
      await new Promise<void>((resolve) => held.push([id, resolve]));
      const day = from.slice(0, 7) === '2026-11' ? '2026-12-14' : '2026-09-14';
      return id === ANNA
        ? [
            {
              uid: `a${day}`,
              summary: 'Call',
              start: { dateTime: `${day}T10:00:00Z` },
              end: { dateTime: `${day}T11:00:00Z` },
            },
          ]
        : [{ uid: `b${day}`, summary: 'Trip', start: { date: day }, end: { date: day } }];
    };
    /** Releases what is held of a calendar, from the `since`th call on. */
    const answer = async (id: string, since = 0) => {
      for (const [, go] of held.slice(since).filter(([each]) => each === id)) go();
      await card.settle();
    };
    const waits = () => [
      card.root.querySelector('.day-loads') !== null,
      card.root.querySelectorAll('.grid-day-body').length,
    ];
    return { card, held, answer, waits };
  }

  it('keeps waiting on the last day of a window through a change of time zone', async () => {
    const { card, answer, waits } = await heldCard();
    const shipped = SERVER_ZONE.enabled;
    SERVER_ZONE.enabled = true;
    setZoneImporter(() => Promise.resolve(ZoneModule));
    onTestFinished(() => {
      SERVER_ZONE.enabled = shipped;
      setZoneImporter(undefined);
    });
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    await answer(ANNA);
    card.element._day.openDay(new Date(2026, 9, 11));
    await card.settle();
    expect(waits()).toEqual([true, 1]);
    card.element.hass = {
      ...card.element.hass,
      locale: { ...card.element.hass.locale, time_zone: 'server' },
      config: { ...card.element.hass.config, time_zone: 'Pacific/Honolulu' },
    };
    await card.settle();
    await answer(ANNA);
    expect(card.day()).toBe('2026-10-11');
    expect(waits()).toEqual([true, 1]);
    await answer(BEN);
    expect(waits()).toEqual([false, 1]);
  });

  type Held = Awaited<ReturnType<typeof heldCard>>['card'];
  it.each([
    [
      'the next day comes',
      async (card: Held) => card.element._day.slideToDay(new Date(2026, 8, 15)),
    ],
    ['the card goes', async (card: Held) => card.element.remove()],
    ['the day is left', async (card: Held) => card.element._day.leaveDay()],
  ])('ends the fade of the events that came in as %s', async (_when, act) => {
    const fades: Array<{ on: Element; ended: boolean }> = [];
    const proto = HTMLElement.prototype as { animate?: unknown };
    proto.animate = function (this: Element) {
      const fade = { on: this, ended: false };
      fades.push(fade);
      return { cancel: () => (fade.ended = true), finished: new Promise(() => undefined) };
    };
    onTestFinished(() => void delete proto.animate);
    const { card, answer } = await heldCard();
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    await answer(ANNA);
    await answer(BEN);
    const fade = fades.reverse().find(({ on }) => on.matches('.event'))!;
    expect(fade).toMatchObject({ ended: false });
    await act(card);
    await card.settle();
    expect(fade.ended).toBe(true);
  });

  it.each(['every calendar', 'the first one'])(
    'adds nothing to a day on its way in, though %s has answered',
    async (who) => {
      const { card, answer } = await heldCard();
      const events = () => card.root.querySelectorAll('.event, .grid-banner').length;
      card.element._day.openDay(new Date(2026, 8, 14));
      await card.settle();
      const comesIn = holdView(card.element);
      await answer(ANNA);
      if (who === 'every calendar') await answer(BEN);
      await vi.advanceTimersByTimeAsync(500);
      expect([events(), card.element._day.dayLoads]).toEqual([0, true]);
      comesIn();
      await card.settle();
      expect(events()).toBeGreaterThan(0);
      expect(card.element._day.dayLoads).toBe(who !== 'every calendar');
      await answer(BEN);
      expect(card.element._day.dayLoads).toBe(false);
    },
  );

  it('waits on a far day of another window, chosen while the first still loads', async () => {
    const { card, held, answer, waits } = await heldCard();
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    await answer(ANNA);
    const since = held.length;
    card.element._day.openDay(new Date(2026, 11, 14));
    await card.settle();
    expect(waits()).toEqual([true, 1]);
    await answer(ANNA, since);
    expect(card.day()).toBe('2026-12-14');
    expect(waits()).toEqual([true, 1]);
    await answer(BEN);
    expect(waits()).toEqual([false, 1]);
  });

  it('waits again as a load that failed after its first answers is retried', async () => {
    const { card, answer } = await heldCard();
    // Every load out ends in a rejection once it has drawn its first answers: the week row's as well.
    const fetch = EventUtils.fetchEventData;
    const rejects: Array<(error: Error) => void> = [];
    let failing = true;
    const fails = vi.spyOn(EventUtils, 'fetchEventData').mockImplementation((...args) => {
      if (!failing) return fetch(...args);
      void fetch(...args).catch(() => {});
      return new Promise((_, reject) => rejects.push(reject));
    });
    const fail = () => {
      failing = false;
      for (const reject of rejects) reject(new Error('down'));
    };
    onTestFinished(() => fails.mockRestore());
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    await answer(ANNA);
    expect(card.element._pagePartial).toBe(true);
    fail();
    await card.settle();
    expect(card.element.isLoading).toBe(false);
    expect(card.element._failedAttempt).toBe(card.element._eventRequestGeneration);
    expect(card.element._day.dayLoads).toBe(false);
    const asked = card.element._eventRequestGeneration;
    // As Retry on the failure's notice does.
    void card.element.refreshEvents();
    await card.settle();
    expect(card.element._eventRequestGeneration).toBeGreaterThan(asked);
    expect(card.element._day.dayLoads).toBe(true);
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
    await answer(ANNA);
    await answer(BEN);
    expect(card.element._day.dayLoads).toBe(false);
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
  });

  it('gives up waiting on a far day whose load failed', async () => {
    const card = await cardWithDays({ view: 'year', ...OPENS });
    const fails = vi.spyOn(EventUtils, 'fetchEventData').mockRejectedValue(new Error('down'));
    onTestFinished(() => fails.mockRestore());
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    expect(card.element.isLoading).toBe(false);
    expect(card.element._day.dayLoads).toBe(false);
    expect(card.root.querySelector('.day-loads')).toBeNull();
  });

  it('keeps waiting on another day the same request loads, chosen while it is out', async () => {
    const card = await cardWithDays({ view: 'year', ...OPENS, entities: [ANNA, BEN] });
    const held: Array<[string, () => void]> = [];
    card.element.hass.callApi = async (_method: string, path: string) => {
      const id = path.includes(BEN) ? BEN : ANNA;
      await new Promise<void>((resolve) => held.push([id, resolve]));
      const at = (hour: number) => new Date(2026, 8, 15, hour).toISOString();
      return id === ANNA
        ? [{ uid: 'a', summary: 'Call', start: { dateTime: at(10) }, end: { dateTime: at(11) } }]
        : [
            {
              uid: 'b',
              summary: 'Trip',
              start: { date: '2026-09-15' },
              end: { date: '2026-09-16' },
            },
          ];
    };
    const answer = async (id: string) => {
      for (const [, go] of held.filter(([each]) => each === id)) go();
      await card.settle();
    };
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    await answer(ANNA);
    card.element._day.openDay(new Date(2026, 8, 15));
    await card.settle();
    expect(card.day()).toBe('2026-09-15');
    expect(card.element._pagePartial).toBe(true);
    expect(card.root.querySelector('.day-loads')).not.toBeNull();
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
    await answer(ANNA);
    await answer(BEN);
    expect(card.root.querySelector('.day-loads')).toBeNull();
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
  });

  it('waits again on a far day as its load is retried', async () => {
    const card = await cardWithDays({ view: 'year', ...OPENS });
    const fails = vi.spyOn(EventUtils, 'fetchEventData').mockRejectedValue(new Error('down'));
    onTestFinished(() => fails.mockRestore());
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    expect(card.root.querySelector('.day-loads')).toBeNull();
    expect(card.element._day.dayLoads).toBe(false);
    expect(card.root.querySelector('.fetch-error')).not.toBeNull();
    fails.mockRestore();
    card.element.hass.callApi = () => new Promise(() => {});
    // As Retry on the failure's notice does.
    void card.element.refreshEvents();
    await card.settle();
    expect(card.element.isLoading).toBe(true);
    // The new attempt waits on its own, so a first calendar's answer cannot draw Grid.
    expect(card.element._day.dayLoads).toBe(true);
    // And says so, ahead of the failure's notice.
    expect(card.root.querySelector('.day-loads')).not.toBeNull();
    expect(card.root.querySelectorAll('.grid-day-body')).toHaveLength(1);
  });

  it('waits again on a far day one of whose calendars failed, as it is retried', async () => {
    const { card, answer, waits } = await heldCard();
    const holds = card.element.hass.callApi;
    let benFails = true;
    card.element.hass.callApi = (method: string, path: string) =>
      benFails && path.includes(BEN) ? Promise.reject(new Error('down')) : holds(method, path);
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    await answer(ANNA);
    expect(card.element.isLoading).toBe(false);
    expect(card.element._day.dayLoads).toBe(false);
    benFails = false;
    // As Retry on the failure's notice does, every answer held.
    void card.element.refreshEvents();
    await card.settle();
    expect(card.element.isLoading).toBe(true);
    expect(waits()).toEqual([true, 1]);
    await answer(ANNA);
    expect(waits()).toEqual([true, 1]);
    await answer(BEN);
    expect(waits()).toEqual([false, 1]);
  });

  it('waits on a held day again once another configuration asks other calendars for it', async () => {
    const card = await cardWithDays({ ...WAITS_CONFIG, entities: [ANNA] });
    const waits = () => [
      card.root.querySelector('.day-loads') !== null,
      card.root.querySelectorAll('.grid-day-body').length,
    ];
    card.element._day.openDay(new Date(2026, 2, 19));
    await card.settle();
    expect(waits()).toEqual([false, 1]);
    const held: Array<() => void> = [];
    const at = (hour: number) => new Date(2026, 2, 19, hour).toISOString();
    card.element.hass.callApi = async () => {
      await new Promise<void>((resolve) => held.push(resolve));
      return [{ uid: 'b', summary: 'Trip', start: { dateTime: at(9) }, end: { dateTime: at(10) } }];
    };
    card.element.setConfig({ ...WAITS_CONFIG, entities: [BEN] });
    await card.settle();
    if (card.element._day.dayIsOpen) card.element._day.leaveDay();
    await card.settle();
    card.element._day.openDay(new Date(2026, 2, 19));
    await card.settle();
    expect(card.day()).toBe('2026-03-19');
    expect(waits()).toEqual([true, 1]);
    for (const go of held) go();
    await card.settle();
    expect(waits()).toEqual([false, 1]);
  });

  it('reopens a held Friday while Saturday widens the same page', async () => {
    const card = await cardWithDays({
      view: 'grid',
      days_to_show: 5,
      start_date: 'start_of_week',
      // No Month to reach, so the card holds its working week alone.
      toolbar: { show: true, navigation: true, view_switcher: false },
      ...OPENS,
    });
    const waits = () => card.root.querySelector('.day-loads') !== null;
    const hasGrid = () => card.root.querySelector('.grid-day-body') !== null;
    await card.pressDate(20);
    expect(hasGrid()).toBe(true);
    const before = card.element._eventsInstanceId;
    const answers = card.element.hass.callApi;
    const released: Array<() => void> = [];
    const held = vi.fn(async (method: string, path: string) => {
      await new Promise<void>((resolve) => released.push(resolve));
      return answers(method, path);
    });
    card.element.hass.callApi = held;
    // Released whatever the outcome: a load left out would hold the next test's same request.
    onTestFinished(() => {
      for (const go of released) go();
    });
    card.element._day.openDay(new Date(2026, 2, 21));
    await card.settle();
    const { pageShown, pageRequested } = card.element._pages;
    expect(pageShown).toBe(pageRequested);
    // Saturday widens the page, which is a query of its own, held.
    expect(card.element._pages.instanceIdForPage(pageShown)).not.toBe(before);
    expect(
      held.mock.calls.some(([, path]) => {
        const query = new URLSearchParams(path.split('?')[1]);
        return (
          query.get('start') === '2026-03-16T00:00:00.000Z' &&
          query.get('end') === '2026-03-23T00:00:00.000Z'
        );
      }),
    ).toBe(true);
    card.element._day.leaveDay();
    await card.settle();
    card.element._day.openDay(new Date(2026, 2, 20));
    await card.settle();
    expect(card.day()).toBe('2026-03-20');
    expect([waits(), hasGrid()]).toEqual([false, true]);
  });

  it('waits again on a far day whose window the cache no longer holds, and not on one it does', async () => {
    const { card, held, answer, waits } = await heldCard();
    const open = async (month: number) => {
      const since = held.length;
      // From Year, as the far day is opened.
      if (card.element._day.dayIsOpen) card.element._day.leaveDay();
      await card.settle();
      card.element._day.openDay(new Date(2026, month, 14));
      await card.settle();
      return since;
    };
    let since = await open(8);
    await answer(ANNA, since);
    await answer(BEN, since);
    expect(waits()).toEqual([false, 1]);
    since = await open(11);
    await answer(ANNA, since);
    await answer(BEN, since);
    expect(card.day()).toBe('2026-12-14');
    expect(waits()).toEqual([false, 1]);
    // Held in the cache: drawn at once.
    await open(8);
    expect(card.day()).toBe('2026-09-14');
    expect(waits()).toEqual([false, 1]);
    await open(11);
    expect(waits()).toEqual([false, 1]);
    // Held no more: loaded again, and waited on until every calendar has answered.
    EventUtils.clearPageStore();
    since = await open(8);
    expect(card.day()).toBe('2026-09-14');
    expect(waits()).toEqual([true, 1]);
    await answer(ANNA, since);
    expect(waits()).toEqual([true, 1]);
    await answer(BEN, since);
    expect(waits()).toEqual([false, 1]);
  });

  it('counts the rows over the hours of a day that loads toward the least it needs', async () => {
    const card = await cardWithDays({ view: 'year', ...OPENS });
    const rect = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.classList.contains('grid-day-body')
        ? new DOMRect(0, 60, 900, 400)
        : rect.call(this);
    });
    const own = (name: 'offsetHeight' | 'clientHeight', of: (element: Element) => number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: Element) {
        return of(this);
      });
    own('offsetHeight', (element) => (element.localName === 'ha-card' ? 200 : 0));
    own('clientHeight', (element) => (element.classList.contains('content-container') ? 150 : 0));
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    card.element.hass.callApi = () => new Promise(() => {});
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    expect(card.root.querySelector('.day-loads')).not.toBeNull();
    expect(card.element._day._held).toBe(200 - 150 + 60 + 4 * 48);
  });

  it('holds the least a day needs while a far one loads, on a card that grows', async () => {
    const card = await cardWithDays({ view: 'year', ...OPENS });
    const own = (name: 'offsetHeight' | 'clientHeight', of: (element: Element) => number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: Element) {
        return of(this);
      });
    own('offsetHeight', (element) => (element.localName === 'ha-card' ? 200 : 0));
    own('clientHeight', (element) => (element.classList.contains('content-container') ? 150 : 0));
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    card.element.hass.callApi = () => new Promise(() => {});
    card.element._day.openDay(new Date(2026, 8, 14));
    await card.settle();
    expect(card.root.querySelector('.day-loads')).not.toBeNull();
    // The card around the days, and four hours of 48 px.
    expect(card.element._day._held).toBe(200 - 150 + 4 * 48);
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
    expect(hours).toHaveLength(25);
    // It opens at its first event, not at the first hour set.
    const { _day: opened } = card.element as unknown as { _day: { dayOpensAt?: number } };
    expect(opened.dayOpensAt).toBe(6 * 60);
  });

  it('reaches its first and last event where the hours stop there', async () => {
    const card = await cardWithDays({
      view: 'month',
      show_past_events: false,
      time_grid: { start_time: '09:00', end_time: '17:00', scroll: 'off' },
      ...OPENS,
    });
    await card.pressDate(16);
    const hours = [...card.root.querySelectorAll('.grid-axis-label')].map((each) =>
      each.textContent!.trim(),
    );
    expect(hours[0]).toMatch(/^6/);
    expect(hours[hours.length - 1]).toMatch(/^2[23]/);
  });

  it('describes its events by their date, which the heading shows', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    const described = card.root.querySelector('.grid-event')!.getAttribute('aria-describedby')!;
    expect(card.root.getElementById(described)!.textContent).toBe('Thursday, March 19');
  });

  it('draws lanes as Grid’s day says, before what any view does', async () => {
    const lanes = (time_grid: Record<string, unknown>, lane = true) => ({
      config_version: 8,
      card_height: 'auto',
      view: 'month',
      ...OPENS,
      entities: undefined,
      profiles: [
        { name: 'Anna', calendars: ['calendar.anna'], ...(lane && { lane: 'Anna' }) },
        { name: 'Ben', calendars: ['calendar.ben'] },
      ],
      time_grid,
    });
    const drawn = async (config: Record<string, unknown>) => {
      const card = await cardWithDays({ ...config, days_to_show: undefined });
      await card.pressDate(19);
      return card.element._day.dayConfig.lanes;
    };
    expect(await drawn(lanes({}))).toBe(true);
    expect(await drawn(lanes({ days: { lanes: true }, day: { lanes: false } }))).toBe(false);
    expect(await drawn(lanes({ lanes: false }))).toBe(false);
    expect(await drawn(lanes({}, false))).toBe(false);
    expect(await drawn(lanes({ day: { lanes: true } }, false))).toBe(true);
  });

  it('draws every lane where two have room, and scrolls those that don’t fit', async () => {
    const people = Array.from({ length: 8 }, (_, at) => ({
      entity: `calendar.person_${at}`,
      lane: `Person ${at}`,
    }));
    const opened = async (width: number) => {
      const card = await cardWithDays(
        { view: 'list', lanes: true, entities: people, ...OPENS },
        width,
      );
      await card.pressDate(19);
      const track = card.root.querySelector<HTMLElement>('.grid-container')!.style;
      return { lanes: card.element._day.dayConfig.lanes, track: track.gridTemplateColumns };
    };
    const phone = await opened(366);
    expect(phone.lanes).toBe(true);
    expect(Number(/minmax\((\d+)px/.exec(phone.track)?.[1])).toBeGreaterThanOrEqual(8 * 64);
    expect(await opened(900)).toEqual({
      lanes: true,
      track: 'max-content repeat(1, minmax(0, 1fr))',
    });
    // No room for two: everyone's events in one day.
    expect((await opened(200)).lanes).toBe(false);
  });

  it('settles on one number of rows where the row that would not fit is the tallest', async () => {
    const card = await cardWithDays({ view: 'grid', ...OPENS });
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    Object.defineProperty(area, 'clientHeight', { value: 202, configurable: true });
    const day = card.element._day;
    const computed = window.getComputedStyle.bind(window);
    // Two banners and, where a third row is let in, a to-do's pill, a little taller.
    const rows = () => day.dayConfig?.allday_band_max_rows ?? 3;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-allday-band')
        ? ({
            gridTemplateRows: rows() >= 3 ? '16.4px 16.4px 18.8px' : '16.4px 16.4px',
            rowGap: '3px',
            paddingTop: '3px',
            paddingBottom: '3px',
          } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    // One frame throughout, so a day that never settles fails here rather than hanging the run.
    Object.defineProperty(document.timeline, 'currentTime', { value: 1, configurable: true });
    onTestFinished(() => {
      vi.restoreAllMocks();
      Object.defineProperty(document.timeline, 'currentTime', { value: null, configurable: true });
    });
    await card.pressDate(22);
    const settled: number[] = [];
    for (let draw = 0; draw < 4; draw += 1) {
      card.element._gridRoom.fitBand();
      settled.push(rows());
    }
    expect(new Set(settled).size).toBe(1);
  });

  it('gives the all-day band what a third of the area holds', async () => {
    const written = { time_grid: { allday_band_max_rows: 15 } };
    const card = await cardWithDays({ view: 'month', ...OPENS, ...written });
    await card.pressDate(22);
    const day = card.element._day;
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    let height = 600;
    Object.defineProperty(area, 'clientHeight', { get: () => height });
    const styles = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      (element as HTMLElement).classList.contains('grid-allday-band')
        ? ({ gridTemplateRows: '20px 20px 18px', rowGap: '2px', paddingTop: '4px' } as never)
        : styles(element),
    );
    card.element.requestUpdate();
    await card.settle();
    expect(day.dayConfig.allday_band_max_rows).toBe(9);

    // The height alone changes, which nothing but the area itself tells.
    height = 222;
    card.resized(area);
    await card.settle();
    expect(day.dayConfig.allday_band_max_rows).toBe(3);
    vi.restoreAllMocks();
  });

  it.each([
    ['grid', 7],
    ['list', 7],
    ['list', 1],
    ['column', 7],
    ['month', 7],
  ])('is open at full size too, over full size’s own %s of %i days', async (view, days_to_show) => {
    const card = await cardWithDays({
      view: 'month',
      toolbar: { show: true, overlay: true },
      ...OPENS,
    });
    await card.pressDate(19);
    await card.click('.overlay-button');
    const params = card.dialogs().slice(-1)[0] as unknown as { day: Date; opened?: boolean };
    expect([params.day.getDate(), params.opened]).toEqual([19, true]);

    const full = document.createElement('calendar-card-pro-dev') as unknown as {
      overlayFrame: unknown;
      setConfig(config: unknown): void;
      openOn(day: Date, headingDay?: Date, opened?: boolean): void;
      _day: { _drawn: string | null };
    };
    full.overlayFrame = { close: () => {}, hidden: [] };
    full.setConfig({ ...card.config, view, days_to_show });
    full.openOn(params.day, undefined, params.opened);
    expect(full._day._drawn).toBe('2026-03-19');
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

  it('keeps its date row, with the way back over its end, on a card without a heading', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: { show: false }, ...OPENS });
    await card.pressDate(19);
    expect(card.root.querySelector('.day-way-back')!.textContent!.trim()).toBe('Agenda');
    expect(card.root.querySelector('.grid-day-header .day')!.textContent!.trim()).toBe('19');
    expect(card.focused()).toMatch(/day-way-back/);
  });

  it('gives + the day shown', async () => {
    const card = await cardWithDays({ view: 'month', ...OPENS });
    await card.pressDate(19);
    const date: Date = card.element._newEventDate();
    expect([date.getMonth(), date.getDate(), date.getHours()]).toEqual([2, 19, 9]);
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
