/**
 * A layout for List's columns, which happy-dom gives nothing: every item is as tall as its title says,
 * a day's date 50px, and the card as wide and as tall as a test asks.
 */

/**
 * The card's sizes, how wide a column of it is, what stands on it but the events area, and how far the
 * page is scrolled.
 */
const SIZE = {
  width: 960,
  column: '436px',
  height: 600,
  chrome: 100,
  button: 0,
  screen: 600,
  scrolled: 0,
  /** How tall an item is whose title says nothing of it, as the text has it. */
  row: 50,
  /** The room over a date (`date-level.ts`). */
  overDate: 0,
};
export const size = { ...SIZE };

/** Gives the card its size again. */
export const resetSize = (): void => void Object.assign(size, SIZE);

const rect = (top: number, height: number, width = 0): DOMRect =>
  ({ top, bottom: top + height, left: 0, right: width, x: 0, y: top, width, height }) as DOMRect;

/** An item's height: the number its title ends with, or 50px, and 40px for a title below its label. */
const heightOf = (row: Element): number =>
  Number(row.querySelector('.event-title')?.textContent?.match(/@(\d+)/)?.[1] ?? size.row) +
  (row.querySelector('[data-scroll-below]') ? 40 : 0);

const isRow = (row: Element) => !row.classList.contains('event-gap-row');
export const rowsIn = (within: Element) => [...within.querySelectorAll('tr')].filter(isRow);

/** How far down the screen a row stands: under the rows of its column, or of the whole list. */
function topOf(row: Element): number {
  let top = size.chrome - size.scrolled;
  let box = row.closest('.list-part');
  for (const each of rowsIn(box!)) {
    if (each === row) break;
    top += heightOf(each);
  }
  while ((box = box!.previousElementSibling) && !box.matches('.list-break')) {
    top += rowsIn(box).reduce((sum, each) => sum + heightOf(each), 0);
  }
  return top;
}

/** Lays the card out until the returned function is called. */
export function layOut(): () => void {
  const element = HTMLElement.prototype;
  const any = Element.prototype;
  const kept = (
    [
      [element, 'offsetWidth'],
      [element, 'offsetHeight'],
      [element, 'clientWidth'],
      [element, 'scrollWidth'],
      [any, 'getBoundingClientRect'],
      [any, 'scrollTo'],
    ] as const
  ).map(([on, name]) => ({ on, name, was: Object.getOwnPropertyDescriptor(on, name) }));
  const get = (on: object, name: string, value: (this: HTMLElement) => number) =>
    Object.defineProperty(on, name, { configurable: true, get: value });
  const isArea = (each: Element) => each.classList.contains('content-container');
  get(element, 'offsetWidth', function () {
    return size.width;
  });
  get(element, 'offsetHeight', function () {
    if (this.localName === 'ha-card') return size.height;
    if (isArea(this)) {
      // With what the stylesheet has it keep under its content.
      const under = this.closest('.list-in-columns') ? 12 : 1;
      const row = this.closest('ha-card')!.querySelector('.mode-button') ? size.button : 0;
      return size.height - size.chrome - row + under;
    }
    return this.style.position === 'fixed' ? size.screen : 0;
  });
  get(element, 'clientWidth', function () {
    if (!isArea(this)) return 0;
    return size.width - (this.querySelector('.list-columns.beside') ? 0 : 24);
  });
  get(element, 'scrollWidth', function () {
    const list = isArea(this) ? this.querySelector<HTMLElement>('.list-columns') : null;
    return (list && parseFloat(list.style.width)) || 0;
  });
  any.getBoundingClientRect = function (this: Element) {
    if (this.matches('.list-columns')) return rect(size.chrome - size.scrolled, 0, size.width);
    if (this.matches('.content-container')) return rect(size.chrome - size.scrolled, 5000);
    if (this.matches('.list-part tr')) return rect(topOf(this), isRow(this) ? heightOf(this) : 0);
    if (this.matches('.day-table')) {
      return rect(
        0,
        rowsIn(this).reduce((sum, row) => sum + heightOf(row), 0),
      );
    }
    if (this.matches('.date-level')) return rect(0, size.overDate);
    if (this.matches('.date-column *')) return rect(0, 46);
    // Read by what it holds, a row is 8px taller than read as one, as rounding can have it a little:
    // where that decides, the days stay as they are drawn (`MOST_PASSES`).
    if (this.matches('.day-table td *')) return rect(0, heightOf(this.closest('tr')!));
    return rect(0, 0);
  };
  any.scrollTo = function (this: Element, to?: unknown) {
    this.scrollLeft = (to as ScrollToOptions).left ?? 0;
    this.dispatchEvent(new Event('scroll'));
  };
  return () =>
    kept.forEach(({ on, name, was }) =>
      was ? Object.defineProperty(on, name, was) : Reflect.deleteProperty(on, name),
    );
}
