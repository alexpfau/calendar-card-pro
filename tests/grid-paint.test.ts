import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApertureCopy } from '../src/rendering/aperture-copy';
import { gridPaintPieces } from '../src/rendering/grid-paint';

const port = new DOMRect(0, 0, 300, 260);
const budget = () => new ApertureCopy(Infinity);

function at(
  parent: HTMLElement,
  name: string,
  box: DOMRect,
  style: Partial<CSSStyleDeclaration> = {},
): HTMLElement {
  const element = document.createElement('div');
  element.className = name;
  Object.assign(element.style, { visibility: 'visible' }, style);
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(box);
  parent.append(element);
  return element;
}

describe('bounded Day Grid paint', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('keeps a long overlapping event inside the actual inner clip and separates the pinned band', () => {
    const grid = at(document.body, 'grid-container', port);
    const row = at(grid, 'grid-allday-row', new DOMRect(0, 0, 0, 0));
    const band = at(row, 'grid-allday-band', new DOMRect(0, 0, 300, 40));
    const banner = at(band, 'grid-banner', new DOMRect(40, 0, 240, 38));
    const body = at(grid, 'grid-day-body', new DOMRect(20, 30, 280, 300));
    const plane = at(body, 'grid-day-plane', new DOMRect(20, 40, 280, 300), {
      overflowY: 'hidden',
    });
    Object.defineProperty(plane, 'clientHeight', { value: 120 });
    const long = at(plane, 'grid-event', new DOMRect(50, -30, 100, 130));
    const offscreen = at(plane, 'grid-event', new DOMRect(50, 200, 100, 35));
    const visible = at(plane, 'grid-event', new DOMRect(80, 90, 100, 20));
    const paint = gridPaintPieces(grid, port, budget());
    expect(paint?.hours.map(({ element }) => element)).toEqual([long, visible]);
    expect(paint?.hours[0].clip).toEqual({ top: 40, right: 150, bottom: 100, left: 50 });
    expect(paint?.hours.some(({ element }) => element === offscreen)).toBe(false);
    expect(paint?.allDay.map(({ element }) => element)).toEqual([banner]);
  });

  it('allows a held replacement to be sampled, but never asks layout for an offscreen branch', () => {
    const grid = at(document.body, 'grid-container', port);
    grid.dataset.gapHeld = '12';
    const event = at(grid, 'grid-event', new DOMRect(10, 10, 40, 60), { visibility: 'hidden' });
    const body = at(grid, 'grid-day-body', new DOMRect(0, 500, 100, 60), { overflowY: 'auto' });
    const offscreen = at(body, 'grid-event', new DOMRect(0, 501, 20, 80));
    expect(gridPaintPieces(grid, port, budget())?.hours.map(({ element }) => element)).toEqual([
      event,
    ]);
    expect(offscreen.getBoundingClientRect).not.toHaveBeenCalled();
    delete grid.dataset.gapHeld;
    expect(gridPaintPieces(grid, port, budget())?.hours).toEqual([]);
  });

  it('abandons an endpoint before all of a dense grid is read, even if most blocks are offscreen', () => {
    const grid = at(document.body, 'grid-container', port);
    const box = new DOMRect(0, 500, 20, 60);
    const measure = vi.fn(() => box);
    for (let index = 0; index < 1_400; index += 1) {
      const event = document.createElement('div');
      event.className = 'grid-event';
      event.getBoundingClientRect = measure;
      grid.append(event);
    }
    expect(gridPaintPieces(grid, port, budget())).toBeUndefined();
    expect(measure).toHaveBeenCalledTimes(1_199);
    expect(gridPaintPieces(grid, port, new ApertureCopy(-1))).toBeUndefined();
    expect(measure).toHaveBeenCalledTimes(1_199);
  });
});
