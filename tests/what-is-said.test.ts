/**
 * What a card says of itself (backlog item 784): a day as it opens, a day chosen and a page turned to
 * in a small month, what a month's days hold, and the language all of it is in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { markLanguage } from '../src/utils/text-direction';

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
afterEach(async () => {
  document.documentElement.removeAttribute('lang');
  await stopDays();
});

type Mounted = Awaited<ReturnType<typeof cardWithDays>>;

const text = (card: Mounted, selector: string) =>
  card.root.querySelector(selector)?.textContent?.trim();
const range = (card: Mounted) => text(card, '.toolbar-range-text')!.replace(/\s+/g, ' ');
const NEXT = '.date-navigation-segment[aria-label="Next"]';
const PREVIOUS = '.date-navigation-segment[aria-label="Previous"]';

/** What the card's live regions come to say from here on, each change once, clearings aside. */
function listen(card: Mounted): () => string[] {
  let heard: string[] = [];
  const last = new Map<Element, string>();
  const regions = (): Element[] => [...card.root.querySelectorAll('[aria-live], [role="status"]')];
  const words = (region: Element) => region.textContent!.replace(/\s+/g, ' ').trim();
  for (const region of regions()) last.set(region, words(region));
  const updated = card.element.updated;
  card.element.updated = function (...args: unknown[]) {
    updated.apply(this, args);
    for (const region of regions()) {
      const said = words(region);
      if (last.get(region) === said) continue;
      last.set(region, said);
      if (said && region.getAttribute('aria-live') !== 'off') heard.push(said);
    }
  };
  return () => {
    const since = heard;
    heard = [];
    return since;
  };
}

/** The element with focus: its name, and what describes it. */
function focused(card: Mounted): (string | null | undefined)[] {
  const at = card.root.activeElement!;
  const by = at.getAttribute('aria-describedby');
  return [
    at.getAttribute('aria-label') ?? at.className,
    by ? text(card, `#${by}`) : at.getAttribute('aria-description'),
  ];
}

describe('a day as it opens', () => {
  it.each([
    [{ view: 'list' }, 'Thursday, March 19, 2026, Day'],
    [
      { view: 'grid', lanes: true, entities: ['calendar.anna', 'calendar.ben'] },
      'Thursday, March 19, 2026, Day, Lanes',
    ],
  ])('is said by the heading that takes focus, and by nothing else: %o', async (over, words) => {
    const card = await cardWithDays({ ...over, day_tap_action: { action: 'day' } });
    const heard = listen(card);
    card.element._day.openDay(new Date(2026, 2, 19), true);
    await card.settle();
    expect(focused(card)).toEqual(['toolbar-month-button', words]);
    expect(heard()).toEqual([]);
    // What it is was said as it opened: from there on its date alone, that day's again among them.
    await card.click(NEXT);
    expect(heard()).toEqual(['Friday, March 20, 2026']);
    await card.click(PREVIOUS);
    expect(heard()).toEqual(['Thursday, March 19, 2026']);
  });

  it.each([
    ['no toolbar', { show: false }],
    ['no navigation', { show: true, navigation: false, refresh: true }],
  ])('is said by the way back, which takes focus once: %s', async (_name, toolbar) => {
    const card = await cardWithDays({ view: 'list', toolbar });
    const heard = listen(card);
    const took: unknown[] = [];
    card.root.addEventListener('focusin', (ev: Event) => took.push(ev.target));
    card.element._day.openDay(new Date(2026, 2, 19), true);
    await card.settle();
    expect(focused(card)).toEqual(['Back, Agenda', 'Thursday, March 19, 2026, Day']);
    expect(took).toHaveLength(1);
    expect(heard()).toEqual([]);
  });
});

describe('a small month', () => {
  const small = () => cardWithDays({ view: 'month' }, 360);

  it('leaves a day pressed to its cell', async () => {
    const card = await small();
    const heard = listen(card);
    await card.click('[aria-label^="Saturday, March 21"]');
    expect(text(card, '.month-days-status')).toBe('');
    expect(heard()).toEqual([]);
  });

  it('says a page turned to and the day it opens on, once each', async () => {
    const card = await small();
    const heard = listen(card);
    await card.click(NEXT);
    expect(heard()).toEqual(['Mar 30 – May 10', 'Wednesday, April 1, 2026, No events']);
  });

  it('names the day a key moved focus to, and no other', async () => {
    const card = await small();
    card.root.querySelector<HTMLElement>('.month-day[tabindex="0"]')!.focus();
    await card.key('PageDown');
    expect(card.root.activeElement!.getAttribute('aria-label')).toMatch(/^Thursday, April 16/);
    expect(text(card, '.month-days-status')).toBe('');
  });

  it('does not take focus back after a replaced cell gives it to an outside control', async () => {
    const card = await small();
    const before = card.root.querySelector<HTMLElement>('.month-day[tabindex="0"]')!;
    const outside = document.body.appendChild(document.createElement('button'));
    const updated = card.element.updated;
    let moved = false;
    card.element.updated = function (...args: unknown[]) {
      // A browser can run a blur handler on removal; model that before focus is restored.
      if (!before.isConnected && !moved) {
        moved = true;
        outside.focus();
      }
      updated.apply(this, args);
    };
    try {
      before.focus();
      await card.key('PageDown');
      expect(moved).toBe(true);
      expect(document.activeElement).toBe(outside);
    } finally {
      outside.remove();
    }
  });
});

describe('a card nobody touches', () => {
  it.each([
    ['a small month', { view: 'month' }, 360],
    ['a month', { view: 'month' }, 900],
    ['a list', { view: 'list' }, 900],
    ['a grid', { view: 'grid' }, 900],
  ])('says nothing at midnight, and the next turn as ever: %s', async (_name, over, width) => {
    const card = await cardWithDays({ ...over, start_date: 'today' }, width);
    const heard = listen(card);
    const before = range(card);
    vi.setSystemTime(new Date(2026, 2, 17, 0, 0, 5));
    card.element._onMidnight();
    await card.settle();
    expect(heard()).toEqual([]);
    // A browser asks after the frame that draws it, so a region it changed in stays off for a while.
    const mode = () => card.root.querySelector('.toolbar-range-text')!.getAttribute('aria-live');
    const moved = range(card) !== before;
    expect(mode()).toBe(moved ? 'off' : 'polite');
    await vi.advanceTimersByTimeAsync(1000);
    await card.settle();
    expect([mode(), heard()]).toEqual(['polite', []]);
    await card.click(NEXT);
    expect(heard().length).toBeGreaterThan(0);
  });

  it('says nothing as its dates change with its configuration, and names the new ones', async () => {
    const card = await cardWithDays({ view: 'month' }, 360);
    const heard = listen(card);
    card.element.setConfig({ ...card.config, view: 'month', start_date: '2026-04-09' });
    await card.settle();
    expect(heard()).toEqual([]);
    expect(range(card)).toBe('Mar 30 – May 10');
  });

  it('starts no wait for its dates once it has left the page, and ends one under way', async () => {
    const card = await cardWithDays({ view: 'month' }, 360);
    const waits = () => card.element._pages._unsaid !== null;
    const start = async (start_date: string) => {
      card.element.setConfig({ ...card.config, view: 'month', start_date });
      await card.element.updateComplete;
    };
    await start('2026-04-09');
    expect(waits()).toBe(true);
    card.element.remove();
    expect(waits()).toBe(false);
    await start('2026-06-09');
    expect(waits()).toBe(false);
  });

  it('says nothing as it returns to its start, which its Home button says', async () => {
    const card = await cardWithDays({ view: 'list' });
    await card.click(NEXT);
    const heard = listen(card);
    card.element._returnToStart(new Set(['today']), false);
    await card.settle();
    expect([range(card), heard()]).toEqual(['Mar 16 – 22', []]);
    await card.click(NEXT);
    await card.click('.date-navigation-segment:nth-of-type(2)');
    expect(heard()).toEqual(['Mar 23 – 29', 'Mar 16 – 22']);
  });
});

describe('a month’s day', () => {
  it.each([
    ['wide', 900],
    ['small', 360],
  ])('is named with what it holds: %s', async (_name, width) => {
    const card = await cardWithDays({ view: 'month' }, width);
    const name = (day: string) =>
      card.root
        .querySelector(`[role="gridcell"][aria-label^="${day}"]`)!
        .getAttribute('aria-label');
    expect(name('Saturday, March 21')).toMatch(
      /^Saturday, March 21, 2026, 2 events, (Anna: )?(Florist, Market|Market, Florist)$/,
    );
    expect(name('Monday, March 23')).toMatch(/^Monday, March 23, 2026(, no events)?$/i);
  });
});

describe('the language it is in', () => {
  const host = (inside: string) => {
    const element = document.createElement('div');
    element.attachShadow({ mode: 'open' }).innerHTML = inside;
    return element;
  };
  const langs = (element: HTMLElement) =>
    [...element.shadowRoot!.querySelectorAll('*')].map((each) => each.getAttribute('lang'));

  it.each([
    ['de', 'de', null],
    ['de-CH', 'de', null],
    ['en', 'en-gb', null],
    ['de', 'en', 'en'],
    ['zh-Hans', 'zh-tw', 'zh-tw'],
    ['', 'de', null],
    ['de', '', null],
  ])('is marked on a page in %j drawn in %j: %j', (page, own, mark) => {
    document.documentElement.lang = page;
    const card = host('<p><b></b></p>');
    markLanguage(card, own, 'p, b', 'b');
    expect(langs(card)).toEqual([mark, mark && page]);
  });

  it('comes and goes with the card’s, and gives way to one somebody wrote on the card', () => {
    document.documentElement.lang = 'de';
    const card = host('<p></p>');
    markLanguage(card, 'en', 'p', 'b');
    expect(langs(card)).toEqual(['en']);
    markLanguage(card, 'de', 'p', 'b');
    expect(langs(card)).toEqual([null]);
    card.setAttribute('lang', 'nl');
    markLanguage(card, 'en', 'p', 'b');
    expect(langs(card)).toEqual([null]);
  });

  it('is marked on a dialog of the card’s', async () => {
    document.documentElement.lang = 'de';
    const card = await cardWithDays({
      view: 'month',
      language: 'en',
      day_tap_action: { action: 'day-panel' },
    });
    await card.pressDate(19);
    const panel = document.createElement(DAY_PANEL_TAG) as HTMLElement & {
      showDialog(params: unknown): void;
      updateComplete: Promise<unknown>;
    };
    panel.showDialog(card.dialogs()[0]);
    document.body.append(panel);
    await panel.updateComplete;
    expect(panel.shadowRoot!.querySelector('dialog')!.getAttribute('lang')).toBe('en');
  });

  it('is marked on the card, but for what the calendars gave', async () => {
    document.documentElement.lang = 'de';
    const card = await cardWithDays({ view: 'list', language: 'en', title: 'Unsere Woche' });
    const lang = (selector: string) =>
      card.root.querySelector(selector)!.closest('[lang]')?.getAttribute('lang');
    const parts = ['.toolbar-range-text', '.day-heading', '.event-title', '.card-header'];
    expect(parts.map(lang)).toEqual(['en', 'en', 'de', 'de']);
    card.element.setConfig({ ...card.config, view: 'list', language: 'de' });
    await card.settle();
    expect(card.root.querySelector('[lang]')).toBeNull();
  });
});
