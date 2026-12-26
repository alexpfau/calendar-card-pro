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
afterEach(() => {
  document.documentElement.removeAttribute('lang');
  stopDays();
});

type Mounted = Awaited<ReturnType<typeof cardWithDays>>;

const text = (card: Mounted, selector: string) =>
  card.root.querySelector(selector)?.textContent?.trim();
const range = (card: Mounted) => text(card, '.toolbar-range-text');
const NEXT = '.date-navigation-segment[aria-label="Next"]';

describe('a day as it opens', () => {
  it.each([
    [{ view: 'list' }, 'Thursday, March 19, 2026, Day, Back, Agenda'],
    [
      { view: 'grid', lanes: true, entities: ['calendar.anna', 'calendar.ben'] },
      'Thursday, March 19, 2026, Day, Lanes, Back, Grid',
    ],
  ])('is said with what it is and the way back: %o', async (over, words) => {
    const card = await cardWithDays({ ...over, day_tap_action: { action: 'day' } });
    card.element._day.openDay(new Date(2026, 2, 19), true);
    await card.settle();
    expect(range(card)).toBe(words);
    await card.click(NEXT);
    expect(range(card)).toBe('Friday, March 20, 2026');
  });

  it('is said with the way back where the card has no toolbar', async () => {
    const card = await cardWithDays({ view: 'list', toolbar: { show: false } });
    card.element._day.openDay(new Date(2026, 2, 19), true);
    await card.settle();
    const back = card.root.activeElement!;
    expect(back.getAttribute('aria-label')).toBe('Back, Agenda');
    expect(back.getAttribute('aria-description')).toBe('Thursday, March 19, 2026, Day');
  });
});

describe('a small month', () => {
  const small = () => cardWithDays({ view: 'month' }, 360);
  const status = (card: Mounted) => text(card, '.month-days-status');

  it('says the day chosen, and how much it holds', async () => {
    const card = await small();
    expect(status(card)).toBe('');
    await card.click('[aria-label^="Saturday, March 21"]');
    expect(status(card)).toBe('Saturday, March 21, 2026, 2 events');
  });

  it('says a page turned to and the day it opens on in one sentence', async () => {
    const card = await small();
    await card.click('[aria-label^="Saturday, March 21"]');
    await card.click(NEXT);
    expect(range(card)).toMatch(/, Wednesday, April 1, 2026$/);
    expect(status(card)).toBe('');
    // A day chosen there is said alone, the page's own words standing as they were.
    const page = range(card);
    await card.click('[aria-label^="Wednesday, April 8"]');
    expect(status(card)).toBe('Wednesday, April 8, 2026, 1 event');
    expect(range(card)).toBe(page);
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
    const element = document.createElement('div');
    markLanguage(element, own);
    expect(element.getAttribute('lang')).toBe(mark);
  });

  it('gives way to one somebody wrote on the card', () => {
    document.documentElement.lang = 'de';
    const element = document.createElement('div');
    element.setAttribute('lang', 'nl');
    markLanguage(element, 'en');
    expect(element.getAttribute('lang')).toBe('nl');
    element.removeAttribute('lang');
    markLanguage(element, 'en');
    expect(element.getAttribute('lang')).toBe('en');
    markLanguage(element, 'de');
    expect(element.hasAttribute('lang')).toBe(false);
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
    expect(panel.getAttribute('lang')).toBe('en');
  });

  it('is marked on the card', async () => {
    document.documentElement.lang = 'de';
    const card = await cardWithDays({ view: 'list', language: 'en' });
    expect(card.element.getAttribute('lang')).toBe('en');
    card.element.setConfig({ ...card.config, view: 'list', language: 'de' });
    await card.settle();
    expect(card.element.hasAttribute('lang')).toBe(false);
  });
});
