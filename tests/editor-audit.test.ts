/**
 * Stored Settings (backlog item 307): every line the YAML
 * stores, grouped as Whole Card, All Layouts, each layout, each calendar and the lines kept as
 * written, worded as the editor words them, with the YAML path only on request; each owned line
 * one button opening a strip, whose Change Here mounts the line's own control and writes where
 * the line lives, whatever the scope; Reset leaves a line with Undo; Reset All in a layout is one
 * undo step; lines the editor does not own are read-only. And values from YAML: a dropdown
 * holding a value none of its options offers shows it, "(From YAML)", and keeps it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GLOSSARY_TERMS } from '../scripts/editor-glossary.mjs';
import {
  changeField,
  editLayout,
  fakeHass,
  formOf,
  goOverview,
  goPage,
  lastPages as lastConfig,
  lineOf,
  mountEditor,
  openPageOf,
  pageReportsOf as reportsOf,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as CardProfiles from '../src/config/profiles';
import { HA_CARD_KEYS } from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as Audit from '../src/rendering/editor/audit';
import { corpus } from '../src/rendering/editor/gates';
import { parseFieldId } from '../src/rendering/editor/field-index';
import { toLayouts, toViews } from '../src/rendering/editor/layout-lines';
import { PANELS } from '../src/rendering/editor/panels';
import * as QuickSetup from '../src/rendering/editor/quick-setup';
import { EDITOR_STRINGS, interpolate } from '../src/rendering/editor/strings';
import { EDITOR_LANGUAGE_STRINGS } from '../src/rendering/editor/translations/index';
import { WORKSPACES } from '../src/rendering/editor/workspace';
import { isConfigBlock } from '../src/utils/helpers';

const mapSet = Map.prototype.set;

type Editor = Awaited<ReturnType<typeof mountEditor>>;

const VERSION = Config.CURRENT_CONFIG_VERSION;

/** A wall card after some use: lines at the top level, in List and Grid, on calendars, and Home Assistant's and card-mod's own. */
const WALL = {
  type: 'custom:calendar-card-pro',
  config_version: VERSION,
  view: 'list',
  days_to_show: 7,
  title: 'Family',
  refresh_interval: Config.DEFAULT_CONFIG.refresh_interval,
  toolbar: { show: true, legend: 'chips' },
  list: { show_past_events: true, description_font_size: '20px' },
  time_grid: { start_time: '07:00', end_time: '21:00', show_location: true },
  grid_options: { columns: 12 },
  card_mod: { style: 'ha-card { color: red; }' },
  // Its calendars under profiles, as the editor writes them (backlog item 821).
  profiles: [
    { id: 'anna', calendars: [{ entity: 'calendar.anna', label: '🎒', color: '#F06292' }] },
    { id: 'ben', calendars: ['calendar.ben'] },
    {
      id: 'bin_day',
      calendars: [
        {
          entity: 'calendar.bin_day',
          event_type: 'all_day',
          allday_expires_at: '09:00',
          glitter: true,
        },
      ],
    },
  ],
};

afterEach(() => document.body.replaceChildren());

/**
 * A card with to-do lists, as the editor writes it (backlog item 821): Anna's calendar, Chores
 * with options of its own, and Groceries by its id alone, each under a profile.
 */
const LISTED = {
  type: 'custom:calendar-card-pro',
  config_version: VERSION,
  view: 'list',
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    {
      id: 'chores',
      todo_lists: [{ entity: 'todo.chores', name: 'Chores', color: '#4CAF50', glitter: 1 }],
    },
    { id: 'groceries', todo_lists: ['todo.groceries'] },
  ],
};

const $ = (editor: Editor, selector: string): HTMLElement | null =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);

const text = (element: Element | null | undefined): string =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

async function click(editor: Editor, selector: string): Promise<void> {
  const target = $(editor, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await editor.updateComplete;
  await editor.updateComplete;
}

async function openAudit(editor: Editor): Promise<void> {
  await goOverview(editor);
  await click(editor, '[data-focus="more:audit"]');
}

/** Each row, by its YAML path: its group, its text, its meta line and its buttons' names. */
function rows(
  editor: Editor,
): Record<string, { group: string; meta: string; value: string; buttons: string[] }> {
  return Object.fromEntries(
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-audit]')].map((row) => [
      row.dataset.audit!,
      {
        group: row.closest<HTMLElement>('.audit-group')!.dataset.heading!,
        meta: text(row.querySelector('.audit-meta')),
        value: text(row.querySelector('.audit-value')),
        buttons: [...row.querySelectorAll('button')].map(
          (button) => button.getAttribute('aria-label') ?? text(button),
        ),
      },
    ]),
  );
}

/** The `data-focus` key of a line's row, the one button it is. */
const rowKey = (path: string): string => `[data-focus="${CSS.escape(`more:audit:${path}`)}"]`;

/**
 * A line's strip, opened by pressing its row as a user does: each action's words and name.
 *
 * @param editor - Editor element, on the page
 * @param path - The line
 * @returns Its actions
 */
async function strip(
  editor: Editor,
  path: string,
): Promise<Array<{ id: string; label: string; name: string }>> {
  const row = $(editor, rowKey(path))!;
  if (row.getAttribute('aria-expanded') !== 'true') await click(editor, rowKey(path));
  return [
    ...editor.shadowRoot!.querySelectorAll<HTMLElement>(
      `[data-audit="${CSS.escape(path)}"] .strip button`,
    ),
  ].map((button) => ({
    id: button.dataset.focus!.split(':').pop()!,
    label: text(button.querySelector('.strip-label')),
    name: button.getAttribute('aria-label')!,
  }));
}

/**
 * Presses one action of a line's strip, opening it first: `change`, `open` or `reset`.
 *
 * @param editor - Editor element, on the page
 * @param path - The line
 * @param action - The action
 */
async function act(
  editor: Editor,
  path: string,
  action: 'change' | 'open' | 'reset' | 'remove',
): Promise<void> {
  await strip(editor, path);
  await click(editor, `[data-focus="${CSS.escape(`strip:audit:${path}:${action}`)}"]`);
}

/** Every leaf of a stored configuration, by path, past what the page never lists. */
function storedLeaves(raw: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (value === undefined || value === null || value === '') return;
    if (isConfigBlock(value) && Object.keys(value).length > 0) {
      for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
    } else {
      out.push(path);
    }
  };
  // A list of lists is read a list at a time where it names one: each list's first entry by its
  // own members, a bare id by nothing, and an entry no list's page edits, a list named again or
  // one naming no list, whole.
  const listId = (entry: unknown) => {
    const id = isConfigBlock(entry) ? entry.entity : entry;
    return typeof id === 'string' && /^todo\.[a-z0-9_]+$/.test(id) ? id : undefined;
  };
  const lists = Array.isArray(raw.todo_lists) && raw.todo_lists.some(listId) ? raw.todo_lists : [];
  for (const [key, value] of Object.entries(raw)) {
    if (['type', 'config_version', 'entities'].includes(key)) continue;
    if (key in Config.DEPRECATED_CONFIG_MAP) continue;
    if (key === 'todo_lists' && lists.length > 0) continue;
    walk(value, key);
  }
  const named = new Set<string>();
  lists.forEach((entry: unknown, at: number) => {
    const id = listId(entry);
    if (id === undefined || named.has(id)) {
      out.push(`todo_lists[${at}]`);
      return;
    }
    named.add(id);
    if (!isConfigBlock(entry)) return;
    for (const [key, value] of Object.entries(entry)) {
      if (key !== 'entity') walk(value, `todo_lists[${at}].${key}`);
    }
  });
  (Array.isArray(raw.entities) ? raw.entities : []).forEach((entry: unknown, at: number) => {
    if (!isConfigBlock(entry)) return;
    for (const [key, value] of Object.entries(entry)) {
      if (key === 'entity' || key in Config.DEPRECATED_ENTITY_CONFIG_MAP) continue;
      walk(value, `entities[${at}].${key}`);
    }
  });
  return out;
}

describe('a switch whose option takes a further value', () => {
  it('reads as on, with what refines it', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      show_countdown: 'once_per_day',
    });
    await openAudit(editor);
    expect(rows(editor).show_countdown!.value).toBe('On, Leave Out Repeated Countdowns');
  });
});

describe('lines the YAML writes as null or empty', () => {
  it('lists them, and words a null action as running nothing', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      event_tap_action: null,
      remove_location_country: '',
    });
    await openAudit(editor);
    const found = rows(editor);
    expect(Object.keys(found)).toEqual(
      expect.arrayContaining(['event_tap_action', 'remove_location_country']),
    );
    expect(found.event_tap_action!.value).toBe('Nothing');
    // Its page says it is set, not that the default, which opens an event's details, applies.
    await goPage(editor, 'taps_refresh');
    expect(text($(editor, '.page'))).toContain('Event Tap Action Set Reset ');
  });
});

/** A card written in v8's shape by hand, which opens as it stands. */
const HAND = {
  config_version: VERSION,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};

describe('Stored Settings, its groups', () => {
  it('groups every stored line, the calendars and the lines kept as written included', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);

    const groups: Record<string, string[]> = {};
    for (const [path, row] of Object.entries(rows(editor))) {
      (groups[row.group] ??= []).push(path);
    }
    expect(groups).toEqual({
      'audit:whole': ['view', 'title', 'refresh_interval', 'toolbar.show', 'toolbar.legend'],
      'audit:card': ['days_to_show'],
      'audit:list': ['agenda.list.show_past_events', 'agenda.list.description_font_size'],
      'audit:grid': ['time_grid.start_time', 'time_grid.end_time', 'time_grid.show_location'],
      'audit:entry:0': ['profiles[0].calendars[0].label', 'profiles[0].calendars[0].color'],
      'audit:entry:2': [
        'profiles[2].calendars[0].event_type',
        'profiles[2].calendars[0].allday_expires_at',
        'profiles[2].calendars[0].glitter',
      ],
      'audit:kept': ['grid_options', 'card_mod'],
    });
    // Calendars sit under Profiles, each titled as its row (backlog item 821).
    const calendars = $(editor, '[data-heading="audit:calendars"]')!;
    expect(text(calendars.querySelector('h3'))).toBe('Profiles');
    expect([...calendars.querySelectorAll('h4')].map((title) => text(title))).toEqual([
      'calendar.anna',
      'calendar.bin_day',
    ]);
    // Group titles in that order, and no counts anywhere: the scope chips have none to match.
    expect(
      [...editor.shadowRoot!.querySelectorAll('.audit h3')].map((title) => text(title)),
    ).toEqual(['Whole Card', 'Layout Defaults', 'Agenda', 'Grid', 'Profiles', 'Kept as Written']);
    expect(editor.shadowRoot!.querySelector('.audit-count')).toBeNull();
    expect(text($(editor, '.audit'))).not.toMatch(/Set: \d/);
  });

  it('groups each to-do list’s own lines under To-do Lists, and keeps what no list’s page edits', async () => {
    const editor = await mountEditor(LISTED);
    await openAudit(editor);
    const all = rows(editor);
    const groups: Record<string, string[]> = {};
    for (const [path, row] of Object.entries(all)) {
      const group = row.group.startsWith('audit:todo_list:') ? 'audit:todo_list' : row.group;
      (groups[group] ??= []).push(path);
    }
    // Each list's lines sit under its profile, among the calendars' (backlog item 821).
    expect(groups).toEqual({
      'audit:whole': ['view'],
      'audit:todo_list': [
        'profiles[1].todo_lists[0].name',
        'profiles[1].todo_lists[0].color',
        'profiles[1].todo_lists[0].glitter',
      ],
    });
    const lists = $(editor, '[data-heading="audit:calendars"]')!;
    expect(text(lists.querySelector('h3'))).toBe('Profiles');
    expect([...lists.querySelectorAll('h4')].map((title) => text(title))).toEqual(['Chores']);
    expect(
      [...editor.shadowRoot!.querySelectorAll('.audit h3')].map((title) => text(title)),
    ).toEqual(['Whole Card', 'Profiles']);
    // Its own lines are worded as its page words them, each one stop; one it does not know is
    // read-only, as a calendar's is.
    expect(all['profiles[1].todo_lists[0].name'].value).toBe('Chores');
    expect(all['profiles[1].todo_lists[0].name'].buttons).toEqual(['Name on Chores: Chores']);
    expect(all['profiles[1].todo_lists[0].glitter'].buttons).toEqual([]);
    expect(await strip(editor, 'profiles[1].todo_lists[0].name')).toEqual([
      { id: 'change', label: 'Change Here', name: 'Change Here: Name on Chores' },
      { id: 'open', label: 'Open in Chores', name: 'Open in Chores: Name on Chores' },
      { id: 'reset', label: 'Reset', name: 'Reset Name on Chores' },
    ]);
    // The group's own action opens the list's page, as a calendar's opens its entry's.
    const go = lists.querySelector<HTMLElement>('[data-focus^="audit-list:"]')!;
    expect(text(go)).toBe('Go to Chores');
    await click(editor, `[data-focus="${go.dataset.focus}"]`);
    expect($(editor, '.page')!.dataset.page).toBe(`todo_list:${go.dataset.focus!.slice(11)}`);
    expect(text($(editor, '.page-title'))).toBe('Chores');
  });

  it('lists a lane, a profile’s own setting, under its profile, whose page edits it', async () => {
    // A list's lane is its profile's now (backlog item 821): listed with the profile's own lines,
    // which its group's Go to opens.
    const editor = await mountEditor({
      config_version: VERSION,
      profiles: [{ id: 'chores', lane: 'Kids', todo_lists: ['todo.chores'] }],
    });
    await openAudit(editor);
    const row = rows(editor)['profiles[0].lane'];
    expect(row.group).toBe('audit:profile:chores');
    expect(row.buttons).toEqual([]);
    await click(editor, '[data-focus="audit-profile:chores"]');
    expect($(editor, '.page')!.dataset.page).toBe('profile:chores');
  });

  it('draws each group’s dot in its profile’s color, as All Calendars & Lists does', async () => {
    // Anna writes her color; Ben takes his Automatic one (DESIGN A22). A calendar's own color, as
    // Anna's second calendar writes, does not move its group's dot, as it does not move its row's.
    const config = {
      config_version: VERSION,
      profiles: [
        {
          id: 'anna',
          name: 'Anna',
          color: '#e91e63',
          lane: 'Kids',
          calendars: [{ entity: 'calendar.anna', label: 'A', color: '#4caf50' }],
        },
        {
          id: 'ben',
          name: 'Ben',
          lane: 'Kids',
          calendars: [{ entity: 'calendar.ben', label: 'B' }],
          todo_lists: [{ entity: 'todo.ben', name: 'Ben’s Jobs' }],
        },
        // Lists alone, so a palette swatch rather than the card's accent.
        {
          id: 'cleo',
          name: 'Cleo',
          lane: 'Kids',
          todo_lists: [{ entity: 'todo.cleo', name: 'Pets' }],
        },
      ],
    };
    const resolved = CardProfiles.profileColors(
      CardProfiles.readProfiles(config.profiles),
      undefined,
    );
    const [ben, cleo] = [resolved.get('ben')!, resolved.get('cleo')!];
    // The theme's color only by chance would not prove the dot reads the profile's.
    expect(new Set(['#e91e63', ben, cleo]).size).toBe(3);
    const editor = await mountEditor(config);
    await openAudit(editor);
    const dots: Record<string, string> = {};
    for (const group of editor.shadowRoot!.querySelectorAll<HTMLElement>(
      '[data-heading="audit:calendars"] .audit-group',
    )) {
      const dot = group.querySelector<HTMLElement>('.cal-dot')!;
      dots[text(group.querySelector('h4'))] = dot.style.getPropertyValue('--cal-dot');
    }
    expect(dots).toEqual({
      Anna: '#e91e63',
      'calendar.anna': '#e91e63',
      Ben: ben,
      'calendar.ben': ben,
      'Ben’s Jobs': ben,
      Cleo: cleo,
      Pets: cleo,
    });
  });

  it('flags a profile’s key left on a calendar or a list, which the card ignores there', async () => {
    // A calendar's lane and chip and a list's conditions are the profile's (DESIGN A28): written on
    // the child in YAML they draw nothing, so the line says so, opens the profile and removes.
    const editor = await mountEditor({
      config_version: VERSION,
      profiles: [
        {
          id: 'anna',
          name: 'Anna',
          calendars: [
            { entity: 'calendar.anna', lane: 'Kids', show_in_legend: false },
            { entity: 'calendar.school', link_calendar: 'calendar.anna' },
          ],
          todo_lists: [
            { entity: 'todo.chores', visibility: [{ condition: 'user', users: ['a1'] }] },
          ],
        },
        // Anna's calendar under Ben too, with its own stray chip switch.
        { id: 'ben', name: 'Ben', calendars: [{ entity: 'calendar.anna', show_in_legend: false }] },
      ],
    });
    await openAudit(editor);
    const all = rows(editor);
    const warning = (path: string) =>
      text($(editor, `[data-audit="${CSS.escape(path)}"] .tag.warning`));
    for (const path of [
      'profiles[0].calendars[0].lane',
      'profiles[0].calendars[0].show_in_legend',
      'profiles[0].todo_lists[0].visibility',
    ]) {
      expect(all[path], path).toBeDefined();
      expect(warning(path), path).toBe(
        'Anna’s setting. The card ignores it here; set it on Anna’s page.',
      );
    }
    expect((await strip(editor, 'profiles[0].calendars[0].lane')).map(({ id }) => id)).toEqual([
      'open',
      'remove',
    ]);
    // v7.1's link has no control anywhere: no page to open, only Remove.
    expect(warning('profiles[0].calendars[1].link_calendar')).toBe(
      'No longer read. The card ignores it.',
    );
    expect(
      (await strip(editor, 'profiles[0].calendars[1].link_calendar')).map(({ id }) => id),
    ).toEqual(['remove']);
    await act(editor, 'profiles[0].calendars[0].lane', 'remove');
    const after = (lastConfig(editor)!.profiles as Array<Record<string, unknown>>)[0];
    expect((after.calendars as unknown[])[0]).toEqual({
      entity: 'calendar.anna',
      show_in_legend: false,
    });

    await act(editor, 'profiles[0].todo_lists[0].visibility', 'remove');
    const lists = (lastConfig(editor)!.profiles as Array<Record<string, unknown>>)[0].todo_lists;
    expect(lists).toEqual(['todo.chores']);
    // Remove takes a chip switch off this calendar alone, never off Ben's entry of it.
    await openAudit(editor);
    await act(editor, 'profiles[0].calendars[0].show_in_legend', 'remove');
    const profiles = lastConfig(editor)!.profiles as Array<Record<string, unknown>>;
    expect((profiles[0].calendars as unknown[])[0]).toBe('calendar.anna');
    expect(profiles[1].calendars).toEqual([{ entity: 'calendar.anna', show_in_legend: false }]);
    // The control: a key the card reads on a calendar keeps its own row, not this one.
    await openAudit(editor);
    await act(editor, 'profiles[1].calendars[0].show_in_legend', 'open');
    expect($(editor, '.page')!.dataset.page).toBe('profile:ben');
  });

  it('names the profile of each calendar it lists, one holding nothing of its own included', async () => {
    // Two profiles show School, each with a label: each label is listed under its profile.
    const editor = await mountEditor({
      config_version: VERSION,
      profiles: [
        { id: 'anna', calendars: [{ entity: 'calendar.school', label: 'A' }] },
        { id: 'ben', calendars: [{ entity: 'calendar.school', label: 'B' }] },
      ],
    });
    await openAudit(editor);
    const groups = [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-heading^="audit:"]')]
      .map((group) => group.dataset.heading)
      .filter((key) => key !== 'audit:card' && key !== 'audit:calendars');
    expect(groups.filter((key) => key!.startsWith('audit:profile:'))).toEqual([
      'audit:profile:anna',
      'audit:profile:ben',
    ]);
    const all = rows(editor);
    expect(all['profiles[0].calendars[0].label'].value).toBe('A');
    expect(all['profiles[1].calendars[0].label'].value).toBe('B');
  });

  it('opens Card Height and the to-dos’ text at Card & Header on a card of lists alone', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: [],
      todo_lists: ['todo.chores'],
      event_font_size: '18px',
      card_height: '300px',
    });
    await openAudit(editor);
    for (const path of ['event_font_size', 'card_height']) {
      const open = (await strip(editor, path)).find((action) => action.id === 'open');
      expect(open?.label, path).toBe('Open in Card & Header');
    }
  });

  /**
   * Reconciled against an independent walk of each configuration of the gate corpus: every
   * stored leaf lies under exactly one listed line, and every listed line holds what the YAML
   * stores there.
   */
  it.each(WORKSPACES)(
    'lists every stored line once over the gate corpus, in %s',
    (workspace) => {
      let configs = 0;
      let leaves = 0;
      for (const state of corpus()) {
        if (state.workspace !== workspace) continue;
        const name = `${state.workspace} ${state.display} ${state.gate ?? 'fresh'}`;
        const lists = state.config.todo_lists;
        // The layouts laid out as the editor holds them, and as the YAML writes them.
        const yaml = toLayouts({
          ...(state.config as unknown as Record<string, unknown>),
          card_mod: { style: 'x' },
          entities: [
            ...((state.config.entities ?? []) as unknown[]),
            { entity: 'calendar.leo', label: '🦁', glitter: 1 },
          ],
          // A card with lists: one with options of its own, then named again, and one naming none.
          ...(Array.isArray(lists) && {
            todo_lists: [
              ...lists,
              { entity: 'todo.leo', name: 'Leo', color: '#4CAF50', glitter: 1 },
              'todo.leo',
              { name: 'Nobody' },
            ],
          }),
        });
        const raw = toViews(yaml);
        const config = { ...Config.DEFAULT_CONFIG, ...raw } as unknown as Types.Config;
        const keys = (raw.entities as unknown[]).map((_, at) => at);
        const lines = Audit.auditGroups({ raw, config, entryKeys: keys }).flatMap(
          (group) => group.lines,
        );
        const texts = lines.map((line) => line.text);
        expect(new Set(texts).size, name).toBe(texts.length);
        for (const leaf of storedLeaves(yaml)) {
          // Agenda's modes are said by the switcher's list.
          const line = leaf === 'agenda.modes' ? 'views' : leaf;
          const under = texts.filter((each) => line === each || line.startsWith(`${each}.`));
          expect(under, `${name}: ${leaf}`).toHaveLength(1);
          leaves += 1;
        }
        for (const line of lines) {
          let held: unknown = raw;
          for (const key of line.path) held = (held as Record<string, unknown>)?.[key];
          expect(held, `${name}: ${line.text}`).toEqual(line.value);
        }
        configs += 1;
      }
      expect(configs).toBeGreaterThan(20);
      expect(leaves).toBeGreaterThan(configs * 3);
      // Over a second in a full local run; the limit is set for CI's slower runner under load
      // rather than for a hang.
    },
    30_000,
  );

  it('keeps no path the YAML made up once it is read', () => {
    const made = { made_up_one: 1, list: { made_up_two: 2 }, weather: { made_up_three: 3 } };
    const raw = { ...made, days_to_show: 5 };
    const read = () =>
      Audit.auditGroups({ raw, config: Config.DEFAULT_CONFIG, entryKeys: [] } as never);
    const kept = new Set<string>();
    const set = vi.spyOn(Map.prototype, 'set').mockImplementation(function (
      this: Map<unknown, unknown>,
      key,
      value,
    ) {
      if (String(key).includes('made_up') && Array.isArray(value)) kept.add(String(key));
      return Reflect.apply(mapSet, this, [key, value]);
    });
    const groups = read();
    set.mockRestore();
    expect(JSON.stringify(groups)).toContain('made_up_three');
    expect([...kept]).toEqual([]);
  });

  it('owns each layout’s own weather under its layout, never as kept', () => {
    const raw = {
      config_version: VERSION,
      entities: ['calendar.anna'],
      weather_entity: 'weather.home',
      list: { day_spacing: '4px', weather: { position: 'event' } },
      time_grid: { weather: { position: 'date', date: { show_low_temp: true } } },
    };
    const config = Config.mergeConfig(
      Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
      raw,
    ) as unknown as Types.Config;
    const groups = Audit.auditGroups({ raw, config, entryKeys: [0] });
    const of = (kind: string, workspace?: string) =>
      groups
        .filter((group) => group.kind === kind && (!workspace || group.workspace === workspace))
        .flatMap((group) => group.lines.map((line) => [line.text, line.field]));

    expect(of('kept')).toEqual([]);
    expect(of('layout', 'list')).toEqual([
      ['agenda.list.day_spacing', 'layout:day_spacing'],
      ['agenda.list.weather.position', 'weather:weather.position'],
    ]);
    expect(of('layout', 'grid')).toEqual([
      ['time_grid.weather.position', 'weather:weather.position'],
      ['time_grid.weather.date.show_low_temp', 'weather:weather.date.show_low_temp'],
    ]);
    expect(of('whole')).toEqual([['weather_entity', 'weather:weather_entity']]);
  });

  it('gives a line the field holding its value, not the mode choosing which', () => {
    const raw = {
      config_version: VERSION,
      entities: ['calendar.anna'],
      start_date: '2026-01-05',
      remove_location_country: true,
    };
    const config = { ...Config.DEFAULT_CONFIG, ...raw } as unknown as Types.Config;
    const top = Audit.auditGroups({ raw, config, entryKeys: [0] })
      .filter((group) => group.kind === 'whole' || group.kind === 'card')
      .flatMap((group) => group.lines);

    expect(Object.fromEntries(top.map((line) => [line.text, line.field]))).toEqual({
      start_date: 'content:start_date_fixed',
      // A mode whose value is not drawn: the mode is the line's control.
      remove_location_country: 'events:location_country_mode',
    });
  });

  it('words each row, its YAML path only with Show YAML Option Names on, and no “Set”', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    const all = rows(editor);

    // The group says where a line lives, so a row says only what is worth knowing about it.
    for (const [path, row] of Object.entries(all)) {
      expect(row.meta, path).not.toMatch(/\bSet\b/);
      expect(row.meta, path).not.toContain(path);
    }
    expect(all.days_to_show.meta).toBe('');
    expect(all.refresh_interval.meta).toBe('Same as the Default');
    expect(all['time_grid.end_time'].meta).toBe('');
    expect(all['time_grid.start_time'].meta).toBe('Same as the Default');
    expect(all['agenda.list.description_font_size'].meta).toBe(
      // Show Description is the Description chip, so its clause says pressed.
      'Not in Use until Description is pressed',
    );
    expect(all.grid_options.meta).toBe('Home Assistant’s own, from the Layout tab');
    expect(all.grid_options.value).toBe('columns: 12');
    expect(all.view.value).toBe('Agenda');
    expect(all.days_to_show.value).toBe('7');

    const yaml = await mountEditor(WALL, { yaml: true });
    await openAudit(yaml);
    const shown = rows(yaml);
    for (const [path, row] of Object.entries(shown)) expect(row.meta, path).toMatch(/^\S+/);
    expect(shown.days_to_show.meta).toBe('days_to_show');
    expect(shown['time_grid.start_time'].meta).toBe('time_grid.start_time Same as the Default');
    expect(shown['profiles[2].calendars[0].glitter'].meta).toBe('profiles[2].calendars[0].glitter');
  });

  it('calls no line the default that some of its layouts would draw otherwise without it', async () => {
    // A List's month line is 1px in the divider's color, Day Cards' none in the text's.
    const old = {
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      view: 'list',
      toolbar: { show: true, navigation: true },
      month_separator_width: '2px',
      month_separator_label: true,
    };
    const editor = await mountEditor(old);
    await openAudit(editor);
    expect(rows(editor).month_separator_color).toMatchObject({ value: 'Primary Text', meta: '' });
    await editLayout(editor, 'shared');
    for (const name of ['month_separator_width', 'month_separator_color'] as const) {
      const id = `separators:${name}` as const;
      await openPageOf(editor, id);
      expect(text(lineOf(editor, id)!.querySelector('[data-reset-keys]')), name).toBe('Reset');
    }
    // Where every one goes back to the same, it is named.
    const spaced = await mountEditor({ ...old, event_spacing: '9px' });
    await editLayout(spaced, 'shared');
    await openPageOf(spaced, 'layout:event_spacing');
    expect(text(lineOf(spaced, 'layout:event_spacing')!.querySelector('[data-reset-keys]'))).toBe(
      'Reset (4px)',
    );
  });

  it('words a value a dropdown stands in for as that dropdown words it', async () => {
    // Each option is stored as a value its dropdown never offers: `true`, an action object.
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      filter_duplicates: true,
      remove_location_country: true,
      day_tap_action: { action: 'add-event' },
    });
    await openAudit(editor);
    const all = rows(editor);
    expect(all.filter_duplicates.value).toBe('Same title, start, end and location');
    expect(all.remove_location_country.value).toBe('Remove Well-Known Ones');
    expect(all.day_tap_action.value).toBe('Add Event');
  });

  it('words a day’s `overlay`, which v7.2’s betas took, as from YAML, and resets it', async () => {
    // Written in v8's shape by hand: an older card's is left out as it opens, as it did nothing.
    const editor = await mountEditor({
      ...HAND,
      tap_action: { action: 'overlay' },
      day_tap_action: { action: 'overlay' },
    });
    await openAudit(editor);
    expect(rows(editor).tap_action.value).toBe('Open Full Size');
    expect(rows(editor).day_tap_action.value).toBe('overlay (From YAML)');

    await act(editor, 'day_tap_action', 'reset');
    expect(lastConfig(editor)).not.toHaveProperty('day_tap_action');
    expect(lastConfig(editor)!.tap_action).toEqual({ action: 'overlay' });
  });

  it('words a number with its box’s unit once, whether the YAML writes the unit or not', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      refresh_interval: 15,
      column: { min_day_width: '120px' },
      time_grid: { min_day_width: 90 },
    });
    await openAudit(editor);
    const all = rows(editor);
    expect(all.refresh_interval.value).toBe('15 min');
    expect(all['agenda.day_cards.min_day_width'].value).toBe('120px');
    expect(all['time_grid.days.min_day_width'].value).toBe('90px');
  });

  it('says under All Layouts which layouts have their own value, a line each', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      show_location: true,
      list: { show_location: false },
      time_grid: { show_location: false },
    });
    await openAudit(editor);
    const row = $(editor, '[data-audit="show_location"]')!;
    expect(row.closest<HTMLElement>('.audit-group')!.dataset.heading).toBe('audit:card');
    expect([...row.querySelectorAll('.audit-own')].map((line) => text(line))).toEqual([
      interpolate(EDITOR_STRINGS['state.layout_own'], { layout: 'List', value: 'Off' }),
      interpolate(EDITOR_STRINGS['state.layout_own'], { layout: 'Grid', value: 'Off' }),
    ]);
    // And the row button is described by them, so a screen reader hears them with it.
    const button = $(editor, rowKey('show_location'))!;
    expect(editor.shadowRoot!.getElementById(button.getAttribute('aria-describedby')!)).toBe(
      row.querySelector('.audit-meta'),
    );
  });

  it('keeps lines the editor does not own read-only', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    const all = rows(editor);

    expect(all.card_mod.buttons).toEqual([]);
    expect(all.grid_options.buttons).toEqual([]);
    expect(all['profiles[2].calendars[0].glitter'].buttons).toEqual([]);
    expect(all['profiles[2].calendars[0].glitter'].meta).toBe('');
  });

  it('makes an owned line one stop, whose strip says by ear what each action does', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    // One button a row, closed, named by the setting and its value.
    expect(rows(editor)['time_grid.end_time'].buttons).toEqual(['Last Hour in Grid: 21:00']);
    const row = $(editor, rowKey('time_grid.end_time'))!;
    expect(row.getAttribute('aria-expanded')).toBe('false');

    expect(await strip(editor, 'time_grid.end_time')).toEqual([
      // Each name starts with the words its button shows, so a speech user can say them.
      { id: 'change', label: 'Change Here', name: 'Change Here: Last Hour in Grid' },
      {
        id: 'open',
        label: 'Open in How It Opens',
        name: 'Open in How It Opens: Last Hour in Grid',
      },
      { id: 'reset', label: 'Reset', name: 'Reset Last Hour in Grid' },
    ]);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    const group = $(editor, '[data-audit="time_grid.end_time"] .strip')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Actions for Last Hour in Grid');
    // A calendar's line opens on its calendar's page, and says so.
    expect((await strip(editor, 'profiles[0].calendars[0].label')).map(({ name }) => name)).toEqual(
      [
        'Change Here: Label on calendar.anna',
        'Open in calendar.anna: Label on calendar.anna',
        // Its control leaves the page with its line, so the action is Remove.
        'Remove Label on calendar.anna',
      ],
    );
    // Opening one strip closes the other; Escape closes it, focus back on its row.
    expect($(editor, '[data-audit="time_grid.end_time"] .strip')).toBeNull();
    $(editor, '[data-focus="strip:audit:profiles[0].calendars[0].label:open"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    await editor.updateComplete;
    expect($(editor, '[data-audit="profiles[0].calendars[0].label"] .strip')).toBeNull();
    expect(editor.shadowRoot!.activeElement).toBe(
      $(editor, rowKey('profiles[0].calendars[0].label')),
    );
  });

  it('names every button on the page uniquely, its strips open', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    const names = [...editor.shadowRoot!.querySelectorAll('.audit-group button')].map(
      (button) => button.getAttribute('aria-label') ?? text(button),
    );
    for (const path of ['time_grid.end_time', 'agenda.list.show_past_events', 'days_to_show']) {
      names.push(...(await strip(editor, path)).map(({ name }) => name));
    }
    expect(names.length).toBeGreaterThan(20);
    expect(names.filter((name, at) => names.indexOf(name) !== at)).toEqual([]);
  });

  it('says on the overview what the page holds, whatever the card stores', async () => {
    const editor = await mountEditor(WALL);
    expect(text($(editor, '[data-focus="more:audit"] .nav-title'))).toBe('Stored Settings');
    expect(text($(editor, '[data-focus="more:audit"] .nav-summary'))).toBe(
      'What is set, grouped by where it lives',
    );
    const fresh = await mountEditor({ config_version: VERSION, entities: ['calendar.anna'] });
    expect(text($(fresh, '[data-focus="more:audit"] .nav-summary'))).toBe(
      'What is set, grouped by where it lives',
    );
  });

  it('says so on a card that stores nothing', async () => {
    // A calendar under a profile holding nothing but its id stores nothing (backlog item 821).
    const editor = await mountEditor({
      config_version: VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    });
    await openAudit(editor);
    expect(editor.shadowRoot!.querySelectorAll('.audit-group')).toHaveLength(0);
    expect(text(editor.shadowRoot!.querySelector('.audit .page-line'))).toBe('No Stored Settings');
    const stored = await mountEditor(WALL);
    await openAudit(stored);
    expect(stored.shadowRoot!.querySelector('.audit .page-line')).toBeNull();
  });

  it('tags as Home Assistant’s only keys Home Assistant takes on every card', () => {
    expect([...Audit.HA_LAYOUT_KEYS].filter((key) => !HA_CARD_KEYS.has(key))).toEqual([]);
  });
});

describe('Stored Settings, its actions', () => {
  it('edits a line in place and writes where it lives, whatever the scope', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    await act(editor, 'time_grid.end_time', 'change');

    const row = $(editor, '[data-audit="time_grid.end_time"]')!;
    const form = row.querySelector<HTMLElement & { data: Record<string, unknown> }>('ha-form')!;
    expect(form, 'the control mounts in place').not.toBeNull();
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-field')).toBe(
      'layout:time_grid.end_time',
    );
    const data = form.data as { time_grid: Record<string, unknown> };
    expect(data.time_grid.end_time).toBe('21:00');
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...data, time_grid: { ...data.time_grid, end_time: '20:00' } } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;

    const stored = lastConfig(editor)!;
    expect(stored.time_grid).toEqual({
      start_time: '07:00',
      end_time: '20:00',
      show_location: true,
    });
    expect(stored).not.toHaveProperty('end_time');
    expect(stored.list).toEqual(WALL.list);
    // Still open, on the new value; Escape closes it, focus back on its row.
    expect(rows(editor)['time_grid.end_time'].meta).toBe('');
    row
      .querySelector('ha-form')!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
      );
    await editor.updateComplete;
    await editor.updateComplete;
    expect($(editor, '[data-audit="time_grid.end_time"] ha-form')).toBeNull();
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe(
      'more:audit:time_grid.end_time',
    );
    expect(rows(editor)['time_grid.end_time'].value).toBe('20:00');
  });

  it('edits a chip’s line and Calendar Filter’s where they live, from another scope', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      view: 'list',
      entities: ['calendar.anna'],
      toolbar: { show: true, legend: 'chips' },
      time_grid: { show_location: false },
    });
    await openAudit(editor);
    expect(rows(editor)['time_grid.show_location'].buttons[0]).toBe('Show Location in Grid: Off');

    // A part drawn as a chip on its page: Edit mounts its chip, pressed as the line stores it.
    await act(editor, 'time_grid.show_location', 'change');
    const chip = $(editor, '[data-audit="time_grid.show_location"] button.chip')!;
    expect(chip.getAttribute('data-field')).toBe('events:show_location');
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(editor.shadowRoot!.activeElement).toBe(chip);
    chip.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.time_grid).toEqual({ show_location: true });
    expect(lastConfig(editor)).not.toHaveProperty('show_location');
    expect(lastConfig(editor)).not.toHaveProperty('list');

    expect(
      $(editor, '[data-audit="time_grid.show_location"] button.chip')!.getAttribute('aria-pressed'),
    ).toBe('true');

    // Calendar Filter, a chip on its page with its form as a qualifier line under it, mounts as
    // both: one option, read and written as its page draws it.
    await act(editor, 'toolbar.legend', 'change');
    const filter = $(editor, '[data-audit="toolbar.legend"] button.chip')!;
    expect(filter.getAttribute('data-field')).toBe('card:toolbar.legend');
    expect(filter.getAttribute('aria-pressed')).toBe('true');
    const menu = $(
      editor,
      '[data-audit="toolbar.legend"] .qualifier input[type="radio"][value="menu"]',
    ) as HTMLInputElement;
    expect(menu.checked).toBe(false);
    menu.checked = true;
    menu.dispatchEvent(new Event('change', { bubbles: true }));
    await editor.updateComplete;
    expect(lastConfig(editor)!.toolbar).toEqual({ show: true });
    $(editor, '[data-audit="toolbar.legend"] button.chip')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.toolbar).toEqual({ show: true, legend: false });
  });

  it('edits a line the starting layout does not offer, where it lives', async () => {
    // Countdown is not a Month setting, so a card starting in Month builds no field for it; the
    // line's control was drawn for List, and writes there.
    const month = await mountEditor({
      config_version: VERSION,
      view: 'month',
      entities: ['calendar.anna'],
      list: { show_countdown: true },
    });
    await openAudit(month);
    await act(month, 'agenda.list.show_countdown', 'change');
    const chip = $(month, '[data-audit="agenda.list.show_countdown"] button.chip')!;
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    chip.click();
    await month.updateComplete;
    // Off is what List shows without a line, so the line goes.
    expect(lastConfig(month)).not.toHaveProperty('list');
    expect(lastConfig(month)).not.toHaveProperty('show_countdown');

    // A color drawn only in Grid, from a card starting in List: Change Here opens its control.
    const list = await mountEditor({
      config_version: VERSION,
      view: 'list',
      entities: ['calendar.anna'],
      time_grid: { hour_line_color: 'var(--red-color)' },
    });
    await openAudit(list);
    await act(list, 'time_grid.hour_line_color', 'change');
    const swatch = $(
      list,
      '[data-audit="time_grid.hour_line_color"] [data-swatch="blue"] input',
    ) as HTMLInputElement;
    swatch.checked = true;
    swatch.dispatchEvent(new Event('change', { bubbles: true }));
    await list.updateComplete;
    expect(lastConfig(list)!.time_grid).toEqual({ hour_line_color: 'var(--blue-color)' });
    expect(lastConfig(list)).not.toHaveProperty('hour_line_color');
  });

  it('goes from a chip’s line to its chip, in the line’s scope', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      view: 'list',
      entities: ['calendar.anna'],
      time_grid: { show_location: false },
    });
    await openAudit(editor);
    await act(editor, 'time_grid.show_location', 'open');
    await editor.updateComplete;
    expect(
      editor.shadowRoot!.activeElement?.closest('[data-field]')?.getAttribute('data-field'),
    ).toBe('events:show_location');
    expect(
      editor
        .shadowRoot!.querySelector('[data-field="events:show_location"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('edits a top-level line at the top level from Grid', async () => {
    const editor = await mountEditor({ ...WALL, view: 'grid' });
    await openAudit(editor);
    await act(editor, 'days_to_show', 'change');

    const form = $(editor, '[data-audit="days_to_show"] ha-form') as HTMLElement & {
      data: Record<string, unknown>;
    };
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, days_to_show: 5 } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;

    expect(lastConfig(editor)!.days_to_show).toBe(5);
    expect(lastConfig(editor)!.time_grid).toEqual(WALL.time_grid);
  });

  it('edits a calendar line on its own entry', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    await act(editor, 'profiles[2].calendars[0].allday_expires_at', 'change');

    const form = $(
      editor,
      '[data-audit="profiles[2].calendars[0].allday_expires_at"] ha-form',
    ) as HTMLElement & {
      data: Record<string, unknown>;
    };
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, allday_expires_at: '10:00' } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;

    const profiles = lastConfig(editor)!.profiles as Array<{
      calendars: Array<Record<string, unknown>>;
    }>;
    expect(profiles[2].calendars[0].allday_expires_at).toBe('10:00');
    expect(profiles[0].calendars[0]).toEqual(WALL.profiles[0].calendars[0]);
  });

  it('lets go of a calendar line a configuration from outside takes away, and its late change writes nothing', async () => {
    const ben = { entity: 'calendar.ben', allday_expires_at: '08:00' };
    const editor = await mountEditor({
      config_version: VERSION,
      entities: [{ entity: 'calendar.anna', allday_expires_at: '09:00' }, ben],
    });
    await openAudit(editor);
    await act(editor, 'profiles[0].calendars[0].allday_expires_at', 'change');
    const form = $(
      editor,
      '[data-audit="profiles[0].calendars[0].allday_expires_at"] ha-form',
    ) as HTMLElement & {
      data: Record<string, unknown>;
    };
    const held = { ...form.data };

    // Ben's entry takes the place, and the path, Anna's had.
    editor.setConfig({ config_version: VERSION, entities: [ben] } as unknown as Types.Config);
    await editor.updateComplete;
    expect($(editor, '[data-audit="profiles[0].calendars[0].allday_expires_at"]')).not.toBeNull();
    expect(
      $(editor, '[data-audit="profiles[0].calendars[0].allday_expires_at"] ha-form'),
    ).toBeNull();

    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...held, allday_expires_at: '10:00' } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    expect(reportsOf(editor)).toEqual([]);
  });

  it('never calls a to-do list a calendar, in any editor language', async () => {
    // The glossary's word for a calendar, by language: a list's lines, its group's Go To, and the
    // Reset that names a line must not hold it. A calendar's own line, on the same card, is the
    // control that the probe can find it at all.
    const calendar = GLOSSARY_TERMS.find((term: { name: string }) => term.name === 'calendar')!
      .decided as Record<string, string>;
    const word = (language: string) => calendar[language]?.toLowerCase().slice(0, 5);
    const found: string[] = [];
    for (const language of Object.keys(EDITOR_LANGUAGE_STRINGS)) {
      const stem = word(language);
      if (stem === undefined) continue;
      const editor = await mountEditor(
        {
          ...LISTED,
          profiles: [
            { id: 'anna', calendars: [{ entity: 'calendar.anna', name: 'Anna' }] },
            ...LISTED.profiles.slice(1),
          ],
        },
        { hass: fakeHass({ language }) },
      );
      await openAudit(editor);
      const listed = [
        ...rows(editor)['profiles[1].todo_lists[0].name'].buttons,
        ...(await strip(editor, 'profiles[1].todo_lists[0].name')).map((action) => action.name),
        text($(editor, '[data-focus^="audit-list:"]')),
      ];
      await act(editor, 'profiles[1].todo_lists[0].color', 'reset');
      listed.push(text($(editor, '.live-region')));
      for (const each of listed)
        expect(each.toLowerCase(), `${language}: ${each}`).not.toContain(stem);
      const own = [
        ...rows(editor)['profiles[0].calendars[0].name'].buttons,
        text($(editor, '[data-focus^="audit-entry:"]')),
      ];
      if (own.some((each) => each.toLowerCase().includes(stem))) found.push(language);
      editor.remove();
    }
    // Where a language words a calendar's line with the word, the probe sees it.
    expect(found.length).toBeGreaterThan(0);
  });

  it('changes, resets and opens a to-do list’s line on the list’s own entry', async () => {
    const editor = await mountEditor(LISTED);
    await openAudit(editor);
    await act(editor, 'profiles[1].todo_lists[0].name', 'change');
    const form = $(
      editor,
      '[data-audit="profiles[1].todo_lists[0].name"] ha-form',
    ) as HTMLElement & {
      data: Record<string, unknown>;
    };
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, name: 'House' } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    // Written on the list under its profile, as the YAML holds it.
    const written = () =>
      (lastConfig(editor)!.profiles as Array<{ todo_lists?: unknown[] }>)[1].todo_lists!;
    expect(written()).toEqual([
      { entity: 'todo.chores', name: 'House', color: '#4CAF50', glitter: 1 },
    ]);

    await act(editor, 'profiles[1].todo_lists[0].color', 'reset');
    expect(written()[0]).toEqual({ entity: 'todo.chores', name: 'House', glitter: 1 });

    // Still open on its new value, as any line is; Escape closes it, focus back on its row.
    form.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    await editor.updateComplete;
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe(
      'more:audit:profiles[1].todo_lists[0].name',
    );
    expect(rows(editor)['profiles[1].todo_lists[0].name'].value).toBe('House');

    await act(editor, 'profiles[1].todo_lists[0].name', 'open');
    expect($(editor, '.page')!.dataset.page).toMatch(/^todo_list:/);
    expect(
      editor.shadowRoot!.activeElement?.closest('[data-field]')?.getAttribute('data-field'),
    ).toBe('todo_list:name');
    expect($(editor, '[data-focus="return"]')?.textContent?.trim()).toBe('Back to Stored Settings');
    await click(editor, '[data-focus="return"]');
    expect($(editor, '.page')!.dataset.page).toBe('audit');
  });

  it('resets all of Grid in one undo step, and says so', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    const button = $(editor, '[data-focus="reset-all:grid"]')!;
    expect(text(button)).toBe('Reset All in Grid');
    await click(editor, '[data-focus="reset-all:grid"]');

    expect(lastConfig(editor)).not.toHaveProperty('time_grid');
    expect(lastConfig(editor)!.list).toEqual(WALL.list);
    expect(text($(editor, '.live-region'))).toBe('Reset every value stored for Grid.');
    expect($(editor, '[data-heading="audit:grid"]')).toBeNull();
    await click(editor, '[data-focus="undo"]');
    expect(lastConfig(editor)!.time_grid).toEqual(WALL.time_grid);
  });

  it('says where Undo came from when it opens Stored Settings from another page', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    await click(editor, '[data-focus="reset-all:grid"]');
    await goOverview(editor);
    await click(editor, '[data-focus="nav:events_weather_language"]');

    await click(editor, '[data-focus="undo"]');
    expect($(editor, '.page')!.dataset.page).toBe('audit');
    expect($(editor, '[data-focus="return"]')?.textContent?.trim()).toBe(
      'Back to Events, Weather & Language',
    );
    await click(editor, '[data-focus="return"]');
    expect($(editor, '.page')!.dataset.page).toBe('events_weather_language');
  });

  it('resets one line where it lives, and a calendar line on its entry', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    await act(editor, 'time_grid.show_location', 'reset');
    await act(editor, 'profiles[0].calendars[0].color', 'reset');

    const stored = lastConfig(editor)!;
    expect(stored.time_grid).toEqual({ start_time: '07:00', end_time: '21:00' });
    expect((stored.profiles as Array<{ calendars: unknown[] }>)[0].calendars[0]).toEqual({
      entity: 'calendar.anna',
      label: '🎒',
    });
  });

  it('leaves a line saying what Reset did, with Undo, which takes focus and puts it back', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    await act(editor, 'agenda.list.show_past_events', 'reset');

    expect(lastConfig(editor)!.list).toEqual({ description_font_size: '20px' });
    const bar = $(editor, '[data-heading="audit:list"] [data-status-bar]')!;
    expect(text(bar)).toBe('Reset Show Past Events in List Undo');
    expect(text($(editor, '.live-region'))).toBe('Reset Show Past Events in List.');
    expect(editor.shadowRoot!.activeElement).toBe(bar.querySelector('[data-focus="status-undo"]'));
    // Its row has gone, the line stands where it was.
    expect($(editor, '[data-audit="agenda.list.show_past_events"]')).toBeNull();
    await click(editor, '[data-focus="status-undo"]');
    expect(lastConfig(editor)!.list).toEqual(WALL.list);
    expect($(editor, '[data-audit="agenda.list.show_past_events"]')).not.toBeNull();
    expect($(editor, '[data-status-bar]')).toBeNull();
  });

  it('keeps the line a reset leaves when it took its group’s last line', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      title: 'Family',
    });
    await openAudit(editor);
    await act(editor, 'title', 'reset');

    expect(lastConfig(editor)!.title).toBeUndefined();
    expect(editor.shadowRoot!.querySelectorAll('.audit-group')).toHaveLength(0);
    const bar = $(editor, '.audit [data-status-bar]')!;
    expect(text(bar)).toMatch(/^Reset .+ Undo$/);
    expect(editor.shadowRoot!.activeElement).toBe(bar.querySelector('[data-focus="status-undo"]'));
    expect(text($(editor, '.audit .page-line'))).toBe('No Stored Settings');
    await click(editor, '[data-focus="status-undo"]');
    expect(lastConfig(editor)!.title).toBe('Family');
    expect($(editor, '[data-audit="title"]')).not.toBeNull();
    expect($(editor, '[data-status-bar]')).toBeNull();
  });

  it('words the line Remove leaves as the strip did', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    // A calendar's label leaves its page with its line, so the strip offers Remove.
    const [, , reset] = await strip(editor, 'profiles[0].calendars[0].label');
    expect(reset.label).toBe('Remove');
    await act(editor, 'profiles[0].calendars[0].label', 'reset');

    const bar = $(editor, '[data-status-bar]')!;
    expect(text(bar)).toBe('Removed Label on calendar.anna Undo');
    expect(text($(editor, '.live-region'))).toBe('Removed Label on calendar.anna.');
    expect($(editor, '[data-focus="undo"]')!.getAttribute('aria-label')).toBe(
      'Undo: Remove Label on calendar.anna',
    );
  });

  it('goes to a setting on its page, in its group’s scope', async () => {
    const editor = await mountEditor(WALL);
    await openAudit(editor);
    await act(editor, 'time_grid.end_time', 'open');

    expect($(editor, '.page')!.dataset.page).toBe('opening');
    expect($(editor, '[data-field="layout:time_grid.end_time"]')).not.toBeNull();
    // The line under the header returns to the line it left.
    expect($(editor, '[data-focus="return"]')?.textContent?.trim()).toBe('Back to Stored Settings');
    await click(editor, '[data-focus="return"]');
    expect($(editor, '.page')!.dataset.page).toBe('audit');
    expect(editor.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe(
      'more:audit:time_grid.end_time',
    );
    // Back goes up from the page, to the layout it is Grid's topic in.
    await act(editor, 'time_grid.end_time', 'open');
    await click(editor, '[data-focus="back-top"]');
    expect($(editor, '.layout-page')?.getAttribute('data-layout')).toBe('grid');
  });
});

describe('values from YAML', () => {
  it('shows a dropdown value none of its options offers, and keeps it through an unrelated edit', async () => {
    const editor = await mountEditor(
      { config_version: VERSION, entities: ['calendar.anna'], time_position: 'sideways' },
      { every: true },
    );
    await goPage(editor, 'events');
    const form = formOf(editor, 'events:time_position')!;
    const options = (
      form.schema as unknown as Array<{ selector: { select: { options: unknown[] } } }>
    )[0].selector.select.options;
    expect(options).toContainEqual({ value: 'sideways', label: 'sideways (From YAML)' });

    await changeField(editor, 'card:title', 'Family');

    expect(lastConfig(editor)).toMatchObject({ title: 'Family', time_position: 'sideways' });
    await openAudit(editor);
    expect(rows(editor).time_position.value).toBe('sideways (From YAML)');
  });

  it('leaves a dropdown holding one of its options as it was', () => {
    const node = {
      name: 'time_position',
      selector: { select: { options: [{ value: 'inline', label: 'Inline' }] } },
    };
    expect(Audit.withYamlOption(node, 'inline', 'x')).toBe(node);
    expect(Audit.outsideOptions(node, undefined)).toBe(false);
    expect(
      Audit.outsideOptions(
        { name: 'd', selector: { select: { options: ['mon'], multiple: true } } },
        ['sat'],
      ),
    ).toBe(false);
  });
});

describe('Stored Settings, the review’s findings', () => {
  async function editLine(
    editor: Editor,
    path: string,
    change: (data: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<void> {
    await act(editor, path, 'change');
    const form = $(editor, `[data-audit="${path}"] ha-form`) as HTMLElement & {
      data: Record<string, unknown>;
    };
    expect(form, path).not.toBeNull();
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: change(form.data) },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    await editor.updateComplete;
  }

  it('keeps a layout’s lines kept as written through Reset All', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      time_grid: { end_time: '21:00', custom_thing: { value: 'keep' } },
    });
    await openAudit(editor);
    expect(rows(editor)['time_grid.custom_thing'].group).toBe('audit:kept');
    await click(editor, '[data-focus="reset-all:grid"]');

    expect(lastConfig(editor)!.time_grid).toEqual({ custom_thing: { value: 'keep' } });
    await click(editor, '[data-focus="undo"]');
    expect(lastConfig(editor)!.time_grid).toEqual({
      end_time: '21:00',
      custom_thing: { value: 'keep' },
    });
  });

  it('edits a calendar’s color where its mode follows Home Assistant through its color control', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      profiles: [{ id: 'anna', calendars: [{ entity: 'calendar.anna', color: 'home-assistant' }] }],
    });
    await openAudit(editor);
    expect(
      (await strip(editor, 'profiles[0].calendars[0].color')).find(({ id }) => id === 'change')!
        .name,
    ).toMatch(/^Change Here: Own Color on /);
    await act(editor, 'profiles[0].calendars[0].color', 'change');
    // Edit opens the control the line's setting is drawn as, its swatches there to pick.
    const row = $(editor, '[data-audit="profiles[0].calendars[0].color"]')!;
    expect(row.querySelector('.color-toggle')?.getAttribute('aria-expanded')).toBe('true');
    const pink = row.querySelector<HTMLInputElement>('[data-swatch="pink"] input')!;
    pink.checked = true;
    pink.dispatchEvent(new Event('change', { bubbles: true }));
    await editor.updateComplete;

    // The calendar's own color, under its profile as the YAML holds it (backlog item 821).
    const anna = (lastConfig(editor)!.profiles as Array<{ calendars: unknown[] }>)[0];
    expect(anna.calendars[0]).toEqual({ entity: 'calendar.anna', color: 'var(--pink-color)' });
  });

  it('edits the card’s Title Color through its color control', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      title: 'Family',
      title_color: '#123456',
    });
    await openAudit(editor);
    await act(editor, 'title_color', 'change');
    const row = $(editor, '[data-audit="title_color"]')!;
    expect(row.querySelector('.color-toggle')?.getAttribute('aria-expanded')).toBe('true');
    const amber = row.querySelector<HTMLInputElement>('[data-swatch="amber"] input')!;
    amber.checked = true;
    amber.dispatchEvent(new Event('change', { bubbles: true }));
    await editor.updateComplete;
    expect(lastConfig(editor)!.title_color).toBe('var(--amber-color)');
  });

  it('keeps the line being edited, and its control, once its value reaches the default', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      days_to_show: 7,
    });
    await openAudit(editor);
    await editLine(editor, 'days_to_show', (data) => ({
      ...data,
      days_to_show: Config.DEFAULT_CONFIG.days_to_show,
    }));

    expect(lastConfig(editor)).not.toHaveProperty('days_to_show');
    expect($(editor, '[data-audit="days_to_show"] ha-form')).not.toBeNull();
    const form = $(editor, '[data-audit="days_to_show"] ha-form')!;
    form.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    await editor.updateComplete;
    expect($(editor, '[data-audit="days_to_show"]')).toBeNull();
    expect($(editor, '.page')!.dataset.page).toBe('audit');
  });

  it('judges a calendar’s line as the calendar’s page does, not as Layout Defaults would', async () => {
    // Grid alone hides locations by its own default, which the top level does not reach, so
    // Anna's icon waits on Show Location there, as her page says.
    const editor = await mountEditor({
      config_version: VERSION,
      view: 'grid',
      time_grid: { min_days_fallback: 'cramp' },
      entities: [{ entity: 'calendar.anna', location_icon: 'mdi:pin' }],
    });
    await openAudit(editor);
    expect(rows(editor)['profiles[0].calendars[0].location_icon'].meta).toMatch(
      /^Not in Use until /,
    );
    // On a List card, which shows locations, it is in use.
    const list = await mountEditor({
      config_version: VERSION,
      view: 'list',
      entities: [{ entity: 'calendar.anna', location_icon: 'mdi:pin' }],
    });
    await openAudit(list);
    expect(rows(list)['profiles[0].calendars[0].location_icon'].meta).not.toMatch(/Not in Use/);
  });

  it('goes to a calendar’s setting in a scope that offers it', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      view: 'list',
      entities: [{ entity: 'calendar.anna', multiday_banners: false }],
    });
    await openAudit(editor);
    await act(editor, 'profiles[0].calendars[0].multiday_banners', 'open');

    expect($(editor, '.page')!.dataset.page).toBe(`entry:${0}`);
    expect($(editor, '[data-field="calendar:multiday_banners"]')).not.toBeNull();
  });

  it('words a stored action no control holds as YAML would', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      day_tap_action: { action: 'navigate', navigation_path: '/lovelace/test' },
    });
    await openAudit(editor);

    expect(rows(editor).day_tap_action.value).not.toContain('[object Object]');
  });
});

describe('Stored Settings, list and nested values', () => {
  it('names the toolbar’s own buttons as their rows on the toolbar page do', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: ['calendar.anna'],
      toolbar: {
        show: true,
        buttons: [
          { icon: 'mdi:arrow-left', tap_action: { action: 'navigate', navigation_path: '/x' } },
          { icon: 'mdi:calendar', name: 'Agenda' },
          { tap_action: { action: 'none' } },
        ],
      },
    });
    await openAudit(editor);

    expect(rows(editor)['toolbar.buttons'].value).toBe('Arrow left, Agenda, Button 3');
  });

  it('words a list or a nested value as one line of YAML, never as JSON', async () => {
    const editor = await mountEditor({
      config_version: VERSION,
      entities: [
        {
          entity: 'calendar.anna',
          visibility: [
            { condition: 'screen', media_query: '(min-width: 600px)' },
            { condition: 'user', users: ['a1', 'b2'] },
          ],
        },
      ],
      day_tap_action: {
        action: 'perform-action',
        perform_action: 'light.toggle',
        target: { entity_id: ['light.hall', 'light.porch'] },
      },
      toolbar: { buttons: [] },
      time_grid: { custom_thing: { value: 'keep', steps: [1, 2] } },
      card_mod: { style: { 'ha-card': 'x' } },
    });
    await openAudit(editor);
    const all = rows(editor);

    // Who Sees It is the profile's now (backlog item 821), worded the same way.
    expect(all['profiles[0].visibility'].value).toBe(
      '{condition: screen, media_query: "(min-width: 600px)"}, {condition: user, users: [a1, b2]}',
    );
    expect(all.day_tap_action.value).toBe(
      'action: perform-action, perform_action: light.toggle, target: {entity_id: [light.hall, light.porch]}',
    );
    expect(all['toolbar.buttons'].value).toBe('[]');
    expect(all['time_grid.custom_thing'].value).toBe('value: keep, steps: [1, 2]');
    expect(all.card_mod.value).toBe('style: {ha-card: x}');
  });

  it('quotes a string inside a list or block only where it would read as something else', () => {
    expect(Audit.plainValue({ only: ['a, b'], also: ['a', 'b'] })).toBe(
      'only: ["a, b"], also: [a, b]',
    );
    expect(Audit.plainValue([''])).toBe('""');
    expect(Audit.plainValue({ a: null, b: 'null', c: 12, d: '12', e: 'action: none' })).toBe(
      'a: null, b: "null", c: 12, d: "12", e: "action: none"',
    );
    expect(Audit.plainValue({ nested: { empty: [], none: {} } })).toBe(
      'nested: {empty: [], none: {}}',
    );
    // A top-level string is the whole line, so nothing can misread it.
    expect(Audit.plainValue('a, b')).toBe('a, b');
  });
});

describe('Stored Settings, the card opened full size (backlog item 612)', () => {
  /** A card with an `overlay:` block: its page's own settings, and lines it takes over the card's. */
  const FULL = {
    config_version: VERSION,
    entities: ['calendar.anna'],
    view: 'list',
    days_to_show: 5,
    title: 'Family',
    tap_action: { action: 'overlay' },
    overlay: {
      view: 'month',
      days_to_show: 14,
      toolbar: { search: false },
      title: 'Big Family',
      time_grid: { start_time: '08:00' },
    },
  };

  /** Each row of a group, as its label and value read. */
  const groupRows = (editor: Editor, key: string): string[][] =>
    [
      ...editor.shadowRoot!.querySelectorAll<HTMLElement>(`[data-heading="${key}"] [data-audit]`),
    ].map((row) => [
      row.dataset.audit!,
      text(row.querySelector('.audit-line > span:first-child')),
      text(row.querySelector('.audit-value')),
    ]);

  it('files every line of overlay: under Full Size, worded as Full-Size Settings words it', async () => {
    const editor = await mountEditor(FULL);
    await openAudit(editor);
    const found = rows(editor);
    // None reads as the whole card's, beside Starting Layout, or as a line nothing owns.
    for (const [path, row] of Object.entries(found)) {
      if (path.startsWith('overlay.')) expect(row.group, path).toBe('audit:full_size');
    }
    expect($(editor, '[data-heading="audit:kept"]')).toBeNull();
    expect(groupRows(editor, 'audit:whole').map(([path]) => path)).not.toContain('overlay.view');
    expect(groupRows(editor, 'audit:full_size')).toEqual([
      ['overlay.days_to_show', 'Days To Show', '14'],
      ['overlay.toolbar.search', 'Search Button', 'Off'],
      ['overlay.view', 'Layout', 'Month'],
      ['overlay.title', 'Title', 'Big Family'],
      ['overlay.time_grid.start_time', 'First Hour in Grid', '08:00'],
    ]);
    // Titled as the overview's block is, after the layouts.
    const group = $(editor, '[data-heading="audit:full_size"]')!;
    expect(text(group.querySelector('.heading'))).toBe('Full Size');
    const headings = [...editor.shadowRoot!.querySelectorAll<HTMLElement>('.audit-group')].map(
      (each) => each.dataset.heading,
    );
    expect(headings.indexOf('audit:full_size')).toBeGreaterThan(headings.indexOf('audit:whole'));
  });

  it('keeps each line’s actions: the page’s own settings change in place, the rest are read-only', async () => {
    const editor = await mountEditor(FULL);
    await openAudit(editor);
    expect((await strip(editor, 'overlay.view')).map(({ id }) => id)).toEqual([
      'change',
      'open',
      'reset',
    ]);
    // A line Full-Size Settings lists under Also Set for Full Size has no strip here, as before.
    expect($(editor, rowKey('overlay.title'))).toBeNull();
    // The group leads to the page that edits them all.
    await click(editor, '[data-focus="audit-full-size"]');
    expect($(editor, '[data-page="full_size"]')).not.toBeNull();
  });

  it('counts the lines as it did, and Quick Setup still lists the page’s own settings it replaces', () => {
    const config = { ...Config.DEFAULT_CONFIG, ...FULL } as unknown as Types.Config;
    const groups = Audit.auditGroups({ raw: FULL, config, entryKeys: [0] });
    // view, days_to_show, title, tap_action, and overlay's view, days_to_show and toolbar.search.
    expect(Audit.auditCounts(groups)).toEqual({ set: 7, inactive: 0 });
    const replaced = QuickSetup.replacements(FULL, { ...FULL, overlay: { view: 'grid' } });
    expect(
      replaced.map(({ line }) => line.text).filter((path) => path.startsWith('overlay.')),
    ).toEqual([
      'overlay.view',
      'overlay.days_to_show',
      'overlay.toolbar.search',
      // Under Also Set for Full Size there, and replaced as well.
      'overlay.title',
      'overlay.time_grid.start_time',
    ]);
  });
});

describe('Stored Settings’ Full Size and Full-Size Settings agree, with lists and without (backlog item 612)', () => {
  /** An `overlay:` block with the page's own settings, a line the card reads and two it never does. */
  const OVERLAY = {
    view: 'month',
    toolbar: { todos: true },
    title: 'Big Family',
    card_height: '400px',
    todos: { sidebar: 'closed' },
  };

  /** Each row a selector finds: its path, label, value and Not in Use tag. */
  const rowsOf = (editor: Editor, selector: string, key: string): string[][] =>
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>(selector)].map((row) => [
      row.dataset[key]!,
      text(row.querySelector('.audit-line > span:first-child')),
      text(row.querySelector('.audit-value')),
      text(row.querySelector('.tag.warning')),
    ]);

  for (const [name, extra] of [
    ['with lists', { calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }],
    ['without lists', { calendars: ['calendar.anna'] }],
  ] as const) {
    it(`lists each line Full-Size Settings lists, worded and tagged alike, ${name}`, async () => {
      const editor = await mountEditor({
        config_version: VERSION,
        profiles: [{ id: 'anna', ...extra }],
        tap_action: { action: 'overlay' },
        overlay: OVERLAY,
      });
      await goPage(editor, 'full_size');
      const page = rowsOf(editor, '[data-full-size]', 'fullSize');
      await openAudit(editor);
      const group = rowsOf(editor, '[data-heading="audit:full_size"] [data-audit]', 'audit');
      // Full-Size Settings' own settings lead, with their strip; the rest are the page's rows.
      const own = group.filter(([path]) => $(editor, rowKey(path!)) !== null);
      expect(group.slice(own.length)).toEqual(page);
      expect(own.map(([path]) => path)).toEqual(
        name === 'with lists' ? ['overlay.view', 'overlay.toolbar.todos'] : ['overlay.view'],
      );
      // A height is never read full size; to-dos are not, on a card with lists.
      const tag = Object.fromEntries(page.map(([path, , , warning]) => [path, warning]));
      expect(tag['overlay.card_height']).toBe('Not in Use: full size fills the overlay');
      expect(tag['overlay.todos']).toBe(
        name === 'with lists' ? 'Not in Use: to-dos follow the card' : '',
      );
    });
  }
});

describe('Quick Setup’s review on a card with lists (backlog item 612)', () => {
  it('lists the full-size settings Apply replaces, and no to-do list’s line', () => {
    const opening = {
      config_version: VERSION,
      entities: ['calendar.anna'],
      todo_lists: [{ entity: 'todo.chores', name: 'Chores' }],
      overlay: { view: 'month' },
    };
    const built = {
      ...opening,
      todo_lists: [{ entity: 'todo.chores' }],
      overlay: { view: 'grid' },
    };
    expect(QuickSetup.replacements(opening, built).map(({ line }) => line.text)).toEqual([
      'overlay.view',
    ]);
  });
});

describe('what the modes have of their own', () => {
  it('is read at every change, so it builds no panel but those its settings are on', async () => {
    const editor = await mountEditor({
      ...WALL,
      config_version: 8,
      view: 'agenda',
      list: undefined,
      time_grid: undefined,
      event_font_size: '15px',
      agenda: { list: { event_font_size: '18px' }, day_cards: { event_font_size: '13px' } },
      month: { day_list: { event_gap: '6px' } },
      tap_action: { action: 'overlay' },
      overlay: { event_font_size: '20px' },
    });
    const { _rawConfig: raw, _config: config } = editor as unknown as {
      _rawConfig: Record<string, unknown>;
      _config: Types.Config;
    };
    const built: string[] = [];
    for (const panel of PANELS) {
      const build = panel.build;
      vi.spyOn(panel, 'build').mockImplementation((ctx) => {
        built.push(panel.id);
        return build(ctx);
      });
    }
    // Another object, so nothing built for the page drawn is at hand.
    const lines = Audit.modeLines({ raw, config: { ...config }, entryKeys: [] });
    vi.restoreAllMocks();
    expect(lines.map(({ text }) => text)).toEqual([
      'agenda.list.event_font_size',
      'agenda.day_cards.event_font_size',
      'month.day_list.event_gap',
    ]);
    const panels = new Set(lines.map(({ field }) => parseFieldId(field!).scope));
    expect([...new Set(built)].filter((id) => !panels.has(id))).toEqual([]);
    expect(built.length).toBeLessThanOrEqual(lines.length);
  });
});
