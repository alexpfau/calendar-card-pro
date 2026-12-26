/**
 * Move & Copy's model (backlog item 821, A9): what each action offers, what its review says, and
 * what it writes. Built on the editor's working form (`profiles.ts`), entries named by key.
 */

import { describe, expect, it } from 'vitest';

import * as MoveCopy from '../src/rendering/editor/move-copy';
import * as Profiles from '../src/rendering/editor/profiles';

type Raw = Record<string, unknown>;

/** A card with Anna (two calendars, a list), Work (one calendar with conditions) and Family. */
function card(): Profiles.Tree {
  const nested: Raw = {
    type: 'custom:calendar-card-pro',
    config_version: 7,
    profiles: [
      {
        id: 'anna',
        name: 'Anna',
        color: '#e91e63',
        avatar: 'person.anna',
        calendars: ['calendar.anna', { entity: 'calendar.school', allowlist: 'Anna' }],
        todo_lists: ['todo.anna'],
      },
      {
        id: 'work',
        name: 'Work',
        avatar: '💼',
        color: '#607d8b',
        visibility: [{ condition: 'user', users: ['u1'] }],
        calendars: [{ entity: 'calendar.work', days_of_week: 'weekdays' }],
      },
      {
        id: 'family',
        name: 'Family',
        calendars: ['calendar.school'],
        todo_lists: [{ entity: 'todo.family', hide_when_empty: true }],
      },
    ],
  };
  const working = Profiles.open(nested).working;
  return { config: working, keys: [10, 11, 12, 13] };
}

const entry = (key: number): MoveCopy.Source => ({ kind: 'entry', key });
const list = (entity: string): MoveCopy.Source => ({ kind: 'list', entity });
const nested = (tree: Profiles.Tree) => Profiles.toNested(tree.config).profiles as Raw[];
const at = (flow: MoveCopy.Flow, patch: Partial<MoveCopy.Flow>): MoveCopy.Flow => ({
  ...flow,
  ...patch,
});

describe('items', () => {
  it('lists every entry by key and each list once, profile by profile', () => {
    const items = MoveCopy.itemsOf(card());
    expect(items.map((item) => MoveCopy.sourceKey(item.source))).toEqual([
      'entry:10',
      'entry:11',
      'list:todo.anna',
      'entry:12',
      'entry:13',
      'list:todo.family',
    ]);
  });

  it('numbers the entries of a calendar the card shows twice', () => {
    const items = MoveCopy.itemsOf(card());
    expect(
      items.find((item) => item.source.kind === 'entry' && item.source.key === 11)?.entryOf,
    ).toEqual({ at: 1, of: 2 });
    expect(
      items.find((item) => item.source.kind === 'entry' && item.source.key === 13)?.entryOf,
    ).toEqual({ at: 2, of: 2 });
    expect(items[0].entryOf).toBeUndefined();
  });

  it('searches names, entity ids and profiles, and keeps a type', () => {
    const items = MoveCopy.itemsOf(card());
    const words = (item: MoveCopy.Item) => [item.entity, item.owner ?? ''];
    expect(MoveCopy.filterItems(items, 'school', 'all', words)).toHaveLength(2);
    expect(MoveCopy.filterItems(items, 'family', 'list', words).map((i) => i.entity)).toEqual([
      'todo.family',
    ]);
    expect(MoveCopy.filterItems(items, '', 'calendar', words)).toHaveLength(4);
  });
});

describe('what each action offers', () => {
  it('never offers a list for Show a Calendar Twice', () => {
    const tree = card();
    const flow = MoveCopy.chooseAction(
      MoveCopy.start('x', [entry(10), list('todo.anna')]),
      'twice',
      MoveCopy.itemsOf(tree),
    );
    expect(flow.picked).toEqual([entry(10)]);
    const items = MoveCopy.itemsOf(tree);
    expect(MoveCopy.pickBlocked(flow, items[2], tree)).toBe('list_once');
    expect(MoveCopy.pickBlocked(flow, items[0], tree)).toBeUndefined();
  });

  it('copies from one item only, and only onto its kind', () => {
    const tree = card();
    const items = MoveCopy.itemsOf(tree);
    let flow = MoveCopy.chooseAction(MoveCopy.start('x'), 'copy', items);
    flow = MoveCopy.togglePick(flow, entry(12));
    flow = MoveCopy.togglePick(flow, entry(11));
    expect(flow.picked).toEqual([entry(11)]);
    expect(MoveCopy.copyBlocked(flow, items[1], items)).toBe('same_source');
    expect(MoveCopy.copyBlocked(flow, items[2], items)).toBe('other_kind');
    expect(MoveCopy.copyBlocked(flow, items[3], items)).toBeUndefined();
    // A calendar with nothing of its own has nothing to copy.
    expect(MoveCopy.pickBlocked(flow, items[0], tree)).toBe('no_settings');
  });

  it('turns away the profile every picked item is already under', () => {
    const tree = card();
    const items = MoveCopy.itemsOf(tree);
    const flow = at(MoveCopy.start('x', [entry(10), entry(11)]), { action: 'move' });
    expect(MoveCopy.targetBlocked(flow, 'anna', items)).toBe('already_there');
    expect(MoveCopy.targetBlocked(flow, 'work', items)).toBeUndefined();
    const mixed = at(flow, { picked: [entry(10), entry(12)] });
    expect(MoveCopy.targetBlocked(mixed, 'anna', items)).toBeUndefined();
  });

  it('with a fixed target, leaves out what is already under it', () => {
    const tree = card();
    const flow = MoveCopy.chooseAction(
      MoveCopy.start('x', [entry(10), entry(12)], 'anna'),
      'move',
      MoveCopy.itemsOf(tree),
    );
    expect(flow.picked).toEqual([entry(12)]);
    expect(MoveCopy.pickBlocked(flow, MoveCopy.itemsOf(tree)[0], tree)).toBe('already_there');
  });

  it('keeps a target chosen at its step from holding back the picks on the way Back', () => {
    const tree = card();
    const taken = () => false;
    const items = MoveCopy.itemsOf(tree);
    // Anna's and Work's calendars, moved into Work: Work's own stays where it is.
    const chosen = at(MoveCopy.start('x', [entry(10), entry(12)]), {
      action: 'move',
      step: 'target',
      target: 'work',
    });
    expect(MoveCopy.canContinue(chosen, tree, taken)).toBe(true);
    expect(MoveCopy.canContinue(at(chosen, { step: 'pick' }), tree, taken)).toBe(true);
    expect(MoveCopy.chooseAction(chosen, 'move', items).picked).toEqual([entry(10), entry(12)]);
  });

  it('tells a profile with the id new from a profile made on the way', () => {
    const tree = Profiles.open({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'new', name: 'New', calendars: ['calendar.n'] },
        { id: 'anna', calendars: ['calendar.a'] },
      ],
    }).working;
    const flow = at(MoveCopy.start('x', [entry(2)]), { action: 'move', target: 'new' });
    const applied = MoveCopy.apply(flow, { config: tree, keys: [1, 2] }, () => 99);
    expect(applied.made).toBeUndefined();
    expect(nested(applied.tree).map((p) => p.id)).toEqual(['new', 'anna']);
    expect(nested(applied.tree)[0].calendars).toEqual(['calendar.n', 'calendar.a']);
  });

  it('asks for a free name before making a profile', () => {
    const tree = card();
    const taken = (name: string) => Profiles.holderOfName(tree.config, name) !== undefined;
    const flow = at(MoveCopy.start('x', [entry(12)]), {
      action: 'move',
      step: 'target',
      target: MoveCopy.NEW_TARGET,
    });
    expect(MoveCopy.canContinue(at(flow, { fresh: { name: '' } }), tree, taken)).toBe(false);
    expect(MoveCopy.canContinue(at(flow, { fresh: { name: 'anna' } }), tree, taken)).toBe(false);
    expect(MoveCopy.canContinue(at(flow, { fresh: { name: 'Ben' } }), tree, taken)).toBe(true);
  });
});

describe('the review', () => {
  it('names what a move takes from the new profile, and what empties', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'move', target: 'anna' });
    const review = MoveCopy.reviewOf(flow, tree);
    expect(review.from).toEqual([
      {
        id: 'work',
        moved: [entry(12)],
        changes: ['color', 'avatar', 'visibility', 'lane'],
        empties: true,
      },
    ]);
  });

  it('compares each moved calendar and list with what it will draw under its new profile', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'move', target: 'anna' });
    const review = MoveCopy.reviewOf(flow, tree);
    expect(review.items.map(({ block: _block, ...item }) => item)).toEqual([
      {
        source: entry(12),
        kind: 'calendar',
        entity: 'calendar.work',
        from: 'work',
        to: 'anna',
        // Both chips draw alike, yet the calendar answers to Anna's now.
        changes: ['color', 'avatar', 'visibility', 'chip', 'lane'],
      },
    ]);
    expect(Profiles.childrenOf(review.after.config, 'anna').entries).toHaveLength(3);
    // Nothing a profile already holds is compared.
    const mixed = at(flow, { picked: [entry(10), entry(12)] });
    expect(MoveCopy.reviewOf(mixed, tree).items.map((item) => item.source)).toEqual([entry(12)]);
  });

  it('keeps a calendar’s and a list’s own color out of what changes', () => {
    const own = Profiles.open({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        {
          id: 'a',
          color: '#e91e63',
          calendars: [{ entity: 'calendar.a', color: '#123456' }, 'calendar.b'],
          todo_lists: [{ entity: 'todo.a', color: '#654321' }],
        },
        { id: 'b', color: '#3f51b5', lane: 'a', calendars: ['calendar.c'] },
      ],
    }).working;
    const tree = { config: own, keys: [1, 2, 3] };
    const flow = at(MoveCopy.start('x', [entry(1), entry(2), list('todo.a')]), {
      action: 'move',
      target: 'b',
    });
    // B shares A's lane, so only the avatar, the chip and, without a color of its own, the color.
    expect(MoveCopy.reviewOf(flow, tree).items.map((item) => [item.entity, item.changes])).toEqual([
      ['calendar.a', ['avatar', 'chip']],
      ['calendar.b', ['color', 'avatar', 'chip']],
      ['todo.a', ['avatar', 'chip']],
    ]);
  });

  it('compares against a profile made on the way, and the profile a calendar shown twice joins', () => {
    const tree = card();
    const fresh = at(MoveCopy.start('x', [entry(12)]), {
      action: 'move',
      target: MoveCopy.NEW_TARGET,
      fresh: { name: 'Ben', color: '#3f51b5' },
    });
    const review = MoveCopy.reviewOf(fresh, tree);
    expect(review.items[0].to).toBe('ben');
    expect(Profiles.profileOf(review.after.config, 'ben')?.color).toBe('#3f51b5');
    const twice = at(MoveCopy.start('x', [entry(12)]), { action: 'twice', target: 'anna' });
    expect(MoveCopy.reviewOf(twice, tree).items.map((item) => [item.from, item.to])).toEqual([
      ['work', 'anna'],
    ]);
  });

  it('counts an avatar never drawn as no change, and follows a shared lane to its end', () => {
    const plain = Profiles.open({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'a', calendars: [{ entity: 'calendar.a', show_avatar: false }, 'calendar.b'] },
        { id: 'b', avatar: 'none', lane: 'c', calendars: ['calendar.x'] },
        { id: 'c', lane: 'd', calendars: ['calendar.y'] },
        { id: 'd', calendars: ['calendar.z'] },
      ],
    }).working;
    const tree = { config: plain, keys: [1, 2, 3, 4, 5] };
    const review = MoveCopy.reviewOf(
      at(MoveCopy.start('x', [entry(1), entry(2)]), { action: 'move', target: 'b' }),
      tree,
    );
    // Show Avatar off draws none either side; B draws none, so the plain calendar loses its avatar.
    // Neither profile writes a color: B, the first holding a calendar once A holds none, draws
    // the card's accent A drew (DESIGN A22), so the color is no change.
    expect(review.items.map((item) => [item.entity, item.changes])).toEqual([
      ['calendar.a', ['chip', 'lane']],
      ['calendar.b', ['avatar', 'chip', 'lane']],
    ]);
    // B shares C's lane, and C shares D's: the card draws them in D's.
    expect(MoveCopy.laneOf(review.after.config, 'b', 'calendar')).toEqual({ profile: 'd' });
  });

  it('counts a list that is its profile alone as drawing no avatar, as the card does', () => {
    const lists = Profiles.open({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        {
          id: 'groceries',
          name: 'Groceries',
          todo_lists: [{ entity: 'todo.g', name: 'Groceries' }],
        },
        { id: 'anna', name: 'Anna', calendars: ['calendar.a'] },
      ],
    }).working;
    const tree = { config: lists, keys: [1] };
    const block = { entity: 'todo.g', name: 'Groceries' };
    expect(MoveCopy.drawsAvatar(block, tree.config, 'groceries', 'list')).toBe(false);
    expect(
      MoveCopy.drawsAvatar({ ...block, show_avatar: true }, tree.config, 'groceries', 'list'),
    ).toBe(true);
    const review = MoveCopy.reviewOf(
      at(MoveCopy.start('x', [list('todo.g')]), { action: 'move', target: 'anna' }),
      tree,
    );
    expect(review.items[0].changes).toContain('avatar');
    expect(MoveCopy.drawsAvatar(block, review.after.config, 'anna', 'list')).toBe(true);
  });

  it('compares a calendar shown twice under its own profile', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'twice', target: 'work' });
    expect(
      MoveCopy.reviewOf(flow, tree).items.map((item) => [item.from, item.to, item.changes]),
    ).toEqual([['work', 'work', []]]);
  });

  it('compares what each profile draws, unset values included', () => {
    // Two profiles that write no avatar and no lane still differ: each draws its own initials and
    // its own lane.
    const plain = Profiles.open({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'a', name: 'Anna', calendars: ['calendar.a'] },
        { id: 'b', name: 'Ben', calendars: ['calendar.b'] },
        { id: 'c', name: 'Cleo', lane: 'b', calendars: ['calendar.c'] },
      ],
    }).working;
    const tree = { config: plain, keys: [1, 2, 3] };
    const into = (target: string, key = 1) =>
      MoveCopy.reviewOf(at(MoveCopy.start('x', [entry(key)]), { action: 'move', target }), tree)
        .from[0].changes;
    expect(into('b')).toEqual(['avatar', 'lane']);
    // Cleo shares Ben's lane, so a move between them changes only the avatar.
    expect(into('c', 2)).toEqual(['avatar']);
  });

  it('asks to acknowledge a move out of a profile with conditions', () => {
    const tree = card();
    const taken = () => false;
    const flow = at(MoveCopy.start('x', [entry(12)]), {
      action: 'move',
      target: 'anna',
      step: 'review',
    });
    expect(MoveCopy.reviewOf(flow, tree).widens).toBe(true);
    expect(MoveCopy.canContinue(flow, tree, taken)).toBe(false);
    expect(MoveCopy.canContinue(at(flow, { acknowledged: true }), tree, taken)).toBe(true);
    // Into a profile with no conditions from one with none, nothing widens.
    const plain = at(flow, { picked: [entry(10)], target: 'family' });
    expect(MoveCopy.reviewOf(plain, tree).widens).toBe(false);
  });

  it('says when the profile first showing a shared calendar changes', () => {
    const tree = card();
    // School is Anna's and Family's: moving Anna's entry to Work, ahead of Family, makes Work
    // first; moving it to Family leaves only Family's two entries, so nothing is shared.
    const flow = at(MoveCopy.start('x', [entry(11)]), { action: 'move', target: 'work' });
    expect(MoveCopy.reviewOf(flow, tree).firstChanges).toEqual([
      { entity: 'calendar.school', before: 'anna', after: 'work' },
    ]);
    const into = at(flow, { target: 'family' });
    expect(MoveCopy.reviewOf(into, tree).firstChanges).toEqual([]);
  });

  it('asks to acknowledge a calendar shown twice where other conditions decide', () => {
    const tree = card();
    const taken = () => false;
    // Work's calendar is for one user; a second entry under Anna shows its events to everyone.
    const flow = at(MoveCopy.start('x', [entry(12)]), {
      action: 'twice',
      target: 'anna',
      step: 'review',
    });
    expect(MoveCopy.reviewOf(flow, tree).widens).toBe(true);
    expect(MoveCopy.canContinue(flow, tree, taken)).toBe(false);
    // Picked beside a calendar with no conditions, it still asks.
    expect(MoveCopy.reviewOf(at(flow, { picked: [entry(10), entry(12)] }), tree).widens).toBe(true);
    // Under conditions of its own, other than Work's, it asks too.
    const guest = Profiles.open({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'ben', visibility: [{ condition: 'user', users: ['b'] }], calendars: ['calendar.b'] },
        {
          id: 'guest',
          visibility: [{ condition: 'user', users: ['g'] }],
          calendars: ['calendar.g'],
        },
      ],
    }).working;
    const twice = at(MoveCopy.start('x', [entry(1)]), { action: 'twice', target: 'guest' });
    expect(MoveCopy.reviewOf(twice, { config: guest, keys: [1, 2] }).widens).toBe(true);
    // Control: a calendar with no conditions widens nothing.
    expect(MoveCopy.reviewOf(at(flow, { picked: [entry(10)], target: 'work' }), tree).widens).toBe(
      false,
    );
  });

  it('says when showing a calendar twice puts another profile first', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'twice', target: 'anna' });
    expect(MoveCopy.reviewOf(flow, tree).firstChanges).toEqual([
      { entity: 'calendar.work', before: 'work', after: 'anna' },
    ]);
  });

  it('writes no label on a moved calendar: a move changes membership only (A9)', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'move', target: 'anna' });
    const anna = nested(MoveCopy.apply(flow, tree, () => 99).tree)[0];
    expect((anna.calendars as unknown[])[2]).toEqual({
      entity: 'calendar.work',
      days_of_week: 'weekdays',
    });
  });

  it('offers nothing to apply where Copy settings changes nothing', () => {
    const tree = card();
    const taken = () => false;
    // School's two entries: Family's holds no settings of its own, Anna's an allowlist; copied
    // onto itself's twin from Anna's twin, nothing differs once it holds the same.
    const flow = at(MoveCopy.start('x', [entry(11)]), {
      action: 'copy',
      copyTo: [entry(13)],
      step: 'review',
    });
    expect(MoveCopy.canContinue(flow, tree, taken)).toBe(true);
    const copied = MoveCopy.apply(flow, tree, () => 99).tree;
    expect(MoveCopy.canContinue(flow, copied, taken)).toBe(false);
  });

  it('lists every setting Copy settings changes, per target', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), {
      action: 'copy',
      copyTo: [entry(11)],
    });
    expect(MoveCopy.reviewOf(flow, tree).copies).toEqual([
      {
        target: entry(11),
        changes: [
          { key: 'allowlist', before: 'Anna', after: undefined },
          { key: 'days_of_week', before: undefined, after: 'weekdays' },
        ],
      },
    ]);
  });
});

describe('Copy Settings To… keeps privacy (DESIGN A36)', () => {
  /** Anna's School entry private, Family's public, Work's private. */
  function privateCard(): Profiles.Tree {
    const tree = card();
    const entities = [...(tree.config.entities as unknown[])] as Raw[];
    entities[1] = { ...entities[1], private: true };
    entities[2] = { ...entities[2], private: true };
    return { ...tree, config: { ...tree.config, entities } };
  }
  const entityAt = (tree: Profiles.Tree, index: number) =>
    (tree.config.entities as Raw[])[index] as Raw;

  it('never makes a public calendar private', () => {
    const tree = privateCard();
    const flow = at(MoveCopy.start('x', [entry(11)]), { action: 'copy', copyTo: [entry(13)] });
    expect(MoveCopy.reviewOf(flow, tree).copies[0].changes.map((change) => change.key)).toEqual([
      'allowlist',
    ]);
    expect(entityAt(MoveCopy.apply(flow, tree, () => 99).tree, 3).private).toBeUndefined();
  });

  it('never makes a private calendar public', () => {
    const tree = privateCard();
    const flow = at(MoveCopy.start('x', [entry(13)]), { action: 'copy', copyTo: [entry(12)] });
    expect(
      MoveCopy.reviewOf(flow, tree).copies[0].changes.map((change) => change.key),
    ).not.toContain('private');
    expect(entityAt(MoveCopy.apply(flow, tree, () => 99).tree, 2).private).toBe(true);
  });
});

describe('applying', () => {
  it('moves only which profile an entry and a list are under, keys with them', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12), list('todo.family')]), {
      action: 'move',
      target: 'anna',
    });
    const { tree: after, emptied } = MoveCopy.apply(flow, tree, () => 99);
    const anna = nested(after)[0];
    expect(anna.calendars).toEqual([
      'calendar.anna',
      { entity: 'calendar.school', allowlist: 'Anna' },
      { entity: 'calendar.work', days_of_week: 'weekdays' },
    ]);
    expect(anna.todo_lists).toEqual([
      'todo.anna',
      { entity: 'todo.family', hide_when_empty: true },
    ]);
    // Work keeps its own settings and stays on the card, empty.
    expect(nested(after)[1]).toEqual({
      id: 'work',
      name: 'Work',
      avatar: '💼',
      color: '#607d8b',
      visibility: [{ condition: 'user', users: ['u1'] }],
    });
    expect(emptied).toEqual(['work']);
    expect(after.keys).toEqual([10, 11, 12, 13]);
    const order = (after.config.entities as Raw[]).map((item) => Profiles.entityOf(item));
    expect(order).toEqual(['calendar.anna', 'calendar.school', 'calendar.work', 'calendar.school']);
  });

  it('moves into a profile made on the way, at the end', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(10)]), {
      action: 'move',
      target: MoveCopy.NEW_TARGET,
      fresh: { name: 'Anna Work', color: '#2196f3' },
    });
    const result = MoveCopy.apply(flow, tree, () => 99);
    expect(result.made).toBe('anna_work');
    expect(nested(result.tree)[3]).toEqual({
      id: 'anna_work',
      name: 'Anna Work',
      color: '#2196f3',
      calendars: ['calendar.anna'],
    });
    expect(result.emptied).toEqual([]);
  });

  it('shows a calendar twice with the first entry’s settings and a new key', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'twice', target: 'work' });
    const result = MoveCopy.apply(flow, tree, () => 42);
    expect(nested(result.tree)[1].calendars).toEqual([
      { entity: 'calendar.work', days_of_week: 'weekdays' },
      { entity: 'calendar.work', days_of_week: 'weekdays' },
    ]);
    expect(result.tree.keys).toEqual([10, 11, 12, 42, 13]);
  });

  it('copies settings and keeps what the target is: entity, name and profile', () => {
    const tree = card();
    const named: Profiles.Tree = {
      config: {
        ...tree.config,
        entities: (tree.config.entities as Raw[]).map((item, index) =>
          index === 3 ? { ...item, name: 'School', text_scale: 2 } : item,
        ),
      },
      keys: tree.keys,
    };
    const flow = at(MoveCopy.start('x', [entry(12)]), { action: 'copy', copyTo: [entry(13)] });
    const family = nested(MoveCopy.apply(flow, named, () => 0).tree)[2];
    expect(family.calendars).toEqual([
      { entity: 'calendar.school', name: 'School', days_of_week: 'weekdays' },
    ]);
  });

  it('copies one list’s settings onto another list', () => {
    const tree = card();
    const flow = at(MoveCopy.start('x', [list('todo.family')]), {
      action: 'copy',
      copyTo: [list('todo.anna')],
    });
    const anna = nested(MoveCopy.apply(flow, tree, () => 0).tree)[0];
    expect(anna.todo_lists).toEqual([{ entity: 'todo.anna', hide_when_empty: true }]);
  });

  it('writes no to-do and no other profile when moving a list', () => {
    const tree = card();
    const before = JSON.stringify(
      nested(tree).map(({ todo_lists: _t, calendars: _c, ...head }) => head),
    );
    const flow = at(MoveCopy.start('x', [list('todo.anna')]), { action: 'move', target: 'family' });
    const after = MoveCopy.apply(flow, tree, () => 0).tree;
    expect(
      JSON.stringify(nested(after).map(({ todo_lists: _t, calendars: _c, ...head }) => head)),
    ).toBe(before);
  });
});
