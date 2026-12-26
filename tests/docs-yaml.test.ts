/**
 * Every YAML example in the docs is one the card reads as it stands.
 *
 * A reader copies an example and trusts it. So each block is parsed, laid on a small card where it is
 * only a part of one, and held to what the card reads (`helpers/card-problems.ts`): no option it
 * doesn't have, none in a place that does nothing, and no line v8 gave a new place. A whole card is
 * also given to the card itself, and has to say `config_version: 8`, without which a card of profiles
 * may be read by v7's order, where a value for the whole card doesn't reach every layout.
 *
 * The upgrade page's older sections and the release archive print older YAML on purpose.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

import { type Card, problems } from './helpers/card-problems';
import { DEFAULT_CONFIG } from '../src/config/config';
import { migrate } from '../src/config/v8/migrate';
import { V8_CONFIG_VERSION } from '../src/config/v8/shape';
import { V8_KEYS } from '../src/config/v8/types';
import { TODO_DEFAULTS } from '../src/todos/config';
import { hasOwn, isConfigBlock } from '../src/utils/helpers';
import * as Logger from '../src/utils/logger';
import '../src/calendar-card-pro';

// A card is only configured here, so its to-do file is never waited for.
vi.mock('../src/utils/todos-loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/todos-loader')>()),
  loadTodos: () => new Promise(() => {}),
}));
for (const level of ['info', 'debug', 'error'] as const) {
  vi.spyOn(Logger, level).mockImplementation(() => {});
}

const ROOT = join(__dirname, '..');
const DOCS = join(ROOT, 'docs');

/** Records of what was, and pages about the code. */
const NOT_READ = /^(RELEASE_NOTES|guide\/whats-new|architecture)/;
/** Where the upgrade page leaves v8 for the releases before it. */
const OLDER = '\n## 🪪 Upgrading to Profiles in v7.2';

/**
 * Pages still written in v7's lines. It only shrinks: a page that reads clean has to leave it.
 */
const NOT_YET_MOVED: ReadonlyArray<string> = [
  'docs/features/actions.md',
  'docs/features/column-view.md',
  'docs/features/editor.md',
  'docs/features/event-content.md',
  'docs/features/grid-view.md',
  'docs/features/header-toolbar.md',
  'docs/features/lanes.md',
  'docs/features/layout-appearance.md',
  'docs/features/layouts.md',
  'docs/features/list-view.md',
  'docs/features/month-view.md',
  'docs/features/multi-day-events.md',
  'docs/features/theming.md',
  'docs/features/todos.md',
  'docs/features/weather.md',
  'docs/features/year-view.md',
];

interface Block {
  readonly page: string;
  readonly line: number;
  readonly yaml: string;
}

const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.') || entry.name === 'development') return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pages(path);
    return entry.name.endsWith('.md') && !NOT_READ.test(relative(DOCS, path)) ? [path] : [];
  });

/** The YAML blocks of a page, one indented under a list item among them. */
function blocksOf(path: string): Block[] {
  const text = readFileSync(path, 'utf8').split(OLDER)[0];
  return [...text.matchAll(/^( *)```ya?ml\n([\s\S]*?)^ *```/gm)].map((match) => ({
    page: relative(ROOT, path),
    line: text.slice(0, match.index).split('\n').length,
    yaml: match[2].replace(new RegExp(`^${match[1]}`, 'gm'), ''),
  }));
}

const BLOCKS = [...pages(DOCS), join(ROOT, 'README.md')].flatMap(blocksOf);

const isWhole = (read: unknown): read is Card =>
  isConfigBlock(read) && read.type === 'custom:calendar-card-pro';

/** Whether a block is a part of a card: every one of its lines is one the card has. */
const isPart = (read: unknown): read is Card =>
  isConfigBlock(read) &&
  !hasOwn(read, 'type') &&
  Object.keys(read).some(
    (key) =>
      hasOwn(DEFAULT_CONFIG, key) ||
      hasOwn(TODO_DEFAULTS, key) ||
      hasOwn(V8_KEYS.root, key) ||
      ['profiles', 'config_version', 'time_grid', 'month', 'overlay'].includes(key),
  );

/** The small card a part is laid on. */
const AROUND = {
  type: 'custom:calendar-card-pro',
  config_version: V8_CONFIG_VERSION,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};

/** What the card itself warns about as it is given a configuration. */
function warnings(card: Card): string[] {
  const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
  try {
    const element = document.createElement('calendar-card-pro-dev') as HTMLElement & {
      setConfig(config: unknown): void;
    };
    element.setConfig(structuredClone(card));
    return warn.mock.calls.map(([message]) => message);
  } finally {
    warn.mockRestore();
  }
}

/** Says in an example that a line does nothing where it stands, which is what it shows. */
const ON_PURPOSE = '# ignored here';

/** Everything wrong with a block, or undefined for one that is no part of the card. */
function wrongWith({ yaml }: Block): string[] | undefined {
  let read: unknown;
  try {
    read = parse(yaml);
  } catch (reason) {
    return [`no YAML: ${String(reason).split('\n')[0]}`];
  }
  if (isWhole(read)) {
    const version = read.config_version === V8_CONFIG_VERSION ? [] : ['no config_version: 8'];
    return [
      ...version,
      ...problems({ ...read, config_version: V8_CONFIG_VERSION }),
      ...warnings(read),
    ];
  }
  if (!isPart(read)) return undefined;
  return yaml.includes(ON_PURPOSE) ? [] : problems({ ...AROUND, ...read });
}

describe('the YAML in the docs', () => {
  const read = BLOCKS.map((block) => ({ ...block, wrong: wrongWith(block) }));
  const about = read.filter(({ wrong }) => wrong !== undefined);

  it('finds the examples, whole cards among them', () => {
    expect(about.length).toBeGreaterThan(300);
    expect(BLOCKS.filter(({ yaml }) => isWhole(parse(yaml))).length).toBeGreaterThan(80);
    // Theme and automation YAML, which is Home Assistant's or card-mod's.
    expect(read.length - about.length).toBeLessThan(15);
  });

  it('catches an example the card would misread', () => {
    const at = { page: 'planted', line: 1 };
    expect(wrongWith({ ...at, yaml: 'view: column' })).toEqual(['a line v8 has a new place for']);
    expect(wrongWith({ ...at, yaml: 'show_loction: false\ntitle: Family' })).toEqual([
      'unknown show_loction',
    ]);
    expect(wrongWith({ ...at, yaml: 'agenda:\n  list:\n    start_time: "07:00"' })).toHaveLength(1);
    expect(
      wrongWith({
        ...at,
        yaml: 'type: custom:calendar-card-pro\nprofiles:\n  - calendars: [calendar.anna]',
      }),
    ).toContain('no config_version: 8');
  });

  it('reads every example as it stands', () => {
    const wrong = about
      .filter(({ page, wrong }) => wrong!.length > 0 && !NOT_YET_MOVED.includes(page))
      .map(({ page, line, wrong }) => `${page}:${line} ${wrong!.join('; ')}`);
    expect(wrong).toEqual([]);
  });

  it('leaves no page on the list that reads clean', () => {
    const unclean = new Set(about.filter(({ wrong }) => wrong!.length > 0).map(({ page }) => page));
    expect(NOT_YET_MOVED.filter((page) => !unclean.has(page))).toEqual([]);
  });
});

/**
 * The upgrade page says where each of v7's lines went. Each pair is one of its rows: the old line, what
 * the card makes of it, and the words of the row.
 */
const calendars = { config_version: 7, profiles: AROUND.profiles };
const withLists = {
  config_version: 7,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
};
const MOVED: ReadonlyArray<readonly [Card, Card, string]> = [
  [{ ...calendars, view: 'list' }, { view: 'agenda' }, '`view: list`'],
  [
    { ...calendars, view: 'column' },
    { view: 'agenda', agenda: { mode: 'day_cards' } },
    '`view: column`',
  ],
  [{ ...calendars, view: 'grid' }, { view: 'time_grid' }, '`view: grid`'],
  [
    { ...calendars, list: { show_location: false, compact_events_to_show: 5 } },
    { agenda: { compact_events_to_show: 5, list: { show_location: false } } },
    '| `list` ',
  ],
  [
    { ...calendars, list: { event_gap: '4px' }, column: { event_gap: '4px', min_day_width: 90 } },
    { agenda: { event_gap: '4px', day_cards: { min_day_width: 90 } } },
    '| `column` ',
  ],
  [
    { ...calendars, time_grid: { min_day_width: 90, min_days_to_show: 2, start_time: '08:00' } },
    { time_grid: { start_time: '08:00', days: { min_day_width: 90, min_days_to_show: 2 } } },
    '`time_grid → min_day_width`',
  ],
  [
    { ...calendars, month: { start: 'week', weeks: 4 } },
    { month: { mode: 'weeks', weeks: { count: 4 } } },
    '`month → start: week`',
  ],
  [{ ...calendars, month: { weeks: 4 } }, { month: { weeks: { count: 4 } } }, '`month → weeks: 4`'],
  [
    { ...calendars, month: { narrow_card_height: 'auto' } },
    { month: { day_list: { narrow_card_height: 'auto' } } },
    '`month → narrow_card_height`',
  ],
  [
    { ...calendars, toolbar: { view_switcher_layouts: ['list', 'column', 'grid'] } },
    { views: ['agenda', 'time_grid'] },
    '`toolbar → view_switcher_layouts: [list, column, grid]`',
  ],
  [
    { ...calendars, toolbar: { view_switcher_layouts: ['list', 'grid'] } },
    { views: ['agenda', 'time_grid'], agenda: { modes: ['list', 'summary'] } },
    '`toolbar → view_switcher_layouts: [list, grid]`',
  ],
  [
    { ...withLists, todos: { view_in: 'full_size' } },
    { views: ['agenda', 'time_grid', 'month', 'year'] },
    '`todos → view_in: full_size`',
  ],
  [
    { entities: [{ entity: 'calendar.anna', accent_color: 'red', color: 'blue' }] },
    { profiles: [{ color: 'red', calendars: [{ event_color: 'blue' }] }] },
    "a calendar's `accent_color`",
  ],
  [
    { ...calendars, weather: { entity: 'weather.home', position: 'both' } },
    { weather_entity: 'weather.home', time_grid: { weather: { position: 'both' } } },
    '`weather` with an `entity`',
  ],
];

describe('the upgrade page', () => {
  const page = readFileSync(join(DOCS, 'guide', 'upgrading.md'), 'utf8').split(OLDER)[0];

  it.each(MOVED)('%j becomes %j', (old, expected, row) => {
    expect(migrate(old)).toMatchObject(expected);
    expect(page.replace(/ +/g, ' ')).toContain(row);
  });
});
