import { afterEach, describe, expect, it, vi } from 'vitest';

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
  /** Where the words end: the title's line, then a time pinned to the far edge. */
  const WORDS = 180;
  const boxes = new Map<Element, typeof ROW>();

  function stubLayout() {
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
            const words = selected?.nodeValue?.trim();
            if (words === 'Swim lesson') return [{ left: 110, right: WORDS }];
            return words === '16:00' ? [{ left: 460, right: 495 }] : [];
          },
        }) as unknown as Range,
    );
  }

  /** Builds a surface's markup and gives its row and what is pressed their boxes. */
  function surface(html: string, pressed: string, row: string) {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    const element = host.querySelector(pressed)!;
    const outer = host.querySelector(row)!;
    boxes.set(outer, ROW);
    if (element !== outer) boxes.set(element, INNER);
    return element;
  }

  const TEXT = '<span>Swim lesson</span><span>16:00</span>';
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
      'td',
    ],
    ['a Columns event', `<div class="event">${TEXT}</div>`, '.event', '.event'],
    ['a Columns to-do', `${todo('<div class="todo-cell">')}</div>`, '.todo-body', '.todo-cell'],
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
    ['the To-dos view’s (i)', todo(''), '.todo-info', '.todo-row'],
  ])(
    'opens %s beside its whole row, and beside its words without room',
    (_, html, pressed, row) => {
      stubLayout();
      const element = surface(html, pressed, row);
      expect(rowOf(element)).toBe(element.ownerDocument.querySelector(row));
      const box = detailsBox(element);
      expect(box.rect).toEqual(ROW);
      // The (i) holds no words of its own.
      expect(box.words).toEqual(pressed === '.todo-info' ? undefined : { ...ROW, right: WORDS });
    },
  );

  it('keeps a Grid block’s box, which it is drawn as', () => {
    stubLayout();
    const block = surface(`<div class="event grid-event">${TEXT}</div>`, '.event', '.event');
    (block as HTMLElement).style.backgroundColor = 'rgba(63, 81, 181, 0.2)';
    expect(detailsBox(block).rect).toEqual(ROW);
  });

  it('opens a right-to-left row beside its whole row, measuring no words', () => {
    stubLayout();
    const element = surface(
      `${todo('<div class="todo-cell" dir="rtl">')}</div>`,
      '.todo-body',
      '.todo-cell',
    );
    (element.closest('.todo-cell') as HTMLElement).style.direction = 'rtl';
    expect(detailsBox(element)).toEqual({ rect: ROW });
  });

  describe('in List, whose rows run the card’s width', () => {
    const listEvent = `<table class="day-table"><tr><td class="event"><div class="event-button">${TEXT}</div></td></tr></table>`;
    const listTodo = `<table class="day-table"><tr>${todo('<td class="event todo-cell">')}</td></tr></table>`;

    it('opens an event and a to-do beside their words, untinted', () => {
      stubLayout();
      const event = surface(listEvent, '.event-button', 'td');
      expect(detailsBox(event)).toEqual({ rect: { ...INNER, right: WORDS } });
      document.body.innerHTML = '';
      const item = surface(listTodo, '.todo-body', 'td');
      expect(detailsBox(item)).toEqual({ rect: { ...INNER, right: WORDS } });
    });

    it('opens a to-do beside its box where the events are tinted, as they open', () => {
      stubLayout();
      const event = surface(listEvent, '.event-button', 'td');
      (event.closest('td') as HTMLElement).style.backgroundColor = 'rgba(0, 154, 199, 0.2)';
      expect(detailsBox(event)).toEqual({ rect: INNER });
      document.body.innerHTML = '';
      const item = surface(listTodo, '.todo-body', 'td');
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

  it('opens beside the whole row wherever it has room, and centered without words', () => {
    const words = { ...row, right: 200 };
    const narrow = { left: 20, top: 300, right: 400, bottom: 340 };
    expect(placeAt({ x: 0, y: 0, rect: narrow, words }, 200, VIEWPORT, 340).left).toBe(400 + GAP);
    const centered = placeAt({ x: 700, y: 320, rect: row }, 200, VIEWPORT, 340);
    expect(centered.arrow).toBeUndefined();
    expect(centered.left).toBe((1400 - 340) / 2);
  });
});
