import { afterEach, describe, expect, it, vi } from 'vitest';

import { numeralParts, readNumerals } from '../src/rendering/day-numerals';

const clip = new DOMRect(0, 0, 400, 400);

function box(node: HTMLElement, rect: DOMRect): HTMLElement {
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(rect);
  return node;
}

function el(parent: HTMLElement, tag: string, className: string, text = ''): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

/** A Day week row: one button per date, its numeral inside. */
function dayRow(days: ReadonlyArray<[key: string, rect: DOMRect]>): HTMLElement {
  const row = el(document.body, 'div', 'week-row');
  for (const [key, rect] of days) {
    const cell = el(row, 'button', 'week-day');
    cell.dataset.day = key;
    box(el(cell, 'span', 'day', key.slice(-2)), rect);
  }
  return row;
}

/** A Wide Month week: each cell followed by the date it draws beside it. */
function wideWeek(days: ReadonlyArray<[date: Date, rect: DOMRect]>): HTMLElement {
  const row = el(document.body, 'div', 'month-week');
  for (const [date, rect] of days) {
    const cell = el(row, 'div', 'month-day');
    Object.assign(cell, { calendarCardMonthCell: date.getTime() });
    const beside = el(row, 'div', 'month-date');
    box(el(beside, 'span', 'day', String(date.getDate())), rect);
  }
  return row;
}

const at = (x: number, y: number, size = 10) => new DOMRect(x, y, size, size);

afterEach(() => document.body.replaceChildren());

describe('readNumerals', () => {
  it('keys a Wide Month numeral by its own cell, not by its place in the row', () => {
    const row = wideWeek([
      [new Date(2027, 1, 10), at(10, 10)],
      [new Date(2027, 1, 11), at(60, 10)],
    ]);
    // A cell with no date of its own sits between them and must not shift the pairing.
    row.insertBefore(el(row, 'div', 'month-day'), row.children[2]);
    const read = readNumerals(row, 'month', clip);
    expect([...read.keys()]).toEqual(['2027-02-10', '2027-02-11']);
    expect(read.get('2027-02-11')?.box.left).toBe(60);
  });

  it('keys a Day numeral by data-day and leaves out one clipped away', () => {
    const row = dayRow([
      ['2027-02-10', at(10, 10)],
      ['2027-02-11', at(500, 10)],
    ]);
    expect([...readNumerals(row, 'day', clip).keys()]).toEqual(['2027-02-10']);
  });

  it('reads geometry from the original and animates its copy', () => {
    const row = dayRow([['2027-02-10', at(10, 10)]]);
    const copy = row.cloneNode(true) as HTMLElement;
    const read = readNumerals(row, 'day', clip, copy);
    expect(read.get('2027-02-10')?.element).toBe(copy.querySelector('.day'));
    expect(read.get('2027-02-10')?.box.left).toBe(10);
  });
});

describe('numeralParts', () => {
  const read = (days: ReadonlyArray<[string, DOMRect]>, copy = false) => {
    const row = dayRow(days);
    return readNumerals(row, 'day', clip, copy ? (row.cloneNode(true) as HTMLElement) : undefined);
  };

  it('moves each copy to the same date, net of the week travel, and scales by glyph height', () => {
    const from = read([['2027-02-11', at(100, 100, 20)]], true);
    const to = read([
      ['2027-02-10', at(0, 0)],
      ['2027-02-11', at(40, 180, 10)],
    ]);
    const [part, ...rest] = numeralParts(from, to, 100);
    expect(rest).toEqual([]);
    expect(part.element).toBe(from.get('2027-02-11')?.element);
    // Centers: 110,110 to 45,185; the week carries 100 of the 75 px fall.
    expect(part.frames[part.frames.length - 1]?.transform).toBe(
      'translate(-65px, -25px) scale(0.5)',
    );
  });

  it('leaves out a date that has no partner, and the date the tile carries', () => {
    const from = read(
      [
        ['2027-02-10', at(0, 0)],
        ['2027-02-11', at(20, 0)],
      ],
      true,
    );
    const to = read([
      ['2027-02-11', at(40, 40)],
      ['2027-02-12', at(60, 40)],
    ]);
    expect(numeralParts(from, to, 0)).toHaveLength(1);
    expect(numeralParts(from, to, 0, '2027-02-11')).toEqual([]);
  });

  it('adds nothing where the week travel already lands a same-styled numeral', () => {
    const from = read([['2027-02-11', at(20, 0)]], true);
    const to = read([['2027-02-11', at(20, 50)]]);
    expect(numeralParts(from, to, 50)).toEqual([]);
  });

  it('swaps a restyled numeral for the real one only from p=0.85', () => {
    const from = read([['2027-02-11', at(20, 0)]], true);
    const row = dayRow([['2027-02-11', at(20, 50)]]);
    (row.querySelector('.day') as HTMLElement).style.fontWeight = '700';
    const to = readNumerals(row, 'day', clip);
    const parts = numeralParts(from, to, 50);
    const live = parts.find((part) => part.live);
    const copy = parts.find((part) => !part.live);
    expect(live?.element).toBe(row.querySelector('.day'));
    // The real glyph shows through its held row only through its own animation.
    expect(live?.frames).toEqual([
      { opacity: 0, visibility: 'visible' },
      { opacity: 0, visibility: 'visible', offset: 0.85 },
      { opacity: 1, visibility: 'visible' },
    ]);
    expect(copy?.frames.map((frame) => [frame.offset, frame.opacity])).toEqual([
      [undefined, 1],
      [0.85, 1],
      [undefined, 0],
    ]);
  });

  it('lets an inline copy take its transform', () => {
    const from = read([['2027-02-11', at(20, 0)]], true);
    const to = read([['2027-02-11', at(30, 0)]]);
    const copy = from.get('2027-02-11')?.element as HTMLElement;
    copy.style.display = '';
    numeralParts(new Map([['2027-02-11', { ...from.get('2027-02-11')!, inline: true }]]), to, 0);
    expect(copy.style.display).toBe('inline-block');
  });
});
