/**
 * The no-change proof's search half: what the editor's search finds for a card without a to-do
 * list, recorded on the tree before the editor gained any to-do field, page or row.
 *
 * `tests/todo-zero-impact.test.ts` records every place the editor draws for these configurations;
 * this records the one place it does not walk, the index a query is answered from, for every
 * workspace a card can be searched in. A card without lists must find no To-dos page, list page,
 * Sidebar Button, lock or alias (spec §21), and every row it found before, worded as before. A row
 * that differs is a stop, not something to update; never run `vitest -u` on this file.
 *
 * One later change reaches every card and so this record: Minute Steps (`minute_step`, issue
 * #1123), which steps the time fields of the event popover as well as a to-do's. Taken again for
 * it, the record gained one row in each workspace, that setting's, and each workspace's count and
 * hash with it; every row it held before is unchanged.
 * Each calendar entry later gained `year_field` and `year_pattern` under Ages & Anniversaries
 * (backlog item 736, issue #1275), adding four rows per workspace on this two-calendar card and
 * updating each workspace's count and hash; every prior row is unchanged.
 * Grid's now indicator (backlog item 798) rewords three helpers, Now Line, Now Color and Minimum Day
 * Width, which changes each workspace's hash and those rows' words; the counts are unchanged. Its
 * pill then gave the axis back its labels' width, and Minimum Day Width its words from before, so
 * each workspace's hash moved again and that row reads as it did before the indicator. Its color
 * then became the card's now ink, and Now Color's helper says so, which moves each workspace's hash
 * and that row's words once more; the counts are unchanged.
 * A calendar's page then left its chip, lane and conditions to its profile (DESIGN A28), which search
 * already found on the profile's page alone: Private moves under Name & Look and its trail with it,
 * and an unset Own Color reads "Same as Anna" as its page does, which moves each workspace's hash;
 * the counts are unchanged.
 * Full-Size Settings then gained Size, Panel or Whole Screen (backlog item 891), adding one row per
 * workspace and updating each workspace's count and hash; every prior row is unchanged.
 * The editor's Grid clock controls (backlog item 905) reworded the First Hour and Last Hour helpers.
 * Only those rows' text hashes and the workspace hashes changed.
 * The time of all-day events over several days then named which day a row is (backlog item 771), which
 * rewords that setting's helper. The counts are unchanged.
 * The five action settings are then found by the names and YAML values of the card's own actions they
 * offer (backlog item 772), such as Open Day Panel and `day-panel`: those five rows' text hashes and
 * the workspace hashes change, and nothing else of any row.
 * Month's modes then took a heading of their own (backlog item 775): First Week became Opens In with
 * Day List beside its two, Weeks Shown lost its gate, and Viewers Can Pick and Scroll Through Dates
 * add a row each per workspace. On Month's own pages the five settings of a 1st's month lost their
 * Wide Month mark, since the small month draws one too, and Minimum Day Width's helper says which modes
 * it moves. Every other row is unchanged.
 * Layouts in Switcher then offers Year, on the card and at full size (backlog item 777): those two
 * rows' text hashes and the workspace hashes change, and nothing else of any row.
 * Then Narrow Start's page and its layout, mode and width add a row each per workspace (backlog item
 * 788).
 * Start & Layout Switcher then took the place of Narrow Start's page (backlog item 764): its row, the
 * three settings of a narrow card and Layouts in Switcher moved there with their trails, and Starting
 * Layout, found on the overview until then, is a setting of that page, which says Agenda for either of
 * its views, wherever the search began: the card's own start, never the layout searched in. Day List Under the Month (backlog item 776) adds a row per workspace.
 * That setting then reads Automatic in place of Full Size Only, with a helper of its own (backlog item
 * 999): that row's value and text hash and the workspace hashes change, and nothing else of any row.
 * Go to the Next Day and its time (backlog item 1029) add two rows per workspace, under Hours on Grid's
 * How It Opens, and update each workspace's count and hash; every prior row is unchanged.
 * Whether days scroll on is then one setting, After These Days (backlog item 1022), in place of one each
 * for Column List, Summary and Month: two rows fewer per workspace. Year's own of that kind is another
 * field by name, and Day List Under the Month names its neighbor anew. Nothing else of any row changes.
 * Day List Under the Month then went, since a height says the same: one row fewer per workspace. After
 * These Days says what a phone does and leaves its exceptions to the documentation, and Year's own took its
 * words, After These Months.
 * That setting's helper then says what a list does on a phone, which moves each workspace's hash and that
 * row's words; the counts are unchanged.
 * The longest helpers are then shortened (backlog item 1046): the text hashes of those settings and of
 * their neighbors under the same headings change, and the workspace hashes, and nothing else of any row.
 *
 * Every name is invented.
 */

import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { searchIndex } from './helpers/search-index';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as Profiles from '../src/rendering/editor/profiles';
import type { SearchEntry } from '../src/rendering/editor/search';
import type { EditorWorkspace } from '../src/rendering/editor/workspace';

/** The card the editor is opened on, as `todo-zero-impact.test.ts` opens it. */
const EDITOR_CONFIG = {
  type: 'custom:calendar-card-pro',
  entities: ['calendar.anna', { entity: 'calendar.ben', accent_color: '#64b5f6' }],
  view: 'list',
  title: 'Family',
  toolbar: { show: true },
};

/** Every configuration without a valid to-do list (spec §21), as the zero-impact proof lists them. */
const VARIANTS: ReadonlyArray<
  readonly [string, (config: Record<string, unknown>) => Record<string, unknown>]
> = [
  ['no key', (config) => config],
  ['todo_lists: []', (config) => ({ ...config, todo_lists: [] })],
  ['todo_lists: null', (config) => ({ ...config, todo_lists: null })],
  ['todo_lists: [calendar.family]', (config) => ({ ...config, todo_lists: ['calendar.family'] })],
  ['todo_lists: [{ name }]', (config) => ({ ...config, todo_lists: [{ name: 'x' }] })],
  ['todos: block', (config) => ({ ...config, todos: { show_completed: false } })],
  [
    'toolbar.todos',
    (config) => ({ ...config, toolbar: { ...(config.toolbar as object), todos: true } }),
  ],
  ['overlay.todo_lists', (config) => ({ ...config, overlay: { todo_lists: ['todo.chores'] } })],
  ['overlay.todos', (config) => ({ ...config, overlay: { todos: { allow_delete: false } } })],
  ['overlay.toolbar.todos', (config) => ({ ...config, overlay: { toolbar: { todos: true } } })],
  ['view: todos', (config) => ({ ...config, view: 'todos' })],
  [
    'switcher names todos',
    (config) => ({
      ...config,
      toolbar: {
        ...(config.toolbar as object),
        view_switcher_layouts: ['list', 'column', 'grid', 'month', 'todos'],
      },
    }),
  ],
  [
    'todos: policy and lock',
    (config) => ({
      ...config,
      todos: { sidebar: 'open', sidebar_mode: 'today', allow_edit: false },
    }),
  ],
];

const WORKSPACES: ReadonlyArray<EditorWorkspace> = ['shared', 'list', 'column', 'grid', 'month'];

/** Home Assistant as far as the index reads it: the calendars' names, and no strings of its own. */
const HASS = {
  states: {
    'calendar.anna': {
      entity_id: 'calendar.anna',
      state: 'off',
      attributes: { friendly_name: 'Anna' },
    },
    'calendar.ben': {
      entity_id: 'calendar.ben',
      state: 'off',
      attributes: { friendly_name: 'Ben' },
    },
  },
  localize: () => '',
  language: 'en',
} as unknown as Types.Hass;

/** A configuration the way the editor merges it, defaults applied. */
/**
 * What the editor hands its search: the configuration in its working form (`profiles.ts` ›
 * `open`), as `_rawConfig` holds it once a card is opened, merged with the defaults. A to-do key
 * naming no list is left out there, as the editor leaves it out (backlog item 821).
 */
function working(raw: Record<string, unknown>): Record<string, unknown> {
  return Profiles.open(raw).working;
}

function merged(raw: Record<string, unknown>): Types.Config {
  const config = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
    raw,
  ) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  return config;
}

/**
 * One row, every member it is shown by, and a hash of the text it is found by: the folded text
 * repeats every label, helper and alias, so it is held by hash rather than written out, and a
 * reworded or new alias still changes the row.
 */
function row(entry: SearchEntry): string {
  const text = entry.text.map(([, source, written]) => `${source}:${written}`).join('\u0000');
  return JSON.stringify({
    target: entry.target,
    tier: entry.tier,
    essential: entry.essential,
    status: entry.status,
    label: entry.label,
    yamlPath: entry.yamlPath,
    crumbs: entry.crumbs,
    value: entry.value,
    words: entry.words,
    tag: entry.tag,
    needs: entry.needs,
    stored: entry.stored,
    text: createHash('sha256').update(text).digest('hex').slice(0, 12),
  });
}

/**
 * The rows one index holds and another does not, each side in its own order: `-` for a row only
 * the base holds, `+` for one only this index does.
 */
function difference(base: ReadonlyArray<string>, rows: ReadonlyArray<string>): string[] {
  const left = new Map<string, number>();
  for (const line of base) left.set(line, (left.get(line) ?? 0) + 1);
  const added: string[] = [];
  for (const line of rows) {
    const count = left.get(line) ?? 0;
    if (count > 0) left.set(line, count - 1);
    else added.push(`+ ${line}`);
  }
  const removed: string[] = [];
  for (const line of base) {
    const count = left.get(line) ?? 0;
    if (count > 0) {
      removed.push(`- ${line}`);
      left.set(line, count - 1);
    }
  }
  return [...removed, ...added];
}

describe('the editor’s search, for a card without a to-do list', () => {
  // Every workspace's search in every variant: about 4 s locally and 10 s on CI's runner, past
  // the 5 s default.
  it('finds the same rows in every workspace', async () => {
    const rowsOf = (workspace: EditorWorkspace, variant: (typeof VARIANTS)[number][1]) => {
      const raw = working(variant(structuredClone(EDITOR_CONFIG)));
      return searchIndex(merged(raw), { workspace, raw, hass: HASS }).map(row);
    };
    // Each workspace's rows are written in full once, as a card without the key finds them, and
    // every other configuration as what it finds beyond them, with the hash of its rows in
    // order, so a row moved, added, removed or reworded anywhere fails here.
    const bases: string[] = [];
    const differences: string[] = [];
    const index: string[] = [];
    for (const workspace of WORKSPACES) {
      const base = rowsOf(workspace, VARIANTS[0][1]);
      expect(base.length).toBeGreaterThan(200);
      bases.push(`## rows: ${workspace} · no key\n${base.join('\n')}`);
      for (const [name, variant] of VARIANTS) {
        const rows = rowsOf(workspace, variant);
        const hash = createHash('sha256').update(rows.join('\n')).digest('hex').slice(0, 16);
        const text = difference(base, rows).join('\n');
        let at = differences.indexOf(text);
        if (at === -1) at = differences.push(text) - 1;
        index.push(`${workspace} · ${name}: ${rows.length} rows, ${hash}, difference ${at + 1}`);
      }
    }
    await expect(
      [
        '# editor: search index',
        ...index,
        ...bases,
        ...differences.map((text, at) => `## difference ${at + 1}\n${text}`),
        '',
      ].join('\n'),
    ).toMatchFileSnapshot('./__snapshots__/todo-zero-impact/editor-search.txt');
  }, 60_000);
});
