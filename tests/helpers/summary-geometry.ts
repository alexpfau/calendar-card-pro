/**
 * A laid-out Agenda Summary, for tests that run where nothing lays out.
 *
 * Every title is 8px a character in 14px text, whatever its words, so a cut one keeps at least 84px
 * beside another and 42px alone; a snippet is 40px more, 40px more again with a time and 60px with a
 * trip's day. "+N" is 36px, today's overdue mark as well, a date 50px, and two snippets stand 12px
 * apart. A line is `line` long, and 60px longer
 * where the date stands above it. Every other box stays at happy-dom's 0. No font can be measured
 * here, so a cut title is as wide as its room.
 */

const CHARACTER = 8;

/** The computed styles the card reads of a line and its snippets. */
const STYLES: Readonly<Record<string, string>> = { fontSize: '14px', columnGap: '12px' };

/** How long the days' lines are, which a test may change while the card is drawn. */
export interface SummaryLayout {
  line: number;
  /** Puts happy-dom's own measuring back. */
  restore(): void;
}

function widthOf(element: Element, line: number): number | undefined {
  if (element.matches('.summary-day')) return line + 60;
  if (element.matches('.summary-line')) {
    return element.closest('[data-stacked]') ? line + 60 : line;
  }
  if (element.matches('.summary-date')) return 50;
  if (!element.closest('.summary-line') || element.closest('[hidden]')) return undefined;
  if (element.matches('.summary-more, .todo-entry-date')) return 36;
  if (element.matches('.month-line-title')) {
    const whole = (element.textContent ?? '').trim().length * CHARACTER;
    return Math.min(whole, Number.parseFloat((element as HTMLElement).style.maxWidth) || Infinity);
  }
  if (!element.matches('.summary-snippet')) return undefined;
  const title = element.querySelector('.month-line-title');
  const bare = element.closest<HTMLElement>('[data-bare]')?.dataset.bare;
  const time = element.querySelector('.month-line-time') && bare !== 'times';
  const day = element.querySelector('.summary-day-of') && bare === undefined;
  return 40 + (time ? 40 : 0) + (day ? 60 : 0) + (title ? widthOf(title, line)! : 0);
}

/**
 * Lays out every Summary drawn from now on.
 *
 * @param line - How long a line is
 * @returns The layout, to change and to put back
 */
export function layOutSummary(line: number): SummaryLayout {
  const { getBoundingClientRect } = Element.prototype;
  const { getComputedStyle } = window;
  const layout: SummaryLayout = {
    line,
    restore() {
      Element.prototype.getBoundingClientRect = getBoundingClientRect;
      window.getComputedStyle = getComputedStyle;
    },
  };
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const width = widthOf(this, layout.line);
    if (width === undefined) return getBoundingClientRect.call(this);
    return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 20, width, height: 20 } as DOMRect;
  };
  window.getComputedStyle = ((element: Element, pseudo?: string | null) => {
    const style = getComputedStyle.call(window, element, pseudo ?? undefined);
    const styles = element.matches('.summary-day') ? { width: 'auto' } : STYLES;
    if (!element.matches('.summary-day') && !element.closest('.summary-line')) return style;
    return new Proxy(style, {
      get: (target, key) =>
        (styles as Readonly<Record<string, string>>)[String(key)] ?? Reflect.get(target, key),
    });
  }) as typeof window.getComputedStyle;
  return layout;
}
