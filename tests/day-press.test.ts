/**
 * What a press on a day does, by the one order every view follows (backlog item 772): the author's
 * own day tap, then the card's tap, then the day opens. Add Event keeps the empty space alone.
 */
import { describe, expect, it } from 'vitest';

import { type DayPressContext, dayPresses } from '../src/interaction/day-press';

type Case = Omit<DayPressContext, 'canAdd' | 'cardTaps'> & {
  readonly canAdd: boolean;
  readonly cardTaps: boolean;
};

const CARD: Case = {
  action: { action: 'open-day' },
  written: false,
  canAdd: true,
  cardTaps: false,
  alone: false,
  fullSize: false,
  edited: false,
};

const presses = (over: Partial<Case>): string => {
  const { canAdd, cardTaps, ...rest } = { ...CARD, ...over };
  const { date, space, hours } = dayPresses({
    ...rest,
    canAdd: () => canAdd,
    cardTaps: () => cardTaps,
  });
  return `${date} ${space} ${hours}`;
};

const act = (action: string) => ({ action }) as DayPressContext['action'];

describe('what a press on a day does: its date, its empty space, an hour', () => {
  it.each<[string, Partial<Case>, string]>([
    ['the default opens the day, and an hour is the card’s', {}, 'open open card'],
    ['the default never beats a card tap that runs', { cardTaps: true }, 'card card card'],
    ['written, it does', { cardTaps: true, written: true }, 'open open card'],
    ['the panel, written', { action: act('day-panel'), written: true }, 'panel panel card'],
    ['none leaves it to the card', { action: act('none'), written: true }, 'card card card'],
    ['nothing at all', { action: null }, 'card card card'],
    [
      'the author’s action takes the date too',
      { action: act('navigate'), written: true },
      'forward forward forward',
    ],
    [
      'it wins over the card’s tap',
      { action: act('navigate'), written: true, cardTaps: true },
      'forward forward forward',
    ],
    ['Add Event leaves the date to the day', { action: act('add-event') }, 'open add add'],
    [
      'with nothing to add to, the rest is the card’s',
      { action: act('add-event'), canAdd: false },
      'open card card',
    ],
    [
      'a day that is all Grid shows adds on its date',
      { action: act('add-event'), alone: true },
      'add add add',
    ],
    ['a day that is all Grid shows is open already', { alone: true }, 'card card card'],
    ['full size adds at an hour', { fullSize: true }, 'open open add'],
    ['full size with nothing to add to', { fullSize: true, canAdd: false }, 'open open card'],
    ['a day alone in full size', { fullSize: true, alone: true }, 'add card add'],
    ['editing does nothing', { edited: true, written: true }, 'card card card'],
    [
      'editing holds back the author’s action',
      { edited: true, action: act('navigate') },
      'card card card',
    ],
  ])('%s', (_name, over, expected) => {
    expect(presses(over)).toBe(expected);
  });
});
