/**
 * The overview's rows say what each is for and never what is set: over the gate corpus and v8's cards,
 * each row reads the same on every card, whatever its settings and its profiles. A profile's row alone
 * names what is the user's own, the calendars and lists the profile holds.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { type EditorElement, mountEditor, savedAs } from './helpers/editor-host';
import { V8_HAND } from './helpers/editor-v8-cards';
import type { Raw } from './helpers/v8-cards';
import { CORPUS_STATES } from './helpers/warm-up';

const clean = (text: string | null | undefined): string => text?.replace(/\s+/g, ' ').trim() ?? '';

/** All a row says: its own text, its name, and what describes it to a screen reader, wherever that is. */
function said(editor: EditorElement, row: Element): Raw {
  const ids = row.getAttribute('aria-describedby')?.split(' ') ?? [];
  return {
    text: clean(row.textContent),
    name: row.getAttribute('aria-label'),
    description: [
      ...ids.map((id) => clean(editor.shadowRoot!.querySelector(`[id="${id}"]`)?.textContent)),
      row.getAttribute('aria-description') ?? '',
    ].join(' '),
    title: row.getAttribute('title'),
  };
}

/**
 * The rows that lead to a page, by what they lead to. A card with lists alone draws To-do as a row of
 * another kind, so its kind is part of the key. The notices are no row of this list: they say what is
 * wrong with the card.
 */
const rowsOf = (editor: EditorElement): Array<[string, Raw]> =>
  [...editor.shadowRoot!.querySelectorAll('.overview .nav-row, .overview .layout-open')]
    .filter((row) => row.getAttribute('data-focus') !== 'notices')
    .map((row) => [`${row.className} ${row.getAttribute('data-focus')}`, said(editor, row)]);

const card = (profiles: Raw[], rest: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles,
  ...rest,
});

/** What a profile, a calendar and a list can have set. */
const ANNA: Raw = {
  id: 'anna',
  name: 'Anna',
  color: '#f06292',
  hidden_by_default: true,
  show_in_legend: false,
  lane: 'others',
  visibility: [{ condition: 'user', users: ['anna'] }],
  calendars: [
    { entity: 'calendar.anna', name: 'Work', color: '#26a69a', label: 'W', event_type: 'allday' },
    { entity: 'calendar.anna', name: 'Work', blocklist: 'Private', show_time: false },
  ],
  todo_lists: [{ entity: 'todo.anna', name: 'Chores', color: '#26a69a', on_calendar: false }],
};
const BEN: Raw = {
  id: 'ben',
  name: 'Ben',
  calendars: [{ entity: 'calendar.ben', name: 'School', private: true }],
};
const HOME: Raw = { id: 'home', name: 'Home', todo_lists: ['todo.home'] };
const EMPTY: Raw = { id: 'garden', name: 'Garden' };

/** Cards that differ in how many profiles they have, and in what those hold. */
const PROFILES: ReadonlyArray<Raw> = [
  card([ANNA]),
  card([ANNA, BEN]),
  card([ANNA, BEN, HOME, EMPTY]),
  card([HOME]),
  card([HOME], { toolbar: { show: true, overlay: true }, overlay: { view: 'month' } }),
];

afterEach(() => document.body.replaceChildren());

describe('the overview’s rows', () => {
  it('read the same on every card', async () => {
    const cards = [...PROFILES, ...V8_HAND, ...CORPUS_STATES.map(({ config }) => savedAs(config))];
    const distinct = [...new Map(cards.map((each) => [JSON.stringify(each), each])).values()];
    expect(distinct.length).toBeGreaterThan(100);
    const editor = await mountEditor(distinct[0]);
    // The first card's words for each row, per language, which every later one has to repeat.
    const words = new Map<string, { said: Raw; cards: number }>();
    for (const each of distinct) {
      editor.setConfig(each);
      await editor.updateComplete;
      const rows = rowsOf(editor);
      expect(rows.length, JSON.stringify(each)).toBeGreaterThanOrEqual(8);
      for (const [row, now] of rows) {
        const key = `${each.language ?? 'en'} ${row}`;
        const first = words.get(key) ?? { said: now, cards: 0 };
        expect(now, `${key} on ${JSON.stringify(each)}`).toEqual(first.said);
        words.set(key, { ...first, cards: first.cards + 1 });
      }
    }
    for (const [key, { cards: count }] of words) {
      if (key.startsWith('en ')) expect(count, key).toBeGreaterThan(1);
    }
  }, 120_000);

  it('name a profile’s own calendars and lists, and nothing else of it', async () => {
    const editor = await mountEditor(card([ANNA, BEN, HOME, EMPTY]));
    const rows = [...editor.shadowRoot!.querySelectorAll('[data-profile] .cal-body')];
    expect(
      rows.map((row) => [
        row.getAttribute('aria-label'),
        [...row.querySelectorAll('.profile-child')].map((child) => clean(child.textContent)),
        clean(row.querySelector('.cal-text')?.textContent).replace(/ /g, ''),
        said(editor, row).description,
        row.querySelectorAll('.profile-lock').length,
      ]),
    ).toEqual([
      ['Edit Anna, Work, Chores', ['Work', 'Chores'], 'AnnaWorkChores', '', 0],
      // A private calendar has its lock.
      ['Edit Ben, School, private', ['School'], 'BenSchool', '', 1],
      ['Edit Home, todo.home', ['todo.home'], 'Hometodo.home', '', 0],
      ['Edit Garden', [], 'GardenNocalendarsorlists', '', 0],
    ]);
  });
});
