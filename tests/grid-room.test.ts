/**
 * Grid in a height of its own (`rendering/grid-room.ts`): how many rows its all-day band takes of it
 * (backlog item 773). happy-dom lays nothing out, so each test
 * gives the events area and the hours their sizes; what the rules make of them is the card's own.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayEvents, cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import * as ViewConfig from '../src/config/view';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

beforeEach(startDays);
afterEach(() => {
  vi.restoreAllMocks();
  stopDays();
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

/**
 * Gives the hours, 7:00 to 22:00, a pixel a minute, in an area that shows `visible` of them, which
 * holds a scroll as a browser does.
 */
function layOut(card: Card, visible = 300) {
  const area = card.root.querySelector<HTMLElement>('.content-container')!;
  const size = { visible, whole: 900 };
  let top = 0;
  const most = () => Math.max(0, size.whole - size.visible);
  Object.defineProperties(area, {
    clientHeight: { configurable: true, get: () => size.visible },
    scrollHeight: { configurable: true, get: () => size.whole },
    scrollTop: {
      configurable: true,
      get: () => (top = Math.min(top, most())),
      set: (to: number) => {
        top = Math.max(0, Math.min(to, most()));
      },
    },
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('grid-day-body') ? 900 : 0;
  });
  return { area, size };
}

const redraw = async (card: Card) => {
  card.element.requestUpdate();
  await card.settle();
};

const day = (over: Record<string, unknown> = {}) => ({
  view: 'grid',
  days_to_show: 1,
  height: '300px',
  ...over,
});

describe('the all-day band’s share', () => {
  const FAIRS: DayEvents = ['Fair', 'Picnic', 'Market', 'Concert', 'Flea market'].map(
    (title) => [16, 0, 0, title] as const,
  );
  /** Each row 20 px and 2 between, 3 around. */
  const rows = () => {
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-allday-band')
        ? ({
            gridTemplateRows: '20px 20px',
            rowGap: '2px',
            paddingTop: '3px',
            paddingBottom: '3px',
          } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
  };
  const drawn = (card: Card) =>
    ViewConfig.resolveTimeGridOption(card.element.effectiveConfig, 'allday_band_max_rows');

  it('is at most a third of a height of its own, and never more than the author allows', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, FAIRS);
    const { area, size } = layOut(card);
    rows();
    await redraw(card);
    // A third of 300 px, less 6 around, holds four rows of 22.
    expect(drawn(card)).toBe(4);
    size.visible = 60;
    card.resized(area);
    await card.settle();
    expect(drawn(card)).toBe(1);
    size.visible = 900;
    card.resized(area);
    await card.settle();
    expect(drawn(card)).toBe(5);
  });

  it('is the author’s on a card that grows with its events', async () => {
    const card = await cardWithDays(
      day({ height: 'auto', time_grid: { allday_band_max_rows: 5 } }),
      900,
      FAIRS,
    );
    layOut(card);
    rows();
    await redraw(card);
    expect(drawn(card)).toBe(5);
  });

  it('waits for a hand that moves an event', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, FAIRS);
    const { area, size } = layOut(card);
    rows();
    await redraw(card);
    const edits = card.element._edits;
    edits.heldMove = { started: true };
    size.visible = 60;
    card.resized(area);
    await card.settle();
    expect(drawn(card)).toBe(4);
    card.element._endGesture();
    await card.settle();
    expect(drawn(card)).toBe(1);
  });

  it('watches no height where a single row holds everything', async () => {
    const card = await cardWithDays(day(), 900, [[16, 0, 0, 'Fair']]);
    layOut(card);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () => ({ gridTemplateRows: '20px', rowGap: '2px' }) as CSSStyleDeclaration,
    );
    await redraw(card);
    expect(card.element._gridRoom._watched).toBeNull();
  });

  it('counts what grew by itself, and a new day’s rows afresh', async () => {
    const TOMORROW: DayEvents = FAIRS.map(([, from, to, title]) => [17, from, to, title] as const);
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, [
      ...FAIRS,
      ...TOMORROW,
    ]);
    layOut(card);
    let track = 20;
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.classList.contains('grid-allday-band')
        ? ({ gridTemplateRows: `${track}px ${track}px`, rowGap: '2px' } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    await redraw(card);
    expect(drawn(card)).toBe(4);
    track = 40;
    card.resized(card.root.querySelector('.grid-allday-band')!);
    await card.settle();
    expect(drawn(card)).toBe(2);
    // The same day keeps its tallest row, another one doesn't, on the page the card opens on too.
    track = 20;
    await redraw(card);
    expect(drawn(card)).toBe(2);
    vi.setSystemTime(new Date(2026, 2, 17, 0, 5));
    await redraw(card);
    expect(drawn(card)).toBe(4);
  });

  it('keeps the button of a count as more events find room', async () => {
    const card = await cardWithDays(day({ time_grid: { allday_band_max_rows: 5 } }), 900, FAIRS);
    const { area, size } = layOut(card, 60);
    rows();
    await redraw(card);
    const more = card.root.querySelector('.grid-more')!;
    expect(more.textContent).toContain('5');
    size.visible = 220;
    card.resized(area);
    await card.settle();
    expect(card.root.querySelector('.grid-more')).toBe(more);
    expect(more.textContent).toContain('3');
  });
});
