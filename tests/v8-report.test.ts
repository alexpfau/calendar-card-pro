/**
 * What a configuration gets wrong is reported by the path the author wrote it in
 * (`config/v8/report.ts`), in every shape a card can have, and a card that is right says nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { membersOf } from './helpers/config-types';
import { ANNA, type Raw } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import * as Constants from '../src/config/constants';
import { LAYOUT_NAMES, modesOf } from '../src/config/v8/layouts';
import { migrate } from '../src/config/v8/migrate';
import { reportConfig } from '../src/config/v8/report';
import type { Layout } from '../src/config/v8/types';
import * as Logger from '../src/utils/logger';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const warnings = () => vi.mocked(Logger.warn).mock.calls.map(([text]) => String(text));
/** What a card gets reported, of which it says nothing itself where nobody asked. */
function reported(config: Raw, hasLists = false): string[] {
  vi.mocked(Logger.warn).mockClear();
  reportConfig(config, hasLists);
  const texts = warnings();
  vi.mocked(Logger.warn).mockClear();
  const card = document.createElement('calendar-card-pro-dev') as unknown as ReportingCard;
  card.setConfig(config);
  expect(warnings()).toEqual([]);
  return texts;
}

interface ReportingCard {
  setConfig(config: Raw): void;
  _reportIfAsked(): void;
}
const OLD: Raw = { entities: ['calendar.anna'] };
const V8: Raw = { ...ANNA, config_version: 8 };
const LISTS: Raw = {
  profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.home'] }],
};

beforeEach(() => vi.mocked(Logger.warn).mockClear());

/** The console's window, where somebody asks for warnings, and what loads the editor's file. */
const host = globalThis as { calendarCardProLogLevel?: number; calendarCardProDebug?: boolean };
const Card = customElements.get('calendar-card-pro-dev') as unknown as {
  loadEditorFile(): Promise<object>;
};

describe('a card somebody asked for warnings', () => {
  const wrong: Raw = { ...V8, view: 'wrong' };
  const { CURRENT } = Constants.VERSION;

  /** What the card says once it has drawn, by an editor file of this version. */
  async function said(editor: () => object = () => ({ EDITOR_VERSION: CURRENT, reportConfig })) {
    const load = vi.spyOn(Card, 'loadEditorFile');
    load.mockImplementation(async () => editor());
    const card = document.createElement('calendar-card-pro-dev') as unknown as ReportingCard;
    card.setConfig(wrong);
    // As after every draw: once, for this configuration.
    card._reportIfAsked();
    card._reportIfAsked();
    await new Promise((done) => setTimeout(done));
    const asked = load.mock.calls.length;
    load.mockRestore();
    return { asked, texts: warnings() };
  }

  afterEach(() => {
    delete host.calendarCardProLogLevel;
    delete host.calendarCardProDebug;
    vi.mocked(Logger.error).mockClear();
  });

  it('has the editor’s file check its configuration, and loads it for nobody else', async () => {
    expect(await said()).toEqual({ asked: 0, texts: [] });
    host.calendarCardProLogLevel = 0;
    expect(await said()).toEqual({ asked: 0, texts: [] });
    host.calendarCardProLogLevel = 1;
    const { asked, texts } = await said();
    expect(asked).toBe(1);
    expect(texts).toEqual([expect.stringContaining('Ignoring "view: "wrong""')]);
    vi.mocked(Logger.warn).mockClear();
    delete host.calendarCardProLogLevel;
    host.calendarCardProDebug = true;
    expect((await said()).texts).toEqual(texts);
  });

  it.each<[string, () => object, string]>([
    [
      'is of another version, which reads another configuration',
      () => ({ EDITOR_VERSION: '0.0.1', reportConfig }),
      `it is v0.0.1 and the card v${CURRENT}`,
    ],
    ['says no version', () => ({ reportConfig }), `it is vunknown and the card v${CURRENT}`],
    [
      'is of this version and cannot check',
      () => ({ EDITOR_VERSION: CURRENT }),
      `it is another build of v${CURRENT} than the card`,
    ],
    [
      'is missing',
      () => {
        throw new TypeError(`Failed to fetch http://ha.local:8123/local/editor-dev.js?v=7`);
      },
      `the card is v${CURRENT}, and it could not be loaded (Failed to fetch /local/editor-dev.js?v=7)`,
    ],
  ])('says in one line why nothing is checked where the file %s', async (_, editor, why) => {
    host.calendarCardProLogLevel = 1;
    expect(await said(editor)).toEqual({ asked: 1, texts: [] });
    expect(vi.mocked(Logger.error).mock.calls).toEqual([[expect.stringContaining(why)]]);
    const [[line]] = vi.mocked(Logger.error).mock.calls as [[string]];
    expect(line).toMatch(/editor-dev\.js does not go with the card/);
    expect(line).toMatch(/Reload the page .* reinstall the card/);
    expect(line).not.toContain('\n');
    expect(line).not.toContain('://');
  });
});

describe('a name nobody knows', () => {
  it.each<[string, Raw, string, string]>([
    ['view', { ...OLD, view: 'wrong' }, 'Ignoring "view: "wrong""', 'back to "list"'],
    ['view, in v8’s shape', { ...V8, view: 'wrong' }, 'Ignoring "view: "wrong""', '"agenda"'],
    ['view: todos without lists', { ...V8, view: 'todos' }, 'Ignoring "view: "todos""', ''],
    [
      'overlay.view',
      { ...OLD, overlay: { view: 'wrong' } },
      'Ignoring "overlay.view: "wrong""',
      'Opening "grid"',
    ],
    [
      'overlay.view, in v8’s shape',
      { ...V8, overlay: { view: 'todos' } },
      'Ignoring "overlay.view: "todos""',
      'Opening "time_grid"',
    ],
    ['a mode', { ...V8, agenda: { mode: 'wrong' } }, '"agenda.mode: "wrong""', '"day_cards"'],
    ['a mode offered', { ...V8, month: { modes: ['weeks', 'x'] } }, 'of month.modes', ': "x"'],
    [
      'a mode full size',
      { ...V8, overlay: { time_grid: { mode: 'week' } } },
      '"overlay.time_grid.mode: "week""',
      '',
    ],
    ['a view offered', { ...V8, views: ['agenda', 'x'] }, 'left out of views', ': "x"'],
    [
      'a view offered full size',
      { ...V8, overlay: { views: ['x'] } },
      'left out of overlay.views',
      '',
    ],
    [
      'a layout offered',
      { ...OLD, toolbar: { view_switcher_layouts: ['x'] } },
      'left out of toolbar.view_switcher_layouts',
      '',
    ],
  ])('%s', (_name, config, start, end) => {
    const texts = reported(config);
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain(start);
    expect(texts[0]).toContain(end);
  });

  it('is none where a card with lists names its to-dos', () => {
    const views = ['agenda', 'todos'];
    expect(reported({ ...V8, ...LISTS, view: 'todos', views, overlay: { views } }, true)).toEqual(
      [],
    );
  });
});

describe('a value nobody can use', () => {
  const BAD = 'garbage';
  it.each<[string, Raw]>([
    ['event_font_size', { ...OLD, event_font_size: BAD }],
    ['list.event_font_size', { ...OLD, list: { event_font_size: BAD } }],
    ['column.event_font_size', { ...OLD, column: { event_font_size: BAD } }],
    ['overlay.event_font_size', { ...OLD, overlay: { event_font_size: BAD } }],
    ['overlay.list.event_font_size', { ...OLD, overlay: { list: { event_font_size: BAD } } }],
    ['agenda.event_font_size', { ...V8, agenda: { event_font_size: BAD } }],
    ['agenda.list.event_font_size', { ...V8, agenda: { list: { event_font_size: BAD } } }],
    [
      'agenda.day_cards.event_font_size',
      { ...V8, agenda: { day_cards: { event_font_size: BAD } } },
    ],
    ['time_grid.event_font_size', { ...V8, time_grid: { event_font_size: BAD } }],
    ['time_grid.day.event_font_size', { ...V8, time_grid: { day: { event_font_size: BAD } } }],
    ['month.weeks.event_font_size', { ...V8, month: { weeks: { event_font_size: BAD } } }],
    [
      'overlay.agenda.list.event_font_size',
      { ...V8, overlay: { agenda: { list: { event_font_size: BAD } } } },
    ],
    [
      'agenda.list.weather.date.font_size',
      { ...V8, agenda: { list: { weather: { date: { font_size: BAD } } } } },
    ],
  ])('%s is named as written', (path, config) => {
    expect(reported(config)).toEqual([expect.stringContaining(`Invalid ${path} "garbage"`)]);
  });

  it('says nothing about an old line that a new one replaces', () => {
    const agenda = { list: { event_font_size: '15px' } };
    expect(reported({ ...ANNA, list: { event_font_size: BAD }, agenda })).toEqual([]);
    expect(reported({ ...ANNA, list: { event_font_size: '14px' }, agenda })).toEqual([]);
  });
});

describe('an option where nothing reads it', () => {
  it.each<[string, Raw]>([
    ['list.titel', { ...OLD, list: { titel: 'x' } }],
    ['list.start_date', { ...OLD, list: { start_date: '2026-01-01' } }],
    ['overlay.column.titel', { ...OLD, overlay: { column: { titel: 'x' } } }],
    ['agenda.titel', { ...V8, agenda: { titel: 'x' } }],
    ['agenda.title', { ...V8, agenda: { title: 'x' } }],
    ['agenda.list.arrange', { ...V8, agenda: { list: { arrange: 'x' } } }],
    ['year.dates.max_rows', { ...V8, year: { dates: { max_rows: 3 } } }],
  ])('%s', (path, config) => {
    expect(reported(config)).toEqual([expect.stringContaining(`Ignoring "${path}"`)]);
  });

  it('is none of the options a layout and its modes have', () => {
    const TYPES = {
      agenda: [
        'AgendaBlock',
        'AgendaListBlock',
        'AgendaColumnListBlock',
        'AgendaDayCardsBlock',
        'AgendaSummaryBlock',
      ],
      time_grid: ['TimeGridBlock', 'TimeGridDayBlock', 'TimeGridDaysBlock'],
      month: ['MonthBlock', 'MonthModeBlock', 'MonthWeeksBlock', 'MonthDayListBlock'],
      year: ['YearBlock', 'YearPlannerBlock', 'YearMonthColumnsBlock', 'YearModeBlock'],
    } satisfies Record<Layout, string[]>;
    const types = membersOf(['src/config/v8/types.ts'], Object.values(TYPES).flat());
    const empty = (type: string) =>
      Object.fromEntries(Object.keys(types[type]).map((key) => [key, null]));
    let options = 0;
    for (const layout of LAYOUT_NAMES) {
      const [own, ...modes] = TYPES[layout];
      const inside = modesOf(layout).map((mode, i) => [mode, empty(modes[i])] as const);
      options += inside.reduce((n, [, block]) => n + Object.keys(block).length, 0);
      const block = { ...empty(own), ...Object.fromEntries(inside) };
      reportConfig({ ...V8, [layout]: block }, false);
      expect(warnings(), layout).toEqual([]);
    }
    expect(options).toBeGreaterThan(300);
  });
});

it('is said once the card has drawn its events, and once for each configuration', async () => {
  vi.useFakeTimers({ now: new Date('2026-06-17T10:00:00Z') });
  host.calendarCardProLogLevel = 1;
  const load = vi.spyOn(Card, 'loadEditorFile');
  load.mockResolvedValue({ EDITOR_VERSION: Constants.VERSION.CURRENT, reportConfig });
  let answer: (events: unknown[]) => void = () => {};
  const card = document.createElement('calendar-card-pro-dev') as HTMLElement & {
    setConfig(config: Raw): void;
    hass: unknown;
    readonly updateComplete: Promise<boolean>;
  };
  const wrong = () => warnings().filter((text) => text.includes('Ignoring "view: "wrong""')).length;
  try {
    card.setConfig({ ...OLD, view: 'wrong' });
    card.hass = {
      states: {},
      locale: { language: 'en' },
      config: { time_zone: 'UTC' },
      callApi: () => new Promise((resolve) => (answer = resolve)),
      connection: {
        subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    };
    document.body.append(card);
    await vi.advanceTimersByTimeAsync(500);
    expect([wrong(), card.shadowRoot!.querySelector('ha-card') !== null]).toEqual([0, true]);
    answer([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(wrong()).toBe(1);
    card.setConfig({ ...OLD, view: 'wrong', title: 'Home' });
    await vi.advanceTimersByTimeAsync(500);
    expect(wrong()).toBe(2);
    // Asked for once the card stands there, it is said at the next draw.
    delete host.calendarCardProLogLevel;
    card.setConfig({ ...OLD, view: 'wrong', title: 'Here' });
    await vi.advanceTimersByTimeAsync(500);
    expect(wrong()).toBe(2);
    host.calendarCardProLogLevel = 1;
    card.remove();
    document.body.append(card);
    await vi.advanceTimersByTimeAsync(500);
    expect(wrong()).toBe(3);
  } finally {
    card.remove();
    delete host.calendarCardProLogLevel;
    load.mockRestore();
    vi.useRealTimers();
  }
});

it('a card that is right says nothing once saved in v8’s shape', { timeout: 60_000 }, () => {
  const cards = (readCorpus() as { card: Card }[]).map(({ card }) => card as Raw);
  let quiet = 0;
  const loud: string[] = [];
  for (const card of cards) {
    vi.mocked(Logger.warn).mockClear();
    reportConfig(card, true);
    if (warnings().length > 0) continue;
    quiet += 1;
    reportConfig(migrate(card) as Raw, true);
    loud.push(...warnings().map((text) => `${text} in ${JSON.stringify(card)}`));
  }
  expect(loud).toEqual([]);
  expect(quiet).toBeGreaterThan(2000);
});
