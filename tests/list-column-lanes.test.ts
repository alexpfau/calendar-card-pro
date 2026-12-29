import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { declarations as cssDeclarations } from './helpers/css-declarations';
import { measureInk } from './helpers/ink-canvas';
import type { PopoverRequest } from './popover-spy';
import { stripComments } from '../rollup.config.mjs';
import type * as Types from '../src/config/types';
import * as Activation from '../src/rendering/activation';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { laneInitials } from '../src/rendering/lanes';
import { cardStyles } from '../src/rendering/styles';
import { initialsOf } from '../src/todos/avatar';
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

/**
 * Calendar lanes in List and Columns (backlog item 25, #203, #201): List draws a column per lane
 * beside its dates, Columns a row per lane across its days, each lane under a header naming it.
 * The card is mounted whole and its width reported through `fitToWidth`, so the fit, the scroll,
 * the fallback and the swipe are the card's own. Grid's lanes are `grid-lanes.test.ts`; which
 * lanes there are and how wide they need to be is `lanes.test.ts`. The unit project runs in UTC.
 */

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  fitToWidth(widthPx: number): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
}

const ANNA = 'calendar.anna';
const ANNA_WORK = 'calendar.anna_work';
const BEN = 'calendar.ben';
/** Ben's lane, his profile's: a lane no entry names is its profile's. */
const BEN_LANE = 'profile:ben';
const state = (id: string, name: string) => ({
  entity_id: id,
  state: 'off',
  attributes: { friendly_name: name, supported_features: 7 },
});
const STATES = {
  [ANNA]: state(ANNA, 'Anna'),
  [ANNA_WORK]: state(ANNA_WORK, 'Anna Work'),
  [BEN]: state(BEN, 'Ben'),
};

const timed = (summary: string, day: number, from: string, to: string) => ({
  summary,
  start: { dateTime: `2026-06-${day}T${from}:00Z` },
  end: { dateTime: `2026-06-${day}T${to}:00Z` },
});
/** Dinner is on Anna's calendar and on Ben's, the event two lanes share. */
const EVENTS: Record<string, unknown[]> = {
  [ANNA]: [timed('Dentist', 17, '14:00', '15:00'), timed('Dinner', 17, '18:00', '19:00')],
  [ANNA_WORK]: [timed('Standup', 17, '11:00', '11:30')],
  [BEN]: [timed('Football', 17, '16:00', '17:00'), timed('Dinner', 17, '18:00', '19:00')],
};

/** Anna's two calendars share her lane; Ben keeps his own. */
const ENTITIES = [
  { entity: ANNA, lane: 'Anna', label: '🎒' },
  { entity: ANNA_WORK, lane: 'Anna', label: '💼' },
  BEN,
];

async function mount(config: Record<string, unknown> = {}, width = 1200) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    entities: ENTITIES,
    days_to_show: 2,
    show_empty_days: true,
    filter_duplicates: true,
    view: 'list',
    lanes: true,
    ...config,
  });
  card.hass = {
    states: STATES as unknown as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async (_method: string, path: string) => {
      const id = Object.keys(EVENTS).find((each) => path.includes(`${each}?`));
      return id ? EVENTS[id] : [];
    }),
    callService: vi.fn(),
    localize: (key: string) => key,
  } as unknown as Types.Hass;

  const dialogs: PopoverRequest[] = [];
  card.addEventListener('show-dialog', (ev) =>
    dialogs.push((ev as Event & { detail: PopoverRequest }).detail),
  );
  document.body.appendChild(card);
  await vi.waitFor(() => expect(card.shadowRoot?.textContent).toContain('Football'));
  await resize(card, width);
  return { card, dialogs };
}

async function resize(card: Card, width: number) {
  card.fitToWidth(width);
  await card.updateComplete;
  await card.updateComplete;
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);
const $$ = (card: Card, selector: string) =>
  Array.from(card.shadowRoot!.querySelectorAll<HTMLElement>(selector));
const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** Each event's title in an element, in order. */
const titles = (element: Element) =>
  Array.from(element.querySelectorAll('.event-title')).map((title) => text(title));

function pointer(target: EventTarget, type: string): void {
  const ev = new Event(type, { bubbles: true, composed: true, cancelable: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId: 1,
      button: 0,
      isPrimary: true,
      pointerType: 'mouse',
      clientX: 10,
      clientY: 10,
    }),
  );
}

/** The calendar each new-event popover opened in. */
const startedIn = (dialogs: PopoverRequest[]) =>
  dialogs
    .filter(
      ({ dialogTag, dialogParams }) =>
        dialogTag === EVENT_POPOVER_TAG && dialogParams.mode === 'new',
    )
    .map(({ dialogParams }) => dialogParams.calendarId);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a list drawing lanes', () => {
  it('draws a column per lane beside the dates, each event in its entry’s lane', async () => {
    const { card } = await mount();

    expect($$(card, '.lane-heads > .lane-header .lane-name').map(text)).toEqual(['Anna', 'Ben']);
    const [first, second] = $$(card, '.lane-matrix > .lane-day');
    expect(first.classList.contains('today')).toBe(true);
    expect(second.classList.contains('tomorrow')).toBe(true);
    // The date, then a cell per lane in the lanes' order, each placed in its own column.
    const cells = Array.from(first.querySelectorAll<HTMLElement>(':scope > .lane-cell'));
    expect(first.firstElementChild?.classList.contains('date-column')).toBe(true);
    expect(cells.map((cell) => cell.dataset.lane)).toEqual(['Anna', BEN_LANE]);
    expect(cells.map((cell) => cell.style.getPropertyValue('grid-area'))).toEqual([
      '1 / 2',
      '1 / 3',
    ]);
    // Anna's lane holds both her calendars, Ben's his own; the date is drawn once, beside them.
    expect(titles(cells[0])).toEqual(['Standup', 'Dentist', 'Dinner']);
    expect(titles(cells[1])).toEqual(['Football', 'Dinner']);
    expect(first.querySelectorAll('.lane-cell .date-column')).toHaveLength(0);
  });

  it('shows an event two lanes share in each, and merges copies only within one lane', async () => {
    const { card } = await mount();
    expect(
      $$(card, '.lane-day.today .event-title').filter((each) => text(each) === 'Dinner'),
    ).toHaveLength(2);

    // Without lanes, the same card merges the two copies into one row.
    const plain = await mount({ lanes: false });
    expect(
      $$(plain.card, '.day-table.today .event-title').filter((each) => text(each) === 'Dinner'),
    ).toHaveLength(1);
    expect($(plain.card, '.lane-matrix')).toBeNull();
  });

  it('heads a lane two calendars share by its name alone, and keeps each row’s own label', async () => {
    // A lane named in free text is shared: each calendar is a profile of its own there, so the
    // header names the lane and no row gives its label up to it (backlog item 821, A12).
    const { card } = await mount();
    const head = $$(card, '.lane-heads > .lane-header')[0];
    expect(text(head.querySelector('.lane-label'))).toBe('');
    expect(head.querySelector('.lane-initial, .ccp-avatar')).toBeNull();
    expect(text(head.querySelector('.lane-name'))).toBe('Anna');
    const anna = $$(card, '.lane-day.today > .lane-cell')[0];
    // Each row keeps its own: the emoji its calendar drew, now its profile's avatar (backlog
    // item 845).
    const avatarOf = (title: string) =>
      Array.from(anna.querySelectorAll('.event'))
        .find((event) => text(event.querySelector('.event-title')) === title)!
        .querySelector('.ccp-avatar.ccp-avatar-emoji');
    expect(text(avatarOf('Dentist'))).toBe('🎒');
    expect(text(avatarOf('Standup'))).toBe('💼');
    // Ben has no label: an older card's calendar draws no avatar (show_avatar: false, from its
    // migrate), so his header draws his initial as it did.
    expect(text($$(card, '.lane-heads > .lane-header')[1].querySelector('.lane-initial'))).toBe(
      'B',
    );
  });

  it('draws a lane’s initials as its chip does: two words give two letters (DESIGN A45, N25)', async () => {
    // Ben's calendar named "Shifts & Bookings": an older card's calendar draws no avatar, so its
    // header draws its letters, by the rule an avatar draws a name's by (`initialsOf`), which
    // skips the "&" as its chip and its filter row do.
    const { card } = await mount({
      entities: [ENTITIES[0], ENTITIES[1], { entity: BEN, name: 'Shifts & Bookings' }],
    });
    const head = $$(card, '.lane-heads > .lane-header')[1];
    expect(text(head.querySelector('.lane-name'))).toBe('Shifts & Bookings');
    const initial = head.querySelector('.lane-initial')!;
    expect(text(initial)).toBe(initialsOf('Shifts & Bookings'));
    expect(text(initial)).toBe('SB');
    expect(initial.classList.contains('lane-initial-wide')).toBe(false);
    // A name with no letter in it keeps its first character, as before.
    expect(laneInitials('2026')).toBe('2');
    // Two letters of a wide script take an avatar's smaller size.
    const { card: wide } = await mount({
      entities: [ENTITIES[0], ENTITIES[1], { entity: BEN, name: '山田 花子' }],
    });
    const han = $$(wide, '.lane-heads > .lane-header')[1].querySelector('.lane-initial')!;
    expect(text(han)).toBe('山花');
    expect(han.classList.contains('lane-initial-wide')).toBe(true);
  });

  it('keeps a lane’s letters whole and inside its circle (backlog item 894)', async () => {
    // A name with no letter keeps its first character whole: a toned emoji, a flag.
    expect(laneInitials('👍🏽')).toBe('👍🏽');
    expect(laneInitials('🇩🇪')).toBe('🇩🇪');
    // Where nothing can measure them, a wide pair keeps the stylesheet's size.
    const { card: plain } = await mount({
      entities: [ENTITIES[0], ENTITIES[1], { entity: BEN, name: 'கௌதம் மொழி' }],
    });
    const unmeasured = $$(plain, '.lane-heads > .lane-header')[1].querySelector('.lane-initial')!;
    expect(text(unmeasured)).toBe('கௌமொ');
    expect(unmeasured.hasAttribute('style')).toBe(false);
    // Each letter's ink 70 either side of its center at 100px: two reach 1.456 font sizes from
    // it, past the stylesheet's 38/44em in a 2.25em circle, 38.4 hundredths of it.
    measureInk();
    const { card } = await mount({
      entities: [ENTITIES[0], ENTITIES[1], { entity: BEN, name: 'ಝೂಮ ಮೊ' }],
    });
    const initial = $$(card, '.lane-heads > .lane-header')[1].querySelector('.lane-initial')!;
    expect(text(initial)).toBe('ಝೂಮೊ');
    expect(initial.classList.contains('lane-initial-wide')).toBe(true);
    // 45 / 1.456 = 30.9 hundredths of the circle, 0.695em, in a circle kept 2.25 of the
    // header's ems across.
    expect(initial.getAttribute('style')).toBe(
      'font-size: 0.695em; width: 3.236em; height: 3.236em',
    );
  });

  it('lays a day’s notice across the empty lanes, which a press reaches through it', async () => {
    const { card } = await mount();
    const empty = $$(card, '.lane-matrix > .lane-day')[1];
    const across = empty.querySelector('.lane-across.lane-over');
    expect(text(across)).toContain('No events');
    // The lanes stay in their places under it, empty, each the place a press there adds in.
    expect(
      Array.from(empty.querySelectorAll<HTMLElement>(':scope > .lane-cell[data-lane]')).map(
        (cell) => [
          cell.dataset.lane,
          cell.style.getPropertyValue('grid-area'),
          cell.children.length,
        ],
      ),
    ).toEqual([
      ['Anna', '1 / 2', 0],
      [BEN_LANE, '1 / 3', 0],
    ]);
  });

  it('describes each event by its day, and names whose it is itself, not twice', async () => {
    const { card } = await mount({ event_tap_action: { action: 'details' } });
    const ben = $$(card, '.lane-day.today > .lane-cell')[1];
    const button = ben.querySelector('.event-button')!;
    const [day, lane] = button.getAttribute('aria-describedby')!.split(' ');
    expect(text(card.shadowRoot!.getElementById(day))).toContain('17');
    expect(lane).toBeUndefined();
    expect(button.querySelector('.label-name')?.textContent).toBe('\u2068Ben\u2069, ');
  });

  it('starts an event pressed in a lane’s empty part in that lane’s calendar', async () => {
    const { card, dialogs } = await mount({ day_tap_action: { action: 'add-event' } });
    const [anna, ben] = $$(card, '.lane-matrix > .lane-day')[1].querySelectorAll(
      ':scope > .lane-cell[data-lane]',
    );

    pointer(ben, 'pointerdown');
    pointer(ben, 'pointerup');
    await vi.advanceTimersByTimeAsync(0);
    pointer(anna, 'pointerdown');
    pointer(anna, 'pointerup');
    await vi.advanceTimersByTimeAsync(0);

    expect(startedIn(dialogs)).toEqual([BEN, ANNA]);
  });

  it('scrolls its lanes under the dates where they no longer fit, and stops swiping then', async () => {
    // Two lanes need 24 + 45.5 + 30.5 + 2 × 112 + 12 = 336px; a fresh card enters at 352px.
    const toolbar = { show: true, navigation: true };
    const { card } = await mount({ toolbar }, 1200);
    const haCard = () => $(card, 'ha-card')!;
    const tracks = () => $(card, '.lane-matrix')!.style.gridTemplateColumns;

    expect(tracks()).toBe('max-content repeat(2, minmax(0, 1fr))');
    expect(haCard().classList.contains('lanes-scroll')).toBe(false);
    expect(haCard().classList.contains('swipe-paging')).toBe(true);
    expect($(card, '.content-container')!.hasAttribute('tabindex')).toBe(false);

    await resize(card, 260);
    expect(tracks()).toBe('max-content repeat(2, minmax(112px, 1fr))');
    expect($(card, '.lane-matrix')!.classList.contains('lane-matrix-scrolls')).toBe(true);
    expect(haCard().classList.contains('lanes-scroll')).toBe(true);
    expect(haCard().classList.contains('swipe-paging')).toBe(false);
    expect($(card, '.content-container')!.getAttribute('tabindex')).toBe('0');

    await resize(card, 1200);
    expect($(card, '.content-container')!.hasAttribute('tabindex')).toBe(false);
  });

  it('tells a scrolling matrix where its dates end and how wide the area is, for the notice', async () => {
    // The stylesheet keeps an empty day's notice beside the dates from these while the lanes
    // scroll; a test DOM lays nothing out, so the two sizes are given here.
    const measure = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('lane-corner')
        ? ({ width: 59.5, height: 20 } as DOMRect)
        : measure.call(this);
    });
    const { card } = await mount({}, 1200);
    const area = $(card, '.content-container')!;
    Object.defineProperty(area, 'clientWidth', { configurable: true, get: () => 234 });
    const pinned = () =>
      ['--calendar-card-lane-date-end', '--calendar-card-lane-room'].map((name) =>
        $(card, '.lane-matrix')!.style.getPropertyValue(name),
      );

    // Side by side nothing scrolls, and nothing is written.
    expect(pinned()).toEqual(['', '']);
    await resize(card, 260);
    expect($(card, '.lane-matrix-scrolls')).not.toBeNull();
    expect(pinned()).toEqual(['59.5px', '234px']);
    expect(text($(card, '.lane-matrix-scrolls .lane-over'))).toContain('No events');
  });

  it('keeps how it draws its lanes within the hysteresis band', async () => {
    const { card } = await mount({}, 1200);
    const scrolls = () => $(card, 'ha-card')!.classList.contains('lanes-scroll');

    await resize(card, 320);
    expect(scrolls()).toBe(false);
    await resize(card, 319);
    expect(scrolls()).toBe(true);
    await resize(card, 351);
    expect(scrolls()).toBe(true);
    await resize(card, 352);
    expect(scrolls()).toBe(false);
  });

  it('draws the plain list where its lanes no longer fit under `lanes_fallback: list`', async () => {
    const { card } = await mount({ list: { lanes_fallback: 'list' } }, 260);

    expect($(card, '.lane-matrix')).toBeNull();
    expect($(card, 'ha-card')!.classList.contains('lanes-scroll')).toBe(false);
    // A plain list again, which merges the shared dinner into one row as it always has.
    expect(
      $$(card, '.day-table.today .event-title').filter((each) => text(each) === 'Dinner'),
    ).toHaveLength(1);

    await resize(card, 1200);
    expect($(card, '.lane-matrix')).not.toBeNull();
  });

  it('merges as the plain list when that fallback’s lanes are on in `list:` alone', async () => {
    // Grouping resolves the `list:` block again, which must not turn the lanes back on there.
    const { card } = await mount(
      { lanes: false, list: { lanes: true, lanes_fallback: 'list' } },
      260,
    );

    expect($(card, '.lane-matrix')).toBeNull();
    expect(
      $$(card, '.day-table.today .event-title').filter((each) => text(each) === 'Dinner'),
    ).toHaveLength(1);
  });

  it('fits a card first measured inside the hysteresis band as a fresh one', async () => {
    // Drawn side by side before any width, a card first measured at 280px enters at 352px.
    const { card } = await mount({}, 280);
    expect($(card, 'ha-card')!.classList.contains('lanes-scroll')).toBe(true);
  });

  it('fits its lanes against the date column as drawn, not as estimated', async () => {
    // A date column drawn 148px wide needs 24 + 148 + 30.5 + 2 × 112 + 12 = 438.5px, entered at
    // 454.5px; the estimate's 336px would have drawn the lanes side by side at 400px.
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = real(element, pseudo);
      if (!element.classList.contains('date-column')) return style;
      return new Proxy(style, {
        get: (target, key) => (key === 'width' ? '148px' : Reflect.get(target, key)),
      });
    });
    const { card } = await mount({}, 400);
    expect($(card, 'ha-card')!.classList.contains('lanes-scroll')).toBe(true);
  });

  it('stops watching its date column once removed, an update still queued or not', async () => {
    const watching = new Set<object>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(element: Element) {
          if (element.classList.contains('date-column')) watching.add(this);
        }
        unobserve() {}
        disconnect() {
          watching.delete(this);
        }
      },
    );
    try {
      const { card } = await mount();
      expect(watching.size).toBe(1);
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      card.remove();
      await card.updateComplete;
      expect(watching.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('groups each lane’s events on a day under its header’s name', async () => {
    const { card } = await mount();
    const [anna, ben] = $$(card, '.lane-day.today > .lane-cell');
    for (const [cell, name] of [
      [anna, 'Anna'],
      [ben, 'Ben'],
    ] as const) {
      expect(cell.getAttribute('role')).toBe('group');
      expect(text(card.shadowRoot!.getElementById(cell.getAttribute('aria-labelledby')!))).toBe(
        name,
      );
    }
    // An empty lane holds nothing to group.
    const empty = $$(card, '.lane-matrix > .lane-day')[1].querySelector('.lane-cell[data-lane]')!;
    expect(empty.hasAttribute('role')).toBe(false);
    expect(empty.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('keeps each row’s own label in a shared lane, drawn alike, and none its calendar hides', async () => {
    const icon = 'mdi:briefcase';
    // A lane named in free text heads with its name alone (backlog item 821, A12), so no row's
    // label moves to its header, the one drawing none included.
    const skipped = await mount({
      entities: [
        { entity: ANNA, lane: 'Anna', label: icon, label_type: 'none' },
        { entity: ANNA_WORK, lane: 'Anna', label: icon },
        BEN,
      ],
    });
    const head = $$(skipped.card, '.lane-heads > .lane-header')[0];
    expect(head.querySelector('ha-icon, .lane-initial')).toBeNull();
    const cell = $$(skipped.card, '.lane-day.today > .lane-cell')[0];
    const rowOf = (title: string) =>
      Array.from(cell.querySelectorAll('.event')).find(
        (event) => text(event.querySelector('.event-title')) === title,
      )!;
    expect(rowOf('Dentist').querySelector('.calendar-label')).toBeNull();
    expect(rowOf('Standup').querySelector('ha-icon')?.getAttribute('icon')).toBe(icon);

    // A calendar drawing the value as text keeps it as text; the work calendar's stays an icon.
    const text_ = await mount({
      entities: [
        { entity: ANNA, lane: 'Anna', label: icon, label_type: 'text' },
        { entity: ANNA_WORK, lane: 'Anna', label: icon },
        BEN,
      ],
    });
    const anna = $$(text_.card, '.lane-day.today > .lane-cell')[0];
    const eventOf = (title: string) =>
      Array.from(anna.querySelectorAll('.event')).find(
        (event) => text(event.querySelector('.event-title')) === title,
      )!;
    expect(eventOf('Standup').querySelector('ha-icon')?.getAttribute('icon')).toBe(icon);
    expect(text(eventOf('Dentist').querySelector('.calendar-label'))).toBe(icon);
    expect(eventOf('Dentist').querySelector('.summary ha-icon')).toBeNull();
  });

  it('is each layout’s own: lanes in List alone, none in Columns or Month', async () => {
    const only = { lanes: false, list: { lanes: true } };
    const list = await mount(only);
    expect($(list.card, '.lane-matrix')).not.toBeNull();
    const column = await mount({ ...only, view: 'column' });
    expect($(column.card, '.column-grid')!.classList.contains('with-lanes')).toBe(false);
    // On for the card, a month still draws none: a day there has no room to divide.
    const month = await mount({ view: 'month', month: { lanes: true } });
    expect($$(month.card, '[data-lane], .lane-header')).toHaveLength(0);
  });
});

/**
 * The first week's number under lanes (backlog item 554). From Wednesday 17 June, ISO week 25,
 * a week's page runs into Monday 22, week 26, which starts on the page.
 */
describe('a list drawing lanes, its weeks numbered', () => {
  const WEEKS = {
    days_to_show: 7,
    show_week_numbers: 'iso',
    show_current_week_number: true,
    week_separator_width: '1px',
  };
  /** The matrix's children, by class, up to its first day, the lines laid over them aside. */
  const opening = (card: Card) => {
    const children = Array.from($(card, '.lane-matrix')!.children).filter(
      (child) => !child.matches('.lane-rail, .lane-rule'),
    );
    const first = children.findIndex((child) => child.classList.contains('lane-day'));
    return children.slice(0, first + 1).map((child) => child.classList[0]);
  };

  it('stands the first week’s number in the row naming the lanes, the first day right under', async () => {
    const { card } = await mount(WEEKS);

    // The row naming the lanes, the number, then the first day: no row between them.
    expect(opening(card)).toEqual(['lane-heads', 'lane-week-number', 'lane-day']);
    expect(text($(card, '.lane-matrix > .lane-week-number > .week-number'))).toBe('25');
    expect($(card, '.lane-heads .week-number')).toBeNull();
    // A week starting on the page keeps its row, its number on the week's rule.
    const rows = $$(card, '.lane-matrix > .week-row-table');
    expect(rows.map(text)).toEqual(['26']);
    expect(rows[0].nextElementSibling?.classList.contains('lane-day')).toBe(true);
    expect($$(card, '.week-number').map(text)).toEqual(['25', '26']);
  });

  it('draws none for the first week where its number is off, and none without numbers', async () => {
    const current = await mount({ ...WEEKS, show_current_week_number: false });
    expect(opening(current.card)).toEqual(['lane-heads', 'lane-day']);
    expect($$(current.card, '.week-number').map(text)).toEqual(['26']);

    const none = await mount({ ...WEEKS, show_week_numbers: null });
    expect(opening(none.card)).toEqual(['lane-heads', 'lane-day']);
    expect($$(none.card, '.week-number')).toHaveLength(0);
  });

  it('still names a first month other than today’s over the first day, the number beside the lanes', async () => {
    vi.setSystemTime(new Date('2026-05-31T10:00:00.000Z'));
    const { card } = await mount({
      ...WEEKS,
      start_date: '2026-06-17',
      show_month: false,
      month_separator_width: '2px',
      month_separator_label: true,
      toolbar: { show: false },
    });

    expect(opening(card)).toEqual([
      'lane-heads',
      'lane-week-number',
      'month-separator',
      'lane-day',
    ]);
    expect(text($(card, '.lane-matrix > .month-separator .month-separator-label'))).toBe(
      'Jun 2026',
    );
  });

  it('leaves the plain list its first week’s row, lanes off or given up', async () => {
    const plain = await mount({ ...WEEKS, lanes: false });
    const fallen = await mount({ ...WEEKS, list: { lanes_fallback: 'list' } }, 260);
    for (const { card } of [plain, fallen]) {
      expect($(card, '.lane-matrix, .lane-week-number')).toBeNull();
      expect($$(card, '.week-row-table').map(text)).toEqual(['25', '26']);
    }
  });

  it('places the number over the dates, level with the lanes’ names, exactly so', () => {
    const rules = stripComments(cardStyles.cssText);
    const norm = (value: string) =>
      value.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
    const declarations = (selector: string) => {
      const matches = [...rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
        ([, prelude]) => norm(prelude) === selector,
      );
      expect(matches, selector).toHaveLength(1);
      return Object.fromEntries(
        matches[0][2]
          .split(';')
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => {
            const colon = part.indexOf(':');
            return [part.slice(0, colon).trim(), norm(part.slice(colon + 1))];
          }),
      );
    };

    // Placed outright, so the row naming the lanes must be too, or it takes the row after; its
    // band's padding above and below the headers.
    expect(declarations('.lane-matrix > .lane-heads')).toEqual({
      'grid-row': '1',
      position: 'relative',
      isolation: 'isolate',
      'align-items': 'end',
      'padding-block':
        'var(--calendar-card-lane-band-pad-top) var(--calendar-card-lane-band-pad-bottom)',
    });
    // A date's width and inline paddings beside the lanes (`.lane-matrix > .lane-day >
    // .date-column`), and the band's padding below it, which a header's names end on.
    expect(declarations('.lane-matrix > .lane-week-number')).toEqual({
      'grid-area': '1 / 1',
      position: 'relative',
      display: 'flex',
      'align-items': 'flex-end',
      width: 'calc(var(--calendar-card-date-column-width) * var(--calendar-card-text-zoom, 1))',
      'padding-inline-start': '16px',
      'padding-inline-end': 'max(0px, calc(8px - (var(--calendar-card-lane-gap) - 1px) / 2))',
      'padding-bottom': 'var(--calendar-card-lane-band-pad-bottom)',
      'pointer-events': 'none',
    });
    expect(declarations('.lane-matrix > .lane-week-number > .week-number')).toEqual({
      // Its own size however large its font, which a flex item would otherwise give up.
      flex: 'none',
      'margin-inline': 'auto',
      'pointer-events': 'auto',
    });
    // At the start while the lanes scroll, and over a pinned row naming the lanes as it leaves.
    expect(declarations('.lane-matrix-scrolls > .lane-week-number')).toEqual({
      position: 'sticky',
      'inset-inline-start': '0',
      'z-index': '3',
    });
    expect(declarations('.lane-matrix > .lane-heads[data-pinned] + .lane-week-number')).toEqual({
      'z-index': '3',
    });
    expect(declarations('.lane-matrix > .lane-heads[data-pinned]')['z-index']).toBe('3');
  });
});

it('defines one divider spanning the laned List header above its sticky corner', () => {
  const sheet = cssDeclarations(cardStyles.cssText);
  const line = sheet.filter(
    (decl) =>
      decl.selectors.some((selector) => /\.lane-heads.*::(before|after)$/.test(selector)) &&
      decl.property === 'border-block-end',
  );
  expect(line.map(({ selectors, value }) => [selectors, value])).toEqual([
    [['.lane-matrix > .lane-heads::after'], '1px solid var(--calendar-card-lane-head-rule)'],
  ]);

  const value = (selector: string, property: string) =>
    sheet.find((decl) => decl.selectors.includes(selector) && decl.property === property)?.value;
  const header = '.lane-matrix > .lane-heads';
  const divider = line[0].selectors[0];
  expect(value(header, 'isolation')).toBe('isolate');
  expect(value(divider, 'position')).toBe('absolute');
  expect(value(divider, 'inset-inline')).toBe(value(`${header}::before`, 'inset-inline'));
  expect(Number(value(divider, 'z-index'))).toBeGreaterThan(
    Number(value('.lane-matrix-scrolls > .lane-heads > .lane-corner', 'z-index')),
  );
});

describe('columns drawing lanes', () => {
  it('takes a press on the names and their corner while the days scroll under them', async () => {
    // Crammed, the days scroll sideways under the lane names and the corner over the band
    // (backlog item 663). A press there reaches no day it covers, not even for the card's own
    // `add-event`, which walks past events; the same point on the grid reaches the day under it.
    const { card } = await mount(
      {
        view: 'column',
        days_to_show: 4,
        column: { min_days_fallback: 'cramp', min_days_to_show: 4 },
      },
      480,
    );
    expect($(card, 'ha-card')!.classList.contains('days-scroll')).toBe(true);
    const grid = $(card, '.column-grid.with-lanes')!;
    const corners = $$(card, '.column-grid > .lane-corner');
    expect(corners).toHaveLength(2);
    const [today] = $$(card, '.column-grid > .day-column');
    vi.spyOn(today, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 200,
      top: 0,
      bottom: 400,
      width: 200,
      height: 400,
    } as DOMRect);
    const at = { x: 30, y: 100 };
    // Walked past events too, as the card's own `add-event` reads a press.
    for (const throughEvents of [false, true]) {
      const hit = (element: Element) =>
        Activation.findDayHit(Activation.composedPathOf(element), null, at, throughEvents);
      expect(hit(grid)?.element).toBe(today);
      for (const element of [$(card, '.column-grid > .lane-header')!, ...corners]) {
        expect(hit(element), `${element.className} ${throughEvents}`).toBeUndefined();
      }
    }

    // With room for its days nothing scrolls, and no corner is drawn.
    await resize(card, 1200);
    expect($(card, 'ha-card')!.classList.contains('days-scroll')).toBe(false);
    expect($$(card, '.column-grid > .lane-corner')).toHaveLength(0);
  });

  it('names each lane over its days where a track would leave no room for two', async () => {
    const { card } = await mount({ view: 'column', time_format: '24' }, 390);
    const grid = $(card, '.column-grid.with-lanes')!;
    const names = () =>
      $$(card, '.column-grid > .lane-header').map((head) => [
        text(head.querySelector('.lane-name')),
        head.style.gridRow,
      ]);

    expect(grid.classList.contains('names-over')).toBe(true);
    expect(grid.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect(grid.style.gridTemplateRows).toBe('auto auto repeat(4, auto)');
    expect(names()).toEqual([
      ['Anna', '3'],
      ['Ben', '5'],
    ]);
    const [today, tomorrow] = $$(card, '.column-grid > .day-column');
    expect([today.style.gridColumn, today.style.gridRow]).toEqual(['1', '2 / span 5']);
    expect(tomorrow.style.gridColumn).toBe('2');
    const cells = Array.from(today.querySelectorAll<HTMLElement>('.lane-cell[data-lane]'));
    expect(cells.map((cell) => cell.style.getPropertyValue('grid-area'))).toEqual([
      '3 / 1',
      '5 / 1',
    ]);
    expect(titles(cells[1])).toEqual(['Football', 'Dinner']);
    expect(cells[1].getAttribute('aria-labelledby')).toBe(
      $$(card, '.lane-header .lane-name')[1].id,
    );
    // No rail, the line before the second lane over its name, and the days' rule in the cells' rows
    // alone, so it crosses no name.
    expect($$(card, '.lane-rail')).toHaveLength(0);
    expect($$(card, '.lane-rule').map((rule) => rule.style.gridRow)).toEqual(['5']);
    expect($$(card, '.column-separator').map((rule) => rule.style.gridRow)).toEqual(['4', '6']);

    // The names go back beside the days once two of them have room there, on the same elements.
    const head = $(card, '.lane-header');
    await resize(card, 420);
    expect(grid.classList.contains('names-over')).toBe(false);
    expect($(card, '.lane-header')).toBe(head);
    expect(names()).toEqual([
      ['Anna', '3'],
      ['Ben', '4'],
    ]);
    // And stay there down to the band's other end.
    await resize(card, 388);
    expect(grid.classList.contains('names-over')).toBe(false);
    await resize(card, 387);
    expect(grid.classList.contains('names-over')).toBe(true);
  });

  it('takes a press on a name over the days as one on a name beside them', async () => {
    const { card } = await mount(
      {
        view: 'column',
        days_to_show: 4,
        column: { min_days_fallback: 'cramp', min_days_to_show: 4 },
      },
      390,
    );
    expect($(card, 'ha-card')!.classList.contains('days-scroll')).toBe(true);
    expect($$(card, '.column-grid > .lane-corner')).toHaveLength(0);
    const path = Activation.composedPathOf($(card, '.column-grid.names-over > .lane-header')!);
    expect(Activation.findDayHit(path, null, { x: 30, y: 100 }, true)).toBeUndefined();
  });

  it('draws a row per lane across the days, a track at their start naming each', async () => {
    const { card } = await mount({ view: 'column' });
    const grid = $(card, '.column-grid.with-lanes')!;

    expect(grid.style.gridTemplateColumns).toBe('72px repeat(2, minmax(0, 1fr))');
    expect(grid.style.gridTemplateRows).toBe('auto auto repeat(2, auto)');
    const heads = $$(card, '.column-grid > .lane-header');
    expect(
      heads.map((head) => [text(head.querySelector('.lane-name')), head.style.gridRow]),
    ).toEqual([
      ['Anna', '3'],
      ['Ben', '4'],
    ]);
    // Each day spans its header's row and every lane's, one track past the lane track.
    const [today, tomorrow] = $$(card, '.column-grid > .day-column');
    expect([today.style.gridColumn, today.style.gridRow]).toEqual(['2', '2 / span 3']);
    expect(tomorrow.style.gridColumn).toBe('3');
    // Its events in the cell of their entry's lane, each cell in its lane's row.
    const cells = Array.from(today.querySelectorAll<HTMLElement>('.lane-cell[data-lane]'));
    expect(
      cells.map((cell) => [cell.dataset.lane, cell.style.getPropertyValue('grid-area')]),
    ).toEqual([
      ['Anna', '2 / 1'],
      [BEN_LANE, '3 / 1'],
    ]);
    expect(titles(cells[0])).toEqual(['Standup', 'Dentist', 'Dinner']);
    expect(titles(cells[1])).toEqual(['Football', 'Dinner']);
    // Each a group named by its lane's header, as a list's lane is.
    expect(
      cells.map((cell) => [
        cell.getAttribute('role'),
        text(card.shadowRoot!.getElementById(cell.getAttribute('aria-labelledby')!)),
      ]),
    ).toEqual([
      ['group', 'Anna'],
      ['group', 'Ben'],
    ]);
    // A day with nothing on keeps its lanes, its notice down them all.
    expect(text(tomorrow.querySelector('.lane-across'))).toContain('No events');
    expect(tomorrow.querySelectorAll('.lane-cell[data-lane]')).toHaveLength(2);
  });

  it('runs a day rule down every lane’s row under the band, and numbers its weeks past the track', async () => {
    const { card } = await mount({
      view: 'column',
      day_separator_width: '1px',
      show_week_numbers: 'iso',
      show_current_week_number: true,
    });
    const rule = $(card, '.column-separator-day')!;
    // From the first lane's row: the band over the dates is never crossed.
    expect([rule.style.gridColumn, rule.style.gridRow]).toEqual(['3', '3 / -1']);
    const week = $(card, '.column-week-number, .week-number')!.closest<HTMLElement>('[style]')!;
    expect(week.style.gridColumn).toBe('2');
  });

  it('draws the rule under a day’s header in the header’s row, not a lane’s', async () => {
    // Backlog item 514: each lane's cell is placed in its row, so the rule, left to
    // auto-placement, found no row free past the header's and was drawn in the last lane's. The
    // header and its rule are placed in the day's first row, the rule at its end. Placement is the
    // stylesheet's, which happy-dom does not lay out; Chromium and WebKit draw the rule where a
    // single stack of events draws it, to the pixel.
    const { card } = await mount({
      view: 'column',
      column: { day_header_separator_width: '2px' },
      day_tap_action: { action: 'none' },
    });
    const rules: CSSStyleRule[] = [];
    const walk = (list: CSSRuleList) => {
      for (const each of [...list]) {
        if ('selectorText' in each) rules.push(each as CSSStyleRule);
        if ('cssRules' in each) walk((each as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of card.shadowRoot!.adoptedStyleSheets) walk(sheet.cssRules);
    /** The last value a property takes on an element from the rules that match it. */
    const placed = (element: Element, property: string) =>
      rules
        .filter((each) => element.matches(each.selectorText))
        .map((each) => each.style.getPropertyValue(property).replace(/\s/g, ''))
        .filter(Boolean)
        .pop();
    const days = $$(card, '.column-grid.with-lanes > .day-column');
    expect(days).toHaveLength(2);
    for (const day of days) {
      const own = [...day.children].filter((child) => !child.classList.contains('column-lanes'));
      expect(own.map((child) => child.className)).toEqual([
        'column-day-header',
        'column-header-separator',
      ]);
      expect(own.map((child) => placed(child, 'grid-area'))).toEqual(['1/1', '1/1']);
      expect(placed(own[1], 'align-self')).toBe('end');
    }
  });

  it('starts an event pressed in a lane’s empty part in that lane’s calendar', async () => {
    const { card, dialogs } = await mount({
      view: 'column',
      day_tap_action: { action: 'add-event' },
    });
    const tomorrow = $$(card, '.column-grid > .day-column')[1];
    const ben = tomorrow.querySelector(`.lane-cell[data-lane="${BEN_LANE}"]`)!;

    pointer(ben, 'pointerdown');
    pointer(ben, 'pointerup');
    await vi.advanceTimersByTimeAsync(0);

    expect(startedIn(dialogs)).toEqual([BEN]);
  });
});

/**
 * The ledger's lines (backlog item 619): a line between each two lanes, the whole way through,
 * a rail before the first, and a quiet rule between two days where the card sets none.
 */
describe('the lines a layout drawing lanes rules them with', () => {
  /** Each line laid over the lanes: its kind, where it goes, and whether it is read out. */
  const lines = (card: Card, holder: string) =>
    $$(card, `${holder} > .lane-rail, ${holder} > .lane-rule`).map((line) => [
      line.className,
      line.style.gridColumn,
      line.style.gridRow,
      line.getAttribute('aria-hidden'),
    ]);

  it('rules a list’s lanes apart, the whole way down, with the rail before the first', async () => {
    const { card } = await mount();
    expect(lines(card, '.lane-matrix')).toEqual([
      ['lane-rail', '2', '', 'true'],
      ['lane-rule', '3', '', 'true'],
    ]);
    const matrix = $(card, '.lane-matrix')!.style;
    expect(matrix.getPropertyValue('--calendar-card-lane-separator-width')).toBe('1px');
    expect(matrix.getPropertyValue('--calendar-card-lane-separator-color')).toContain(
      'var(--divider-color) 75%',
    );
  });

  it('starts every line of a list a pixel up, under the divider drawn over it', async () => {
    // Lines that only met the divider's edge could round apart from it at a scale that is not
    // whole, such as Safari's pinch zoom, and leave a pixel of paper between them.
    const sheet = cssDeclarations(cardStyles.cssText);
    const value = (selector: string, property: string) =>
      sheet.find((decl) => decl.selectors.includes(selector) && decl.property === property)?.value;
    expect(value('.lane-matrix > :is(.lane-rule, .lane-rail)', 'inset-block')).toBe('-1px 0');
    // While the lanes scroll the first day's date draws the rail, a pixel up as well, under the
    // row naming the lanes, which stands over the dates for that.
    for (const first of [
      '.lane-matrix-scrolls > .lane-heads + .lane-day > .date-column::after',
      '.lane-matrix-scrolls > .lane-heads + .lane-week-number + .lane-day > .date-column::after',
    ]) {
      expect(value(first, 'inset-block-start'), first).toBe('-1px');
    }
    expect(Number(value('.lane-matrix-scrolls > .lane-heads', 'z-index'))).toBeGreaterThan(
      Number(value('.lane-matrix-scrolls > .lane-day > .date-column', 'z-index')),
    );
    // The divider is drawn over the lines because they come first.
    const { card } = await mount();
    const children = [...$(card, '.lane-matrix')!.children];
    const heads = children.findIndex((child) => child.matches('.lane-heads'));
    const ruled = children.flatMap((child, index) =>
      child.matches('.lane-rule, .lane-rail') ? [index] : [],
    );
    expect(ruled.length).toBeGreaterThan(0);
    expect(Math.max(...ruled)).toBeLessThan(heads);
  });

  it('keeps the unit a width is written in, and draws no line between lanes at zero', async () => {
    const em = await mount({ lane_separator_width: '0.1em', lane_separator_color: 'red' });
    const matrix = $(em.card, '.lane-matrix')!.style;
    expect(matrix.getPropertyValue('--calendar-card-lane-separator-width')).toBe('0.1em');
    expect(matrix.getPropertyValue('--calendar-card-lane-separator-color')).toBe('red');
    document.body.replaceChildren();

    // The rail is the frame the band and the days' rules hang on, so it stays.
    const none = await mount({ lane_separator_width: '0' });
    expect(lines(none.card, '.lane-matrix').map(([kind]) => kind)).toEqual(['lane-rail']);
  });

  it('rules a list’s days quietly where the card sets no rule, and not without lanes', async () => {
    const { card } = await mount();
    const rules = $$(card, '.lane-matrix > .separator');
    expect(rules).toHaveLength(1);
    expect(rules[0].style.borderTopWidth).toBe('1px');
    // From the attribute: happy-dom's CSSOM drops a `color-mix()` it cannot parse.
    expect(rules[0].getAttribute('style')).toContain(
      'border-top-color:color-mix(in srgb, var(--primary-text-color) 18%, var(--calendar-card-lane-paper))',
    );
    document.body.replaceChildren();

    // A card that sets a rule draws its own, and one set to zero draws none.
    const own = await mount({ day_separator_width: '3px', day_separator_color: 'red' });
    expect($$(own.card, '.lane-matrix > .separator').map((rule) => rule.style.cssText)).toEqual([
      expect.stringContaining('border-top-width: 3px'),
    ]);
    expect($(own.card, '.lane-matrix > .separator')!.style.borderTopColor).toBe('red');
    document.body.replaceChildren();
    const zero = await mount({ day_separator_width: '0px' });
    expect($$(zero.card, '.lane-matrix > .separator')).toHaveLength(0);
    document.body.replaceChildren();

    // The plain list draws none unless the card sets one, as it always has.
    const plain = await mount({ lanes: false });
    expect($$(plain.card, '.separator')).toHaveLength(0);
  });

  it('lays Columns’ band over its dates and rules its lane rows under it', async () => {
    const { card } = await mount({ view: 'column' });
    expect($$(card, '.column-grid.with-lanes > .lane-band')).toHaveLength(1);
    expect(lines(card, '.column-grid')).toEqual([
      ['lane-rail', '2', '3 / -1', 'true'],
      ['lane-rule', '1 / -1', '4', 'true'],
    ]);
    // The quiet day rule, from the first lane's row down.
    const rule = $(card, '.column-separator-day')!;
    expect([rule.style.gridColumn, rule.style.gridRow]).toEqual(['3', '3 / -1']);
    document.body.replaceChildren();

    // A week's rule too, its number in the band marking where the week starts.
    const weeks = await mount({
      view: 'column',
      days_to_show: 7,
      week_separator_width: '2px',
      show_week_numbers: 'iso',
    });
    expect($(weeks.card, '.column-separator-week')!.style.gridRow).toBe('3 / -1');
    document.body.replaceChildren();

    const none = await mount({ view: 'column', lane_separator_width: '0px' });
    expect(lines(none.card, '.column-grid').map(([kind]) => kind)).toEqual(['lane-rail']);
    document.body.replaceChildren();

    // Columns without lanes draw no band, no lines and no rule, and write none of their sizes.
    const plain = await mount({ view: 'column', lanes: false });
    expect($$(plain.card, '.lane-band, .lane-rail, .lane-rule, .column-separator-day')).toEqual([]);
    const grid = $(plain.card, '.column-grid')!.style;
    expect(grid.getPropertyValue('--calendar-card-column-gap')).toBe('');
    expect(grid.getPropertyValue('--calendar-card-lane-separator-width')).toBe('');
  });

  it('folds countdowns into the time text in list lanes like Columns, and keeps plain lists trailing', async () => {
    for (const [label, extra] of [
      ['default', { show_countdown: true }],
      ['compact', { show_countdown: true, list: { compact_events_to_show: 3 } }],
    ] as Array<[string, Record<string, unknown>]>) {
      const { card } = await mount(extra);
      const folded = $$(card, '.lane-matrix .time-text > .time-countdown > .time-countdown-words');
      expect(folded.length, label).toBeGreaterThan(0);
      expect($$(card, '.lane-matrix .time > .time-countdown'), label).toEqual([]);
      document.body.replaceChildren();
    }

    // RTL mounted from the start (Hebrew dashboard with English card language): folds inside
    // .time-text > .time-countdown > .time-countdown-words and wraps the countdown in LRM.
    const rtlCard = document.createElement('calendar-card-pro-dev') as unknown as Card;
    rtlCard.setConfig({
      entities: ENTITIES,
      days_to_show: 2,
      show_empty_days: true,
      filter_duplicates: true,
      view: 'list',
      lanes: true,
      show_countdown: true,
      language: 'en',
    });
    rtlCard.hass = {
      states: STATES as unknown as Types.Hass['states'],
      language: 'he',
      locale: { language: 'he', time_format: '24' },
      translationMetadata: { translations: { he: { isRTL: true } } },
      callApi: vi.fn(async (_method: string, path: string) => {
        const id = Object.keys(EVENTS).find((each) => path.includes(`${each}?`));
        return id ? EVENTS[id] : [];
      }),
      callService: vi.fn(),
      localize: (key: string) => key,
    } as unknown as Types.Hass;
    document.body.appendChild(rtlCard);
    await vi.waitFor(() => expect(rtlCard.shadowRoot?.textContent).toContain('Football'));
    await resize(rtlCard, 1200);
    const foldedRtl = $$(
      rtlCard,
      '.lane-matrix .time-text > .time-countdown > .time-countdown-words',
    );
    expect(foldedRtl.length).toBeGreaterThan(0);
    expect($$(rtlCard, '.lane-matrix .time > .time-countdown')).toEqual([]);
    expect(foldedRtl.every((el) => el.textContent!.startsWith('\u200E'))).toBe(true);
    document.body.replaceChildren();

    // List without lanes and lanes_fallback: 'list' keep the trailing countdown.
    const plain = await mount({ lanes: false, show_countdown: true });
    expect($$(plain.card, '.time > .time-countdown').length).toBeGreaterThan(0);
    expect($$(plain.card, '.time-text > .time-countdown')).toEqual([]);
    document.body.replaceChildren();

    const fallback = await mount({ show_countdown: true, list: { lanes_fallback: 'list' } }, 260);
    expect($$(fallback.card, '.time > .time-countdown').length).toBeGreaterThan(0);
    expect($$(fallback.card, '.time-text > .time-countdown')).toEqual([]);
    document.body.replaceChildren();
  });

  it('draws a running event’s progress bar on its own row and folds time left into the time, matching Columns', async () => {
    const runningEvents: Record<string, unknown[]> = {
      [ANNA]: [timed('Focus block', 17, '09:00', '11:30')],
      [ANNA_WORK]: [],
      [BEN]: [timed('Football', 17, '16:00', '17:00')],
    };
    const mountRunning = async (extra: Record<string, unknown>) => {
      const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
      card.setConfig({
        entities: ENTITIES,
        days_to_show: 2,
        show_empty_days: true,
        filter_duplicates: true,
        show_progress_bar: true,
        show_time_left: true,
        show_countdown: true,
        ...extra,
      });
      card.hass = {
        states: STATES as unknown as Types.Hass['states'],
        locale: { language: 'en', time_format: '24' },
        callApi: vi.fn(async (_method: string, path: string) => {
          const id = Object.keys(runningEvents).find((each) => path.includes(`${each}?`));
          return id ? runningEvents[id] : [];
        }),
        callService: vi.fn(),
        localize: (key: string) => key,
      } as unknown as Types.Hass;
      document.body.appendChild(card);
      await vi.waitFor(() => expect(card.shadowRoot?.textContent).toContain('Focus block'));
      await resize(card, 1200);
      return card;
    };

    const lanesCard = await mountRunning({ view: 'list', lanes: true });
    const laneCell = $(lanesCard, '.lane-matrix .lane-cell[data-lane="Anna"]')!;
    expect(laneCell.querySelectorAll('.time-location > .progress-bar-row')).toHaveLength(1);
    expect(laneCell.querySelectorAll('.time .progress-bar')).toHaveLength(0);
    expect(laneCell.querySelectorAll('.time-left-run')).toHaveLength(0);
    expect(
      text(
        laneCell.querySelector('.time-text > .time-countdown.time-left > .time-countdown-words'),
      ),
    ).toBe('1 hr, 30 min left');
    document.body.replaceChildren();

    const columnCard = await mountRunning({ view: 'column', lanes: true });
    const colLane = $(columnCard, '.column-grid.with-lanes .column-lanes > [data-lane="Anna"]')!;
    expect(colLane.querySelectorAll('.time-location > .progress-bar-row')).toHaveLength(1);
    expect(colLane.querySelectorAll('.time-left-run')).toHaveLength(0);
    expect(
      text(colLane.querySelector('.time-text > .time-countdown.time-left > .time-countdown-words')),
    ).toBe('1 hr, 30 min left');
    document.body.replaceChildren();

    // Plain List without lanes keeps the inline .time-left-run.
    const plainCard = await mountRunning({ view: 'list', lanes: false });
    expect($$(plainCard, '.time-location > .progress-bar-row')).toEqual([]);
    expect($$(plainCard, '.time-left-run')).toHaveLength(1);
  });
});
