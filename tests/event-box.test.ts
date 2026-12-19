import { afterEach, describe, expect, it, vi } from 'vitest';

import { fakePinch } from './helpers/visual-viewport';
import { detailsBox, eventBox, paints, rowOf, textBlockRight } from '../src/interaction/feedback';
import { GAP, arrowPoint, placeAt } from '../src/rendering/popover-shell';

/**
 * Where the popover takes an event to end: a grid block at its box, a list row or column event
 * at the end of its text, leaving out a part pinned to the row's far edge. happy-dom lays
 * nothing out, so the geometry is stubbed: each text node is given its line boxes by its text.
 */

const line = (left: number, right: number) => ({ left, right });

describe('textBlockRight', () => {
  it('ends a block of lines at its longest one', () => {
    // Title, time and location lines of a list row, all starting at the same place.
    expect(textBlockRight([line(110, 230), line(130, 200), line(130, 260)])).toBe(260);
  });

  it('leaves out a part pinned to the far edge, past a wide gap', () => {
    // A weather badge at the right end of a row as wide as the card.
    expect(textBlockRight([line(1090, 1102), line(110, 230), line(130, 200)])).toBe(230);
  });

  it('keeps a part only a narrow gap away, such as words after an icon', () => {
    expect(textBlockRight([line(110, 230), line(260, 300)])).toBe(300);
  });

  it('measures nothing without text', () => {
    expect(textBlockRight([])).toBeUndefined();
    expect(textBlockRight([line(50, 50)])).toBeUndefined();
  });
});

describe('eventBox', () => {
  const box = { left: 100, top: 200, right: 1100, bottom: 260, width: 1000, height: 60 };
  const lines: Record<string, Array<{ left: number; right: number }>> = {
    'Swim lesson': [line(110, 200)],
    '16:00 - 17:00': [line(130, 230)],
    '6°': [line(1080, 1095)],
  };

  function stubLayout() {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(box as DOMRect);
    let selected: Node | null = null;
    vi.spyOn(document, 'createRange').mockImplementation(
      () =>
        ({
          selectNodeContents: (node: Node) => (selected = node),
          getClientRects: () => lines[selected?.nodeValue?.trim() ?? ''] ?? [],
        }) as unknown as Range,
    );
  }

  function row(classes: string) {
    const el = document.createElement('div');
    el.className = classes;
    el.innerHTML =
      '<span class="event-title">Swim lesson</span> <span>6°</span><div>16:00 - 17:00</div>';
    document.body.append(el);
    return el;
  }

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('ends a list row or column event where its text does, not where the card does', () => {
    stubLayout();
    expect(eventBox(row('event event-first'))).toEqual({
      left: 100,
      top: 200,
      right: 230,
      bottom: 260,
    });
  });

  it('never ends past its own box, as text cut short by an ellipsis would', () => {
    stubLayout();
    lines['Swim lesson'] = [line(110, 1400)];
    try {
      expect(eventBox(row('event')).right).toBe(1100);
    } finally {
      lines['Swim lesson'] = [line(110, 200)];
    }
  });

  it('measures from inside the event too, as a keyboard press on its button does', () => {
    stubLayout();
    const button = document.createElement('div');
    button.setAttribute('role', 'button');
    const event = row('event');
    button.append(...Array.from(event.childNodes));
    event.append(button);
    expect(eventBox(button).right).toBe(230);
  });

  it.each([
    ['a grid block', 'rgba(63, 81, 181, 0.2)'],
    // happy-dom keeps an rgba() as written; Chrome's color() form is read in `paints` below.
    ['a list row under event_background_opacity', 'rgba(0, 154, 199, 0.2)'],
  ])('keeps the box of %s, which is drawn tinted', (_name, tint) => {
    stubLayout();
    const tinted = row('event');
    tinted.style.backgroundColor = tint;
    expect(eventBox(tinted).right).toBe(1100);
  });

  it('measures the words of a row whose tint is fully transparent', () => {
    stubLayout();
    const clear = row('event');
    clear.style.backgroundColor = 'rgba(0, 0, 0, 0)';
    expect(eventBox(clear).right).toBe(230);
  });

  it('keeps the box of a right-to-left row, whose words it does not measure', () => {
    stubLayout();
    const rtl = row('event');
    rtl.style.direction = 'rtl';
    expect(eventBox(rtl).right).toBe(1100);
  });

  it('keeps the box of anything that is not an event, such as a button', () => {
    stubLayout();
    const button = document.createElement('button');
    button.textContent = 'Swim lesson';
    document.body.append(button);
    expect(eventBox(button).right).toBe(1100);
  });
});

describe('paints', () => {
  it.each([
    ['rgba(0, 0, 0, 0)', false],
    ['transparent', false],
    ['', false],
    ['color(srgb 0 0.6 0.78 / 0)', false],
    ['rgb(0 0 0 / 0%)', false],
    ['rgba(63, 81, 181, 0.2)', true],
    ['rgb(255, 0, 0)', true],
    ['color(srgb 0 0.6 0.78 / 0.2)', true],
    ['rgb(0 0 0 / 50%)', true],
    ['a color it cannot read', true],
  ])('reads %j as painting: %j', (color, painted) => {
    expect(paints(color)).toBe(painted);
  });
});

/**
 * Where details open (backlog item 624): beside the pressed row as a whole, an event's and a
 * to-do's alike, wherever they are drawn, and List's rows beside their words as List's events
 * always opened. Each case is a surface's own markup; happy-dom lays nothing out, so each element
 * is given its box, and each text node its line boxes by its text.
 */
describe('detailsBox', () => {
  const ROW = { left: 100, top: 200, right: 500, bottom: 240 };
  const INNER = { left: 130, top: 200, right: 500, bottom: 240 };
  /** A to-do's cell on a calendar day, which its row reaches past. */
  const CELL = { left: 112, top: 200, right: 500, bottom: 240 };
  /** Where the words end: the title's line, then a time pinned to the far edge. */
  const WORDS = 180;
  /** The row's words, from the title's start to its end, top to bottom the row's. */
  const WORDS_BOX = { left: 110, top: 200, right: WORDS, bottom: 240 };
  const boxes = new Map<Element, typeof ROW>();
  /** Each text's line box, by its text. */
  let lines: Record<string, typeof ROW> = {};

  function stubLayout() {
    lines = {
      'Swim lesson': { left: 110, top: 210, right: WORDS, bottom: 230 },
      '16:00': { left: 460, top: 210, right: 495, bottom: 230 },
    };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const box = boxes.get(this) ?? { left: 0, top: 0, right: 0, bottom: 0 };
      return { ...box, width: box.right - box.left, height: box.bottom - box.top } as DOMRect;
    });
    let selected: Node | null = null;
    vi.spyOn(document, 'createRange').mockImplementation(
      () =>
        ({
          selectNodeContents: (node: Node) => (selected = node),
          getClientRects: () => {
            const line = lines[selected?.nodeValue?.trim() ?? ''];
            return line ? [line] : [];
          },
        }) as unknown as Range,
    );
  }

  /** Builds a surface's markup and gives its row, its cell and what is pressed their boxes. */
  function surface(html: string, pressed: string, row: string) {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    const element = host.querySelector(pressed)!;
    const outer = host.querySelector(row)!;
    const cell = host.querySelector('.todo-cell');
    if (cell) boxes.set(cell, CELL);
    boxes.set(outer, ROW);
    if (element !== outer) boxes.set(element, INNER);
    return element;
  }

  /** Makes an element clip what overflows it, at a box of its own. */
  function clips(
    element: Element,
    box: typeof ROW,
    overflow: 'overflowX' | 'overflowY' | 'overflow',
  ) {
    boxes.set(element, box);
    (element as HTMLElement).style[overflow] = 'hidden';
    Object.defineProperty(element, 'clientWidth', {
      value: box.right - box.left,
      configurable: true,
    });
    Object.defineProperty(element, 'clientHeight', {
      value: box.bottom - box.top,
      configurable: true,
    });
  }

  const TEXT = '<span class="title">Swim lesson</span><span>16:00</span>';
  const todo = (cell: string) =>
    `${cell}<div class="todo-row"><label class="todo-check"><input type="checkbox"></label><button class="todo-body">${TEXT}</button><button class="todo-info"></button></div>`;

  afterEach(() => {
    vi.restoreAllMocks();
    boxes.clear();
    document.body.innerHTML = '';
  });

  it.each([
    [
      'the Day Panel’s and the Day List’s event',
      `<table class="month-day-table"><tr><td class="event"><div class="event-button">${TEXT}</div></td></tr></table>`,
      '.event-button',
      'td',
    ],
    [
      'the Day Panel’s and the Day List’s to-do',
      `<table class="month-day-table"><tr>${todo('<td class="event todo-cell">')}</td></tr></table>`,
      '.todo-body',
      '.todo-row',
    ],
    ['a Columns event', `<div class="event">${TEXT}</div>`, '.event', '.event'],
    ['a Columns to-do', `${todo('<div class="todo-cell">')}</div>`, '.todo-body', '.todo-row'],
    [
      'a wide month’s line',
      `<div class="event month-line">${TEXT}</div>`,
      '.month-line',
      '.month-line',
    ],
    [
      'a wide month’s to-do line',
      `<button class="month-line todo-line">${TEXT}</button>`,
      '.todo-line',
      '.todo-line',
    ],
    ['a Grid to-do pill', `<button class="todo-grid-pill">${TEXT}</button>`, 'button', 'button'],
    ['a sidebar’s, a peek’s or the To-dos view’s row', todo(''), '.todo-body', '.todo-row'],
    // The (i) holds no words of its own: the row's are measured, whatever was pressed in it.
    ['the To-dos view’s (i)', todo(''), '.todo-info', '.todo-row'],
  ])(
    'opens %s beside its whole row, and beside both edges of its words without room',
    (_, html, pressed, row) => {
      stubLayout();
      const element = surface(html, pressed, row);
      // A to-do's row, its ring and its wash, reaches past the cell it sits in on a day.
      expect(rowOf(element)).toBe(element.ownerDocument.querySelector(row));
      expect(detailsBox(element)).toEqual({ rect: ROW, words: WORDS_BOX });
    },
  );

  it('keeps a Grid block’s box, which it is drawn as', () => {
    stubLayout();
    const block = surface(`<div class="event grid-event">${TEXT}</div>`, '.event', '.event');
    (block as HTMLElement).style.backgroundColor = 'rgba(63, 81, 181, 0.2)';
    expect(detailsBox(block)?.rect).toEqual(ROW);
  });

  it('measures a right-to-left row’s words from their start on the right', () => {
    stubLayout();
    // The title at the row's right, its time pinned to the left edge.
    lines['Swim lesson'] = { left: 400, top: 210, right: 490, bottom: 230 };
    lines['16:00'] = { left: 105, top: 210, right: 140, bottom: 230 };
    const element = surface(todo('<div class="todo-cell">') + '</div>', '.todo-body', '.todo-row');
    (element.closest('.todo-row') as HTMLElement).style.direction = 'rtl';
    expect(detailsBox(element)).toEqual({ rect: ROW, words: { ...ROW, left: 400, right: 490 } });
  });

  describe('what can be seen of a row', () => {
    it('leaves out the part its list has scrolled away, and the words with it', () => {
      stubLayout();
      // A search result half under its list's top edge, the panel's header above it.
      const element = surface(
        `<div class="results"><div class="result">${TEXT}</div></div>`,
        '.result',
        '.result',
      );
      clips(element.parentElement!, { left: 0, top: 215, right: 600, bottom: 700 }, 'overflowY');
      expect(detailsBox(element)).toEqual({
        rect: { ...ROW, top: 215 },
        words: { ...WORDS_BOX, top: 215 },
      });
    });

    it('leaves out what is past the screen’s edge', () => {
      stubLayout();
      const element = surface(`<div class="event">${TEXT}</div>`, '.event', '.event');
      const top = window.innerHeight - 20;
      boxes.set(element, { ...ROW, top, bottom: top + 40 });
      expect(detailsBox(element)?.rect).toEqual({ ...ROW, top, bottom: window.innerHeight });
    });

    it('leaves out what is past the part of a pinch-zoomed page in sight (backlog item 859)', () => {
      stubLayout();
      // 1024 × 768 magnified twice: 512 × 384 in sight from (300, 150), which Safari's window
      // reports as its size, a box measured from the page's corner all the same.
      // Client coordinates as Chrome measures them, from the page's corner.
      fakePinch({
        width: 1024,
        height: 768,
        scale: 2,
        left: 300,
        top: 150,
        webkit: true,
        visualClient: false,
      });
      const element = surface(`<div class="event">${TEXT}</div>`, '.event', '.event');
      expect(detailsBox(element)?.rect).toEqual({ ...ROW, left: 300 });
    });

    it('leaves out what is past the part in sight where client coordinates start there', () => {
      stubLayout();
      fakePinch({ width: 1024, height: 768, scale: 2, left: 300, top: 150, webkit: true });
      const element = surface(`<div class="event">${TEXT}</div>`, '.event', '.event');
      boxes.set(element, { left: -50, top: 100, right: 600, bottom: 140 });
      expect(detailsBox(element)?.rect).toEqual({ left: 0, top: 100, right: 512, bottom: 140 });
    });

    it('is not clipped by what lies around a panel fixed in place', () => {
      stubLayout();
      // A dialog sits above the page, which clips nothing it draws.
      const element = surface(
        `<div class="page"><div class="dialog"><div class="event">${TEXT}</div></div></div>`,
        '.event',
        '.event',
      );
      const dialog = element.parentElement as HTMLElement;
      dialog.style.position = 'fixed';
      // The page would cut the row in half, were the dialog not above it.
      clips(dialog.parentElement!, { left: 0, top: 0, right: 300, bottom: 220 }, 'overflow');
      expect(detailsBox(element)?.rect).toEqual(ROW);
    });

    it('clips a fixed panel at its transformed containing block, not the wrappers it escapes', () => {
      stubLayout();
      const element = surface(
        `<div class="page" style="transform: translateZ(0)"><div class="wrapper"><div class="dialog" style="position: fixed"><div class="event">${TEXT}</div></div></div></div>`,
        '.event',
        '.event',
      );
      clips(element.closest('.page')!, { left: 0, top: 0, right: 460, bottom: 220 }, 'overflow');
      // This wrapper is inside the containing block, so the fixed panel escapes its overflow.
      clips(element.closest('.wrapper')!, { left: 0, top: 0, right: 300, bottom: 210 }, 'overflow');
      expect(detailsBox(element)?.rect).toEqual({ ...ROW, right: 460, bottom: 220 });
    });

    it.each([false, true])(
      'keeps top-layer content above a transformed page (nested fixed: %s)',
      (nested) => {
        stubLayout();
        const element = surface(
          `<div class="page" style="transform: translateZ(0)"><dialog style="position: fixed">${nested ? '<div style="position: fixed">' : ''}<div class="event">${TEXT}</div>${nested ? '</div>' : ''}</dialog></div>`,
          '.event',
          '.event',
        );
        const dialog = element.closest('dialog')!;
        // happy-dom does not implement the modal state selector.
        vi.spyOn(dialog, 'matches').mockImplementation((selector) => selector === ':modal');
        clips(element.closest('.page')!, { left: 0, top: 0, right: 300, bottom: 220 }, 'overflow');
        expect(detailsBox(element)?.rect).toEqual(ROW);
      },
    );

    it('scales client sizes, border offsets and pinned heights into viewport pixels', () => {
      stubLayout();
      const element = surface(
        `<div class="area"><div class="event">${TEXT}</div></div>`,
        '.event',
        '.event',
      );
      const area = element.parentElement as HTMLElement;
      // A 220x180 border box scaled 2x horizontally and 0.5x vertically. Its client box is
      // 200x160, inset 10px each way; the pinned rows cover 60 local pixels at its top.
      clips(area, { left: 70, top: 170, right: 510, bottom: 260 }, 'overflow');
      Object.defineProperties(area, {
        clientWidth: { value: 200 },
        clientHeight: { value: 160 },
        clientLeft: { value: 10 },
        clientTop: { value: 10 },
        offsetWidth: { value: 220 },
        offsetHeight: { value: 180 },
      });
      area.style.setProperty('--calendar-card-pinned-head-height', '60px');
      expect(detailsBox(element)?.rect).toEqual({ ...ROW, right: 490, top: 205 });
    });

    it.each([1, 1.5, 0.75])(
      'does not count classic scrollbars as a transform (actual scale: %s)',
      (scale) => {
        stubLayout();
        const element = surface(
          `<div class="area"><div class="event">${TEXT}</div></div>`,
          '.event',
          '.event',
        );
        boxes.set(element, { ...ROW, bottom: 400 });
        const area = element.parentElement as HTMLElement;
        // Classic 15px scrollbars reduce computed content sizes, not the border box.
        area.style.cssText =
          'width: 185px; height: 85px; padding: 10px; border: 2px solid; box-sizing: content-box';
        clips(
          area,
          { left: 100, top: 190, right: 100 + 224 * scale, bottom: 190 + 124 * scale },
          'overflow',
        );
        Object.defineProperties(area, {
          clientWidth: { value: 205 },
          clientHeight: { value: 105 },
          clientLeft: { value: 2 },
          clientTop: { value: 2 },
          offsetWidth: { value: 224 },
          offsetHeight: { value: 124 },
        });
        expect(detailsBox(element)?.rect).toEqual({
          left: 100 + 2 * scale,
          top: 200,
          right: 100 + 207 * scale,
          bottom: 190 + 107 * scale,
        });
      },
    );

    it('does not mistake rounded layout sizes for a scale on an ordinary fractional-width box', () => {
      stubLayout();
      const element = surface(
        `<div class="area"><div class="event">${TEXT}</div></div>`,
        '.event',
        '.event',
      );
      const area = element.parentElement as HTMLElement;
      area.style.cssText = 'width: 392.4px; padding: 3px; border: 1px solid; overflow: hidden';
      // Computed style serializes fewer decimals than getBoundingClientRect.
      boxes.set(area, { left: 100, top: 190, right: 500.40001, bottom: 250 });
      Object.defineProperties(area, {
        clientWidth: { value: 398 },
        clientHeight: { value: 58 },
        clientLeft: { value: 1 },
        clientTop: { value: 1 },
        offsetWidth: { value: 400 },
        offsetHeight: { value: 60 },
      });
      expect(detailsBox(element)?.rect).toEqual({ ...ROW, left: 101, right: 499 });
    });

    it('includes clipping wrappers around an assigned slot, then the shadow host', () => {
      stubLayout();
      const element = surface(`<div class="event">${TEXT}</div>`, '.event', '.event');
      const host = element.parentElement!;
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML = '<div class="clip"><slot></slot></div>';
      // happy-dom does not assign light-tree children to slots.
      Object.defineProperty(element, 'assignedSlot', { value: shadow.querySelector('slot') });
      clips(
        shadow.querySelector('.clip')!,
        { left: 0, top: 0, right: 460, bottom: 220 },
        'overflow',
      );
      clips(host, { left: 120, top: 0, right: 600, bottom: 700 }, 'overflow');
      expect(detailsBox(element)?.rect).toEqual({ ...ROW, left: 120, right: 460, bottom: 220 });
    });

    it('leaves nothing to open beside where none of the row is in sight', () => {
      stubLayout();
      // A row scrolled out of a list that scrolls sideways, still holding focus for a key.
      const element = surface(
        `<div class="results"><div class="result">${TEXT}</div></div>`,
        '.result',
        '.result',
      );
      clips(element.parentElement!, { left: 600, top: 0, right: 1000, bottom: 700 }, 'overflowX');
      expect(detailsBox(element)).toBeUndefined();
      // List's rows the same.
      document.body.innerHTML = '';
      const event = surface(
        `<div class="area"><table class="day-table"><tr><td class="event"><div class="event-button">${TEXT}</div></td></tr></table></div>`,
        '.event-button',
        'td',
      );
      clips(event.closest('.area')!, { left: 600, top: 0, right: 1000, bottom: 700 }, 'overflowX');
      expect(detailsBox(event)).toBeUndefined();
    });

    it('keeps the box of a row not laid out, which has no size to see', () => {
      stubLayout();
      const element = surface(`<div class="event">${TEXT}</div>`, '.event', '.event');
      boxes.delete(element);
      expect(detailsBox(element)).toEqual({ rect: { left: 0, top: 0, right: 0, bottom: 0 } });
    });

    /** The card's events area scrolling from y 100, the rows pinned at its top 230px tall. */
    const pinnedArea = (inner: string) => {
      const element = surface(`<div class="content-container">${inner}</div>`, '.event', '.event');
      const row = { ...ROW, top: 300, bottom: 340 };
      boxes.set(element, row);
      const area = element.closest<HTMLElement>('.content-container')!;
      clips(area, { left: 0, top: 100, right: 600, bottom: 700 }, 'overflowY');
      area.style.setProperty('--calendar-card-pinned-head-height', '230px');
      return { element, row };
    };

    it('leaves out the part of a row scrolled under the rows pinned at the top', () => {
      stubLayout();
      const { element, row } = pinnedArea(`<div class="event">${TEXT}</div>`);
      expect(detailsBox(element)?.rect).toEqual({ ...row, top: 330 });
    });

    it('leaves a row in the pinned rows whole, as they stick', () => {
      stubLayout();
      // A Grid banner in the all-day band, pinned with the day headers.
      const { element, row } = pinnedArea(
        `<div class="band" style="position: sticky"><div class="event">${TEXT}</div></div>`,
      );
      expect(detailsBox(element)?.rect).toEqual(row);
    });

    it('counts only the words that can be seen, not a title cut short or a hidden label', () => {
      stubLayout();
      lines['Visually hidden'] = { left: 101, top: 201, right: 102, bottom: 202 };
      const element = surface(
        `<div class="event"><span class="hidden">Visually hidden</span>${TEXT}</div>`,
        '.event',
        '.event',
      );
      // The title's box ends at 150, where its ellipsis is, and the hidden label is a pixel.
      clips(
        element.querySelector('.title')!,
        { left: 110, top: 210, right: 150, bottom: 230 },
        'overflow',
      );
      clips(
        element.querySelector('.hidden')!,
        { left: 101, top: 201, right: 102, bottom: 202 },
        'overflow',
      );
      expect(detailsBox(element)?.words).toEqual({ ...WORDS_BOX, right: 150 });
    });
  });

  describe('in List, whose rows run the card’s width', () => {
    const listEvent = `<table class="day-table"><tr><td class="event"><div class="event-button">${TEXT}</div></td></tr></table>`;
    const listTodo = `<table class="day-table"><tr>${todo('<td class="event todo-cell">')}</td></tr></table>`;

    it('opens an event and a to-do beside their words, untinted', () => {
      stubLayout();
      const event = surface(listEvent, '.event-button', 'td');
      expect(detailsBox(event)).toEqual({ rect: { ...INNER, right: WORDS } });
      document.body.innerHTML = '';
      const item = surface(listTodo, '.todo-body', '.todo-row');
      expect(detailsBox(item)).toEqual({ rect: { ...INNER, right: WORDS } });
    });

    it('opens a to-do beside its box where the events are tinted, as they open', () => {
      stubLayout();
      const event = surface(listEvent, '.event-button', 'td');
      (event.closest('td') as HTMLElement).style.backgroundColor = 'rgba(0, 154, 199, 0.2)';
      expect(detailsBox(event)).toEqual({ rect: INNER });
      document.body.innerHTML = '';
      const item = surface(listTodo, '.todo-body', '.todo-row');
      expect(detailsBox(item, () => true)).toEqual({ rect: INNER });
    });
  });
});

describe('placeAt beside a row', () => {
  const VIEWPORT = { width: 1400, height: 900 };
  const row = { left: 20, top: 300, right: 1380, bottom: 340 };

  it('opens beside the words of a row too wide for anything beside it', () => {
    const words = { ...row, right: 200 };
    const placed = placeAt({ x: 700, y: 320, rect: row, words }, 200, VIEWPORT, 340);
    expect(placed.left).toBe(200 + GAP);
    expect(placed.arrow?.side).toBe('left');
    // It grows out of the row's middle, at the end of its words.
    expect(placed.top + placed.arrow!.at).toBe(320);
    expect(arrowPoint(placed.arrow!)).toBe(`left ${placed.arrow!.at}px`);
  });

  it('opens on the side of the words where only that side has room', () => {
    // A 780px window, a row from 344 to 676 whose words run from 371 to 430: neither side of the
    // row fits 340px, and only the words' start does.
    const rect = { left: 344, top: 300, right: 676, bottom: 340 };
    const words = { ...rect, left: 371, right: 430 };
    const placed = placeAt({ x: 510, y: 320, rect, words }, 200, { width: 780, height: 900 }, 340);
    expect(placed.left).toBe(371 - GAP - 340);
    expect(placed.arrow?.side).toBe('right');
  });

  it('opens on no side that would put it off the screen, centered instead', () => {
    // A row past the window's right edge, and one past its left: neither side is on screen.
    const viewport = { width: 1592, height: 900 };
    for (const rect of [
      { left: 1652, top: 300, right: 1992, bottom: 340 },
      { left: -400, top: 300, right: -10, bottom: 340 },
    ]) {
      const placed = placeAt({ x: 0, y: 320, rect }, 200, viewport, 340);
      expect(placed.arrow).toBeUndefined();
      expect(placed.left).toBe((1592 - 340) / 2);
    }
  });

  it('opens beside the whole row wherever it has room, and centered without words', () => {
    const words = { ...row, right: 200 };
    const narrow = { left: 20, top: 300, right: 400, bottom: 340 };
    expect(placeAt({ x: 0, y: 0, rect: narrow, words }, 200, VIEWPORT, 340).left).toBe(400 + GAP);
    const centered = placeAt({ x: 700, y: 320, rect: row }, 200, VIEWPORT, 340);
    expect(centered.arrow).toBeUndefined();
    expect(centered.left).toBe((1400 - 340) / 2);
  });
});
