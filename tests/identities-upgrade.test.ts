/**
 * Every card written before profiles reads as it always did, through `config/migrate.ts`: each
 * calendar's entries with the lists linked to it, and each list linked to nothing, becomes a profile
 * of its own (backlog item 821), and what a viewer sees changes only as the upgrade says. The
 * records were updated for those changes alone: chips and lanes keyed `profile:<id>`, each chip
 * drawing its profile's avatar, Only offered on a card with two or more profiles, a calendar whose
 * entries draw in different lanes split into a profile per lane, and the lists in profile order.
 * Every profile has a color (DESIGN A22): a calendar whose profile was the second or later without
 * one draws its Automatic color, each avatar takes its profile's color, and a list that drew the
 * lists' palette writes that color as its own, drawn as written where the palette drew it mixed for
 * contrast. On the card whose accent follows Home Assistant, which holds no color for its calendars
 * here, the lists' palette is kept in the order a registry holding every calendar's color gives,
 * so its lists trade palette colors.
 *
 * Each card below is a shape a release before identities could hold: a café's shift calendar and
 * list, a family of four with personal and work calendars and a calendar split by a filter, lists
 * linked to a calendar the filter leaves out, a card-wide `home-assistant` accent, templates, label
 * arrays and modifiers, Full Size's own entities, a scalar and a repeated list, and leftover
 * `group:` keys from the v7.1 betas, which no release reads. For each, what a viewer sees is
 * summarized: the chips (name, color, face, From line, state), the menu, the ids the filter can
 * hide, the lanes (name, color, marks), each entry's color, mark and lane, and each list's name,
 * color and mark. The records were taken on the tree of v7.1.0 as it ships (the named groups
 * removed, at 0c1a3c1e3, the reading this card upgrades from), and this tree must read the same.
 * The family is read by two viewers, one Ben's conditions hide and Ben himself.
 *
 * The planted cases at the end prove the summary can tell: each writes the YAML that the reading
 * would become under one way of getting it wrong, and the summary moves.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FIXTURES, type Fixture, mount, visible } from './helpers/identity-cards';
import { Recorder } from './helpers/zero-impact';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

let recorder: Recorder;

beforeEach(() => {
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  recorder.uninstall();
});

describe('a card written before identities', () => {
  for (const [name, fixture] of Object.entries(FIXTURES)) {
    it(`reads the same: ${name}`, async () => {
      const card = await mount(fixture.config, fixture);
      await expect(`${JSON.stringify(visible(card), null, 2)}\n`).toMatchFileSnapshot(
        `./__snapshots__/identities-upgrade/${name}.txt`,
      );
    });
  }
});

describe('the summary', () => {
  /** The summary of a card, as written and then as a planted reading would make it. */
  async function both(
    fixture: Fixture,
    planted: Record<string, unknown>,
  ): Promise<[unknown, unknown]> {
    const before = visible(await mount(fixture.config, fixture));
    document.body.replaceChildren();
    localStorage.clear();
    return [before, visible(await mount({ ...fixture.config, ...planted }, fixture))];
  }

  it('moves where a leftover group: key is read as a unit', async () => {
    const fixture = FIXTURES['leftover-group-keys'];
    const entities = (fixture.config.entities as Array<Record<string, unknown>>).map((entry) =>
      typeof entry.group === 'string' ? { ...entry, belongs_to: entry.group.toLowerCase() } : entry,
    );
    const [before, after] = await both(fixture, {
      entities,
      identities: [
        { id: 'birthdays', kind: 'shared', name: 'Birthdays' },
        { id: 'ben', kind: 'shared', name: 'Ben' },
      ],
    });
    expect(after).not.toEqual(before);
  });

  it("moves where a profile's avatar leads events that drew none", async () => {
    const fixture = FIXTURES['one-calendar'];
    const [before, after] = await both(fixture, {
      entities: undefined,
      profiles: [{ id: 'anna', avatar: 'mdi:star', calendars: ['calendar.anna'] }],
    });
    expect(after).not.toEqual(before);
  });

  it('moves where a linked list is read as an identity of its own', async () => {
    const fixture = FIXTURES['linked-lists'];
    const lists = (fixture.config.todo_lists as Array<Record<string, unknown>>).map((list) =>
      list.entity === 'todo.anna' ? { ...list, belongs_to: 'own' } : list,
    );
    const [before, after] = await both(fixture, {
      todo_lists: lists,
      identities: [{ id: 'own', kind: 'shared', name: 'Anna' }],
    });
    expect(after).not.toEqual(before);
  });

  it('moves where each entry of a calendar is read as an identity of its own', async () => {
    const fixture = FIXTURES['family-anna'];
    const entities = (fixture.config.entities as Array<Record<string, unknown>>).map(
      (entry, index) =>
        entry.entity === 'calendar.family' ? { ...entry, belongs_to: `family_${index}` } : entry,
    );
    const [before, after] = await both(fixture, {
      entities,
      identities: [
        { id: 'family_3', kind: 'shared', name: 'Family' },
        { id: 'family_4', kind: 'shared', name: 'Family' },
      ],
    });
    expect(after).not.toEqual(before);
  });
});
