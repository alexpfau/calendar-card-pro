import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  FIRST_MOMENT,
  PLANTED,
  budgetDisagreements,
  cardFirstDays,
  disagreements,
  firstMomentReviews,
  mirrorFirstDays,
  reviewCases,
  reviewEvents,
  reviewNow,
  tiedEvents,
  transitionReviews,
} from './helpers/split-review-cases';

/**
 * Split's review list against the card, in the four zones that change their clocks.
 *
 * The same case table `editor-split-review.test.ts` runs under UTC: the card's `processEvents`
 * and `groupEventsByDay` beside the editor's mirror, naming the same events on the same first
 * day. Under UTC a local day and a UTC day are one and the same, so a mirror reading the wrong
 * one agrees there and nowhere else; and no day there is shorter or longer than 24 hours. Every
 * zone here sees the first; the Azores, whose clocks change at midnight, the second.
 */

describe("Split's review names what the card shows, in a zone that changes its clocks", () => {
  const cases = reviewCases();
  const events = reviewEvents();
  let card: ReturnType<typeof cardFirstDays>[] = [];

  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(reviewNow());
    card = cases.map((each) => cardFirstDays(each, events));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('runs under a zone that observes DST', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 1).getTimezoneOffset(),
    );
  });

  it('names the same events on the same first day as the card, in every case', () => {
    const found = cases.flatMap((each, at) =>
      disagreements(card[at], mirrorFirstDays(each, events)).map((line) => `${each.name}: ${line}`),
    );
    const named = card.reduce((sum, days) => sum + days.size, 0);

    expect({ cases: cases.length, named: named > cases.length * 5 }).toEqual({
      cases: 2062,
      named: true,
    });
    expect(found).toEqual([]);
  });

  it.each(Object.keys(PLANTED))('disagrees with the card where the mirror has %s', (name) => {
    const found = cases.filter(
      (each, at) =>
        disagreements(card[at], mirrorFirstDays(each, events, PLANTED[name])).length > 0,
    );

    expect(found.length).toBeGreaterThan(0);
  });
});

describe("Split's review names what the card shows, on the days the clocks change", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('agrees with the card around both of the zone’s changes', () => {
    const reviews = transitionReviews();
    vi.useFakeTimers({ toFake: ['Date'] });
    let named = 0;
    const found = reviews.flatMap(({ name, now, each, events }) => {
      vi.setSystemTime(now);
      const card = cardFirstDays(each, events);
      named += card.size;
      return disagreements(card, mirrorFirstDays(each, events, undefined, now)).map(
        (line) => `${name}: ${line}`,
      );
    });

    // Two changes, four moments around each, 24 configurations at each moment.
    expect({ reviews: reviews.length, named: named > reviews.length * 3 }).toEqual({
      reviews: 192,
      named: true,
    });
    expect(found).toEqual([]);
  });
});

describe("Split's review reads a banner from a day's first moment as the card does", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the event on its first day once that day has passed, on both changes', () => {
    const reviews = firstMomentReviews();
    vi.useFakeTimers({ toFake: ['Date'] });
    const found = reviews.flatMap(({ name, now, each, events, first }) => {
      vi.setSystemTime(now);
      const card = cardFirstDays(each, events);
      // The card's banner is what keeps the event on its first day; without it, the next.
      const kept =
        card.get(FIRST_MOMENT) === first ? [] : [`${name}: card ${card.get(FIRST_MOMENT)}`];
      return [
        ...kept,
        ...disagreements(card, mirrorFirstDays(each, events, undefined, now)).map(
          (line) => `${name}: ${line}`,
        ),
      ];
    });

    expect(reviews.length).toBe(2);
    expect(found).toEqual([]);
  });
});

describe("Split's review rests on a card-wide limit keeping the same events, ties included, in a zone that changes its clocks", () => {
  // List's cases: the event limit and Skip First Events act in List alone.
  const cases = reviewCases().filter((each) => each.view === 'list');
  const events = tiedEvents();

  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(reviewNow());
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('draws what the entry drew, in its order, each event in the part the review assigns', () => {
    let rows = 0;
    let cut = 0;
    const found = cases.flatMap((each) => {
      const result = budgetDisagreements(each, events);
      rows += result.rows;
      cut += result.cut;
      return result.lines.map((line) => `${each.name}: ${line}`);
    });

    // The denominators beside the verdict: the limits cut rows in most cases, not in none.
    expect({ cases: cases.length, rows: rows > cases.length * 4, cut: cut > cases.length }).toEqual(
      {
        cases: 680,
        rows: true,
        cut: true,
      },
    );
    expect(found).toEqual([]);
    // Draws every List case four times over, twice split; the limit is set for CI's slower
    // runner under load rather than for a hang.
  }, 30_000);

  it('disagrees where every event is assigned to the first part', () => {
    expect(cases.some((each) => budgetDisagreements(each, events, () => 0).lines.length)).toBe(
      true,
    );
  });
});
