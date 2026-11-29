/**
 * The editor's switcher line on a card without a to-do list, as it is before to-dos: what the
 * form shows (`toolbarFormBlock`), what a write keeps (`stripToolbarDefaults`), and what the
 * Layouts in Switcher chips offer and write (`layoutChips`, `pressLayout`, `layoutsKeptOnStart`).
 *
 * A characterization, pinned on the tree before any to-do code, over YAML as authors write it:
 * the list absent, `null`, a scalar, empty, unsorted, holding a member the card cannot draw,
 * naming `todos`, and beside each starting layout. Adding a To-dos entry to the switcher must
 * change none of these answers for a card without lists (spec §18.5, §21). The rules the To-dos
 * checkbox follows on a card with lists are stated below as the ones slice 3 implements.
 */

import { describe, expect, it } from 'vitest';

import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { VIEWS } from '../src/config/views';
import { layoutChips, layoutsKeptOnStart, pressLayout } from '../src/rendering/editor/chips';
import * as Value from '../src/rendering/editor/value';

/** A configuration the way `setConfig` merges it, defaults applied. */
function merged(raw: Record<string, unknown>): Types.Config {
  const config = Config.mergeConfig(Config.DEFAULT_CONFIG as unknown as Record<string, unknown>, {
    entities: ['calendar.anna'],
    ...raw,
  }) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  return config;
}

/** JSON that keeps a member set to `undefined`, since a key held differs from one left out. */
function show(value: unknown): string {
  return JSON.stringify(value, (_key, member: unknown) =>
    member === undefined ? '«undefined»' : member,
  );
}

const LISTS: ReadonlyArray<readonly [string, unknown]> = [
  ['absent', undefined],
  ['null', null],
  ['a scalar', 'list'],
  ['empty', []],
  ['the default, written', ['list', 'column', 'grid', 'month']],
  ['unsorted', ['month', 'list']],
  ['one layout', ['grid']],
  ['an invalid member', ['list', 'agenda']],
  ['naming todos', ['list', 'todos']],
  ['naming todos first', ['todos', 'month', 'list']],
];

const STARTS: ReadonlyArray<unknown> = [undefined, 'list', 'month', 'todos'];

const TOOLBARS: ReadonlyArray<readonly [string, Record<string, unknown> | undefined]> = [
  ['no toolbar block', undefined],
  ['shown', { show: true }],
  ['hidden, controls chosen', { show: false, reset: true, legend: 'chips' }],
  ['shown, switcher off', { show: true, view_switcher: false }],
  ['shown, defaults written', { show: true, navigation: true, view_switcher: true, todos: true }],
];

/** Every combination, each answered by every function the switcher's line reads. */
function characterize(): string {
  const lines: string[] = [];
  for (const [toolbarName, toolbar] of TOOLBARS) {
    for (const [listName, list] of LISTS) {
      for (const view of STARTS) {
        const block =
          toolbar === undefined && list === undefined
            ? undefined
            : {
                ...(toolbar ?? {}),
                ...(list === undefined ? {} : { view_switcher_layouts: list }),
              };
        const raw: Record<string, unknown> = {
          ...(view === undefined ? {} : { view }),
          ...(block === undefined ? {} : { toolbar: block }),
        };
        const config = merged(raw);
        const starting = (VIEWS as ReadonlyArray<unknown>).includes(config.view)
          ? (config.view as Types.EffectiveView)
          : 'list';
        const offered = Value.toolbarFormBlock(config).view_switcher_layouts as unknown[];
        lines.push(
          `## ${toolbarName} · list ${listName} · view ${String(view)}`,
          `raw ${show(raw)}`,
          `form ${show(Value.toolbarFormBlock(config))}`,
          `strip ${show(Value.stripToolbarDefaults(config, raw.toolbar))}`,
          `strip, nothing authored ${show(Value.stripToolbarDefaults(config))}`,
          `chips ${show(layoutChips(offered, starting))}`,
          ...VIEWS.map(
            (pressed) => `press ${pressed} ${show(pressLayout(offered, starting, pressed))}`,
          ),
          ...VIEWS.map(
            (to) => `start ${to} keeps ${show(layoutsKeptOnStart(config, starting, to))}`,
          ),
        );
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

describe('the switcher line on a card without a to-do list', () => {
  it('answers as it did before to-dos, for every list, starting layout and toolbar', async () => {
    await expect(characterize()).toMatchFileSnapshot(
      './__snapshots__/editor-switcher-todos/no-list.txt',
    );
  });
});

/**
 * The rules the switcher's To-dos checkbox follows on a card with lists (spec §18.5), which slice
 * 3 implements against the characterization above. None may change an answer above.
 */
describe('the switcher line on a card with a to-do list (slice 3)', () => {
  it.todo('the form leaves out toolbar.todos on a card without lists, keeping today’s shape');
  it.todo('shows To-dos checked while the YAML writes no view_switcher_layouts (8.1 rule 3)');
  it.todo('shows To-dos checked while the written list names todos (8.1 rule 4)');
  it.todo('shows To-dos checked and kept while view: todos holds (8.1 rule 2)');
  it.todo('edits an authored list in place: a checked entry appended, an unchecked one removed');
  it.todo('writes VIEWS order with todos last where the YAML had no list');
  it.todo('keeps invalid members of an authored list through every write');
  it.todo('unchecking To-dos where the YAML had no list writes the checked layouts explicitly');
  it.todo('never minimizes away a list without todos on a card with lists, empty or default');
  it.todo('may leave a single layout when unchecking To-dos, except while view: todos holds');
  it.todo('checking every entry deletes the line only when that keeps the return layout');
  it.todo('deletes the line only on the press that checked the last entry');
  it.todo('minimizes todos: member by member against its authored block');
  it.todo('the To-dos radio writes view: todos and nothing more beside an authored list');
  it.todo('picking a layout radio while view: todos holds writes that layout only');
  it.todo('Add To-do List appends todos to an authored list for the first list only');
  it.todo('removing the last list undoes the first list’s additions, with §18.5’s four exceptions');
  it.todo('every change is one undo step, malformed data kept on unrelated writes');
});
