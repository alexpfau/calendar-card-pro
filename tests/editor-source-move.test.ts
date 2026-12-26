/**
 * Moving one calendar entry or list by its handle in All Calendars & Lists (backlog item 852):
 * the places it is offered, and what a drop writes. Built on the editor's working form, entries
 * named by key.
 */

import { describe, expect, it } from 'vitest';

import * as MoveCopy from '../src/rendering/editor/move-copy';
import * as Profiles from '../src/rendering/editor/profiles';
import * as SourceMove from '../src/rendering/editor/source-move';

type Raw = Record<string, unknown>;

/**
 * Anna: Bins twice (split), Trash and her list; Ben: School and his list, under conditions;
 * Leo: nothing; Family: Bins and two lists.
 */
function card(): Profiles.Tree {
  const nested: Raw = {
    config_version: 7,
    profiles: [
      {
        id: 'anna',
        name: 'Anna',
        calendars: [
          { entity: 'calendar.bins', allowlist: 'paper' },
          'calendar.trash',
          { entity: 'calendar.bins', blocklist: 'paper' },
        ],
        todo_lists: ['todo.anna'],
      },
      {
        id: 'ben',
        name: 'Ben',
        visibility: [{ condition: 'user', users: ['u1'] }],
        calendars: ['calendar.school'],
        todo_lists: ['todo.ben'],
      },
      { id: 'leo', name: 'Leo' },
      {
        id: 'family',
        name: 'Family',
        calendars: ['calendar.bins'],
        todo_lists: ['todo.shop', 'todo.house'],
      },
    ],
  };
  return { config: Profiles.open(nested).working, keys: [10, 11, 12, 13, 14] };
}

const entry = (key: number): MoveCopy.Source => ({ kind: 'entry', key });
const list = (entity: string): MoveCopy.Source => ({ kind: 'list', entity });
const nested = (tree: Profiles.Tree) => Profiles.toNested(tree.config).profiles as Raw[];
const where = (slots: ReadonlyArray<SourceMove.Slot>) =>
  slots.map((slot) => `${slot.profile}:${slot.at}/${slot.of}${slot.join ? ' join' : ''}`);
const slot = (tree: Profiles.Tree, source: MoveCopy.Source, profile: string, at: number) =>
  SourceMove.slotsFor(tree, source).find((each) => each.profile === profile && each.at === at)!;

describe('the places offered', () => {
  it('moves a calendar’s entries together in its profile, and one entry alone elsewhere', () => {
    const tree = card();
    // Anna's Bins is one unit of two entries: before or after Trash. Ben and Leo offer every
    // place; Family shows Bins already, so the entry joins it there.
    expect(where(SourceMove.slotsFor(tree, entry(10)))).toEqual([
      'anna:0/2',
      'anna:1/2',
      'ben:0/2',
      'ben:1/2',
      'leo:0/1',
      'family:1/1 join',
    ]);
    expect(SourceMove.currentSlot(SourceMove.slotsFor(tree, entry(12)), tree, entry(12))).toBe(0);
  });

  it('keeps lists among lists, a profile with none offering one place', () => {
    expect(where(SourceMove.slotsFor(card(), list('todo.ben')))).toEqual([
      'anna:0/2',
      'anna:1/2',
      'ben:0/1',
      'leo:0/1',
      'family:0/3',
      'family:1/3',
      'family:2/3',
    ]);
  });
});

describe('a drop', () => {
  it('reorders within its profile, a calendar’s entries together, as one change', () => {
    const tree = card();
    const after = SourceMove.place(tree, entry(10), slot(tree, entry(10), 'anna', 1)).tree;
    expect(nested(after)[0].calendars).toEqual([
      'calendar.trash',
      { entity: 'calendar.bins', allowlist: 'paper' },
      { entity: 'calendar.bins', blocklist: 'paper' },
    ]);
    // The keys moved with their entries.
    expect(after.keys).toEqual([11, 10, 12, 13, 14]);
  });

  it('puts one entry into another profile at the place chosen, its settings kept', () => {
    const tree = card();
    const { tree: after, emptied } = SourceMove.place(
      tree,
      entry(12),
      slot(tree, entry(12), 'ben', 0),
    );
    expect(nested(after)[0].calendars).toEqual([
      { entity: 'calendar.bins', allowlist: 'paper' },
      'calendar.trash',
    ]);
    expect(nested(after)[1].calendars).toEqual([
      { entity: 'calendar.bins', blocklist: 'paper' },
      'calendar.school',
    ]);
    expect(after.keys).toEqual([10, 11, 12, 13, 14]);
    expect(emptied).toBeUndefined();
  });

  it('joins its calendar where the profile shows it already, after its entries', () => {
    const tree = card();
    const after = SourceMove.place(tree, entry(10), slot(tree, entry(10), 'family', 1)).tree;
    expect(nested(after)[3].calendars).toEqual([
      'calendar.bins',
      { entity: 'calendar.bins', allowlist: 'paper' },
    ]);
  });

  it('moves a list into another profile between its lists, and says what it left empty', () => {
    const tree = card();
    const ben = SourceMove.place(tree, list('todo.ben'), slot(tree, list('todo.ben'), 'family', 1));
    expect(nested(ben.tree)[3].todo_lists).toEqual(['todo.shop', 'todo.ben', 'todo.house']);
    expect(ben.emptied).toBeUndefined();
    const leo = SourceMove.place(
      tree,
      list('todo.anna'),
      slot(tree, list('todo.anna'), 'leo', 0),
    ).tree;
    expect(nested(leo)[2].todo_lists).toEqual(['todo.anna']);
    const lone = Profiles.open({
      config_version: 7,
      profiles: [
        { id: 'mia', todo_lists: ['todo.mia'] },
        { id: 'tom', todo_lists: ['todo.tom'] },
      ],
    }).working;
    const tree2 = { config: lone, keys: [] };
    expect(
      SourceMove.place(tree2, list('todo.mia'), slot(tree2, list('todo.mia'), 'tom', 1)).emptied,
    ).toBe('mia');
  });

  it('writes nothing where it stands, or at a place it is not offered', () => {
    const tree = card();
    expect(SourceMove.place(tree, entry(10), slot(tree, entry(10), 'anna', 0)).tree).toBe(tree);
    expect(SourceMove.place(tree, entry(10), { profile: 'family', at: 0, of: 2 }).tree).toBe(tree);
  });
});

describe('what a drop changes', () => {
  it('reads Move & Copy’s review: nothing within a profile, more people seeing it out of Ben', () => {
    const tree = card();
    expect(SourceMove.effectOf(tree, entry(11), slot(tree, entry(11), 'anna', 0))).toBeUndefined();
    const out = SourceMove.effectOf(tree, entry(13), slot(tree, entry(13), 'anna', 0))!;
    expect(out.widens).toBe(true);
    expect(out.from).toBe('ben');
    expect(out.changes).toContain('visibility');
    const into = SourceMove.effectOf(tree, entry(11), slot(tree, entry(11), 'ben', 0))!;
    expect(into.widens).toBe(false);
  });

  it('asks first for one condition written alone, as the card reads it', () => {
    const lone: Profiles.Tree = {
      config: Profiles.open({
        config_version: 7,
        profiles: [
          {
            id: 'mia',
            visibility: { condition: 'user', users: ['u1'] },
            calendars: ['calendar.mia'],
          },
          { id: 'tom', calendars: ['calendar.tom'] },
        ],
      }).working,
      keys: [1, 2],
    };
    expect(SourceMove.effectOf(lone, entry(1), slot(lone, entry(1), 'tom', 0))?.widens).toBe(true);
    // The same condition written as a list of one is the same audience: nothing to ask.
    const alike: Profiles.Tree = {
      config: Profiles.open({
        config_version: 7,
        profiles: [
          {
            id: 'mia',
            visibility: { condition: 'user', users: ['u1'] },
            calendars: ['calendar.mia'],
          },
          {
            id: 'tom',
            visibility: [{ condition: 'user', users: ['u1'] }],
            calendars: ['calendar.tom'],
          },
        ],
      }).working,
      keys: [1, 2],
    };
    const same = SourceMove.effectOf(alike, entry(1), slot(alike, entry(1), 'tom', 0))!;
    expect(same.widens).toBe(false);
    expect(same.changes).not.toContain('visibility');
  });
});

describe('where a place is drawn', () => {
  it('stands before a unit’s first row, after a profile’s last, or under an empty head', () => {
    const tree = card();
    const slots = SourceMove.slotsFor(tree, entry(11));
    expect(SourceMove.anchorsOf(tree, entry(11), slots)).toEqual([
      { before: 'entry:10' },
      // After Anna's Bins: its last row, the moving Trash left out.
      { after: 'entry:12' },
      { before: 'entry:13' },
      { after: 'entry:13' },
      { head: 'leo' },
      { before: 'entry:14' },
      { after: 'entry:14' },
    ]);
    // A list goes after the calendars of a profile that has no other list, or under its head.
    const lists = SourceMove.slotsFor(tree, list('todo.ben'));
    expect(SourceMove.anchorsOf(tree, list('todo.ben'), lists).slice(2, 4)).toEqual([
      { after: 'entry:13' },
      { head: 'leo' },
    ]);
    // Joining a calendar there: after its entries.
    const bins = SourceMove.slotsFor(tree, entry(10));
    expect(SourceMove.anchorsOf(tree, entry(10), bins)[bins.length - 1]).toEqual({
      after: 'entry:14',
    });
  });

  it('puts the last place after the last row drawn, a split calendar’s entries together', () => {
    // Anna is written Bins, Trash, Bins and drawn Bins, Bins, Trash.
    const tree = card();
    const into = SourceMove.slotsFor(tree, entry(13)).filter((each) => each.profile === 'anna');
    expect(SourceMove.anchorsOf(tree, entry(13), into)).toEqual([
      { before: 'entry:10' },
      { before: 'entry:11' },
      { after: 'entry:11' },
    ]);
    const lists = SourceMove.slotsFor(tree, list('todo.shop')).filter(
      (each) => each.profile === 'leo' || each.profile === 'ben',
    );
    expect(SourceMove.anchorsOf(tree, list('todo.shop'), lists)).toEqual([
      { before: 'list:todo.ben' },
      { after: 'list:todo.ben' },
      { head: 'leo' },
    ]);
  });

  it('moves a calendar’s entries together in its profile, one entry alone elsewhere', () => {
    const tree = card();
    expect(SourceMove.movingKeys(tree, entry(12), slot(tree, entry(12), 'anna', 1))).toEqual([
      'entry:10',
      'entry:12',
    ]);
    expect(SourceMove.movingKeys(tree, entry(12), slot(tree, entry(12), 'ben', 0))).toEqual([
      'entry:12',
    ]);
  });
});
