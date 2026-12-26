/**
 * Text a phone or a browser draws larger than asked, sizes in pixels included (backlog item 784): the
 * weekdays over a small month, and List's column of dates.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { cardStyles } from '../src/rendering/styles';
import { forgetTextZoom, syncTextZoom } from '../src/utils/text-zoom';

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
  vi.restoreAllMocks();
  stopDays();
});

describe('the weekdays over a small month', () => {
  /** A column's width and a letter's, in pixels. */
  let column = 48;
  let letter = 8;

  beforeEach(() => {
    [column, letter] = [48, 8];
    const weekday = (element: Element) => element.classList.contains('month-weekday');
    const words = (element: Element) => element.textContent!.trim();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return weekday(this) ? column : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return weekday(this) ? letter * 2 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return weekday(this) ? Math.max(column, words(this).length * letter) : 0;
    });
  });

  const names = (card: Awaited<ReturnType<typeof cardWithDays>>) =>
    [...card.root.querySelectorAll('.month-weekday')].map((name) => name.textContent!.trim());
  const redraw = async (card: Awaited<ReturnType<typeof cardWithDays>>) => {
    card.element.requestUpdate();
    await card.settle();
    return names(card).join(' ');
  };

  it('go to fewer letters together where one is cut, and back once they have room', async () => {
    const card = await cardWithDays({ view: 'month' }, 360);
    expect(await redraw(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
    letter = 17;
    expect(await redraw(card)).toBe('Mo Tu We Th Fr Sa Su');
    // In full for a screen reader, whatever is drawn.
    expect(card.root.querySelector('.month-weekday')!.getAttribute('aria-label')).toBe('Monday');
    letter = 25;
    expect(await redraw(card)).toBe('M T W T F S S');
    column = 60;
    expect(await redraw(card)).toBe('Mo Tu We Th Fr Sa Su');
    letter = 8;
    expect(await redraw(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
  });

  it('never name two days alike before one letter each is all there is left', async () => {
    letter = 17;
    const card = await cardWithDays({ view: 'month', language: 'pt' }, 360);
    // Two letters would make Segunda and Sexta one, so three stay, cut, for one letter each.
    expect(await redraw(card)).toBe('S T Q Q S S D');
  });

  it('stay as short as they get where a language’s own shortest is longer', async () => {
    letter = 25;
    const card = await cardWithDays({ view: 'month', language: 'ca' }, 360);
    expect(await redraw(card)).toBe('Dl Dm Dc Dj Dv Ds Dg');
  });

  it('are left as they are over a wide month', async () => {
    letter = 30;
    const card = await cardWithDays({ view: 'month' }, 900);
    expect(await redraw(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
  });
});

describe('List’s column of dates', () => {
  /** Boxes on the page's body: how many were measured, and how a browser draws each. */
  let measured = 0;
  const enlarge = (height: string, width: string) => {
    vi.restoreAllMocks();
    const read = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      if (
        element.parentNode !== document.body ||
        !/^all: initial/.test((element as HTMLElement).style.cssText)
      ) {
        return read(element, pseudo ?? undefined);
      }
      measured += 1;
      return { height, width } as CSSStyleDeclaration;
    });
    forgetTextZoom();
    measured = 0;
  };
  const zoom = (card: HTMLElement) => card.style.getPropertyValue('--calendar-card-text-zoom');
  const inner = (card: Awaited<ReturnType<typeof cardWithDays>>) =>
    card.root.querySelector('ha-card') as HTMLElement;

  afterEach(forgetTextZoom);

  it.each([
    // The usual size, one rounded to a whole pixel, and nothing laid out.
    ['20px', '20px', '45.5px', ''],
    ['21px', '20px', '45.5px', ''],
    ['auto', 'auto', '45.5px', ''],
    // An em enlarged with its text, as in Firefox, and one that isn't.
    ['40px', '40px', '45.5px', '2.000'],
    ['40px', '20px', '45.5px', '2.000'],
    ['40px', '40px', '2.625em', ''],
    ['40px', '20px', '2.625em', '2.000'],
    // A smaller text leaves the column as it is.
    ['16px', '16px', '45.5px', ''],
  ])('takes a line %s tall and %s wide, for %s, as %j', (height, width, column, written) => {
    const card = document.createElement('div');
    card.style.setProperty('--calendar-card-date-column-width', column);
    enlarge(height, width);
    syncTextZoom(card);
    expect(zoom(card)).toBe(written);
    expect(document.body.childElementCount).toBe(0);
  });

  it('is measured once for every card on the page, and by List alone', async () => {
    enlarge('30px', '30px');
    const grid = await cardWithDays({ view: 'grid' });
    expect([zoom(inner(grid)), measured]).toEqual(['', 0]);
    const cards = [await cardWithDays({ view: 'list' }), await cardWithDays({ view: 'list' })];
    for (const card of cards) {
      card.element.requestUpdate();
      await card.settle();
    }
    expect([...cards.map((card) => zoom(inner(card))), measured]).toEqual(['1.500', '1.500', 1]);
  });

  it('is measured anew as the card’s size changes, and as the page comes back', async () => {
    enlarge('20px', '20px');
    const card = await cardWithDays({ view: 'list' });
    const resize = (height: number) => {
      for (const observer of card.element._resizeObserver.constructor.instances) {
        if (observer === card.element._resizeObserver) {
          observer.callback([{ contentRect: { width: 900, height } }]);
        }
      }
    };
    resize(500);
    measured = 0;
    resize(500);
    expect(measured).toBe(0);
    enlarge('40px', '40px');
    resize(900);
    expect(zoom(inner(card))).toBe('2.000');
    enlarge('20px', '20px');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(zoom(inner(card))).toBe('');
  });

  it('leaves the card’s own ::before and ::after to card-mod, which draws there', () => {
    expect(cardStyles.cssText).not.toMatch(/ha-card(?:[.:[][\w-]+\]?)*::(?:after|before)/);
  });
});
