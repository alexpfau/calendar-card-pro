import { describe, expect, it, vi } from 'vitest';

import { ApertureCopy, capturePaint } from '../src/rendering/aperture-copy';
import { monthPaintPieces } from '../src/rendering/month-paint';
import { visibleRows } from '../src/rendering/visible-rows';

describe('bounded capture inside a busy Day List day', () => {
  it.each([256, 4096, 65536])('seeks deep into %i rows without measuring the rest', (count) => {
    const first = count - 30;
    const rows = new Proxy<ArrayLike<HTMLTableRowElement>>(
      { length: count },
      {
        get: (target, key) => {
          if (key === 'length') return target.length;
          const row = document.createElement('tr');
          row.dataset.index = String(key);
          return row;
        },
      },
    );
    const measure = vi.fn((row: HTMLTableRowElement) => {
      const top = Number(row.dataset.index) * 20;
      return { top, bottom: top + 20 };
    });
    expect(
      [...visibleRows(rows, first * 20 + 3, (first + 8) * 20 + 1, measure)].map((row) =>
        Number(row.dataset.index),
      ),
    ).toEqual(Array.from({ length: 9 }, (_, offset) => first + offset));
    expect(measure.mock.calls.length).toBeLessThanOrEqual(26);
  });

  it('does not paint rows that only touch the clip or a collapsed row within it', () => {
    const table = document.createElement('table');
    const body = table.createTBody();
    const rows = Array.from({ length: 5 }, () => body.insertRow());
    const points = [0, 10, 20, 20, 30, 40];
    const measure = (row: HTMLTableRowElement) => {
      const at = rows.indexOf(row);
      return { top: points[at], bottom: points[at + 1] };
    };
    expect([...visibleRows(rows, 10, 30, measure)]).toEqual([rows[1], rows[3]]);
  });
});

describe('capturing a dense single Day List day scrolled deep into its rows', () => {
  const ROW = 20;
  const PORT = 400;

  // happy-dom computes visibility as an empty string unless it is written, where a browser says visible.
  /** Builds one Day List day of `count` rows, scrolled to its last screenful, and captures it. */
  function capture(count: number, held?: (element: HTMLElement) => boolean) {
    const card = document.createElement('ha-card');
    card.innerHTML = `<div class="content-container"><div class="month-beside">
      <div class="month-container"></div>
      <div class="month-side"><div class="month-days"><section class="month-day">
        <div class="month-day-list"><div class="month-day-list-heading" style="visibility: visible">Day</div>
          <div class="month-day-list-rows" style="overflow-y: visible"><table><tbody></tbody></table></div>
        </div></section></div></div></div></div>`;
    document.body.append(card);
    const area = card.querySelector<HTMLElement>('.content-container')!;
    const days = card.querySelector<HTMLElement>('.month-days')!;
    const body = card.querySelector('tbody')!;
    body.innerHTML = Array.from({ length: count }, (_, index) =>
      held
        ? `<tr data-index="${index}" data-gap-held style="visibility: hidden"><td>Event ${index}</td></tr>`
        : `<tr data-index="${index}" style="visibility: visible"><td>Event ${index}</td></tr>`,
    ).join('');
    for (const [key, value] of Object.entries({
      clientTop: 0,
      clientLeft: 0,
      clientWidth: 400,
      clientHeight: PORT,
    })) {
      Object.defineProperty(days, key, { configurable: true, value });
    }
    const scroll = (count - 30) * ROW;
    let measured = 0;
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      measured += 1;
      const index = (this as HTMLElement).dataset?.index;
      if (index !== undefined) return new DOMRect(0, Number(index) * ROW - scroll, 400, ROW);
      if (this.matches('.month-day-list-rows, table, tbody, section, .month-day-list'))
        return new DOMRect(0, -scroll, 400, count * ROW);
      if (this.matches('.month-day-list-heading')) return new DOMRect(0, 0, 400, 24);
      if (this.localName === 'td') return new DOMRect(0, 0, 400, ROW);
      return new DOMRect(0, 0, 400, PORT);
    });
    const sections = [card.querySelector<HTMLElement>('.month-day')!];
    const port = area.getBoundingClientRect();
    measured = 0;
    const taken = capturePaint(
      card,
      port,
      monthPaintPieces(area, port, () => sections, held),
      new ApertureCopy(Infinity),
    );
    spy.mockRestore();
    card.remove();
    const rows = [...(taken?.copies.keys() ?? [])].filter(
      (element) => element instanceof HTMLTableRowElement,
    );
    return { measured, copied: taken?.copies.size ?? 0, rows: rows.length };
  }

  it('measures and copies about the same whether the day holds 64 rows or 4,096', () => {
    const counts = [64, 512, 4096].map((count) => capture(count));
    // Only the rows on screen are painted: the last 20 of each day.
    for (const { rows } of counts) expect(rows).toBe(PORT / ROW);
    expect(new Set(counts.map(({ copied }) => copied)).size).toBe(1);
    const [few, , most] = counts;
    // A binary search adds a measurement per doubling: 6 doublings from 64 to 4,096.
    expect(most.measured - few.measured).toBeLessThanOrEqual(6);
    expect(most.measured).toBeLessThan(120);
  });

  it('takes rows a step holds hidden only from a caller that says they show', () => {
    expect(capture(64, undefined).rows).toBe(PORT / ROW);
    const held = (element: HTMLElement) =>
      element.closest('[data-gap-held]') !== null ||
      getComputedStyle(element).visibility === 'visible';
    expect(capture(64, held).rows).toBe(PORT / ROW);
    expect(capture(64, (element) => getComputedStyle(element).visibility === 'visible').rows).toBe(
      0,
    );
  });
});
