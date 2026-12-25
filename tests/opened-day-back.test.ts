/**
 * The browser's Back and a card with an opened day (backlog item 772). `day-history.test.ts` holds
 * the history itself, apart from this file: a card's own file listens to it from the moment it loads.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { type FakeHistory, fakeHistory } from './helpers/fake-history';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { fireHassAction } from '../src/interaction/actions';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

answerNullForFocusElsewhere();
beforeEach(startDays);
afterEach(stopDays);

const arrive = () => vi.advanceTimersByTimeAsync(20);

describe('a card’s opened day and the browser’s Back', () => {
  const OPENS = { view: 'month', day_tap_action: { action: 'open-day' } };
  let history: FakeHistory;
  const step = async (card: { settle(): Promise<void> }, steps: number) => {
    history.go(steps);
    await arrive();
    await card.settle();
  };

  beforeEach(() => {
    history = fakeHistory();
  });
  afterEach(() => expect(history.trapped).toBe(0));

  it('closes on Back, opens again on Forward at the day last shown, however many were turned', async () => {
    const card = await cardWithDays(OPENS);
    await card.pressDate(19);
    for (let turn = 0; turn < 3; turn += 1) {
      await card.click('.date-navigation-segment[aria-label="Next"]');
    }
    expect([card.day(), history.entries.length]).toEqual(['2026-03-22', 3]);
    await step(card, -1);
    expect([card.day(), card.heading()]).toEqual([null, 'March 2026']);
    await step(card, 1);
    expect(card.day()).toBe('2026-03-22');
  });

  it.each([
    ['its way back', (card: Card) => card.click('.day-way-back')],
    ['Escape', (card: Card) => card.key('Escape')],
    ['another view', (card: Card) => card.click('.view-switcher-segment:not(.selected)')],
    [
      'another configuration',
      async (card: Card) => card.element.setConfig({ ...card.config, title: 'Home' }),
    ],
    ['editing', async (card: Card) => void (card.element.editMode = true)],
  ])('leaves no entry behind by %s', async (_name, leave) => {
    const card = await cardWithDays(OPENS);
    await card.pressDate(19);
    expect(history.index).toBe(2);
    await leave(card);
    await card.settle();
    await arrive();
    expect([card.day(), history.index]).toEqual([null, 1]);
    // Over for good: Forward does not bring it back.
    await step(card, 1);
    await arrive();
    expect([card.day(), history.index]).toEqual([null, 1]);
  });

  it('steps back first where the card’s own action swaps the page', async () => {
    const swap = { action: 'navigate', navigation_path: '/next', navigation_replace: true };
    const card = await cardWithDays({ ...OPENS, tap_action: swap });
    await card.pressDate(19);
    fireHassAction(card.element, { tap_action: swap }, 'tap');
    expect(card.actions()).toHaveLength(0);
    await arrive();
    await card.settle();
    expect([card.day(), history.index, card.actions().length]).toEqual([null, 1, 1]);
  });

  it('closes with its card off the page, which draws its layout once it is put back', async () => {
    const card = await cardWithDays(OPENS);
    await card.pressDate(19);
    const parent = card.element.parentElement!;
    card.element.remove();
    await vi.advanceTimersByTimeAsync(1100);
    await arrive();
    expect(history.index).toBe(1);
    parent.append(card.element);
    await card.settle();
    expect(card.day()).toBeNull();
    expect(card.heading()).toBe('March 2026');
  });
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;
