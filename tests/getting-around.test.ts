/**
 * How the keyboard and a screen reader get around a card (backlog item 784): past the toolbar to the
 * days, a place of its own for them, a heading a day in Agenda, and a screen reader's press on the
 * day a narrow month lists.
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

type Mounted = Awaited<ReturnType<typeof cardWithDays>>;

const DAY_CARDS = { config_version: 8, view: 'agenda', agenda: { mode: 'day_cards' } };
const SUMMARY = { config_version: 8, view: 'agenda', agenda: { mode: 'summary' } };
const STOPS = 'button, a[href], [tabindex="0"]';

describe('Skip to events', () => {
  it.each(['list', 'column', 'grid', 'month'])('is the first stop of %s', async (view) => {
    const card = await cardWithDays({ view });
    const skip = card.root.querySelector<HTMLElement>(STOPS)!;
    expect([skip.className, skip.textContent!.trim()]).toEqual([
      'key-control skip-control',
      'Skip to events',
    ]);
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    const was = area.getAttribute('tabindex');
    skip.focus();
    skip.click();
    await card.settle();
    expect(card.root.activeElement).toBe(area);
    // A stop, so that Tab goes on from it where nothing in it takes focus.
    expect(area.getAttribute('tabindex')).toBe('0');
    // For as long as it has focus, so a press on it later takes none.
    skip.focus();
    await card.settle();
    expect(area.getAttribute('tabindex')).toBe(was);
  });

  it('keeps the stop the days take for themselves meanwhile', async () => {
    const none = { action: 'none' };
    const card = await cardWithDays({
      view: 'list',
      event_tap_action: none,
      day_tap_action: none,
      height: '200px',
    });
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    const skip = card.root.querySelector<HTMLElement>('.skip-control')!;
    skip.click();
    await card.settle();
    vi.spyOn(area, 'scrollHeight', 'get').mockReturnValue(900);
    card.element.requestUpdate();
    await card.settle();
    skip.focus();
    await card.settle();
    expect(area.getAttribute('tabindex')).toBe('0');
  });

  it('only adds a scroll stop after a transition unveils the Grid', async () => {
    const none = { action: 'none' };
    const card = await cardWithDays({
      view: 'grid',
      day_tap_action: none,
      event_tap_action: none,
      height: '200px',
    });
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    const grid = area.querySelector(':scope > .grid-container')!;
    expect(area.hasAttribute('tabindex')).toBe(false);
    vi.spyOn(area, 'clientHeight', 'get').mockReturnValue(200);
    vi.spyOn(area, 'scrollHeight', 'get').mockReturnValue(900);

    grid.setAttribute('data-gap-held', '1');
    card.element.requestUpdate();
    await card.settle();
    expect(area.hasAttribute('tabindex')).toBe(false);

    grid.removeAttribute('data-gap-held');
    card.element.requestUpdate();
    await card.settle();
    expect(area.getAttribute('tabindex')).toBe('0');
  });

  it('keeps focus on the days as the sidebar beside them goes', async () => {
    const card = await cardWithDays({ view: 'list' });
    card.root.querySelector<HTMLElement>('.skip-control')!.click();
    await card.settle();
    const area = card.root.querySelector<HTMLElement>('.content-container')!;
    // As a draw puts another in its place, whose removal Chromium blurs first.
    card.element._scroll.beforeDraw();
    const next = area.cloneNode(true) as HTMLElement;
    area.dispatchEvent(new FocusEvent('blur'));
    area.replaceWith(next);
    card.element._scroll.afterDraw();
    expect(card.root.activeElement).toBe(next);
  });

  it('leaves focus where it went while the days became a stop', async () => {
    const card = await cardWithDays({ view: 'list' });
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    const skip = card.root.querySelector<HTMLElement>('.skip-control')!;
    skip.focus();
    skip.click();
    elsewhere.focus();
    await card.settle();
    expect(document.activeElement).toBe(elsewhere);
    expect(card.root.querySelector('.content-container')!.hasAttribute('tabindex')).toBe(false);
  });

  it('says which card it is on where the card has a title', async () => {
    const skip = async (over: object) =>
      (await cardWithDays({ view: 'list', ...over })).root
        .querySelector('.skip-control')!
        .getAttribute('aria-label');
    expect(await skip({ title: 'Us' })).toBe('Skip to events, Us');
    expect(await skip({})).toBeNull();
  });

  it('is left out while the card is edited', async () => {
    const card = await cardWithDays({ view: 'list' });
    card.element.editMode = true;
    await card.settle();
    expect(card.root.querySelector('.skip-control')).toBeNull();
  });

  it('is left out where nothing stands before the days', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: { show: false } });
    expect(card.root.querySelector('.skip-control')).toBeNull();
  });
});

describe('the days', () => {
  const place = (card: Mounted) => {
    const area = card.root.querySelector('.content-container')!;
    return [area.getAttribute('role'), area.getAttribute('aria-label')];
  };

  it.each([
    [{ view: 'list' }, 'List'],
    [SUMMARY, 'Summary'],
    [DAY_CARDS, 'Day Cards'],
    [{ view: 'grid' }, 'Grid'],
    [{ view: 'month' }, 'Month'],
    [{ view: 'list', title: 'Us' }, 'Us'],
  ])('are a region: %o', async (over, name) => {
    expect(place(await cardWithDays(over))).toEqual(['region', name]);
  });

  it('are none on a card that is a button itself', async () => {
    const card = await cardWithDays({
      view: 'list',
      toolbar: { show: false },
      event_tap_action: { action: 'none' },
      day_tap_action: { action: 'none' },
      tap_action: { action: 'navigate', navigation_path: '/there' },
    });
    expect(card.root.querySelector('ha-card')!.getAttribute('role')).toBe('button');
    expect(place(card)).toEqual([null, null]);
  });
});

describe('a day’s heading', () => {
  const layouts = [
    ['List', { view: 'list' }],
    ['Column List', { config_version: 8, view: 'agenda', agenda: { mode: 'column_list' } }],
    ['Summary', SUMMARY],
    ['Day Cards', DAY_CARDS],
  ] as const;

  it.each(layouts)('names the whole date, around its button: %s', async (_name, over) => {
    const card = await cardWithDays({ ...over, days_to_show: 3, card_height: 'auto' });
    const headings = [...card.root.querySelectorAll('.content-container [role="heading"]')];
    expect(headings.map((each) => each.getAttribute('aria-label'))).toEqual([
      'Monday, March 16',
      'Tuesday, March 17',
      'Wednesday, March 18',
    ]);
    for (const heading of headings) {
      expect(heading.getAttribute('aria-level')).toBe('2');
      expect(heading.querySelectorAll('[role="button"][aria-label^="Open Day, "]')).toHaveLength(1);
      expect(heading.closest('[role="button"]')).toBeNull();
    }
  });

  it.each(layouts)('is the date itself where that is no button: %s', async (_name, over) => {
    const card = await cardWithDays({
      ...over,
      days_to_show: 3,
      card_height: 'auto',
      day_tap_action: { action: 'none' },
    });
    const headings = [...card.root.querySelectorAll('.content-container [role="heading"]')];
    expect(headings).toHaveLength(3);
    for (const heading of headings) {
      expect(heading.getAttribute('aria-label')).toMatch(/day, March \d+$/);
      // Named by itself and by the weather beside its date; an event is described by it.
      expect(heading.getAttribute('aria-labelledby')).toBe(`${heading.id} ${heading.id}-weather`);
      expect(heading.querySelector('[role="button"]')).toBeNull();
    }
    const ids = [...card.root.querySelectorAll('[id]')].map((each) => each.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('a screen reader’s press on a narrow month’s day', () => {
  const press = async (card: Mounted, day: number) => {
    card.root
      .querySelector<HTMLElement>(`.month-day[aria-label*="March ${day},"]`)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await vi.advanceTimersByTimeAsync(400);
    await card.settle();
  };

  it('selects it, and once selected opens it as a finger’s does', async () => {
    const card = await cardWithDays({ view: 'month' }, 390);
    await press(card, 26);
    const selected = card.root.querySelector('.month-day[aria-selected="true"]')!;
    expect(selected.getAttribute('aria-label')).toContain('March 26,');
    // Its focus was elsewhere, so the day is said by taking it.
    expect(card.root.activeElement).toBe(selected);
    expect(card.day()).toBeNull();
    await press(card, 26);
    expect(card.day()).toBe('2026-03-26');
  });
});
