/**
 * A layout for a Summary or a List that scrolls on, which happy-dom gives nothing: every day a row of its own,
 * one under another in the events area, under the room the area leaves above them. As in a browser the
 * area is never scrolled past what it holds: one that became shorter, or taller itself, is moved up, and
 * says so with the next frame as for a hand.
 */

/**
 * A day's height, with the room to the next, what one takes besides, by its date, a note's, that of a
 * month's rule outside the days, and the area's. A List's days are as tall as their rows, where those have
 * a height, and the room, and a Summary's as its entries, one to a line, where a line has one. `under` is
 * what a line of the card's own under them takes from it, and `heads` how high the names of List's lanes are,
 * which stay over the days at its top.
 */
const SIZE = {
  day: 40,
  gap: 8,
  note: 32,
  rule: 30,
  area: 400,
  width: 800,
  row: 0,
  line: 0,
  under: 0,
  heads: 0,
};
export const size = { ...SIZE, tall: new Map<string, number>() };

/** Gives them back their sizes. */
export const resetSize = (): void => void Object.assign(size, SIZE, { tall: new Map() });

const pxOf = (each: Element | null, name: string): number =>
  parseFloat((each as HTMLElement | null)?.style.getPropertyValue(name) ?? '') || 0;

const entriesIn = (part: Element): Element[] => [
  ...part.querySelectorAll('.summary-line > :not(.summary-more)'),
];

/** The rows a day is high: its table's, or its fullest lane's, and one where no lane has any. */
const rowsOf = (part: Element): number => {
  const rows = [...part.querySelectorAll('.day-table')].map(
    (each) => each.querySelectorAll('tr').length,
  );
  return Math.max(part.querySelector('.lane-day') ? 1 : 0, ...rows);
};

const heightOf = (each: Element): number => {
  if (each.matches('.days-part')) {
    if (size.row > 0) return rowsOf(each) * size.row + size.gap;
    if (size.line > 0) return entriesIn(each).length * size.line + size.gap;
    return size.day + (size.tall.get((each as HTMLElement).dataset.day!) ?? 0);
  }
  if (each.matches('.days-run-room')) return pxOf(each, 'height');
  if (each.matches('.lane-heads')) return size.heads;
  if (each.matches('.days-run > :is(.month-separator, .separator)')) return size.rule;
  const holds = each.matches('.list-note') || each.querySelector('.list-note') !== null;
  return holds ? size.note : 0;
};

const observers = new Set<{ readonly call: () => void }>();

/** Has everything that watches a size hear of one that changed (`size`), as after a layout. */
export const resized = (): void => {
  for (const { call } of [...observers]) call();
};

const scrolls = new WeakMap<Element, number>();

/** How far down the area's content one of the run's boxes begins. */
export function topOf(part: Element): number {
  const run = part.closest('.days-run')!;
  let top = pxOf(run, 'margin-top');
  for (const each of run.children) {
    if (each === part) break;
    top += heightOf(each);
  }
  return top;
}

const isArea = (each: Element) => each.matches('.content-container');

/** What a card takes beside its events area, and that area's height where it is as tall as a page. */
const PAGED = { head: 100, area: 160 };

/** The height of the card's box or its events area, from outside: a page's own where the card has none. */
const outerHeight = (each: HTMLElement): number => {
  const card = each.closest<HTMLElement>('ha-card')!;
  const isPaged = card.style.height === '' && !card.querySelector('.days-run');
  const area = isPaged ? PAGED.area : size.area;
  return each === card ? PAGED.head + area : area - size.under;
};

/** Lays the card out until the returned function is called. */
export function layOut(): () => void {
  const element = HTMLElement.prototype;
  const any = Element.prototype;
  const kept: Array<[object, string, PropertyDescriptor | undefined]> = [];
  const define = (on: object, name: string, descriptor: PropertyDescriptor) => {
    kept.push([on, name, Object.getOwnPropertyDescriptor(on, name)]);
    Object.defineProperty(on, name, { configurable: true, ...descriptor });
  };
  const get = (name: string, value: (this: HTMLElement) => number) =>
    define(element, name, { get: value });
  get('offsetTop', function () {
    const part = this.closest(
      '.days-part, .days-run-end, .days-run > :is(.month-separator, .separator)',
    );
    // In whole pixels, as a browser tells it, whatever part of one the days take.
    return part ? Math.round(topOf(part)) : 0;
  });
  get('offsetHeight', function () {
    if (isArea(this) || this.matches('ha-card')) return outerHeight(this);
    const part = this.closest('.days-part');
    if (part && part !== this) {
      if (size.row > 0 || size.line > 0) return heightOf(part) - size.gap;
      const { day } = (part as HTMLElement).dataset;
      return size.day + (size.tall.get(day!) ?? 0) - size.gap;
    }
    return this.closest('.days-run') ? heightOf(this) : 0;
  });
  const box = any.getBoundingClientRect;
  define(any, 'getBoundingClientRect', {
    writable: true,
    value(this: Element) {
      const isLaid = size.row > 0 || size.line > 0;
      const part = isLaid ? this.closest('.days-part') : null;
      const area = this.closest('.content-container');
      if (this.matches('.lane-heads')) return new DOMRect(0, 0, size.width, size.heads);
      if (!isLaid || !area || (this !== area && !part)) return box.call(this);
      if (this === area) return new DOMRect(0, 0, size.width, size.area - size.under);
      const tall = size.row || size.line;
      const rows = size.row > 0 ? [...part!.querySelectorAll('.day-table tr')] : entriesIn(part!);
      const own = this.closest('.day-table');
      const row = rows
        .filter((each) => !own || each.closest('.day-table') === own)
        .findIndex((each) => each.contains(this));
      // A turn under way has it somewhere on its way, and the rows in it.
      const moved = (part as HTMLElement).style.willChange === 'transform' ? 90 : 0;
      const top = topOf(part!) + moved - area.scrollTop + Math.max(0, row) * tall;
      return new DOMRect(0, top, size.width, row < 0 ? heightOf(part!) - size.gap : tall);
    },
  });
  get('offsetWidth', () => Math.round(size.width));
  get('clientHeight', function () {
    return isArea(this) ? size.area - size.under : 0;
  });
  get('clientWidth', () => Math.round(size.width));
  get('scrollHeight', function () {
    const last = isArea(this) && this.querySelector(':scope > .days-run')?.lastElementChild;
    if (!last) return 0;
    const room = pxOf(last.parentElement, 'padding-bottom');
    return Math.max(size.area - size.under, topOf(last) + heightOf(last) + room);
  });
  // Heard with the next frame, whether a hand, the card or the browser moved it.
  const move = (area: Element, to: number): number => {
    const most = Math.max(0, area.scrollHeight - area.clientHeight);
    // By whole pixels, as Safari.
    const at = Math.round(Math.max(0, Math.min(to, most)));
    if (at !== (scrolls.get(area) ?? 0)) {
      scrolls.set(area, at);
      setTimeout(() => area.dispatchEvent(new Event('scroll')), 0);
    }
    return at;
  };
  const native = Object.getOwnPropertyDescriptor(any, 'scrollTop')!;
  define(any, 'scrollTop', {
    get(this: Element) {
      return isArea(this) ? move(this, scrolls.get(this) ?? 0) : native.get!.call(this);
    },
    set(this: Element, to: number) {
      if (isArea(this)) move(this, to);
      else native.set!.call(this, to);
    },
  });
  define(any, 'scrollTo', {
    writable: true,
    value(this: HTMLElement, to: ScrollToOptions) {
      this.scrollTop = to.top ?? 0;
    },
  });
  // A slide is over as it sets off where a browser plays none; `recordArrivals` brings one that does.
  define(any, 'animate', { writable: true, value: undefined });
  const watcher = class {
    private readonly _seen = new Set<Element>();
    constructor(private readonly _hear: (entries: unknown[], self: unknown) => void) {}
    readonly call = () => {
      if (this._seen.size > 0) this._hear([], this);
    };
    observe(each: Element) {
      this._seen.add(each);
      observers.add(this);
    }
    unobserve(each: Element) {
      this._seen.delete(each);
    }
    disconnect() {
      this._seen.clear();
      observers.delete(this);
    }
  };
  define(globalThis, 'ResizeObserver', { writable: true, value: watcher });
  return () => {
    observers.clear();
    for (const [on, name, was] of kept) {
      if (was) Object.defineProperty(on, name, was);
      else Reflect.deleteProperty(on, name);
    }
  };
}
