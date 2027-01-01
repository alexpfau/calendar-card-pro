/**
 * Text a phone or a browser draws larger than asked, sizes in pixels included (backlog item 784): the
 * weekdays over a small month, List's column of dates, and the boxes that hold a line of text.
 */
import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { declarations } from './helpers/css-declarations';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { atUsualSize } from './helpers/text-em';
import { cardStyles } from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';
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
afterEach(async () => {
  vi.restoreAllMocks();
  await stopDays();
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
  const em = (card: HTMLElement) => card.style.getPropertyValue('--calendar-card-text-em');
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

  it.each([
    ['20px', '20px', ''],
    ['21px', '20px', ''],
    ['auto', 'auto', ''],
    // Enlarged with its text, as in Firefox, an em needs no help; one that isn't does.
    ['40px', '40px', ''],
    ['30px', '20px', '1.500em'],
    ['40px', '20px', '2.000em'],
  ])('has an em follow a line %s tall and %s wide as %j', (height, width, written) => {
    const card = document.createElement('div');
    enlarge(height, width);
    syncTextZoom(card);
    expect(em(card)).toBe(written);
  });

  it('is measured once for every card on the page, whatever its layout', async () => {
    enlarge('30px', '20px');
    const cards: Awaited<ReturnType<typeof cardWithDays>>[] = [];
    for (const view of ['grid', 'month', 'column', 'list'] as const) {
      cards.push(await cardWithDays({ view }));
    }
    for (const card of cards) {
      card.element.requestUpdate();
      await card.settle();
    }
    expect(cards.map((card) => em(inner(card)))).toEqual(cards.map(() => '1.500em'));
    expect(measured).toBe(1);
  });

  it('waits for the days, which are all that ask for it', async () => {
    enlarge('30px', '20px');
    const card = await cardWithDays({ view: 'list' });
    const drawn = async (isInitialLoad: boolean) => {
      card.element.isInitialLoad = isInitialLoad;
      await card.settle();
      return measured;
    };
    forgetTextZoom();
    measured = 0;
    expect(await drawn(true)).toBe(0);
    expect(card.root.querySelector('.loading')).not.toBeNull();
    expect(await drawn(false)).toBe(1);
    expect(em(inner(card))).toBe('1.500em');
  });

  it('writes nothing on a card in text of the usual size', async () => {
    enlarge('20px', '20px');
    const card = inner(await cardWithDays({ view: 'month' }));
    expect([zoom(card), em(card)]).toEqual(['', '']);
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

describe('a box that holds a line of text', () => {
  const values = (sheet: string, selector: string, property: string) =>
    declarations(sheet)
      .filter((d) => d.property === property && d.selectors.includes(selector))
      .map((d) => d.value);
  const EM = 'var(--calendar-card-text-em, 1em)';

  it.each([
    // Today's tile, and the box as tall that keeps the other days' numbers level with it.
    ['.day.today-tile', 'width', '1.45em'],
    ['.day.today-tile', 'height', '1.2em'],
    ['.column-date-content.with-today-tile .day:not(.today-tile)', 'min-height', '1.2em'],
    ['.month-container:not(.month-narrow) .month-date > .day.today-tile', 'width', '1.5em'],
    ['.month-container:not(.month-narrow) .month-date > .day.today-tile', 'height', '1.5em'],
    ['.month-narrow .month-date > .day', 'width', '1.75em'],
    ['.month-narrow .month-date > .day', 'height', '1.75em'],
    // The selected day's name, on its one line, and Grid's "+N more".
    ['.month-day-list-fit', 'height', '1.2em'],
    ['.month-day-list-rest', 'min-height', '1.2em'],
    ['.grid-more > .grid-more-words', 'height', '1.2em'],
    ['.grid-more-words::before', 'height', '1.2em'],
    // What a wide month counts its lines by.
    [".month-probe[data-probe='title']", 'height', 'calc(1.2em + 2px)'],
    [".month-probe[data-probe='time']", 'height', 'calc(1.2em + 2px)'],
    ['.month-date::before', 'height', '1.2em'],
  ])('%s grows in %s from %s with text a device enlarges', (selector, property, usual) => {
    const [value, ...more] = values(cardStyles.cssText, selector, property);
    expect(more).toEqual([]);
    expect(value).toContain(EM);
    expect(atUsualSize(value)).toBe(usual);
  });

  it('spends the room a small month’s number has to spare before its weeks grow', () => {
    // 28px around a 16px number, whose digits are about 0.71em tall: at 200% they are 23px, and six
    // weeks may grow by a few pixels, or the day's list under them loses its last row's room.
    const [height] = values(cardStyles.cssText, '.month-narrow .month-date > .day', 'height');
    const [, rest, share] = new RegExp(
      String.raw`^max\(([\d.]+)em, calc\(([\d.]+) \* var\(--calendar-card-text-em, 1em\)\)\)$`,
    ).exec(height)!;
    const at = (zoom: number) => Math.max(Number(rest) * 16, Number(share) * 16 * zoom);
    expect([at(1), at(1.5)]).toEqual([28, 28]);
    expect(at(2) - 0.71 * 32).toBeGreaterThanOrEqual(4);
    expect(6 * (at(2) - at(1))).toBeLessThanOrEqual(6);
  });

  it.each([
    ['.month-container.month-narrow', '--calendar-card-month-week-gutter', 22, 38],
    ['.grid-low', '--calendar-card-grid-low-line', 24, 44],
  ])(
    '%s has %s at %ipx, and at %ipx in text twice the size',
    (selector, property, usual, twice) => {
      const [value, ...more] = values(cardStyles.cssText, selector, property);
      expect(more).toEqual([]);
      const sum = /^calc\((\d+)px \+ (\d+)px \* var\(--calendar-card-text-zoom, 1\)\)$/.exec(value);
      const [air, text] = sum!.slice(1).map(Number);
      expect([air + text, air + 2 * text]).toEqual([usual, twice]);
    },
  );

  it('keeps a low grid’s dates on one line as tall as that, and hides the next under it', () => {
    const LINE = 'var(--calendar-card-grid-low-line)';
    const row = '.grid-low .column-date-content';
    expect(values(cardStyles.cssText, row, 'height')).toEqual([LINE]);
    expect(values(cardStyles.cssText, `${row}::after`, 'height')).toEqual([LINE]);
    expect(values(cardStyles.cssText, row, 'overflow')).toEqual(['hidden']);
  });

  it('keeps the to-dos’ title and today’s overdue number whole', () => {
    const sheet = todoStyles(css).cssText;
    expect(values(sheet, '.todo-pane-title', 'flex')).toEqual(['none']);
    // A height in pixels would be enlarged with the text, past the mark that cuts it.
    expect(values(sheet, '.todo-mark-overdue-n', 'line-height')).toEqual(['1']);
  });
});
