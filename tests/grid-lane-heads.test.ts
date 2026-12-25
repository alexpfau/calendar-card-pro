/**
 * Grid's lane headers (`lane_headers`, backlog item 773): each lane's avatar or label and its name
 * under every date, whose events then leave out what the header shows, and on one day alone the
 * words for a lane that holds nothing. On the mounted card, since which lanes are drawn and whether
 * their calendars answered is the card's to say.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayEvents, cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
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
afterEach(stopDays);

/** March 16, today, and March 17. */
const EVENTS: DayEvents = [
  [16, 10, 11, 'Swimming'],
  [17, 14, 15, 'Dentist'],
];

/** Anna's calendar and Ben's, which hold the same events; `free` leaves Ben's out. */
const lanes = (over: Record<string, unknown> = {}, free = false) => ({
  view: 'grid',
  lanes: true,
  days_to_show: 2,
  entities: [
    { entity: 'calendar.anna', name: 'Anna', label: 'A!' },
    { entity: 'calendar.ben', name: 'Ben', label: 'B!', ...(free && { allowlist: 'nothing' }) },
  ],
  ...over,
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

/** Each date's lanes: their names, and what stands under them. */
const heads = (card: Card) =>
  [...card.root.querySelectorAll('.grid-lane-heads')].map((day) =>
    [...day.querySelectorAll('.lane-header')].map((head) =>
      ['.lane-label', '.lane-name', '.lane-note']
        .map((part) => head.querySelector(part)?.textContent?.trim())
        .filter(Boolean)
        .join(' '),
    ),
  );

/** What a block draws, for the eye and for a screen reader. */
const blocks = (card: Card) =>
  [...card.root.querySelectorAll('.grid-event')].map((block) => ({
    seen: block.querySelector('.grid-event-disclosure .summary')!.textContent!.trim(),
    heard: block.querySelector('.grid-event-accessible')!.getAttribute('aria-label')!,
  }));

describe('the names of Grid’s lanes', () => {
  it('stand under every date, and their events leave out what they show', async () => {
    const card = await cardWithDays(lanes(), 900, EVENTS);
    expect(heads(card)).toEqual([
      ['A! Anna', 'B! Ben'],
      ['A! Anna', 'B! Ben'],
    ]);
    const [first] = blocks(card);
    expect(first.seen).toBe('Swimming');
    // Heard, the event still says whose it is: no header is read with it.
    expect(first.heard).toContain('Anna');
  });

  it('are left off by `lane_headers: never`, and each event says whose it is again', async () => {
    const card = await cardWithDays(lanes({ time_grid: { lane_headers: 'never' } }), 900, EVENTS);
    expect(heads(card)).toEqual([]);
    expect(card.root.querySelector('.grid-day-named')).toBeNull();
    expect(blocks(card)[0].seen).toMatch(/^A!\s*Swimming$/);
  });

  it('are not drawn where Grid draws no lanes', async () => {
    const card = await cardWithDays(lanes({ lanes: false }), 900, EVENTS);
    expect(card.root.querySelector('.grid-day-named')).toBeNull();
  });

  it('open their day as its date does', async () => {
    const card = await cardWithDays(lanes({ day_tap_action: { action: 'open-day' } }), 900, EVENTS);
    const second = card.root.querySelectorAll<HTMLElement>('.grid-lane-heads')[1];
    await card.clickOn(second.querySelector<HTMLElement>('.lane-name')!);
    expect(card.element._day.dayIsOpen).toBe(true);
    expect(card.root.querySelectorAll('.grid-lane-heads')).toHaveLength(1);
  });
});

describe('a lane that holds nothing', () => {
  it('says so once on one day alone, and never on several', async () => {
    expect(heads(await cardWithDays(lanes({}, true), 900, EVENTS))).toEqual([
      ['A! Anna', 'B! Ben'],
      ['A! Anna', 'B! Ben'],
    ]);
    const one = await cardWithDays(lanes({ days_to_show: 1 }, true), 900, EVENTS);
    expect(heads(one)).toEqual([['A! Anna', 'B! Ben Nothing scheduled']]);
  });

  it('says nothing while its calendar has not answered', async () => {
    const card = await cardWithDays(lanes({ days_to_show: 1 }, true), 900, EVENTS);
    card.element._failedEntities = ['calendar.ben'];
    card.element.requestUpdate();
    await card.settle();
    expect(heads(card)).toEqual([['A! Anna', 'B! Ben']]);
  });

  it('leaves it to the day to say where an opened day holds nothing at all', async () => {
    const card = await cardWithDays(
      lanes({ day_tap_action: { action: 'open-day' }, days_to_show: 3 }, true),
      900,
      EVENTS,
    );
    await card.pressDate(18);
    expect(card.root.querySelector('.day-empty')?.textContent?.trim()).toBe('No events');
    expect(heads(card)).toEqual([['A! Anna', 'B! Ben']]);
  });
});
