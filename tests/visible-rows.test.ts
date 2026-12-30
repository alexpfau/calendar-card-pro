import { describe, expect, it, vi } from 'vitest';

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
