/**
 * A lane whose calendar failed to load says so beside its name, in List and in Columns alike, and in
 * its hours in Grid, in place of a line at the card's foot (backlog items 770 and 773).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Types from '../src/config/types';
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

const ANNA = 'calendar.anna';
const WORK = 'calendar.anna_work';
const BEN = 'calendar.ben';

interface Card extends HTMLElement {
  setConfig(config: object): void;
  fitToWidth(width: number): void;
  updateEvents(force?: boolean): Promise<void>;
  hass: Types.Hass;
  updateComplete: Promise<boolean>;
}

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Mounts a card whose calendars in `down` fail until they are taken out of it. */
async function mount(config: object, down: Set<string>, known = [ANNA, WORK, BEN], width = 900) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    entities: [
      { entity: ANNA, name: 'Anna' },
      { entity: BEN, name: 'Ben' },
    ],
    days_to_show: 2,
    show_empty_days: true,
    lanes: true,
    ...config,
  });
  const callApi = vi.fn(async (_method: string, path: string) => {
    const id = [ANNA, WORK, BEN].find((each) => path.includes(`${each}?`))!;
    if (down.has(id)) throw { status_code: 500 };
    return [
      {
        summary: `Swim ${id}`,
        start: { dateTime: '2026-06-17T12:00:00Z' },
        end: { dateTime: '2026-06-17T13:00:00Z' },
      },
    ];
  });
  card.hass = {
    states: Object.fromEntries(known.map((id) => [id, { state: 'off', attributes: {} }])),
    language: 'en',
    locale: { language: 'en', time_format: '24' },
    callApi,
    localize: (key: string) => key,
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(50);
    await card.updateComplete;
    await card.updateComplete;
  };
  await settle();
  card.fitToWidth(width);
  await settle();
  const all = (selector: string) => [...card.shadowRoot!.querySelectorAll<HTMLElement>(selector)];
  return { card, callApi, all, settle };
}

/** What each lane says of itself to a screen reader, and what the card's foot does. */
const told = (all: (selector: string) => HTMLElement[]) => ({
  lanes: all('.lane-failed-status').map(text),
  foot: all('.fetch-error-text').map(text),
});
const LANES = { lanes: ['Anna, calendar unavailable'], foot: [] };

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T08:00:00Z'));
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe.each(['column', 'list'])('a failed calendar’s lane in %s', (view) => {
  it('says so once, with a Retry, and shades the days nothing is known of', async () => {
    const down = new Set([ANNA]);
    const { card, callApi, all, settle } = await mount({ view }, down);
    expect(told(all)).toEqual(LANES);
    const header = all('.lane-header')[0];
    expect(text(header.querySelector('.lane-name'))).toBe('Anna');
    expect(text(header.querySelector('.lane-failed-word'))).toBe('Unavailable');
    const retry = header.querySelector<HTMLElement>('.fetch-error-retry')!;
    expect(text(retry)).toBe('Retry');
    expect(retry.getAttribute('aria-label')).toBe('Anna, calendar unavailable, Retry');
    expect(all('.lane-untold').map((cell) => cell.dataset.lane)).toEqual(
      Array(2).fill('profile:anna'),
    );

    // Pressed, it asks again, and keeps focus as long as the answer is the same.
    retry.focus();
    const asked = callApi.mock.calls.length;
    retry.click();
    await settle();
    expect(callApi.mock.calls.length).toBeGreaterThan(asked);
    await vi.advanceTimersByTimeAsync(5000);
    await card.updateComplete;
    expect(card.shadowRoot!.activeElement).toBe(retry);
    down.clear();
    retry.click();
    await settle();
    await vi.advanceTimersByTimeAsync(5000);
    await card.updateComplete;
    expect(told(all)).toEqual({ lanes: [], foot: [] });
    expect(all('.lane-untold')).toHaveLength(0);
    expect(all('.lane-says')).toHaveLength(0);
  });

  it('shades nothing where an earlier load still says what is on', async () => {
    const down = new Set<string>();
    const { card, all, settle } = await mount({ view }, down);
    down.add(ANNA);
    void card.updateEvents(true);
    await settle();
    expect(told(all)).toEqual(LANES);
    expect(all('.event-title').map(text)).toContain(`Swim ${ANNA}`);
    expect(all('.lane-untold')).toHaveLength(0);
  });

  it('leaves to the card’s foot what one lane cannot say', async () => {
    // A lane another calendar still fills.
    const entities = [
      { entity: ANNA, name: 'Anna', lane: 'Anna' },
      { entity: WORK, name: 'Work', lane: 'Anna' },
      { entity: BEN, name: 'Ben' },
    ];
    const shared = await mount({ view, entities }, new Set([WORK]));
    expect(told(shared.all)).toEqual({ lanes: [], foot: ["Couldn't load: Work"] });
    // Every calendar at once.
    const every = await mount({ view }, new Set([ANNA, BEN]));
    expect(told(every.all)).toEqual({ lanes: [], foot: ["Couldn't load: Anna, Ben"] });
    // One Home Assistant doesn't know, whose id the foot shows.
    const unknown = await mount({ view }, new Set([ANNA]), [BEN]);
    expect(told(unknown.all).lanes).toEqual([]);
    expect(told(unknown.all).foot[0]).toContain(ANNA);
  });
});

it('is said at the card’s foot by a layout that draws no such lanes', async () => {
  for (const config of [{ view: 'month' }, { view: 'column', lanes: false }]) {
    const { all } = await mount(config, new Set([ANNA]));
    expect(told(all)).toEqual({ lanes: [], foot: ["Couldn't load: Anna"] });
  }
});

/** Three profiles, the first drawing in the second's lane, which this viewer does not see. */
const SHARED = (ben: object = {}) => ({
  entities: undefined,
  config_version: 8,
  profiles: [
    { id: 'anna', name: 'Anna', lane: 'ben', calendars: [ANNA] },
    { id: 'ben', name: 'Ben', visibility: [{ condition: 'user', users: ['u-ben'] }], ...ben },
    { id: 'mia', name: 'Mia', calendars: [WORK] },
  ],
});
const LAYOUTS = {
  list: { view: 'agenda', agenda: { mode: 'list' } },
  column: { view: 'agenda', agenda: { mode: 'day_cards' } },
  grid: { view: 'time_grid', time_grid: { mode: 'days' } },
};

describe.each(Object.keys(LAYOUTS) as Array<keyof typeof LAYOUTS>)(
  'a lane shared with a profile the viewer may not see, in %s',
  (layout) => {
    const heads = (all: (selector: string) => HTMLElement[]) => [
      ...new Set(
        all('.lane-header').map(
          (head) =>
            `${text(head.querySelector('.lane-avatar'))} ${text(head.querySelector('.lane-name'))}`,
        ),
      ),
    ];

    it('is headed by the first of its profiles they do see, whose failure it says', async () => {
      for (const ben of [
        { calendars: [BEN] },
        // Going by its calendar, or its id where that is hidden.
        { calendars: [BEN], name: undefined },
        // A lane of others, with no calendar of its own and no chip.
        { show_in_legend: false },
      ]) {
        const { card, all, settle } = await mount(
          { ...LAYOUTS[layout], ...SHARED(ben) },
          new Set([ANNA]),
        );
        expect(heads(all)).toEqual(['A Anna', 'M Mia']);
        expect(text(card.shadowRoot!.querySelector('ha-card'))).not.toMatch(/\bben\b/i);
        expect(told(all)).toEqual(LANES);
        // Seen, the lane is Ben's again.
        card.hass = { ...card.hass, user: { id: 'u-ben' } } as unknown as Types.Hass;
        await settle();
        expect(heads(all)[0]).toMatch(/^. (Ben|calendar\.ben)$/);
        card.remove();
      }
    });

    it('keeps a name written for it that is no profile’s', async () => {
      const profiles = SHARED({ calendars: [BEN], lane: 'Kids' }).profiles.map((profile) =>
        profile.id === 'anna' ? { ...profile, lane: 'Kids' } : profile,
      );
      const { all } = await mount({ ...LAYOUTS[layout], ...SHARED(), profiles }, new Set<string>());
      expect(heads(all).map((head) => head.trim())).toContain('Kids');
    });
  },
);

it.each(['list', 'column'] as const)(
  'is said at the card’s foot where another profile heads the lane, in %s',
  async (layout) => {
    const at = async (profiles: object[], down: string[]) => {
      const { all } = await mount(
        { ...LAYOUTS[layout], entities: undefined, config_version: 8, profiles },
        new Set(down),
      );
      expect(text(all('.lane-header .lane-name')[0])).toBe('Anna');
      return told(all);
    };
    const mia = { id: 'mia', name: 'Mia', calendars: [WORK] };
    const ben = { id: 'ben', name: 'Ben', lane: 'anna', calendars: [{ entity: BEN, name: 'Gym' }] };
    const foot = { lanes: [], foot: ["Couldn't load: Gym"] };
    // Anna holds a list alone.
    const lists = { id: 'anna', name: 'Anna', todo_lists: ['todo.anna'] };
    expect(await at([lists, ben, mia], [BEN])).toEqual(foot);
    // Both failed, and one name would stand for two people.
    const both = { id: 'anna', name: 'Anna', calendars: [{ entity: ANNA, name: 'School' }] };
    expect(await at([both, ben, mia], [ANNA, BEN])).toEqual({
      lanes: [],
      foot: ["Couldn't load: School", "Couldn't load: Gym"],
    });
    // A calendar both hold is Anna's as well.
    const same = { ...ben, calendars: [{ entity: ANNA, name: 'School' }] };
    expect(await at([both, same, mia], [ANNA])).toEqual(LANES);
  },
);

it('is told to a screen reader once where Day Cards draw two rows, with a Retry in each', async () => {
  const { all } = await mount(
    {
      view: 'agenda',
      config_version: 8,
      days_to_show: 7,
      // Two rows have no room in the height a new card has.
      card_height: 'auto',
      agenda: { mode: 'day_cards', day_cards: { arrange: 'two_rows' } },
    },
    new Set([ANNA]),
    undefined,
    780,
  );
  expect(all('.column-grid')).toHaveLength(2);
  expect(all('.lane-failed-word')).toHaveLength(2);
  expect(all('.fetch-error-retry').map((button) => button.getAttribute('aria-label'))).toEqual(
    Array(2).fill('Anna, calendar unavailable, Retry'),
  );
  expect(all('.column-grid')[0].querySelectorAll('[role="status"]')).toHaveLength(1);
  expect(told(all)).toEqual(LANES);
});

it('asks for nothing again while a Retry is under way, the to-dos included', async () => {
  const { card, all, settle } = await mount({ view: 'column' }, new Set([ANNA]));
  const asked = vi.spyOn(card as unknown as { _requestRefresh(): void }, '_requestRefresh');
  const retry = all('.fetch-error-retry')[0];
  retry.click();
  retry.click();
  await settle();
  expect(retry.getAttribute('aria-disabled')).toBe('true');
  retry.click();
  expect(asked).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(8000);
  await card.updateComplete;
  retry.click();
  expect(asked).toHaveBeenCalledTimes(2);
});

describe('a failed calendar’s lane in Grid', () => {
  const failed = async (time_grid = {}) =>
    mount({ view: 'grid', time_grid: { min_lane_width: 40, ...time_grid } }, new Set([ANNA]));

  it('is shaded on every day, and says why once, in its hours', async () => {
    const { all, callApi, settle } = await failed();
    expect(told(all)).toEqual(LANES);
    const days = all('.grid-day-body');
    expect(days).toHaveLength(2);
    for (const day of days) {
      const shade = [...day.querySelectorAll<HTMLElement>('.grid-lane-untold')];
      expect(shade.map((each) => each.style.getPropertyValue('--lane'))).toEqual(['0']);
    }
    expect(days[0].querySelectorAll('.grid-lane-says .fetch-error-retry')).toHaveLength(1);
    expect(days[1].querySelector('.grid-lane-says')).toBeNull();
    // Its header names it, and nothing more.
    expect(text(all('.grid-lane-heads .lane-header')[0])).toMatch(/Anna$/);
    expect(all('.grid-lane-says .lane-name')).toHaveLength(0);
    const asked = callApi.mock.calls.length;
    all('.fetch-error-retry')[0].click();
    await settle();
    expect(callApi.mock.calls.length).toBeGreaterThan(asked);
  });

  it('is named there where no header names it', async () => {
    const { all } = await failed({ lane_headers: 'never' });
    expect(all('.grid-lane-says .lane-name').map(text)).toEqual(['Anna']);
  });

  it('leaves it to the foot where the words don’t fit in the hours, or a to-do of the day stands there', async () => {
    const { card, all, settle } = await failed();
    const area = all('.content-container')[0];
    const size = { visible: 200, note: 60 };
    const sized = (name: 'clientHeight' | 'offsetHeight', of: (element: Element) => number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
        return of(this);
      });
    sized('clientHeight', (element) => (element === area ? size.visible : 0));
    sized('offsetHeight', (element) => {
      if (element.classList.contains('grid-day-body')) return 900;
      return element.parentElement?.classList.contains('grid-lane-says') ? size.note : 0;
    });
    const boxes = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    boxes.mockImplementation(function (this: Element) {
      if (this.classList.contains('grid-day-body')) return new DOMRect(0, 70, 400, 900);
      if (this.classList.contains('grid-lane-untold')) return new DOMRect(0, 70, 200, 900);
      if (this.classList.contains('todo-grid-marker')) {
        return new DOMRect(Number((this as HTMLElement).dataset.x), 300, 90, 20);
      }
      return new DOMRect(0, 0, 400, size.visible);
    });
    const redraw = async () => {
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle();
    };
    await redraw();
    expect(told(all)).toEqual(LANES);
    // 70 px of dates and 24 px from the top leave 46 of 140.
    size.visible = 140;
    await redraw();
    expect(all('.grid-lane-says')).toHaveLength(0);
    expect(all('.grid-lane-untold')).toHaveLength(2);
    expect(told(all).foot).toHaveLength(1);
    size.visible = 200;
    await redraw();
    expect(told(all)).toEqual(LANES);

    // Ben's to-do beside it, then one in it.
    const layer = all('.grid-container')[0].appendChild(document.createElement('div'));
    layer.className = 'todo-grid-day';
    layer.dataset.column = '0';
    layer.style.gridColumn = '2';
    const mark = layer.appendChild(document.createElement('button'));
    mark.className = 'todo-grid-marker';
    mark.dataset.x = '210';
    await redraw();
    expect(told(all)).toEqual(LANES);
    mark.dataset.x = '10';
    await redraw();
    expect(all('.grid-lane-says')).toHaveLength(0);
    expect(told(all).foot).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it('leaves it to the card’s foot where an earlier load still says what is on', async () => {
    const down = new Set<string>();
    const { card, all, settle } = await mount(
      { view: 'grid', time_grid: { min_lane_width: 40 } },
      down,
    );
    down.add(ANNA);
    void card.updateEvents(true);
    await settle();
    expect(all('.grid-lane-untold, .grid-lane-says')).toHaveLength(0);
    expect(told(all).foot).toHaveLength(1);
  });
});
