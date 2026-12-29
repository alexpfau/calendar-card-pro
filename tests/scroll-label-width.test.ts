import { afterEach, describe, expect, it, vi } from 'vitest';

import { cardStyles } from '../src/rendering/styles';
import { gridTitleHasUsefulWidth, reserveScrollingLabelWidths } from '../src/utils/grid-title-fit';

const css = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function row(available = 20, scale = 1) {
  const summary = document.createElement('div');
  summary.className = 'summary-scroll';
  summary.style.cssText = 'width: 200px; box-sizing: border-box';
  summary.innerHTML =
    '<span class="calendar-label">Garden</span>' +
    '<span class="event-title title-scrollable" style="font: 500 14px/1.2 sans-serif; padding-bottom: 2px">' +
    '<span class="event-title-scroll">Review the garden plans</span></span>';
  document.body.append(summary);
  const title = summary.querySelector<HTMLElement>('.event-title')!;
  const label = summary.querySelector<HTMLElement>('.calendar-label')!;
  const content = title.firstElementChild as HTMLElement;
  const bounds = (x: number, width: number) => new DOMRect(x * scale, 0, width * scale, 20 * scale);
  vi.spyOn(summary, 'getBoundingClientRect').mockImplementation(() => bounds(0, 200));
  vi.spyOn(label, 'getBoundingClientRect').mockImplementation(() => bounds(0, 40));
  const box = vi
    .spyOn(title, 'getBoundingClientRect')
    .mockImplementation(() => bounds(44, available));
  return { summary, title, label, content, box, bounds };
}

function metrics(scale = 1) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    font: '',
    measureText: () => ({ width: 12 }),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue([
    new DOMRect(0, 0, 100 * scale, 16 * scale),
  ] as unknown as DOMRectList);
  vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 8 * scale, 16 * scale),
  );
}

describe('natural scrolling label width reservation', () => {
  it('uses the existing prefix-plus-ellipsis boundary, not a new width budget', () => {
    metrics();
    const { summary, title, box, bounds } = row(20);
    expect(gridTitleHasUsefulWidth(20, 100, 8, 12)).toBe(true);
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
    expect(title.style.paddingBottom).toBe('2px');

    box.mockReturnValue(bounds(44, 19.99));
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(false);

    box.mockReturnValue(bounds(44, 20));
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
  });

  it.each([0.75, 1, 1.5, 2])('keeps all geometry in the same coordinates at scale %s', (scale) => {
    metrics(scale);
    const { summary, title } = row(20, scale);
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
  });

  it('charges title padding and borders before reserving label widths', () => {
    metrics();
    const { summary, title } = row(22);
    title.style.paddingLeft = '2px';
    title.style.borderLeft = '1px solid black';
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(false);
    title.style.borderLeftWidth = '0';
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
  });

  it('requires the entire mixed label run to fit, not only its prose label', () => {
    metrics();
    const { summary, title, bounds } = row(50);
    const icon = document.createElement('ha-icon');
    icon.className = 'label-icon';
    summary.insertBefore(icon, title);
    const iconBox = vi.spyOn(icon, 'getBoundingClientRect').mockReturnValue(bounds(190, 20));
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(false);
    iconBox.mockReturnValue(bounds(44, 20));
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
  });

  it('withholds a reservation while an image label has no box, not while it loads in its square', () => {
    metrics();
    const { summary, title, bounds } = row(50);
    const image = document.createElement('img');
    image.className = 'label-image';
    summary.insertBefore(image, title);
    const imageBox = vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(bounds(44, 0));
    Object.defineProperty(image, 'complete', { configurable: true, value: false });
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(false);
    // Still loading, held in the square the stylesheet keeps for it until it has a shape.
    imageBox.mockReturnValue(bounds(44, 20));
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
    Object.defineProperties(image, {
      complete: { configurable: true, value: true },
      naturalWidth: { configurable: true, value: 20 },
    });
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(true);
  });

  it('prepares every natural run before the first layout read, then restores wrapping', () => {
    metrics();
    const a = row(20);
    const b = row(19);
    const reads: boolean[][] = [];
    vi.spyOn(a.summary, 'getBoundingClientRect').mockImplementation(() => {
      reads.push([a.summary, b.summary].map((node) => node.hasAttribute('data-scroll-labels')));
      return a.bounds(0, 200);
    });
    reserveScrollingLabelWidths([a.title, b.title]);
    expect(reads).toEqual([[true, true]]);
    expect(a.summary.hasAttribute('data-scroll-labels')).toBe(true);
    expect(b.summary.hasAttribute('data-scroll-labels')).toBe(false);
  });

  it('leaves non-scrolling markup and icon-only label geometry untouched', () => {
    metrics();
    const { summary, title, label } = row(20);
    summary.className = 'summary';
    const before = summary.outerHTML;
    reserveScrollingLabelWidths([title]);
    expect(summary.outerHTML).toBe(before);
    summary.className = 'summary-scroll';
    summary.setAttribute('data-scroll-labels', '');
    label.className = 'label-icon';
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(false);
  });

  it.each(['compact', 'blank', 'measuring'])('does not override the Grid %s transaction', (fit) => {
    metrics();
    const { summary, title } = row(20);
    const block = document.createElement('div');
    block.className = 'grid-event';
    block.dataset.gridTitleFit = fit;
    summary.replaceWith(block);
    block.append(summary);
    reserveScrollingLabelWidths([title]);
    expect(summary.hasAttribute('data-scroll-labels')).toBe(false);
  });

  it('makes nowrap and no-shrink conditional on the measured reservation only', () => {
    const rule = css.match(
      /\.summary-scroll\[data-scroll-labels\] > :not\(\.event-title\)\s*\{([^}]+)\}/,
    );
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/flex-shrink:\s*0;/);
    expect(rule![1]).toMatch(/white-space:\s*nowrap;/);
    expect(rule![1]).not.toMatch(/padding|min-width|max-width|font|align/);
    expect(css).not.toMatch(/\.calendar-label\s*\{[^}]*(white-space:\s*nowrap|flex-shrink:\s*0)/);
  });
});

/**
 * A to-do's title on a calendar day (backlog item 1038): the parts of its list's label are inside an
 * element without a box, and an avatar, a priority and faces stand beside it, which do not give way.
 */
describe('a to-do’s label width reservation', () => {
  /** A 200px line with `fixed` px of avatar, priority and faces around a 40px label. */
  function todoRow(fixed: number, shrunk = 40, words = '<span class="calendar-label">Home</span>') {
    const summary = document.createElement('span');
    summary.className = 'todo-title todo-title-split summary-scroll';
    summary.style.cssText = 'width: 200px; box-sizing: border-box';
    summary.innerHTML =
      '<span class="todo-avatar-lead"></span>' +
      `<span class="todo-label">${words}</span>` +
      '<span class="todo-title-text event-title title-scrollable" style="font: 500 14px/1.2 sans-serif">' +
      '<span class="event-title-scroll">Water the plants</span></span>';
    document.body.append(summary);
    const [lead, holder, title] = Array.from(summary.children) as HTMLElement[];
    const label = holder.firstElementChild as HTMLElement;
    let beside = fixed;
    const natural = 160;
    const labelWidth = () => (summary.hasAttribute('data-scroll-labels') ? natural : shrunk);
    const at = (element: HTMLElement, box: () => [number, number]) =>
      vi
        .spyOn(element, 'getBoundingClientRect')
        .mockImplementation(() => new DOMRect(box()[0], 0, box()[1], 20));
    at(summary, () => [0, 200]);
    at(lead, () => [0, beside]);
    at(label, () => [beside, labelWidth()]);
    at(title, () => [beside + labelWidth(), Math.max(0, 200 - beside - labelWidth())]);
    const marks = () => [
      summary.hasAttribute('data-scroll-labels'),
      summary.hasAttribute('data-scroll-below'),
    ];
    return { summary, title, marks, give: (width: number) => (beside = width) };
  }

  it('keeps its label whole where that leaves the title a useful start, all beside it counted', () => {
    metrics();
    const { title, marks, give } = todoRow(20);
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([true, false]);
    // One pixel more beside it, and the label is left to wrap, as an event's is.
    give(21);
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, false]);
  });

  it('gives the title the line below where even a shrunken label leaves it no useful start', () => {
    metrics();
    const { title, marks, give } = todoRow(141);
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, true]);
    // And takes it back beside them once there is clearly more room, measured without the mark.
    give(136);
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, false]);
  });

  it('settles at a width its limit falls on, though a moving title measures a hair off', () => {
    metrics();
    // At the limit exactly, the measurement's own precision past the fit, and a few millionths
    // beyond it, as WebKit measures moving words.
    const HAIR = 0.000008;
    const settles = (limit: number) => {
      const { title, marks, give } = todoRow(limit);
      const seen: string[] = [];
      for (const off of [0, HAIR, 0, HAIR, 0]) {
        give(limit + off);
        reserveScrollingLabelWidths([title]);
        seen.push(String(marks()));
      }
      return seen;
    };
    expect(settles(140 + 1 / 64)).toEqual(['false,false', ...Array(4).fill('false,true')]);
    expect(settles(20 + 1 / 64)).toEqual(Array(5).fill('true,false'));
  });

  it('counts the room beside a short title as its own, so it comes back from below', () => {
    metrics();
    const { summary, title, marks, give } = todoRow(141);
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, true]);
    // Beside its label the title is as wide as its words, and the rest of the line is free.
    give(20);
    summary.querySelector('.calendar-label')!.className = 'label-icon';
    const label = summary.querySelector('.label-icon')!;
    vi.spyOn(label, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 0, 40, 20));
    vi.spyOn(title, 'getBoundingClientRect').mockReturnValue(new DOMRect(60, 0, 20, 20));
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([true, false]);
  });

  it('does so for an avatar alone, with no label of words to shrink', () => {
    metrics();
    const { title, marks } = todoRow(141, 160, '<ha-icon class="label-icon"></ha-icon>');
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, true]);
  });

  it('marks nothing where only a priority leads the title, which would go below with it', () => {
    metrics();
    const { summary, title, marks } = todoRow(0, 190, '<span class="todo-priority">!!!</span>');
    summary.querySelector('.todo-avatar-lead')!.remove();
    // As a lane's row has it, whose header shows the list's label.
    summary.querySelector('.todo-label')!.replaceWith(summary.querySelector('.todo-priority')!);
    summary.dataset.scrollBelow = '';
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, false]);
  });

  it('marks nothing while the row has no box to measure', () => {
    metrics();
    const { summary, title, marks } = todoRow(200);
    vi.spyOn(summary, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, 0));
    reserveScrollingLabelWidths([title]);
    expect(marks()).toEqual([false, false]);
  });
});
