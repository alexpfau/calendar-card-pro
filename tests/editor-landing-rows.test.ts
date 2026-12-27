/**
 * The overview's rows say what each is for and never what is set: over the gate corpus and v8's cards,
 * a card's rows read exactly as those of a card with the same profiles and no setting at all. What a
 * row does name is the user's own: a profile, and the calendars and lists it holds.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { type EditorElement, mountEditor, savedAs } from './helpers/editor-host';
import { V8_HAND } from './helpers/editor-v8-cards';
import type { Raw } from './helpers/v8-cards';
import { CORPUS_STATES } from './helpers/warm-up';
import { isConfigBlock } from '../src/utils/helpers';

const pick = (from: Raw, keys: ReadonlyArray<string>): Raw =>
  Object.fromEntries(keys.filter((key) => from[key] !== undefined).map((key) => [key, from[key]]));

/** A calendar or list with what its profile's row draws: which it is, its name, and its lock. */
const source = (item: unknown): unknown =>
  isConfigBlock(item) ? pick(item, ['entity', 'name', 'private']) : item;

/** The same card with its profiles, whose they are and what they hold, and no setting. */
function bare(card: Raw): Raw {
  const profiles = (card.profiles as Raw[]).map((profile) => ({
    ...pick(profile, ['id', 'name', 'person', 'avatar']),
    ...Object.fromEntries(
      ['calendars', 'todo_lists']
        .filter((key) => Array.isArray(profile[key]))
        .map((key) => [key, profile[key].map(source)]),
    ),
  }));
  return { ...pick(card, ['type', 'config_version', 'language']), profiles };
}

/**
 * The sections of rows, each with all it says, to the eye and to a screen reader. Calendars & Lists
 * counts by its rows alone: a problem of the card's is said beside them.
 */
function rows(editor: EditorElement): string[] {
  const parts = editor.shadowRoot!.querySelectorAll(
    '.overview > .row-group, .overview > .layout-block, .profiles-block .cal-row, .profiles-block .nav-row',
  );
  return [...parts].map((part) =>
    [
      part.textContent,
      ...[part, ...part.querySelectorAll('*')].flatMap((each) =>
        ['aria-label', 'aria-description', 'title'].map((name) => each.getAttribute(name) ?? ''),
      ),
    ]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

/** What a profile, a calendar and a list can have set, none of which the corpus sets. */
const PROFILES_SET: Raw = {
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [
    {
      id: 'anna',
      name: 'Anna',
      color: '#f06292',
      hidden_by_default: true,
      show_in_legend: false,
      lane: 'others',
      visibility: [{ condition: 'user', users: ['anna'] }],
      calendars: [
        {
          entity: 'calendar.anna',
          name: 'Work',
          color: '#26a69a',
          label: 'W',
          event_type: 'allday',
        },
        { entity: 'calendar.anna', name: 'Work', blocklist: 'Private', show_time: false },
      ],
      todo_lists: [{ entity: 'todo.anna', name: 'Chores', color: '#26a69a', on_calendar: false }],
    },
  ],
};

afterEach(() => document.body.replaceChildren());

describe('the overview’s rows', () => {
  it('read the same whatever the card has set', async () => {
    const cards = [...CORPUS_STATES.map(({ config }) => savedAs(config)), ...V8_HAND, PROFILES_SET];
    const distinct = [...new Map(cards.map((card) => [JSON.stringify(card), card])).values()];
    const editor = await mountEditor(distinct[0]);
    const read = async (card: Raw): Promise<string[]> => {
      editor.setConfig(card);
      await editor.updateComplete;
      return rows(editor);
    };
    const plain = new Map<string, string[]>();
    for (const card of distinct) {
      const without = bare(card);
      const key = JSON.stringify(without);
      if (!plain.has(key)) plain.set(key, await read(without));
      expect(await read(card), JSON.stringify(card)).toEqual(plain.get(key));
    }
    // Whole Card, Opening & Switching, Layouts, More, All Calendars & Lists and a profile, at least.
    for (const said of plain.values()) expect(said.length).toBeGreaterThanOrEqual(6);
    expect(distinct.length - plain.size, 'cards with a setting').toBeGreaterThan(100);
  }, 120_000);
});
