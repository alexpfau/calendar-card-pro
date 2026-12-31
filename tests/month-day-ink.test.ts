import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApertureCopy } from '../src/rendering/aperture-copy';
import {
  captureMonthDayGrid,
  captureMonthDayMonth,
  monthAnchorsOf,
} from '../src/rendering/month-day-ink';

const chosen = Date.UTC(2027, 1, 11);
const outer = new DOMRect(0, 0, 320, 300);
const noDays = () => [];

function add(parent: HTMLElement, className: string, box: DOMRect, text = '') {
  const node = document.createElement('div');
  node.className = className;
  node.style.visibility = 'visible';
  node.textContent = text;
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(box);
  Object.defineProperties(node, {
    clientWidth: { value: box.width },
    clientHeight: { value: box.height },
  });
  parent.append(node);
  return node;
}

function fixture() {
  const card = add(document.body, 'calendar-card-pro', outer);
  const area = add(card, 'content-container', outer);
  const budget = new ApertureCopy(performance.now() + 1000);
  return { card, area, budget, port: outer, origin: outer };
}

function week(grid: HTMLElement, top: number, date: number, numeralTop = top) {
  const row = add(grid, 'month-week', new DOMRect(0, top, 320, 60));
  const cell = add(row, 'month-day', new DOMRect(0, top, 40, 60));
  Object.assign(cell, { calendarCardMonthCell: date });
  add(cell, 'day', new DOMRect(10, numeralTop, 15, 10), '11');
  return row;
}

afterEach(() => document.body.replaceChildren());

describe('bounded Month and Day paint', () => {
  it.each(['beside', 'under'])(
    'groups the Day List %s the weeks by its drawn placement',
    (place) => {
      const ctx = fixture();
      const under = place === 'under';
      const beside = add(ctx.area, under ? 'month-beside month-under' : 'month-beside', outer);
      const month = add(beside, 'month-container', new DOMRect(0, 0, 240, 300));
      const band = add(month, 'month-weekdays', new DOMRect(0, 0, 240, 20), 'Band');
      const weeks = add(month, 'month-weeks', new DOMRect(0, 20, 240, 280));
      const before = week(weeks, 20, chosen - 7 * 86_400_000);
      const selected = week(weeks, 80, chosen);
      const after = week(weeks, 140, chosen + 7 * 86_400_000);
      week(weeks, 320, chosen + 14 * 86_400_000);
      const sideBox = under ? new DOMRect(0, 200, 320, 100) : new DOMRect(240, 20, 80, 220);
      const side = add(beside, 'month-side', sideBox);
      const list = add(side, 'month-day-list', sideBox);
      const heading = add(
        list,
        'month-day-list-heading',
        new DOMRect(sideBox.left, sideBox.top, sideBox.width, 20),
        'Selected',
      );
      const ink = captureMonthDayMonth(ctx, '2027-02-11', noDays)!;

      expect(ink.anchor?.element).toBe(selected);
      expect(ink.numeral).toBe(selected.querySelector('.day'));
      expect([...ink.copies].map(([group, copy]) => [group, [...copy.copies.keys()]])).toEqual([
        ['above', [before]],
        ['week', [selected]],
        ['below', under ? [after, heading] : [after]],
        ['band', [band]],
        ...(under ? [] : [['pane', [heading]]]),
      ]);
    },
  );

  it('uses anchorless ink when the requested date exists but its numeral center is clipped', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 320, 270));
    const selected = week(weeks, 5, chosen);
    selected.style.visibility = 'hidden';
    selected.dataset.gapHeld = '2';
    const neighbor = week(weeks, 65, chosen + 7 * 86_400_000);
    const ink = captureMonthDayMonth(ctx, '2027-02-11', noDays, 2)!;

    expect(ink.anchor).toBeUndefined();
    expect(ink.copies.has('week')).toBe(false);
    const copy = ink.copies.get('anchorless')!;
    expect([...copy.copies.keys()]).toEqual([selected, neighbor]);
    expect(copy.ink.querySelector('[data-gap-held]')).toBeNull();
  });

  it('finds no week to return to where the capture found none: drawn, but clipped beside a Day List', () => {
    const ctx = fixture();
    const beside = add(ctx.area, 'month-beside', outer);
    const month = add(beside, 'month-container', new DOMRect(0, 0, 240, 300));
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 240, 270));
    // Scrolled so the selected week's numeral sits above the weeks' clip, while its row stays drawn.
    const selected = week(weeks, 5, chosen);
    week(weeks, 65, chosen + 7 * 86_400_000);
    const side = add(beside, 'month-side', new DOMRect(240, 0, 80, 300));
    add(side, 'month-day-list', new DOMRect(240, 0, 80, 300), 'Thursday');

    expect(selected.isConnected).toBe(true);
    expect(captureMonthDayMonth(ctx, '2027-02-11', noDays)?.anchor).toBeUndefined();
    expect(monthAnchorsOf(ctx, '2027-02-11', noDays)).toEqual([]);

    // Scrolled back into view, both find it, at one box.
    vi.mocked(selected.getBoundingClientRect).mockReturnValue(new DOMRect(0, 35, 240, 60));
    vi.mocked(selected.querySelector<HTMLElement>('.day')!.getBoundingClientRect).mockReturnValue(
      new DOMRect(10, 40, 15, 10),
    );
    const anchor = captureMonthDayMonth(ctx, '2027-02-11', noDays)?.anchor;
    expect(anchor?.element).toBe(selected);
    expect(monthAnchorsOf(ctx, '2027-02-11', noDays)).toEqual([anchor!.box]);
  });

  it('counts a week the ticket holds hidden, as its capture does', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 320, 270));
    const selected = week(weeks, 35, chosen);
    selected.style.visibility = 'hidden';
    selected.dataset.gapHeld = '4';

    expect(monthAnchorsOf(ctx, '2027-02-11', noDays)).toEqual([]);
    expect(monthAnchorsOf(ctx, '2027-02-11', noDays, 4)).toEqual([
      selected.getBoundingClientRect(),
    ]);
  });

  it('clones no week another copy carries, and still names it', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 320, 200));
    const selected = week(weeks, 35, chosen);
    week(weeks, 95, chosen + 7 * 86_400_000);
    const ink = captureMonthDayMonth(ctx, '2027-02-11', noDays, undefined, true)!;

    expect(ink.anchor?.element).toBe(selected);
    expect(ink.copies.has('week')).toBe(false);
    expect(ink.copies.has('below')).toBe(true);
  });

  it('keeps a clipped Month whose only painted week is the one the Day strip carries', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 320, 270));
    const selected = week(weeks, 35, chosen);
    selected.dataset.gapHeld = '2';
    const ink = captureMonthDayMonth(ctx, '2027-02-11', noDays, 2, true);

    expect(ink?.anchor?.element).toBe(selected);
    expect(ink?.copies.size).toBe(0);
  });

  it('leaves the foot out going back, where it stands as drawn', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 320, 200));
    const selected = week(weeks, 5, chosen);
    const foot = add(ctx.area, 'month-foot', new DOMRect(0, 260, 320, 30), 'Today');
    const copied = (held?: number) =>
      [...captureMonthDayMonth(ctx, '2027-02-11', noDays, held)!.copies.values()].some((copy) =>
        copy.copies.has(foot),
      );

    expect(copied()).toBe(true);
    selected.dataset.gapHeld = '2';
    expect(copied(2)).toBe(false);
  });

  it('tests the numeral itself against the clip on a first-of-month label', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', new DOMRect(0, 30, 320, 270));
    const selected = week(weeks, 10, Date.UTC(2027, 1, 1), 35);
    const date = selected.querySelector<HTMLElement>('.day')!;
    date.replaceChildren();
    add(date, 'month-date-month', new DOMRect(10, 35, 18, 10), 'Feb');
    const numeral = add(date, 'month-first-day', new DOMRect(30, 20, 6, 8), '1');

    expect(captureMonthDayMonth(ctx, '2027-02-01', noDays)?.anchor).toBeUndefined();
    vi.mocked(numeral.getBoundingClientRect).mockReturnValue(new DOMRect(30, 35, 6, 8));
    expect(captureMonthDayMonth(ctx, '2027-02-01', noDays)?.numeral).toBe(numeral);

    numeral.replaceChildren();
    const base = add(numeral, 'day-n', new DOMRect(30, 20, 6, 8), '1');
    expect(captureMonthDayMonth(ctx, '2027-02-01', noDays)?.anchor).toBeUndefined();
    vi.mocked(base.getBoundingClientRect).mockReturnValue(new DOMRect(30, 35, 6, 8));
    expect(captureMonthDayMonth(ctx, '2027-02-01', noDays)?.numeral).toBe(base);
  });

  it('finds only the moving week’s copied event ink, without its dates or another week’s dots', () => {
    const ctx = fixture();
    const month = add(ctx.area, 'month-container', outer);
    const weeks = add(month, 'month-weeks', outer);
    const previous = week(weeks, 10, chosen - 7 * 86_400_000);
    const selected = week(weeks, 70, chosen);
    add(previous, 'month-line', new DOMRect(5, 40, 35, 10), 'Other week');
    const marks = add(selected.querySelector('.month-day')!, 'month-narrow-marks', outer, 'Dots');
    add(marks, 'month-narrow-mark', outer, 'One dot');
    add(selected, 'month-bar', outer, 'Meeting');
    const last = add(selected, 'month-last', outer);
    add(last, 'month-line', outer, 'Last event');
    add(last, 'month-more', outer, 'More');

    const ink = captureMonthDayMonth(ctx, '2027-02-11', noDays)!;
    const moving = ink.copies.get('week')!.ink;
    expect(ink.weekMarks.map((node) => node.textContent)).toEqual([
      'DotsOne dot',
      'Meeting',
      'Last event',
      'More',
    ]);
    expect(ink.weekMarks.every((node) => moving.contains(node))).toBe(true);
  });

  it('does not copy an offscreen event and keeps the pinned band separate from hours and facts', () => {
    const ctx = fixture();
    const grid = add(ctx.area, 'grid-container', new DOMRect(0, 20, 320, 800));
    const allDay = add(grid, 'grid-allday-row', new DOMRect(0, 20, 320, 40));
    const band = add(allDay, 'grid-allday-band', new DOMRect(0, 40, 320, 20));
    const banner = add(band, 'grid-banner', new DOMRect(0, 40, 320, 20), 'All day');
    const body = add(grid, 'grid-day-body', new DOMRect(0, 60, 320, 760));
    const event = add(body, 'grid-event', new DOMRect(200, 90, 120, 30), 'Visible');
    add(body, 'grid-event', new DOMRect(200, 460, 120, 30), 'Offscreen');
    const facts = add(ctx.card, 'day-facts', new DOMRect(0, 0, 320, 20), 'Facts');

    const copies = captureMonthDayGrid(ctx, grid)!;
    expect([...copies].map(([group, copy]) => [group, [...copy.copies.keys()]])).toEqual([
      ['grid', [event]],
      ['allDay', [banner]],
      ['facts', [facts]],
    ]);
  });
});
