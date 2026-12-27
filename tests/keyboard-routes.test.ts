/**
 * What a pointer does that the keyboard has no gesture for, and how the keyboard gets to it
 * (backlog item 784): a hold on the card, a hold on an event, an event added on an opened day; and
 * Grid's dates as one Tab stop with the arrows between them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { declarations } from './helpers/css-declarations';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { dayAddOn, tapTargetOn } from '../src/rendering/activation';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { cardStyles } from '../src/rendering/styles';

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

type Mounted = Awaited<ReturnType<typeof cardWithDays>>;

const GO = { action: 'navigate', navigation_path: '/there' };
const HELD = { action: 'navigate', navigation_path: '/held' };
const controls = (card: Mounted) =>
  [...card.root.querySelectorAll<HTMLElement>('.key-control:not(.skip-control)')].map((each) =>
    each.textContent!.trim(),
  );
const press = async (card: Mounted, target: HTMLElement, init: KeyboardEventInit) => {
  target.focus();
  target.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, composed: true, cancelable: true, ...init }),
  );
  await card.settle();
};
/** What Home Assistant was handed: the gesture and where it goes. */
const ran = (card: Mounted) =>
  (card.actions() as Array<Record<string, { navigation_path?: string } & string>>).map((each) => [
    each.action,
    each.config[`${each.action}_action` as keyof object],
  ]);

describe('a hold on the card', () => {
  const quiet = { show: true, overlay: false, refresh: false, add_event: false };

  it.each([
    ['named as its action is', { hold_action: { action: 'overlay' } }, ['Open full size']],
    ['by the card where its action has no name', { hold_action: HELD, title: 'Us' }, [/Us$/]],
    ['not without one', {}, []],
    ['not where the tap does the same', { hold_action: GO, tap_action: { ...GO } }, []],
    [
      'not where the toolbar has the same button',
      { hold_action: { action: 'overlay' }, toolbar: { ...quiet, overlay: true } },
      [],
    ],
  ])('is a button for the keyboard: %s', async (_name, over, names) => {
    const card = await cardWithDays({ view: 'list', toolbar: quiet, ...over });
    expect(controls(card)).toEqual(
      names.map((name) => (name instanceof RegExp ? expect.stringMatching(name) : name)),
    );
  });

  it('runs the hold once, and leaves the card no button around it', async () => {
    // Nothing else on the card to press: without the control the card would be the button.
    const card = await cardWithDays({
      view: 'list',
      toolbar: { show: false },
      event_tap_action: { action: 'none' },
      day_tap_action: { action: 'none' },
      tap_action: GO,
      hold_action: HELD,
    });
    const control = card.root.querySelector<HTMLElement>('.key-control:not(.skip-control)')!;
    expect(card.root.querySelector('ha-card')!.hasAttribute('role')).toBe(false);
    control.click();
    await card.settle();
    expect(ran(card)).toEqual([['hold', HELD]]);
  });

  it.each(['list', 'column', 'grid', 'month'])(
    'is the card’s first stop in %s where the hold is all a press on it does',
    async (view) => {
      const nothing = { action: 'none' };
      const card = await cardWithDays({
        view,
        toolbar: { show: false },
        event_tap_action: nothing,
        day_tap_action: nothing,
        hold_action: HELD,
      });
      const first = card.root.querySelector<HTMLElement>('button, a[href], [tabindex="0"]')!;
      expect(first.classList).toContain('key-control');
      first.click();
      await card.settle();
      expect(ran(card)).toEqual([['hold', HELD]]);
    },
  );

  it('runs once however long Enter is held, and is pressed by a pointer as what it says', async () => {
    const card = await cardWithDays({
      view: 'list',
      toolbar: quiet,
      tap_action: GO,
      hold_action: HELD,
    });
    const control = card.root.querySelector<HTMLElement>('.key-control:not(.skip-control)')!;
    const sent = (event: Event) => {
      control.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const init = { bubbles: true, composed: true, cancelable: true };
    // A browser clicks a button on each Enter it is not kept from, and never on a held Space.
    expect(sent(new KeyboardEvent('keydown', { ...init, key: 'Enter' }))).toBe(false);
    expect(sent(new KeyboardEvent('keydown', { ...init, key: 'Enter', repeat: true }))).toBe(true);
    // Focus stays, so the button does, and the card's tap hears nothing.
    expect(sent(new MouseEvent('mousedown', init))).toBe(true);
    await card.clickOn(control);
    expect(ran(card)).toEqual([['hold', HELD]]);
  });

  it('is not run again by a key held on the card itself', async () => {
    const card = await cardWithDays({
      view: 'list',
      toolbar: { show: false },
      event_tap_action: { action: 'none' },
      day_tap_action: { action: 'none' },
      tap_action: GO,
    });
    const button = card.root.querySelector<HTMLElement>('ha-card[role="button"]')!;
    for (const key of ['Enter', ' ']) {
      await press(card, button, { key });
      await press(card, button, { key, repeat: true });
    }
    expect(ran(card)).toEqual([
      ['tap', GO],
      ['tap', GO],
    ]);
  });

  it('hands its focus to what the card still draws as it goes', async () => {
    const over = { view: 'list', toolbar: quiet, hold_action: HELD };
    const card = await cardWithDays(over);
    card.root.querySelector<HTMLElement>('.key-control:not(.skip-control)')!.focus();
    card.element.setConfig({ ...card.config, hold_action: undefined, tap_action: GO });
    await card.settle();
    expect(controls(card)).toEqual([]);
    expect(card.focused()).toBe('card-tap-control');
  });

  it('says it is a hold before Home Assistant has the word', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: quiet, hold_action: HELD });
    card.element.hass = { ...card.element.hass, localize: () => '' };
    card.element.requestUpdate();
    await card.settle();
    expect(controls(card)).toEqual(['Hold action: Anna']);
  });

  it('is not offered while the card is edited', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: quiet, hold_action: HELD });
    card.element.editMode = true;
    await card.settle();
    expect(controls(card)).toEqual([]);
  });
});

describe('a hold on an event', () => {
  const event = (card: Mounted) =>
    [...card.root.querySelectorAll<HTMLElement>('[role="button"], button')].find((each) =>
      tapTargetOn(each),
    )!;

  it.each(['list', 'column', 'grid', 'month'])('runs from Shift+Enter in %s', async (view) => {
    const card = await cardWithDays({
      view,
      event_tap_action: GO,
      event_hold_action: HELD,
      hold_action: { action: 'more-info' },
    });
    const target = event(card);
    expect(target.getAttribute('aria-keyshortcuts')).toBe('Shift+Enter');
    await press(card, target, { key: 'Enter', shiftKey: true });
    await press(card, target, { key: 'Enter' });
    expect(ran(card)).toEqual([
      ['hold', HELD],
      ['tap', GO],
    ]);
  });

  it('is the card’s where the event has none, as for a finger', async () => {
    const card = await cardWithDays({ view: 'list', event_tap_action: GO, hold_action: HELD });
    await press(card, event(card), { key: 'Enter', shiftKey: true });
    expect(ran(card)).toEqual([['hold', HELD]]);
  });

  it.each(['list', 'column', 'grid'])(
    'adds, and opens full size, on the day the event is drawn on: %s',
    async (view) => {
      const held = async (action: string) => {
        const card = await cardWithDays({
          view,
          event_tap_action: GO,
          event_hold_action: { action: 'none' },
          hold_action: { action },
        });
        const dentist = [
          ...card.root.querySelectorAll<HTMLElement>('[role="button"], button'),
        ].find((each) => tapTargetOn(each)?.event.summary === 'Dentist')!;
        await press(card, dentist, { key: 'Enter', shiftKey: true });
        return card.dialogs().slice(-1)[0] as { times?: { start: Date }; day?: Date | number };
      };
      const day = (at: Date | number) => new Date(at).toDateString();
      expect(day((await held('add-event')).times!.start)).toBe('Thu Mar 19 2026');
      expect(day((await held('overlay')).day!)).toBe('Thu Mar 19 2026');
    },
  );

  it('runs from Shift+Enter in the Day Panel too', async () => {
    const card = await cardWithDays({
      view: 'month',
      day_tap_action: { action: 'day-panel' },
      event_tap_action: GO,
      event_hold_action: HELD,
    });
    await card.pressDate(19);
    const panel = document.createElement(DAY_PANEL_TAG) as HTMLElement & {
      showDialog(params: unknown): void;
      updateComplete: Promise<unknown>;
    };
    panel.showDialog(card.dialogs()[0]);
    document.body.append(panel);
    await panel.updateComplete;
    const row = [
      ...panel.shadowRoot!.querySelectorAll<HTMLElement>('.day-panel-rows [role="button"]'),
    ].find((each) => tapTargetOn(each))!;
    expect(row.getAttribute('aria-keyshortcuts')).toBe('Shift+Enter');
    row.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        shiftKey: true,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    await vi.advanceTimersByTimeAsync(500);
    expect(ran(card)).toEqual([['hold', HELD]]);
  });

  it('says no keys, and taps from them, where a hold runs nothing', async () => {
    const card = await cardWithDays({ view: 'list', event_tap_action: GO });
    expect(event(card).hasAttribute('aria-keyshortcuts')).toBe(false);
    await press(card, event(card), { key: 'Enter', shiftKey: true });
    expect(ran(card)).toEqual([['tap', GO]]);
  });

  it.each(['list', 'column', 'grid'])(
    'says them no more once the hold is taken away, in one step or two: %s',
    async (view) => {
      const card = await cardWithDays({ view, event_tap_action: GO, event_hold_action: HELD });
      const none = { action: 'none' };
      const set = async (tap: object, hold: object) => {
        card.element.setConfig({ ...card.config, event_tap_action: tap, event_hold_action: hold });
        await card.settle();
        return card.root.querySelectorAll('[aria-keyshortcuts]').length;
      };
      expect(await set(GO, HELD)).toBeGreaterThan(0);
      expect(await set(GO, none)).toBe(0);
      expect(await set(GO, HELD)).toBeGreaterThan(0);
      // An event with neither is no button, and one again keeps the element it had.
      expect(await set(none, none)).toBe(0);
      expect(await set(GO, none)).toBe(0);
    },
  );
});

describe('an event on an opened day', () => {
  const bare = { show: true, add_event: false, overlay: false, view_switcher: false };
  const adds = { day_tap_action: { action: 'add-event' } };

  it.each(['list', 'column', 'grid', 'month'])(
    'is added from the keyboard where the toolbar has no +, from %s',
    async (view) => {
      const card = await cardWithDays({ view, ...adds, toolbar: bare });
      expect(controls(card)).toEqual([]);
      card.element._day.pressDay(new Date(2026, 2, 19), card.date(19), false, true);
      await vi.advanceTimersByTimeAsync(350);
      await card.settle();
      expect(card.day()).toBe('2026-03-19');
      expect(controls(card)).toEqual(['Add event']);
      card.root.querySelector<HTMLElement>('.key-control:not(.skip-control)')!.click();
      await card.settle();
      expect(card.dialogTags()).toEqual(['calendar-card-pro-dev-event-popover']);
      const { event } = card.dialogs()[0] as { event?: { start?: Date } };
      expect(JSON.stringify(event ?? card.dialogs()[0])).toContain('2026-03-19');
    },
  );

  it('stands clear of the days’ fade, and moves none of them as it takes focus', () => {
    const on = declarations(cardStyles.cssText).filter(({ selectors }) =>
      selectors.some((each) => each.includes('.content-container') && each.includes('key-control')),
    );
    expect(on.map(({ property, value }) => [property, value])).toEqual([
      ['scroll-padding-block', '0 !important'],
      ['-webkit-mask-image', 'none !important'],
      ['mask-image', 'none !important'],
    ]);
  });

  it.each([
    ['the toolbar has +', { ...adds, toolbar: { ...bare, add_event: true } }],
    ['the day draws its own date to press', { ...adds, toolbar: { show: false } }],
    ['a press on the day adds nothing', { toolbar: bare }],
    ['the card’s tap adds', { ...adds, toolbar: bare, tap_action: { action: 'add-event' } }],
    ['its hold does', { ...adds, toolbar: bare, hold_action: { action: 'add-event' } }, 1],
  ])('needs no button of its own where %s', async (_name, over, held = 0) => {
    const card = await cardWithDays({ view: 'grid', ...over });
    await card.pressDate(19);
    expect(card.day()).toBe('2026-03-19');
    expect(controls(card)).toHaveLength(held as number);
  });
});

describe('a key held down', () => {
  const init = { bubbles: true, composed: true, cancelable: true };
  const down = (target: HTMLElement, key: string, repeat = false) => {
    const event = new KeyboardEvent('keydown', { ...init, key, repeat });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const up = (target: HTMLElement, key: string) =>
    target.dispatchEvent(new KeyboardEvent('keyup', { ...init, key }));

  it.each(['Enter', ' '])('is for what it went down on until it is let go: %j', async (key) => {
    const card = await cardWithDays({ view: 'list' });
    const heard = vi.fn();
    const elsewhere = document.createElement('textarea');
    elsewhere.addEventListener('keydown', heard);
    document.body.append(elsewhere);
    const next = card.root.querySelector<HTMLElement>(
      '.date-navigation-segment[aria-label="Next"]',
    )!;
    down(next, key);
    // What it went down on decides for itself; what focus came to since hears nothing of it.
    expect(down(next, key, true)).toBe(false);
    expect(down(elsewhere, key, true)).toBe(true);
    expect(heard).not.toHaveBeenCalled();
    expect(down(elsewhere, 'a', true)).toBe(false);
    up(elsewhere, key);
    expect(down(elsewhere, key, true)).toBe(false);
    // And nothing of a press let go where nobody heard it.
    down(next, key);
    expect(down(elsewhere, key)).toBe(false);
    expect(down(elsewhere, key, true)).toBe(false);
    expect(heard).toHaveBeenCalledTimes(4);
  });

  it('is not let go by another: Shift released first, Tab in between, both at once', async () => {
    const card = await cardWithDays({ view: 'list' });
    const next = card.root.querySelector<HTMLElement>(
      '.date-navigation-segment[aria-label="Next"]',
    )!;
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    const stopped = (key: string) => down(elsewhere, key, true);
    down(next, 'Enter');
    up(elsewhere, 'Shift');
    expect(stopped('Enter')).toBe(true);
    down(elsewhere, 'Shift');
    down(elsewhere, 'Tab');
    up(elsewhere, 'Tab');
    expect(stopped('Enter')).toBe(true);
    down(next, ' ');
    expect([stopped('Enter'), stopped(' ')]).toEqual([true, true]);
    up(elsewhere, 'Enter');
    expect([stopped('Enter'), stopped(' ')]).toEqual([false, true]);
    // A release nobody heard: the same key pressed anew is a press of its own.
    expect(down(elsewhere, ' ')).toBe(false);
    expect(stopped(' ')).toBe(false);
  });

  it('is let go as the page loses the keyboard', async () => {
    const card = await cardWithDays({ view: 'list' });
    const next = card.root.querySelector<HTMLElement>(
      '.date-navigation-segment[aria-label="Next"]',
    )!;
    down(next, 'Enter');
    window.dispatchEvent(new Event('blur'));
    expect(down(document.body, 'Enter', true)).toBe(false);
  });

  it('is followed in a dialog of the card’s too', async () => {
    const panel = document.createElement(DAY_PANEL_TAG);
    document.body.append(panel);
    down(panel, 'Enter');
    expect(down(document.body, 'Enter', true)).toBe(true);
    up(document.body, 'Enter');
  });
});

describe('Grid’s dates', () => {
  const dates = (card: Mounted) =>
    [...card.root.querySelectorAll<HTMLElement>('.grid-head [role="button"]')].filter(
      (each) => dayAddOn(each) !== undefined,
    );
  const stops = (card: Mounted) =>
    dates(card).flatMap((each, at) => (each.tabIndex === 0 ? [16 + at] : []));
  const on = (card: Mounted) => 16 + dates(card).indexOf(card.root.activeElement as HTMLElement);

  it.each([
    ['the whole header', {}],
    ['the date beside the space that adds', { day_tap_action: { action: 'add-event' } }],
  ])('are one Tab stop the arrows move along, on %s', async (_name, over) => {
    const card = await cardWithDays({ view: 'grid', ...over });
    expect(dates(card)).toHaveLength(7);
    expect(stops(card)).toEqual([16]);
    dates(card)[0].focus();
    const went: number[] = [];
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) {
      await card.key(key);
      went.push(on(card));
      expect(stops(card)).toEqual([on(card)]);
    }
    expect(went).toEqual([17, 18, 17, 16, 16]);
  });

  it('follow focus that a script put on one of them, as a page turn does', async () => {
    const card = await cardWithDays({ view: 'grid' });
    dates(card)[3].focus();
    card.element.requestUpdate();
    await card.settle();
    expect([on(card), ...stops(card)]).toEqual([19, 19]);
    // And one focused as the card draws, after the stop was given.
    const updated = vi.spyOn(card.element._reading, 'give').mockImplementationOnce(() => {
      dates(card)[5].focus();
    });
    card.element.requestUpdate();
    await card.settle();
    expect(updated).toHaveBeenCalled();
    expect([on(card), ...stops(card)]).toEqual([21, 21]);
  });

  it('go the way they are drawn on a right-to-left dashboard', async () => {
    const card = await cardWithDays({ view: 'grid' });
    vi.spyOn(card.element, '_cardRightToLeft', 'get').mockReturnValue(true);
    dates(card)[0].focus();
    await card.key('ArrowRight');
    expect(on(card)).toBe(16);
    await card.key('ArrowLeft');
    expect(on(card)).toBe(17);
  });

  it('leave every other key, and the arrows on an event, to the browser', async () => {
    const card = await cardWithDays({ view: 'grid' });
    const kept = (target: HTMLElement, init: KeyboardEventInit) => {
      const ev = new KeyboardEvent('keydown', {
        bubbles: true,
        composed: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(ev);
      return !ev.defaultPrevented;
    };
    const event = card.root.querySelector<HTMLElement>('.grid-event')!;
    expect(kept(event, { key: 'ArrowRight' })).toBe(true);
    for (const key of ['ArrowDown', 'PageDown', 'Home', 'End']) {
      expect(kept(dates(card)[0], { key }), key).toBe(true);
    }
    expect(kept(dates(card)[0], { key: 'ArrowRight', altKey: true })).toBe(true);
  });

  it('keep the stop on the day opened, through its opening and back', async () => {
    const card = await cardWithDays({ view: 'grid' });
    dates(card)[0].focus();
    await card.key('ArrowRight');
    await card.key('Enter');
    await vi.advanceTimersByTimeAsync(350);
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    await card.click('.day-way-back');
    expect(card.focusedDay()).toBe('Tuesday, March 17, 2026');
    expect(stops(card)).toEqual([17]);
  });

  it('are each a stop of their own in Day Cards still', async () => {
    const card = await cardWithDays({ view: 'column' });
    const headers = card.root.querySelectorAll<HTMLElement>('.column-day-header[role="button"]');
    expect(headers.length).toBeGreaterThan(1);
    expect([...headers].every((each) => each.tabIndex === 0)).toBe(true);
  });
});
