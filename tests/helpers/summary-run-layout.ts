/**
 * A layout for a Summary that scrolls on, which happy-dom gives nothing: every day a row of its own,
 * one under another in the events area, under the room the area leaves above them. Nothing clamps where
 * the area is scrolled to, so a test sees every write.
 */

/** A day's height, what one takes besides, by its date, a note's, and the area's. */
const SIZE = { day: 40, note: 32, area: 400, width: 800 };
export const size = { ...SIZE, tall: new Map<string, number>() };

/** Gives them back their sizes. */
export const resetSize = (): void => void Object.assign(size, SIZE, { tall: new Map() });

const LEAD = '--calendar-card-month-days-lead';
const ROOM = '--calendar-card-month-days-room';

const heightOf = (each: Element): number => {
  if (each.matches('.summary-part')) {
    return size.day + (size.tall.get((each as HTMLElement).dataset.day!) ?? 0);
  }
  return each.matches('.list-note, .summary-run-end') ? size.note : 0;
};

/** How far down the area's content one of the run's boxes begins. */
export function topOf(part: Element): number {
  const area = part.closest<HTMLElement>('.content-container')!;
  let top = parseFloat(area.style.getPropertyValue(LEAD)) || 0;
  for (const each of part.closest('.summary-run')!.children) {
    if (each === part) break;
    top += heightOf(each);
  }
  return top;
}

const isArea = (each: Element) => each.matches('.content-container');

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
    const part = this.closest('.summary-part, .summary-run-end');
    return part ? topOf(part) : 0;
  });
  get('offsetHeight', function () {
    if (isArea(this)) return size.area;
    return this.closest('.summary-run') ? heightOf(this) : 0;
  });
  get('offsetWidth', () => size.width);
  get('clientHeight', function () {
    return isArea(this) ? size.area : 0;
  });
  get('clientWidth', () => size.width);
  get('scrollHeight', function () {
    const last = isArea(this) && this.querySelector(':scope > .summary-run')?.lastElementChild;
    if (!last) return 0;
    return topOf(last) + heightOf(last) + (parseFloat(this.style.getPropertyValue(ROOM)) || 0);
  });
  define(any, 'scrollTo', {
    writable: true,
    value(this: HTMLElement, to: ScrollToOptions) {
      this.scrollTop = Math.min(to.top ?? 0, this.scrollHeight - this.clientHeight);
      // Heard with the next frame, as in a browser.
      setTimeout(() => this.dispatchEvent(new Event('scroll')), 0);
    },
  });
  return () => {
    for (const [on, name, was] of kept) {
      if (was) Object.defineProperty(on, name, was);
      else Reflect.deleteProperty(on, name);
    }
  };
}
