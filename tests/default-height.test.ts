/**
 * How tall a card is that nobody gave a height (`utils/default-height.ts`): on a tablet, a wall and a
 * desktop the most that a view it offers needs, as tall as its days on a phone, Month's own where it opens
 * in Month, and the screen's in a panel view, whichever kind of dashboard it stands on. The rule by itself
 * first, then on the card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { upgrade } from '../src/config/v8/migrate';
import { resolveCardSize } from '../src/config/view';
import { ownHeight } from '../src/rendering/editor/own-height';
import { open } from '../src/rendering/editor/profiles';
import { ScopePreview } from '../src/rendering/editor/views/scope-preview';
import {
  type Around,
  defaultHeight,
  keepsHours,
  withDefaultHeight,
} from '../src/utils/default-height';
import { isPhone } from '../src/utils/media';
import type { CardGridOptions } from '../src/utils/sections';

import '../src/calendar-card-pro';

// Agenda's and Grid's, without a month.
const MODES: Around['reach']['modes'] = ['list', 'day_cards', 'days'];
/** Off a phone, with a viewer able to reach these. */
const reaching = (modes: Around['reach']['modes'], todos = false): Around => ({
  phone: false,
  yearStops: false,
  reach: { modes, todos, sizesHours: false },
});
const DESK = reaching(MODES);
const PHONE: Around = { ...DESK, phone: true };

const VIEWS = ['list', 'column', 'grid', 'year'] as const;

describe('a card nobody gave a height', () => {
  it.each(VIEWS)('is ten rows in %s, and on a phone as tall as what it shows', (view) => {
    const card = buildConfig({ view });
    expect(defaultHeight(card, DESK)).toEqual({ rows: 10, height: '632px' });
    expect(defaultHeight(card, PHONE)).toBeUndefined();
  });

  it('has a month’s height where it opens in one, on a phone too', () => {
    for (const around of [DESK, PHONE]) {
      const card = buildConfig({ view: 'month' });
      expect(defaultHeight(card, around)).toEqual({ rows: 10, height: '632px' });
      const bar = buildConfig({ view: 'month', toolbar: { show: true } });
      expect(defaultHeight(bar, around)).toEqual({ rows: 12, height: '760px' });
    }
  });

  it.each<[string, Record<string, unknown>]>([
    ['`auto`', { card_height: 'auto' }],
    ['a height', { card_height: '400px' }],
    ['a value that is no height', { card_height: '100%' }],
    ['a line left empty', { card_height: null }],
    ['a maximum', { card_max_height: '400px' }],
    ['a height of the events area', { height: '300px' }],
    ['a maximum of the events area', { max_height: '300px' }],
    ['a height in its own block', { list: { card_height: '400px' } }],
    ['`auto` in its own block', { list: { card_height: 'auto' } }],
    ['a height while it is compact', { compact_card_height: '200px' }],
    ['a maximum while it is compact', { list: { compact_card_max_height: '200px' } }],
  ])('is not one with %s', (_name, says) => {
    expect(defaultHeight(buildConfig({ view: 'list', ...says }), DESK)).toBeUndefined();
  });

  it('goes by the view it opens in', () => {
    const elsewhere = { time_grid: { card_height: '400px' } };
    expect(defaultHeight(buildConfig({ view: 'list', ...elsewhere }), DESK)?.rows).toBe(10);
    expect(defaultHeight(buildConfig({ view: 'grid', ...elsewhere }), DESK)).toBeUndefined();
  });

  it.each<[string, Record<string, unknown>]>([
    ['told to stop at its last day', { scroll: 'off' }],
    ['told so in its block', { list: { scroll: 'off' } }],
    ['that unfolds to more events', { compact_events_to_show: 3 }],
    ['that unfolds to more days', { compact_days_to_show: 1 }],
    [
      'with a limit for one calendar',
      { entities: [{ entity: 'calendar.a', compact_events_to_show: 2 }] },
    ],
  ])('is as tall as its days in a list %s', (_name, says) => {
    expect(defaultHeight(buildConfig({ view: 'list', ...says }), DESK)).toBeUndefined();
    // None of which a month asks.
    expect(defaultHeight(buildConfig({ view: 'month', ...says }), DESK)?.rows).toBe(10);
  });

  it('has ten rows in a list that turns by pages, which scrolls inside them', () => {
    for (const says of [{ skip_first_events: 1 }, { event_order: 'latest_first' as const }]) {
      expect(defaultHeight(buildConfig({ view: 'list', ...says }), DESK)?.rows).toBe(10);
    }
  });

  it('is as tall as its year where Year is told to stop', () => {
    const card = buildConfig({ view: 'year' });
    expect(defaultHeight(card, { ...DESK, yearStops: true })).toBeUndefined();
  });
});

describe('the tallest of what it offers', () => {
  const MONTH_TOO = reaching([...MODES, 'weeks']);
  const bar = { toolbar: { show: true } };
  const HOURS = { time_grid: { hour_height: '56px' } };
  const height = (says: Record<string, unknown>, around: Around) =>
    defaultHeight(buildConfig(says), around);

  it.each(VIEWS)('is a month’s in %s where Month is one press away', (view) => {
    expect(height({ view, ...bar }, MONTH_TOO)).toEqual({ rows: 12, height: '760px' });
    expect(height({ view }, MONTH_TOO)).toEqual({ rows: 10, height: '632px' });
    expect(height({ view, ...bar }, DESK)).toEqual({ rows: 10, height: '632px' });
    expect(height({ view, ...bar }, { ...MONTH_TOO, phone: true })).toBeUndefined();
  });

  it('is not a month’s where its author sized Month', () => {
    for (const month of [{ card_height: '500px' }, { card_height: 'auto' }]) {
      expect(height({ view: 'list', ...bar, month }, MONTH_TOO)?.rows).toBe(10);
    }
  });

  it('is that of its events where it shows Day Cards alone', () => {
    const alone = reaching(['day_cards']);
    expect(height({ view: 'column', ...bar }, alone)).toBeUndefined();
    expect(height({ view: 'column', ...bar }, DESK)?.rows).toBe(10);
    // To-do is a view beside them.
    expect(height({ view: 'column', ...bar }, reaching(['day_cards'], true))?.rows).toBe(10);
  });

  it('is that of its hours where it shows a Grid of set hours alone, in any of its modes', () => {
    const alone = reaching(['day', 'days']);
    expect(height({ view: 'grid', ...bar, ...HOURS }, alone)).toBeUndefined();
    expect(height({ view: 'grid', ...bar }, alone)?.rows).toBe(10);
    expect(height({ view: 'grid', ...bar, ...HOURS }, DESK)?.rows).toBe(10);
  });

  it('keeps such hours in its own height, and in none somebody chose', () => {
    const keeps = (says: Record<string, unknown>, panel = false) => {
      const card = buildConfig({ view: 'list', ...bar, ...says });
      return withDefaultHeight(card, card, { ...MONTH_TOO, panel })._gridKeepsHours === true;
    };
    expect(keeps(HOURS)).toBe(true);
    expect(keeps({})).toBe(false);
    for (const hour_height of ['', null]) expect(keeps({ time_grid: { hour_height } })).toBe(false);
    expect(keeps(HOURS, true)).toBe(false);
    expect(keeps({ ...HOURS, card_height: '600px' })).toBe(false);
    expect(keeps({ time_grid: { ...HOURS.time_grid, card_height: '600px' } })).toBe(false);
  });

  it('keeps them in Month’s height where the views share it, and fits them where a phone or a stop has it', () => {
    const month = buildConfig({ view: 'month', ...bar, ...HOURS });
    const keeps = (card: Types.Config, around: Around) =>
      keepsHours(card, card, around)._gridKeepsHours === true;
    expect(keeps(month, MONTH_TOO)).toBe(true);
    expect(keeps(month, { ...MONTH_TOO, phone: true })).toBe(false);
    for (const says of [{ scroll: 'off' as const }, { card_height: 'auto' }]) {
      const card = buildConfig({ view: 'month', ...bar, ...HOURS, ...says });
      expect(defaultHeight(card, MONTH_TOO)?.rows).toBe(12);
      expect(keeps(card, MONTH_TOO)).toBe(false);
    }
  });
});

describe('what it draws from', () => {
  const drawn = (says: Record<string, unknown>, panel = false, phone = false) => {
    const card = buildConfig(says);
    return withDefaultHeight(card, card, { ...DESK, phone, panel });
  };
  const heights = (config: Types.Config) =>
    [...VIEWS, 'month' as const].map((view) => resolveCardSize(config, view).height);

  it('has one height in every view, and is the same object where there is none', () => {
    expect(heights(drawn({ view: 'list' }))).toEqual(Array(5).fill('632px'));
    for (const says of [{ card_height: 'auto' }, { grid_options: { rows: 'auto' } }]) {
      const card = buildConfig({ view: 'list', ...says });
      expect(withDefaultHeight(card, card, { ...DESK, panel: false })).toBe(card);
    }
    const layout = { layout_options: { grid_rows: 'auto' } };
    expect(heights(drawn({ view: 'list', ...layout }))).toEqual(Array(5).fill('auto'));
  });

  it('leaves Month to Month on a card that opens in it, small or not', () => {
    const card = drawn({
      view: 'month',
      toolbar: { show: true },
      month: { event_gap: '2px', small: { event_gap: '3px' } },
    });
    expect(heights(card)).toEqual([...Array(4).fill('760px'), 'auto']);
    expect(resolveCardSize(card, 'month', 'narrow').height).toBe('auto');
    expect(card.month).toMatchObject({ event_gap: '2px', small: { event_gap: '3px' } });
  });

  it('leaves a view its author sized as it was', () => {
    const card = drawn({
      view: 'list',
      column: { card_max_height: '300px' },
      time_grid: { card_height: '400px' },
    });
    expect(resolveCardSize(card, 'column')).toEqual({ height: 'auto', max: '300px' });
    expect(resolveCardSize(card, 'grid').height).toBe('400px');
    expect(resolveCardSize(card, 'list').height).toBe('632px');
  });

  it('fills the screen in a panel view, a phone’s too, unless its author wrote a height', () => {
    const screen = 'calc(100svh - var(--header-height, 56px))';
    for (const says of [{}, { view: 'month' }, { scroll: 'off' }, { grid_options: { rows: 4 } }]) {
      expect(heights(drawn(says as Record<string, unknown>, true, true))).toEqual(
        Array(5).fill(screen),
      );
    }
    expect(heights(drawn({ card_height: 'auto' }, true))).toEqual(Array(5).fill('auto'));
  });
});

//-----------------------------------------------------------------------------
// ON THE CARD
//-----------------------------------------------------------------------------

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  getGridOptions(): CardGridOptions;
  hass: Types.Hass;
  layout?: string;
  config: Types.Config;
  readonly updateComplete: Promise<boolean>;
}

/** The window and the screen, as a browser says them. */
function screenIs(width: number, height: number, windowPx = width): void {
  vi.stubGlobal('innerWidth', windowPx);
  vi.stubGlobal('outerWidth', windowPx);
  vi.stubGlobal('outerHeight', height);
  Object.defineProperty(window.screen, 'width', { configurable: true, value: width });
  Object.defineProperty(window.screen, 'height', { configurable: true, value: height });
}

const SCREENS = {
  phone: [390, 844],
  'phone on its side': [844, 390],
  tablet: [1180, 820],
  'tablet upright': [820, 1180],
  desktop: [1920, 1080],
  'low wall': [1024, 600],
} as const;
const PHONES = ['phone', 'phone on its side'];

const NEW = { config_version: 8, profiles: [{ calendars: ['calendar.anna'] }] };

const hass = {
  states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
  locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
  config: {},
  themes: { darkMode: false },
  entities: {},
  connection: {
    subscribeMessage: vi.fn((_callback: unknown, message: { type: string }) =>
      message.type === 'calendar/event/subscribe'
        ? Promise.reject({ code: 'unknown_command' })
        : Promise.resolve(() => {}),
    ),
    subscribeEvents: vi.fn().mockResolvedValue(() => {}),
  },
  callWS: vi.fn().mockResolvedValue({}),
  localize: (key: string) => key,
  callApi: vi.fn().mockResolvedValue([]),
  callService: vi.fn(),
} as unknown as Types.Hass;

async function mount(config: Record<string, unknown>, layout?: string): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  if (layout) card.layout = layout;
  card.setConfig(config);
  // As a Sections dashboard does, before the card draws.
  if (layout === 'grid') card.getGridOptions();
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  return card;
}

const written = (card: Card) => card.shadowRoot!.querySelector<HTMLElement>('ha-card')!.style;
/** Whether the events area fills the card. */
const fills = (card: Card) =>
  written(card).getPropertyValue('--calendar-card-content-flex') === '1 1 0';

beforeEach(() => screenIs(...SCREENS.desktop));
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('a phone', () => {
  it('is told by the window’s width and the screen’s shorter side', () => {
    for (const [name, [width, height]] of Object.entries(SCREENS)) {
      screenIs(width, height);
      expect([name, isPhone()]).toEqual([name, PHONES.includes(name)]);
    }
    // Two apps beside each other on a tablet.
    screenIs(1180, 820, 590);
    expect(isPhone()).toBe(true);
  });
});

describe.each(Object.entries(SCREENS))('on a %s', (name, [width, height]) => {
  const phone = PHONES.includes(name);
  beforeEach(() => screenIs(width, height));

  it.each(['agenda', 'time_grid', 'year'])(
    'a new card in %s has its height anywhere',
    async (view) => {
      const card = await mount({ ...NEW, view }, 'grid');
      expect(card.getGridOptions()).toEqual({ columns: 'full', rows: phone ? 'auto' : 10 });
      expect([fills(card), written(card).height]).toEqual([!phone, '']);
      // Masonry, a stack, an older dashboard.
      const alone = await mount({ ...NEW, view });
      if (view !== 'year') expect(fills(alone)).toBe(!phone);
      expect(written(alone).height).toBe(phone ? '' : '632px');
      const panel = await mount({ ...NEW, view }, 'panel');
      expect(written(panel).height).toContain('100svh');
    },
  );

  it('a new card that opens in Month has a month’s', async () => {
    const month = { ...NEW, view: 'month', toolbar: { show: true } };
    expect((await mount(month, 'grid')).getGridOptions().rows).toBe(12);
    expect(written(await mount(month)).height).toBe('760px');
    expect(written(await mount(month, 'panel')).height).toContain('100svh');
  });

  it('a card from before v8 stays as tall as what it shows', async () => {
    const old = { config_version: 7, profiles: NEW.profiles, view: 'list' };
    for (const config of [old, upgrade(old).config, { entities: ['calendar.anna'] }]) {
      const card = await mount(config, 'grid');
      expect(card.getGridOptions().rows).toBe('auto');
      expect([fills(card), written(card).height]).toEqual([false, '']);
      expect(written(await mount(config)).height).toBe('');
      expect(written(await mount(config, 'panel')).height).toBe('');
    }
  });
});

describe('a new card with its toolbar', () => {
  const BAR = { ...NEW, toolbar: { show: true } };
  /** The rows it asks a section for, and the height it writes on a dashboard without any. */
  const both = async (config: Record<string, unknown>) => [
    (await mount(config, 'grid')).getGridOptions().rows,
    written(await mount(config)).height,
  ];
  const DAY_CARDS = { views: ['agenda'], agenda: { mode: 'day_cards', modes: ['day_cards'] } };
  const HOURS = { time_grid: { hour_height: '56px' } };
  const NO_HOUR = {
    view: 'time_grid',
    views: ['time_grid'],
    time_grid: { hour_height: '', day: { hour_height: null } },
  };
  const WITH_LIST = [{ calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }];
  const TODO_TOO = { views: ['agenda', 'todos'], profiles: WITH_LIST };

  it.each<[string, Record<string, unknown>, ReadonlyArray<unknown>]>([
    ['opens in Agenda', { view: 'agenda' }, [12, '760px']],
    ['opens in Day Cards', { view: 'agenda', agenda: { mode: 'day_cards' } }, [12, '760px']],
    ['opens in Grid', { view: 'time_grid' }, [12, '760px']],
    ['opens in Year', { view: 'year' }, [12, '760px']],
    ['opens in Month', { view: 'month' }, [12, '760px']],
    ['sets its hours', { view: 'time_grid', ...HOURS }, [12, '760px']],
    ['opens in Grid, its hour an empty line', NO_HOUR, [10, '632px']],
    ['offers no Month', { views: ['agenda', 'time_grid'] }, [10, '632px']],
    ['has no switcher', { toolbar: { show: true, view_switcher: false } }, [10, '632px']],
    ['sizes its Month', { month: { card_height: '500px' } }, [10, '632px']],
    ['shows Day Cards alone', DAY_CARDS, ['auto', '']],
    ['shows its hours alone', { view: 'time_grid', views: ['time_grid'], ...HOURS }, ['auto', '']],
    // What a narrow card opens in is offered on a wide one too.
    [
      'has Month by its narrow start',
      { view: 'time_grid', views: ['time_grid'], ...HOURS, narrow: { view: 'month' } },
      [12, '760px'],
    ],
    [
      'has a List by its narrow start',
      { ...DAY_CARDS, narrow: { view: 'agenda', mode: 'list' } },
      [10, '632px'],
    ],
    [
      'has To-do beside its hours',
      { ...HOURS, view: 'time_grid', views: ['time_grid', 'todos'], profiles: WITH_LIST },
      [10, '632px'],
    ],
    ['has To-do beside its Day Cards', { ...DAY_CARDS, ...TODO_TOO }, [10, '632px']],
    ['has a list it offers nowhere', { ...DAY_CARDS, profiles: WITH_LIST }, ['auto', '']],
  ])('has one height where it %s', async (_name, says, expected) => {
    expect(await both({ ...BAR, ...says })).toEqual(expected);
  });

  it('is as tall in the editor’s words as on the page', async () => {
    for (const says of [
      {},
      { views: ['agenda', 'time_grid'] },
      DAY_CARDS,
      { ...DAY_CARDS, ...TODO_TOO },
      { ...DAY_CARDS, narrow: { view: 'month' } },
    ]) {
      const { working } = open({ ...BAR, ...says });
      const [rows] = await both({ ...BAR, ...says });
      expect(ownHeight(working as unknown as Record<string, unknown>, false).rows).toBe(
        rows === 'auto' ? undefined : rows,
      );
    }
  });

  it('scrolls through hours of a set height, and fits them to rows somebody chose', async () => {
    const keeps = async (says: Record<string, unknown>, layout?: string) =>
      (await mount({ ...BAR, view: 'time_grid', ...says }, layout)).config._gridKeepsHours === true;
    for (const layout of ['grid', undefined]) expect(await keeps(HOURS, layout)).toBe(true);
    expect(await keeps(HOURS, 'panel')).toBe(false);
    expect(await keeps({ ...HOURS, grid_options: { rows: 9 } }, 'grid')).toBe(false);
    expect(await keeps({}, 'grid')).toBe(false);
    // Grid's own height, in a section as in a stack.
    const own = { time_grid: { ...HOURS.time_grid, card_height: '500px' }, view: 'agenda' };
    for (const layout of ['grid', undefined]) expect(await keeps(own, layout)).toBe(false);
  });

  it('fits them again as a card that opens in Month becomes a phone’s, whose rows stay', async () => {
    // An hour set for the other of Grid's modes alone counts, as somebody may have picked that.
    const others = [
      { mode: 'days', day: HOURS.time_grid },
      { mode: 'day', days: HOURS.time_grid },
    ];
    const hears = (card: Card) =>
      (card as unknown as { _ownHeight: { _stopPhone?: object } })._ownHeight._stopPhone;
    for (const time_grid of others) {
      expect(hears(await mount({ ...BAR, view: 'month', time_grid }))).toBeDefined();
    }
    expect(hears(await mount({ ...BAR, view: 'month' }))).toBeUndefined();
    for (const layout of ['grid', undefined]) {
      const card = await mount({ ...BAR, view: 'month', ...HOURS }, layout);
      const seen: unknown[] = [];
      for (const windowPx of [1920, 599, 600]) {
        screenIs(1920, 1080, windowPx);
        window.dispatchEvent(new Event('resize'));
        await card.updateComplete;
        await card.updateComplete;
        seen.push([card.getGridOptions().rows, card.config._gridKeepsHours === true]);
      }
      expect(seen).toEqual([
        [12, true],
        [12, false],
        [12, true],
      ]);
      card.remove();
    }
  });
});

describe('a window that becomes a phone’s', () => {
  const resize = async (card: Card, windowPx: number) => {
    screenIs(1920, 1080, windowPx);
    window.dispatchEvent(new Event('resize'));
    await card.updateComplete;
  };

  it('has the card as tall as its days, and ten rows again as it grows', async () => {
    const card = await mount(NEW);
    // What it draws from, as happy-dom keeps a height a style lets go of.
    const drawn = () => [card.config.card_height, fills(card)];
    expect(drawn()).toEqual(['632px', true]);
    await resize(card, 599);
    expect(drawn()).toEqual([undefined, false]);
    await resize(card, 600);
    expect(drawn()).toEqual(['632px', true]);
  });

  it('has a Sections dashboard ask again, and the card go by what it was told till then', async () => {
    const card = await mount(NEW, 'grid');
    const asked = vi.fn();
    document.body.addEventListener('card-updated', asked);
    await resize(card, 599);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(fills(card)).toBe(true);
    expect(card.getGridOptions().rows).toBe('auto');
    await card.updateComplete;
    expect(fills(card)).toBe(false);
    // Within a phone's width nothing changes.
    await resize(card, 400);
    expect(asked).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('card-updated', asked);
  });

  it('is heard only by a card whose height goes by it, while it is on the page', async () => {
    // The window's one listener is everybody's, a List that scrolls on among them (`onPhoneChange`).
    const hears = (card: Card) =>
      (card as unknown as { _ownHeight: { _stopPhone?: object } })._ownHeight._stopPhone !==
      undefined;
    for (const config of [
      { ...NEW, card_height: 'auto' },
      { ...NEW, view: 'month' },
      { entities: ['calendar.anna'] },
    ]) {
      expect(hears(await mount(config))).toBe(false);
    }
    const card = await mount(NEW);
    expect(hears(card)).toBe(true);
    card.setConfig({ ...NEW, card_height: '400px' });
    expect(hears(card)).toBe(false);
    card.setConfig(NEW);
    expect(hears(card)).toBe(true);
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    card.remove();
    await card.updateComplete;
    expect(hears(card)).toBe(false);
  });
});

describe('the rows of a section a card has by itself and holds', () => {
  const rowsOf = async (says: Record<string, unknown>, layout?: string) =>
    ((await mount({ ...NEW, ...says }, layout)) as unknown as { rowsHeld?: number }).rowsHeld;
  const GRID = { time_grid: { card_height: '400px' } };

  it('are there only where it stands in one by itself, off a phone', async () => {
    expect(await rowsOf(GRID, 'grid')).toBe(10);
    // A stack in a section tells its cards of none.
    expect(await rowsOf(GRID)).toBeUndefined();
    expect(await rowsOf(GRID, 'panel')).toBeUndefined();
    const month = { ...GRID, view: 'month', toolbar: { show: true } };
    expect(await rowsOf(month, 'grid')).toBe(12);
    screenIs(...SCREENS.phone);
    expect(await rowsOf(GRID, 'grid')).toBeUndefined();
    expect(await rowsOf(month, 'grid')).toBe(12);
  });

  it('are none its author gave it, or gave up', async () => {
    for (const rows of [7, 'auto']) {
      expect(await rowsOf({ ...GRID, grid_options: { rows } }, 'grid')).toBeUndefined();
    }
    expect(await rowsOf({ card_height: 'auto', ...GRID }, 'grid')).toBeUndefined();
  });

  it('come and go with the window', async () => {
    const card = (await mount({ ...NEW, ...GRID }, 'grid')) as Card & { rowsHeld?: number };
    for (const [windowPx, rows] of [
      [599, undefined],
      [600, 10],
    ] as const) {
      screenIs(1920, 1080, windowPx);
      window.dispatchEvent(new Event('resize'));
      card.getGridOptions();
      expect(card.rowsHeld).toBe(rows);
    }
  });
});

describe('a layout the editor tries in its preview', () => {
  /** What sizes the card: whether it fills a height, and which one it draws from. */
  const sized = (card: Card) => [fills(card), resolveCardSize(card.config, 'grid').height];

  it.each<[string, Record<string, unknown>, number | 'auto']>([
    ['a height for Agenda', { agenda: { card_height: '400px' } }, 'auto'],
    ['Agenda ending with its days', { agenda: { scroll: 'off' } }, 'auto'],
    ['Agenda as tall as its days', { agenda: { card_height: 'auto' } }, 'auto'],
    ['a height for Grid', { time_grid: { card_height: '400px' } }, 12],
    [
      'the same in rows that fit',
      { time_grid: { card_height: '400px' }, grid_options: { rows: 'auto' } },
      12,
    ],
    ['no height at all', {}, 12],
    ['hours of a set height', { time_grid: { hour_height: '56px' } }, 12],
  ])('is as tall as a card switched to it: %s', async (_name, says, rows) => {
    const config = { ...NEW, toolbar: { show: true, view_switcher: true }, ...says };
    for (const layout of ['grid', undefined]) {
      const switched = await mount(config, layout);
      (
        switched as unknown as { _switcher: { chooseLayout(view: string): void } }
      )._switcher.chooseLayout('grid');
      await switched.updateComplete;

      const card = await mount(config, layout);
      const before = [fills(card), written(card).height];
      const preview = new ScopePreview(() => ({ card, roots: [] }));
      const { working } = open(config);
      const authored = working as unknown as Record<string, unknown>;
      preview.sync({ view: 'grid', config: authored, authored });
      await card.updateComplete;
      expect(card.config.view).toBe('grid');
      expect([layout, ...sized(card)]).toEqual([layout, ...sized(switched)]);
      // A section that asks meanwhile is told what the card on the dashboard says.
      expect(card.getGridOptions().rows).toBe(rows);
      preview.stop();
      await card.updateComplete;
      expect([fills(card), written(card).height]).toEqual(before);
      card.remove();
      switched.remove();
    }
  });

  it('goes by its own configuration again once Home Assistant configures it', async () => {
    const card = await mount(NEW, 'grid');
    const preview = new ScopePreview(() => ({ card, roots: [] }));
    const authored = open(NEW).working as unknown as Record<string, unknown>;
    preview.sync({ view: 'grid', config: authored, authored });
    card.setConfig({ ...NEW, card_height: 'auto' });
    preview.sync(undefined);
    expect(card.getGridOptions().rows).toBe('auto');
  });
});

describe('a card that waits for its width to say where it starts', () => {
  const start = (says: Record<string, unknown>) => ({
    ...NEW,
    toolbar: { show: true },
    ...says,
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['Month, or a List', { view: 'month', narrow: { view: 'agenda', mode: 'list' } }, '760px'],
    ['Agenda, or Grid', { narrow: { view: 'time_grid' } }, '760px'],
    [
      'the same without Month',
      { views: ['agenda', 'time_grid'], narrow: { view: 'time_grid' } },
      '632px',
    ],
    ['a height of its own', { card_height: '500px', narrow: { view: 'time_grid' } }, '500px'],
    [
      'two heights',
      { agenda: { card_height: '400px' }, narrow: { view: 'time_grid' }, card_height: '500px' },
      '',
    ],
    ['as tall as its days', { card_height: 'auto', narrow: { view: 'time_grid' } }, ''],
    // Folded, a List has a height of its own, which Day Cards don't fold to.
    [
      'a List folded to less',
      {
        card_height: '700px',
        agenda: { mode: 'day_cards', compact_events_to_show: 4, compact_card_height: '300px' },
        narrow: { view: 'agenda', mode: 'list' },
      },
      '',
    ],
    [
      'folded in both',
      {
        card_height: '700px',
        agenda: { mode: 'summary', compact_events_to_show: 4, compact_card_height: '700px' },
        narrow: { view: 'agenda', mode: 'list' },
      },
      '700px',
    ],
    [
      'two maximums',
      {
        card_height: '700px',
        card_max_height: '60vh',
        narrow: { view: 'month' },
        month: { card_max_height: '500px' },
      },
      '',
    ],
  ])('has the height it will have from its first frame: %s', async (_name, says, height) => {
    const card = await mount(start(says));
    expect(card.shadowRoot!.querySelector('.content-container')).toBeNull();
    expect(written(card).height).toBe(height);
  });

  it('is held to its maximum as well', async () => {
    const most = { card_height: '700px', card_max_height: '60vh', narrow: { view: 'time_grid' } };
    const { height, maxHeight } = written(await mount(start(most)));
    expect([height, maxHeight]).toEqual(['700px', '60vh']);
  });

  it('leaves that to its slot in a section', async () => {
    const card = await mount(start({ narrow: { view: 'time_grid' } }), 'grid');
    expect(written(card).height).toBe('');
  });
});
