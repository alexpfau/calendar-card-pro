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
  /** A column's width and a letter's, in pixels, and how often a row of forms was measured. */
  let column = 48;
  let letter = 8;
  let measured = 0;

  beforeEach(() => {
    [column, letter, measured] = [48, 8, 0];
    const box = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains('month-weekday')) {
        measured += 1;
        return new DOMRect(0, 0, column, 20);
      }
      const word = this.parentElement?.parentElement?.classList.contains('month-weekday');
      return word ? new DOMRect(0, 0, this.textContent!.length * letter, 20) : box.call(this);
    });
  });

  type Mounted = Awaited<ReturnType<typeof cardWithDays>>;
  const names = (card: Mounted) =>
    [...card.root.querySelectorAll('.month-weekday')]
      .map((name) => name.textContent!.trim())
      .join(' ');
  /** The row's own observer tells of another size, as a theme's text gives it without a draw. */
  const resized = async (card: Mounted) => {
    card.element._month._weekdayWatch.callback([]);
    await card.settle();
    return names(card);
  };

  it('take the longest form they fit in, however they came to a width', async () => {
    const card = await cardWithDays({ view: 'month' }, 360);
    expect(names(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
    letter = 17;
    expect(await resized(card)).toBe('Mo Tu We Th Fr Sa Su');
    // In full for a screen reader, whatever is drawn.
    expect(card.root.querySelector('.month-weekday')!.getAttribute('aria-label')).toBe('Monday');
    letter = 25;
    expect(await resized(card)).toBe('M T W T F S S');
    column = 60;
    expect(await resized(card)).toBe('Mo Tu We Th Fr Sa Su');
    letter = 8;
    expect(await resized(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
    // Nothing of what was measured is left in the row.
    expect(card.root.querySelectorAll('.month-weekday *')).toHaveLength(0);
  });

  it('are measured by a draw only where their font or language is another', async () => {
    const card = await cardWithDays({ view: 'month' }, 360);
    measured = 0;
    for (let draw = 0; draw < 5; draw += 1) {
      card.element.requestUpdate();
      await card.settle();
    }
    expect(measured).toBe(0);
    letter = 17;
    card.element.setConfig({ ...card.config, view: 'month', language: 'de' });
    await card.settle();
    expect(names(card)).toBe('Mo Di Mi Do Fr Sa So');
    expect(measured).toBe(1);
  });

  it.each(['its event', 'its promise, all WebKit has'])(
    'are fitted again once a font has loaded, by %s, without a toolbar too',
    async (told) => {
      const event = told === 'its event';
      let arrive = () => {};
      const ready = new Promise<void>((resolve) => (arrive = resolve));
      const fonts = Object.assign(new EventTarget(), { ready, status: event ? '' : 'loading' });
      Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
      try {
        const card = await cardWithDays({ view: 'month', toolbar: { show: false } }, 360);
        expect(names(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
        [letter, fonts.status] = [17, 'loaded'];
        if (event) fonts.dispatchEvent(new Event('loadingdone'));
        else arrive();
        await card.settle();
        expect(names(card)).toBe('Mo Tu We Th Fr Sa Su');
      } finally {
        Reflect.deleteProperty(document, 'fonts');
      }
    },
  );

  it('never name two days alike before one letter each is all there is left', async () => {
    letter = 17;
    const card = await cardWithDays({ view: 'month', language: 'pt' }, 360);
    // Two letters would make Segunda and Sexta one, so it is three, or one.
    expect(names(card)).toBe('S T Q Q S S D');
  });

  it('stay as short as they get where a language’s own shortest is longer', async () => {
    letter = 25;
    const card = await cardWithDays({ view: 'month', language: 'ca' }, 360);
    expect(names(card)).toBe('Dl Dm Dc Dj Dv Ds Dg');
  });

  it('are left as they are over a wide month', async () => {
    letter = 30;
    const card = await cardWithDays({ view: 'month' }, 900);
    expect(names(card)).toBe('Mon Tue Wed Thu Fri Sat Sun');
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
    // What a variable or a sum holds can't be told from how it is written.
    ['40px', '40px', 'calc(var(--theme-day) * 1.75)', ''],
    ['40px', '20px', 'calc((21px + 0.25em) * 1.75)', ''],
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
