/**
 * The finder's type chips (All, Calendars, Lists) mark the chosen one with a ✓, as Start Date's
 * chips do (backlog item 874), so the choice never rests on the chip's tint alone. The two are
 * drawn alike: the same icon, in the same place, before the chip's words.
 */

import { mdiCheck } from '@mdi/js';
import { nothing, render } from 'lit';
import { describe, expect, it } from 'vitest';

import { finder } from '../src/rendering/editor/views/move-copy';
import { radioChips } from '../src/rendering/editor/views/overview';

const CHIPS = [
  { value: 'all', label: 'All' },
  { value: 'calendars', label: 'Calendars' },
  { value: 'lists', label: 'Lists' },
];

/** The finder drawn with `only` chosen. */
function drawFinder(only: string): HTMLElement {
  const host = document.createElement('div');
  render(
    finder(
      {
        label: 'Search',
        query: '',
        onQuery: () => {},
        only,
        chips: CHIPS,
        chipsLabel: 'Show',
        onOnly: () => {},
      },
      'sources',
    ),
    host,
  );
  return host;
}

/** Each chip as its children read: `check` for the ✓, then its words. */
const shape = (host: HTMLElement): string[][] =>
  [...host.querySelectorAll('.chip-choice')].map((chip) =>
    [...chip.children]
      .filter((child) => child.tagName !== 'INPUT')
      .map((child) =>
        child.matches('svg.icon')
          ? child.querySelector('path')?.getAttribute('d') === mdiCheck
            ? 'check'
            : 'other icon'
          : (child.textContent ?? ''),
      ),
  );

describe('the finder’s chosen chip (backlog item 874)', () => {
  it('draws a ✓ before the chosen chip’s words, and on no other', () => {
    expect(shape(drawFinder('all'))).toEqual([['check', 'All'], ['Calendars'], ['Lists']]);
    expect(shape(drawFinder('lists'))).toEqual([['All'], ['Calendars'], ['check', 'Lists']]);
  });

  it('draws it as Start Date’s chips draw theirs', () => {
    const host = document.createElement('div');
    render(
      radioChips(
        'start_date',
        'start',
        { name: 'Start Date', legend: 'Start Date' },
        CHIPS,
        'all',
        nothing,
        () => {},
      ),
      host,
    );
    const start = host.querySelector('.chip-choice svg.icon')!;
    const found = drawFinder('all').querySelector('.chip-choice svg.icon')!;
    expect(found.outerHTML).toBe(start.outerHTML);
    expect(shape(host)[0]).toEqual(shape(drawFinder('all'))[0]);
  });
});
