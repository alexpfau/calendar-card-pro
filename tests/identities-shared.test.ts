/**
 * Shared spaces without a look of their own: several calendars, or several entries, under one
 * identity that sets no `color` or `label` are one unit in the calendar filter, a faceless chip
 * with a From line, while each keeps its own look and lane (`config/identities.ts`).
 *
 * The hidden set holds unit keys (`identity:<id>` for an entry under an identity, the calendar id
 * for any other), and every reader of it asks the unit of the entry an event came from. These
 * tests hide a shared space and a calendar that share one id, and read the result through the
 * event list, the stored choice, another tab, the legend, and the calendars an add-event dialog
 * would offer.
 *
 * The fixtures write each entry's space as `space: 'Birthdays'`; {@link shared} turns that into an
 * `identities:` entry, `kind: shared` with that name and nothing else, and `belongs_to` its id.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import * as Config from '../src/config/config';
import * as Identities from '../src/config/identities';
import type * as Types from '../src/config/types';
import { preselectedCalendarId } from '../src/interaction/add-event';
import { SearchSession } from '../src/interaction/search-session';
import * as EventUtils from '../src/utils/events';
import * as Lanes from '../src/utils/lanes';
import {
  VIEW_CHOICE_STORAGE_KEY,
  configFingerprint,
  readStoredHiddenCalendars,
  writeHiddenCalendars,
} from '../src/utils/view-choice';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const NOW = new Date(Date.UTC(2026, 5, 17, 10, 0));
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const MIA = 'calendar.mia';
const BIRTHDAYS = 'identity:birthdays';

const at = (hour: number, minutes = 0): { dateTime: string } => ({
  dateTime: new Date(Date.UTC(2026, 5, 17, hour, minutes)).toISOString(),
});
const event = (summary: string, uid: string, hour: number): Types.CalendarEventData =>
  ({ summary, uid, start: at(hour), end: at(hour + 1) }) as Types.CalendarEventData;

const HELD: Record<string, Types.CalendarEventData[]> = {
  [ANNA]: [event('Dentist', 'dentist', 15), event('Yoga', 'yoga', 17)],
  [BEN]: [event('Sprinkler', 'sprinkler', 19)],
  [MIA]: [event('Standup', 'standup', 21)],
};
const NAMES: Record<string, string> = { [ANNA]: 'Anna', [BEN]: 'Ben', [MIA]: 'Mia' };

const TOOLBAR: Types.ToolbarConfig = {
  show: true,
  legend: 'chips',
  navigation: false,
  reset: true,
  view_switcher: false,
  add_event: false,
  refresh: false,
  search: false,
};

/** Anna and Ben are the Birthdays space; Mia stands alone. */
const GROUPED = {
  entities: [{ entity: ANNA, space: 'Birthdays' }, { entity: BEN, space: ' birthdays ' }, MIA],
  days_to_show: 2,
  toolbar: TOOLBAR,
};

/** Anna's calendar sits in the shared space through one entry and outside it through another. */
const SHARED = {
  entities: [
    { entity: ANNA, space: 'Family', allowlist: 'Dentist' },
    { entity: ANNA, blocklist: 'Dentist' },
    BEN,
  ],
  days_to_show: 2,
  toolbar: TOOLBAR,
};
const FAMILY = 'identity:family';

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  readonly updateComplete: Promise<boolean>;
}

class NoResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const callApi = vi.fn();
const originalResizeObserver = globalThis.ResizeObserver;

function hass(): unknown {
  return {
    states: Object.fromEntries(
      Object.keys(NAMES).map((id) => [
        id,
        {
          entity_id: id,
          state: 'off',
          attributes: { supported_features: 7, friendly_name: NAMES[id] },
        },
      ]),
    ),
    locale: { language: 'en' },
    callApi,
    localize: (key: string) => (key === 'ui.common.reset' ? 'Reset' : key),
  };
}

async function settle(card: CardUnderTest): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

/** A space's id: its name in lower case. */
const spaceId = (name: string): string => name.trim().toLowerCase();

/**
 * A fixture with each `space` turned into a shared identity without a look and the entry's
 * `belongs_to`.
 *
 * @param config - A fixture
 * @returns The configuration
 */
function shared(config: Record<string, unknown>): Record<string, unknown> {
  const entities = (config.entities as unknown[] | undefined) ?? [];
  const names = new Map<string, string>();
  const converted = entities.map((entry) => {
    if (typeof entry !== 'object' || entry === null || !('space' in entry)) return entry;
    const { space, ...rest } = entry as { space: string };
    if (!names.has(spaceId(space))) names.set(spaceId(space), space.trim());
    return { ...rest, belongs_to: spaceId(space) };
  });
  if (names.size === 0) return config;
  return {
    ...config,
    entities: converted,
    identities: [...names].map(([id, name]) => ({ id, kind: 'shared', name })),
  };
}

/**
 * The fixture's entries as the card reads them: normalized and stamped with their identities.
 *
 * @param entities - The fixture's entries
 * @returns The entries
 */
function entries(entities: unknown[]): Types.EntityConfig[] {
  const config = shared({ entities }) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  Config.applyIdentities(config);
  return config.entities as Types.EntityConfig[];
}

async function mount(config: Record<string, unknown>): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as CardUnderTest;
  card.setConfig(buildConfig(shared(config)));
  card.hass = hass();
  document.body.appendChild(card);
  await settle(card);
  return card;
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;

function titles(card: CardUnderTest): string[] {
  return [...root(card).querySelectorAll('.content-container .event-title')].map((el) =>
    (el.textContent ?? '').trim(),
  );
}

function chips(card: CardUnderTest): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const chip of root(card).querySelectorAll<HTMLElement>('.legend-chip')) {
    out[chip.dataset.calendar ?? ''] = chip.getAttribute('aria-pressed');
  }
  return out;
}

async function press(card: CardUnderTest, id: string): Promise<void> {
  root(card).querySelector<HTMLElement>(`.legend-chip[data-calendar="${id}"]`)!.click();
  await settle(card);
}

function stored(config: Record<string, unknown>): string[] | null {
  const text = localStorage.getItem(VIEW_CHOICE_STORAGE_KEY);
  if (text === null) return null;
  const choices = (JSON.parse(text) as { choices: Record<string, { hidden?: string[] }> }).choices;
  return choices[configFingerprint(buildConfig(shared(config)))]?.hidden ?? null;
}

async function inAnotherTab(card: CardUnderTest, write: () => void): Promise<void> {
  const oldValue = localStorage.getItem(VIEW_CHOICE_STORAGE_KEY);
  write();
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: VIEW_CHOICE_STORAGE_KEY,
      oldValue,
      newValue: localStorage.getItem(VIEW_CHOICE_STORAGE_KEY),
      storageArea: localStorage,
    }),
  );
  await settle(card);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(NOW);
  callApi.mockReset();
  callApi.mockImplementation(
    async (_method: string, path: string) => HELD[path.split('?')[0].replace('calendars/', '')],
  );
  document.body.innerHTML = '';
  localStorage.clear();
  EventUtils.clearPageStore();
  globalThis.ResizeObserver = NoResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
  localStorage.clear();
});

describe('the unit of an entry', () => {
  it('is its identity’s where its belongs_to names one, else its calendar’s', () => {
    const [anna, ben, mia, leo] = entries([
      { entity: ANNA, space: 'Birthdays' },
      { entity: BEN, belongs_to: 'nobody' },
      MIA,
      { entity: 'calendar.leo', belongs_to: '  ' },
    ]);
    expect([anna, ben, mia, leo].map((entry) => Identities.filterUnit(entry))).toEqual([
      BIRTHDAYS,
      BEN,
      MIA,
      'calendar.leo',
    ]);
    expect(Identities.filterUnit(ANNA)).toBe(ANNA);
  });

  it('lists each calendar of a shared space once, in the order written', () => {
    const units = Identities.filterUnits(
      entries([
        { entity: BEN, space: 'Birthdays' },
        { entity: ANNA, space: 'Birthdays' },
        { entity: BEN, space: 'Birthdays' },
        MIA,
      ]),
    );
    expect(units.map((unit) => [unit.key, unit.identity])).toEqual([
      [BIRTHDAYS, 'birthdays'],
      [MIA, undefined],
    ]);
    expect(units[0].entityIds).toEqual([BEN, ANNA]);
  });

  it('takes show_in_legend and hidden_by_default from the identity, never from its entries', () => {
    const config = {
      entities: [
        { entity: ANNA, belongs_to: 'birthdays', hidden_by_default: false },
        { entity: BEN, belongs_to: 'birthdays', show_in_legend: false },
        { entity: MIA, show_in_legend: false },
      ],
      identities: [{ id: 'birthdays', kind: 'shared', name: 'Birthdays', hidden_by_default: true }],
    } as unknown as Types.Config;
    config.entities = Config.normalizeEntities(config.entities);
    Config.applyIdentities(config);
    expect(Identities.listedUnits(config.entities)).toEqual([BIRTHDAYS]);
    expect(Identities.startHiddenUnits(config.entities)).toEqual([BIRTHDAYS]);
  });
});

describe('a card without identities', () => {
  it('reads the hidden set it was given, object for object', () => {
    const hidden = new Set([BEN, 'todo.shopping']);
    const read = entries([ANNA, { entity: BEN }, { entity: MIA, belongs_to: 'nobody' }]);
    expect(Identities.hiddenEntityIds(read, hidden)).toBe(hidden);
    expect(Identities.hiddenEntityIds(undefined, hidden)).toBe(hidden);
  });

  it('keeps the calendar ids as its unit keys', async () => {
    const config = {
      entities: [ANNA, { entity: BEN, hidden_by_default: true }],
      days_to_show: 2,
      toolbar: TOOLBAR,
    };
    const card = await mount(config);
    expect(chips(card)).toEqual({ [ANNA]: 'true', [BEN]: 'false' });
    expect(titles(card)).toEqual(['Dentist', 'Yoga']);
    expect(root(card).querySelector('[data-sources]')).toBeNull();
    expect(root(card).querySelector('.legend-menu-sources')).toBeNull();
    await press(card, BEN);
    expect(stored(config)).toEqual([]);
  });
});

describe('hiddenEntityIds', () => {
  it('hides a calendar only where every entry of it is hidden', () => {
    const entities = entries(SHARED.entities);
    expect([...Identities.hiddenEntityIds(entities, new Set([FAMILY]))]).toEqual([]);
    expect([...Identities.hiddenEntityIds(entities, new Set([ANNA]))]).toEqual([]);
    expect([...Identities.hiddenEntityIds(entities, new Set([FAMILY, ANNA]))]).toEqual([ANNA]);
  });

  it('hides every calendar of a hidden shared space and keeps ids it does not know', () => {
    const hidden = Identities.hiddenEntityIds(
      entries(GROUPED.entities),
      new Set([BIRTHDAYS, 'todo.shopping']),
    );
    expect([...hidden].sort()).toEqual([ANNA, BEN, 'todo.shopping'].sort());
  });
});

describe('the legend', () => {
  it('draws one chip for a shared space, in the shared space’s name, ahead of the calendars after it', async () => {
    const card = await mount(GROUPED);
    expect(chips(card)).toEqual({ [BIRTHDAYS]: 'true', [MIA]: 'true' });

    const chip = root(card).querySelector<HTMLElement>(
      `.legend-chip[data-calendar="${BIRTHDAYS}"]`,
    )!;
    expect(chip.textContent).toContain('Birthdays');
    expect(chip.getAttribute('data-sources')).toBe('From Anna and Ben');
    expect(chip.getAttribute('title')).toBe('From Anna and Ben');
  });

  it('says where a shared space comes from on the second line of its menu row', async () => {
    const card = await mount({
      ...GROUPED,
      entities: [...GROUPED.entities.slice(0, 2), { entity: MIA, space: 'Birthdays' }],
      toolbar: { ...TOOLBAR, legend: 'menu' },
    });
    const sources = [...root(card).querySelectorAll('.legend-menu-sources')].map((el) =>
      el.textContent?.trim(),
    );
    // The list follows the card's language: US English writes the serial comma.
    expect(sources).toEqual(['From Anna, Ben, and Mia']);
    expect(root(card).querySelectorAll('.legend-menu-row')).toHaveLength(1);
  });

  it('starts a shared space hidden, and unlisted, by its own switches, never its entries’', async () => {
    const space = (flags: Record<string, boolean>) => ({
      entities: [
        { entity: ANNA, belongs_to: 'birthdays', show_in_legend: false },
        { entity: BEN, belongs_to: 'birthdays', hidden_by_default: true },
        MIA,
      ],
      identities: [{ id: 'birthdays', kind: 'shared', name: 'Birthdays', ...flags }],
      days_to_show: 2,
      toolbar: TOOLBAR,
    });
    // The entries' own switches rest while they are under the space.
    const plain = await mount(space({}));
    expect(chips(plain)).toEqual({ [BIRTHDAYS]: 'true', [MIA]: 'true' });
    plain.remove();

    const hiddenStart = await mount(space({ hidden_by_default: true }));
    expect(chips(hiddenStart)).toEqual({ [BIRTHDAYS]: 'false', [MIA]: 'true' });
    expect(titles(hiddenStart)).toEqual(['Standup']);
    hiddenStart.remove();

    const unlisted = await mount(space({ show_in_legend: false }));
    expect(chips(unlisted)).toEqual({ [MIA]: 'true' });
    expect(titles(unlisted)).toEqual(['Dentist', 'Yoga', 'Sprinkler', 'Standup']);
  });
});

describe('hiding a shared space', () => {
  it('hides the events of every calendar in it and stores the shared space’s key', async () => {
    const card = await mount(GROUPED);
    expect(titles(card)).toEqual(['Dentist', 'Yoga', 'Sprinkler', 'Standup']);

    await press(card, BIRTHDAYS);
    expect(titles(card)).toEqual(['Standup']);
    expect(chips(card)).toEqual({ [BIRTHDAYS]: 'false', [MIA]: 'true' });
    expect(stored(GROUPED)).toEqual([BIRTHDAYS]);

    await press(card, BIRTHDAYS);
    expect(titles(card)).toEqual(['Dentist', 'Yoga', 'Sprinkler', 'Standup']);
    // Back at the configured start, the card forgets its choice instead of writing an empty list.
    expect(stored(GROUPED)).toBeNull();
  });

  it('hides the entry’s events, not the calendar’s, where one calendar has entries in and out of a shared space', async () => {
    const card = await mount(SHARED);
    expect(titles(card)).toEqual(['Dentist', 'Yoga', 'Sprinkler']);
    expect(chips(card)).toEqual({ [FAMILY]: 'true', [ANNA]: 'true', [BEN]: 'true' });

    await press(card, FAMILY);
    expect(titles(card)).toEqual(['Yoga', 'Sprinkler']);

    await press(card, FAMILY);
    await press(card, ANNA);
    expect(titles(card)).toEqual(['Dentist', 'Sprinkler']);
  });

  it('follows another tab, which writes unit keys', async () => {
    const card = await mount(GROUPED);
    await inAnotherTab(card, () => {
      writeHiddenCalendars(configFingerprint(buildConfig(shared(GROUPED))), [BIRTHDAYS]);
    });
    expect(chips(card)).toEqual({ [BIRTHDAYS]: 'false', [MIA]: 'true' });
    expect(titles(card)).toEqual(['Standup']);
    expect(readStoredHiddenCalendars(configFingerprint(buildConfig(shared(GROUPED))))).toEqual([
      BIRTHDAYS,
    ]);
  });

  it('ignores a stored key for a shared space the configuration no longer has', async () => {
    const card = await mount(GROUPED);
    await inAnotherTab(card, () => {
      writeHiddenCalendars(configFingerprint(buildConfig(shared(GROUPED))), ['identity:gone']);
    });
    expect(titles(card)).toEqual(['Dentist', 'Yoga', 'Sprinkler', 'Standup']);
  });
});

describe('reset', () => {
  it('shows every shared space again', async () => {
    const card = await mount(GROUPED);
    await press(card, BIRTHDAYS);
    expect(titles(card)).toEqual(['Standup']);

    const reset = root(card).querySelector<HTMLElement>('.reset-button')!;
    expect(reset.getAttribute('aria-disabled')).not.toBe('true');
    reset.click();
    await settle(card);
    expect(titles(card)).toEqual(['Dentist', 'Yoga', 'Sprinkler', 'Standup']);
  });
});

describe('a shared space id changed by editing the entries', () => {
  it('starts from the configuration’s own state, since the choice is stored per configuration', async () => {
    const card = await mount(GROUPED);
    await press(card, BIRTHDAYS);
    card.remove();

    const reshared = {
      ...GROUPED,
      entities: [{ entity: ANNA, space: 'Birthdays' }, { entity: BEN }, MIA],
    };
    const again = await mount(reshared);
    expect(chips(again)).toEqual({ [BIRTHDAYS]: 'true', [BEN]: 'true', [MIA]: 'true' });
    expect(titles(again)).toEqual(['Dentist', 'Yoga', 'Sprinkler', 'Standup']);
  });
});

describe('a shared space that changes while the card stays mounted', () => {
  const unitKeys = (card: CardUnderTest): string[] => Object.keys(chips(card));

  it('is read again when the entries rearrange on the same instance', async () => {
    const card = await mount({ ...GROUPED, entities: [ANNA, BEN, MIA] });
    expect(unitKeys(card)).toEqual([ANNA, BEN, MIA]);
    await press(card, ANNA);
    expect(titles(card)).not.toContain('Dentist');

    card.setConfig(buildConfig(shared(GROUPED)));
    await settle(card);
    // Anna now sits in a shared space that is shown, so her events are not held back by the old key.
    expect(unitKeys(card)).toEqual([BIRTHDAYS, MIA]);
    expect(titles(card)).toContain('Dentist');
  });

  it('reads the ids a condition takes off the card again when the same entry joins a shared space', async () => {
    const hiddenBen = {
      entity: BEN,
      visibility: [{ condition: 'screen', media_query: '(max-width: 1px)' }],
    };
    const gone = (card: CardUnderTest): string[] =>
      [...(card as unknown as { _goneIds: ReadonlySet<string> })._goneIds].sort();
    const card = await mount({ entities: [ANNA, hiddenBen], days_to_show: 2, toolbar: TOOLBAR });
    expect(gone(card)).toEqual([BEN]);

    // The verdicts are unchanged, so only the entries tell the cached ids they are out of date.
    card.setConfig(buildConfig(shared({ entities: [ANNA, { ...hiddenBen, space: 'Family' }] })));
    await settle(card);
    expect(gone(card)).toEqual([BEN, 'identity:family']);
  });

  it('draws the shared space in the accent of its first entry, not of an unshared entry of the same calendar', async () => {
    const card = await mount({
      entities: [
        { entity: ANNA, accent_color: 'red', blocklist: 'Dentist' },
        { entity: ANNA, accent_color: 'blue', space: 'Teal', allowlist: 'Dentist' },
        BEN,
      ],
      days_to_show: 2,
      toolbar: TOOLBAR,
    });
    const chip = root(card).querySelector<HTMLElement>(
      '.legend-chip[data-calendar="identity:teal"]',
    )!;
    expect(chip.getAttribute('style')).toContain('--calendar-card-legend-color: blue');
  });

  it('draws the shared space in the accent of its first entry that a condition leaves visible', async () => {
    const card = await mount({
      entities: [
        {
          entity: BEN,
          accent_color: 'red',
          space: 'Mixed',
          visibility: [{ condition: 'screen', media_query: '(max-width: 1px)' }],
        },
        { entity: MIA, accent_color: 'blue', space: 'Mixed' },
        ANNA,
      ],
      days_to_show: 2,
      toolbar: TOOLBAR,
    });
    const chip = root(card).querySelector<HTMLElement>(
      '.legend-chip[data-calendar="identity:mixed"]',
    )!;
    expect(chip.getAttribute('style')).toContain('--calendar-card-legend-color: blue');
  });

  it('names in its second line only the calendars that are not hidden by a condition', async () => {
    const card = await mount({
      entities: [
        { entity: ANNA, space: 'Birthdays' },
        {
          entity: BEN,
          space: 'Birthdays',
          visibility: [{ condition: 'screen', media_query: '(max-width: 1px)' }],
        },
        MIA,
      ],
      days_to_show: 2,
      toolbar: TOOLBAR,
    });
    const chip = root(card).querySelector<HTMLElement>(
      `.legend-chip[data-calendar="${BIRTHDAYS}"]`,
    )!;
    expect(chip.getAttribute('data-sources')).toBe('From Anna');
  });
});

describe('every surface that lists events', () => {
  // SHARED lists Anna twice: once in the Family space (Dentist only) and once outside it
  // (everything but Dentist). Hiding one unit must hide that unit's events everywhere and
  // leave the other unit's events showing, although both units read the same calendar.
  const VIEWS = ['list', 'column', 'grid', 'month'] as const;
  const ALL = ['Dentist', 'Yoga', 'Sprinkler'];

  /** The event titles a layout draws; month draws them in its lines, not in `.event-title`. */
  const drawn = (card: CardUnderTest): string[] => {
    const text = (selector: string) =>
      [...root(card).querySelectorAll(selector)].map((el) => el.textContent ?? '');
    const lines = text('.event-title').length ? text('.event-title') : text('.month-line');
    return ALL.filter((title) => lines.some((line) => line.includes(title)));
  };

  for (const view of VIEWS) {
    it(`hides one unit and keeps the other in the ${view} layout`, async () => {
      const card = await mount({ ...SHARED, view });
      expect((card as unknown as { effectiveConfig: Types.Config }).effectiveConfig.view).toBe(
        view,
      );
      expect(drawn(card)).toEqual(ALL);

      await press(card, FAMILY);
      expect(drawn(card)).toEqual(['Yoga', 'Sprinkler']);
      await press(card, FAMILY);

      await press(card, ANNA);
      expect(drawn(card)).toEqual(['Dentist', 'Sprinkler']);
    });
  }

  it('filters what the card hands every reader of its events', async () => {
    const card = await mount(SHARED);
    const summaries = () =>
      (card as unknown as { _shownEvents: Types.CalendarEventData[] })._shownEvents.map(
        (e) => e.summary,
      );
    expect(summaries()).toEqual(ALL);
    await press(card, FAMILY);
    expect(summaries()).toEqual(['Yoga', 'Sprinkler']);
    await press(card, FAMILY);
    await press(card, ANNA);
    expect(summaries()).toEqual(['Dentist', 'Sprinkler']);
  });
});

describe('the readers that do not draw events', () => {
  it('search finds the events of the units that show, and only those', async () => {
    const card = await mount(SHARED);
    const session = new SearchSession(
      () => (card as unknown as { _searchHost(): never })._searchHost(),
      {
        picked: () => undefined,
        gone: () => undefined,
      },
    );
    expect([session.find('Dentist').total, session.find('Yoga').total]).toEqual([1, 1]);

    await press(card, FAMILY);
    expect([session.find('Dentist').total, session.find('Yoga').total]).toEqual([0, 1]);
    await press(card, FAMILY);

    await press(card, ANNA);
    expect([session.find('Dentist').total, session.find('Yoga').total]).toEqual([1, 0]);
  });

  it('keeps a lane while any of its entries shows, and drops it once none does', () => {
    const shared = entries([
      { entity: ANNA, space: 'Family', lane: 'Home' },
      { entity: BEN, space: 'Family', lane: 'Home' },
      { entity: MIA, lane: 'Home' },
      { entity: 'calendar.leo', space: 'Family', lane: 'Away' },
    ]);
    const universe = Lanes.buildLanes(shared);
    const keys = (hidden: string[]) =>
      Lanes.shownLanes(universe, new Set(hidden)).map((lane) => lane.key);

    expect(keys([])).toEqual(['Home', 'Away']);
    // Mia's entry is outside the shared space, so Home stays; Away holds only its entries.
    expect(keys([FAMILY])).toEqual(['Home']);
    expect(keys([FAMILY, MIA])).toEqual([]);
  });

  it('draws the lanes of a grid card from the units that show', async () => {
    const lanes = {
      entities: [
        { entity: ANNA, space: 'Family', lane: 'Home' },
        { entity: BEN, lane: 'Away' },
      ],
      days_to_show: 2,
      toolbar: TOOLBAR,
      view: 'grid',
      lanes: true,
    };
    const card = await mount(lanes);
    const shown = () =>
      (card as unknown as { _shownLanes: { key: string }[] })._shownLanes.map((l) => l.key);
    expect(shown()).toEqual(['Home', 'Away']);
    await press(card, 'identity:family');
    expect(shown()).toEqual(['Away']);
  });

  it('offers a new event only calendars that have a unit showing', () => {
    const shared = entries([
      { entity: ANNA, space: 'Family' },
      { entity: ANNA },
      { entity: BEN, space: 'Family' },
      MIA,
    ]);
    const writable = [ANNA, BEN, MIA];
    const hidden = Identities.hiddenEntityIds(shared, new Set([FAMILY]));

    // Anna has an entry outside the shared space, so she stays; Ben's only entry is hidden.
    expect(preselectedCalendarId(writable, hidden, [BEN, ANNA])).toBe(ANNA);
    expect(preselectedCalendarId([BEN, MIA], hidden, [BEN])).toBe(MIA);
    expect(
      preselectedCalendarId(writable, Identities.hiddenEntityIds(shared, new Set()), [BEN]),
    ).toBe(BEN);
  });

  it('does not count an entry a condition hides as keeping its calendar shown', () => {
    const shared = entries([{ entity: BEN, space: 'Family' }, { entity: BEN }, MIA]);
    const byCondition = (entry: unknown): boolean =>
      (entry as Types.EntityConfig).belongs_to === 'family';
    const filter = new Set([BEN]);

    // The filter hides Ben's loose entry and a condition hides his shared one: nothing shows.
    expect(Identities.hiddenEntityIds(shared, filter, byCondition).has(BEN)).toBe(true);
    expect(Identities.hiddenEntityIds(shared, filter).has(BEN)).toBe(false);
    // Without anything hidden by a condition the set is the one the filter alone gave.
    expect(Identities.hiddenEntityIds(shared, filter, () => false)).toEqual(
      Identities.hiddenEntityIds(shared, filter),
    );
  });

  it('preselects a calendar with an entry that both the filter and the conditions show', async () => {
    const card = await mount({
      entities: [
        {
          entity: BEN,
          space: 'Family',
          visibility: [{ condition: 'screen', media_query: '(max-width: 1px)' }],
        },
        BEN,
        MIA,
      ],
      days_to_show: 2,
      toolbar: TOOLBAR,
    });
    const draft = (): string | undefined =>
      (
        card as unknown as { _draftCalendarId(lane?: string): string | undefined }
      )._draftCalendarId();
    expect(draft()).toBe(BEN);

    // Ben's shared entry is out by its condition and his other one by the filter, so no entry
    // of his calendar could draw a new event.
    await press(card, BEN);
    expect(draft()).toBe(MIA);
  });
});
