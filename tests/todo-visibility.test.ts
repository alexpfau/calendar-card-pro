/**
 * Visibility conditions on to-do lists (backlog item 671): a list its own conditions hide, or the
 * calendar it follows, is off the card for that viewer, on every surface and for every write; its
 * own conditions replace its calendar's; a viewer who sees no list gets no sidebar, `◧` or To-dos
 * view, and a card of lists alone hides. Drawn on a real card with the real `todos.js`; only Home
 * Assistant is a fake.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { choiceAt } from './helpers/choice';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import { LINGER } from '../src/todos/store';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

const LISTS = {
  [CHORES]: { state: '2', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '2', attributes: { supported_features: 127, friendly_name: 'Shopping' } },
};
const CHORE_ITEMS = [pushed('b1', 'Bins out', { due: '2026-11-20' }), pushed('d1', 'Dust')];
const SHOPPING_ITEMS = [pushed('m1', 'Milk', { due: '2026-11-20' }), pushed('e1', 'Eggs')];

const BEN_ONLY = [{ condition: 'user', users: ['u-ben'] }];
const ANNA_ONLY = [{ condition: 'user', users: ['u-anna'] }];

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Home Assistant with two lists and two calendars, signed in as someone. */
function home(user = 'u-anna') {
  const fake = fakeTodoHass({ lists: LISTS });
  const calendar = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name, supported_features: 0 },
    last_changed: '2026-11-20T08:00:00Z',
  });
  const hass = {
    ...fake.hass,
    states: { ...fake.hass.states, [ANNA]: calendar(ANNA, 'Anna'), [BEN]: calendar(BEN, 'Ben') },
    user: { id: user },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

let recorder: Recorder;
/** Each popover a card asked Home Assistant to show. */
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;

beforeEach(() => {
  requests = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Mounts a card at a width, measured, `todos.js` in, both lists delivered. */
async function mount(config: Record<string, unknown>, at: Home, width = 1200): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    view: 'month',
    toolbar: { show: true, legend: 'chips' },
    ...config,
  });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, CHORE_ITEMS);
  at.fake.push(SHOPPING, SHOPPING_ITEMS);
  await settle([card]);
  return card;
}

/** Signs someone else in on the same Home Assistant. */
async function signIn(card: Card, at: Home, user: string): Promise<void> {
  card.hass = { ...at.hass, user: { id: user } } as Types.Hass;
  await settle([card]);
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** The sidebar's list blocks, by list. */
const blocks = (card: Card) =>
  $$(card, '.todo-sb-block[data-block-key^="list:"]').map((block) => block.dataset.blockKey);
/** The filter's chips, by what each hides: a profile, each calendar and list sitting under one. */
const chips = (card: Card) => $$(card, '.legend-chip').map((chip) => chip.dataset.calendar);
/**
 * The filter menu's rows, by what each hides: the To-dos view's form of the filter (708). A list's
 * profile's row is a person's, holding the list.
 */
const menuRows = (card: Card) =>
  $$(card, '.legend-menu-row:is([data-calendar], [data-person])').map(
    (row) => row.dataset.calendar ?? row.dataset.person,
  );
/** The To-dos view's board, by list name. */
const board = (card: Card) =>
  $$(card, '.todo-board-card').map((list) => list.getAttribute('aria-label'));

describe('a list under visibility conditions (671)', () => {
  it('is off the card for a viewer its own conditions hide it from, and back for one they show it to', async () => {
    const at = home('u-anna');
    const card = await mount(
      { todo_lists: [CHORES, { entity: SHOPPING, visibility: BEN_ONLY }] },
      at,
    );
    expect(blocks(card)).toEqual([`list:${CHORES}`]);
    expect(chips(card)).toEqual(['profile:anna', 'profile:chores']);
    await press(card, '[data-view="todos"]');
    expect(board(card)).toEqual(['Chores']);
    expect($$(card, '.todo-rail-row').map((row) => row.dataset.at)).toEqual([`list:${CHORES}`]);

    await signIn(card, at, 'u-ben');
    expect(board(card)).toEqual(['Chores', 'Shopping']);
    // A profile holding one list alone is drawn in the menu as that list, by the list's id.
    expect(menuRows(card)).toEqual(['profile:anna', CHORES, SHOPPING]);
  });

  it('follows the conditions of the calendar it belongs to, which its own replace', async () => {
    const at = home('u-anna');
    const card = await mount(
      {
        entities: [ANNA, { entity: BEN, visibility: BEN_ONLY }],
        todo_lists: [
          { entity: CHORES, link_calendar: BEN },
          { entity: SHOPPING, link_calendar: BEN, visibility: ANNA_ONLY },
        ],
      },
      at,
    );
    // Chores follows Ben's calendar, hidden from Anna; Shopping's own conditions show it to her.
    expect(blocks(card)).toEqual([`list:${SHOPPING}`]);
    await signIn(card, at, 'u-ben');
    expect(blocks(card)).toEqual([`list:${CHORES}`]);
  });

  it('leaves a viewer who sees no list a calendar: no sidebar, ◧ or To-dos, until one shows', async () => {
    const at = home('u-anna');
    const card = await mount(
      {
        todo_lists: [
          { entity: CHORES, visibility: BEN_ONLY },
          { entity: SHOPPING, visibility: BEN_ONLY },
        ],
      },
      at,
    );
    expect($(card, '.todo-sidebar')).toBeNull();
    expect($(card, '.todos-button')).toBeNull();
    expect($(card, '[data-view="todos"]')).toBeNull();
    // One calendar is all she sees, which leaves the filter nothing to choose between.
    expect(chips(card)).toEqual([]);

    await signIn(card, at, 'u-ben');
    expect($(card, '.todo-sidebar')).not.toBeNull();
    expect($(card, '.todos-button')).not.toBeNull();
    expect($(card, '[data-view="todos"]')).not.toBeNull();
    expect(chips(card)).toContain('profile:anna');
  });

  it.each([true, false])(
    'hands focus back to the calendar when the last list hides (switcher: %s)',
    async (switcher) => {
      const at = home('u-ben');
      const card = await mount(
        {
          todo_lists: [{ entity: CHORES, visibility: BEN_ONLY }],
          toolbar: { show: switcher, view_switcher: switcher },
        },
        at,
      );
      await press(card, '[data-view="todos"]');
      const control = $(card, '.todo-view-surface .todo-rail-row')!;
      control.focus();
      expect(card.shadowRoot!.activeElement).toBe(control);
      await signIn(card, at, 'u-anna');
      expect($(card, '.todo-view-surface')).toBeNull();
      expect($(card, '[data-view="todos"]')).toBeNull();
      const selected = $(card, '.view-switcher-segment[aria-pressed="true"]');
      expect(Boolean(selected)).toBe(switcher);
      expect(card.shadowRoot!.activeElement).toBe(switcher ? selected : $(card, 'ha-card'));
      if (!switcher) {
        // A tab stop while it holds focus, and none once focus leaves it: a negative tabindex on
        // ha-card, a shadow host, would take every control in the card out of the Tab order.
        expect($(card, 'ha-card')?.getAttribute('tabindex')).toBe('0');
        $(card, 'ha-card')!.blur();
        expect($(card, 'ha-card')?.hasAttribute('tabindex')).toBe(false);

        // Taken off the page while it holds focus, where WebKit fires no blur, it gives the stop
        // up too, so the card is not a stop of its own once it is back.
        $(card, 'ha-card')!.focus();
        expect($(card, 'ha-card')?.getAttribute('tabindex')).toBe('0');
        const blur = vi.spyOn($(card, 'ha-card')!, 'dispatchEvent').mockReturnValue(true);
        card.remove();
        blur.mockRestore();
        expect($(card, 'ha-card')?.hasAttribute('tabindex')).toBe(false);
      }
    },
  );

  it('keeps every control of a card with lists in the Tab order', async () => {
    // Chromium and WebKit leave out of the Tab order everything slotted into a shadow host whose
    // tabindex is negative, and ha-card is one, so the card's own carries none.
    const card = await mount({ todo_lists: [CHORES] }, home('u-anna'));
    expect($(card, '.todo-sb-row, .todo-body, .view-switcher-segment')).not.toBeNull();
    expect($(card, 'ha-card')?.hasAttribute('tabindex')).toBe(false);
  });

  it('hides a card of lists alone whose every list its conditions hide', async () => {
    const at = home('u-anna');
    const card = await mount(
      { entities: [], todo_lists: [{ entity: CHORES, visibility: BEN_ONLY }], title: 'Chores' },
      at,
    );
    expect(card.hidden).toBe(true);
    await signIn(card, at, 'u-ben');
    expect(card.hidden).toBe(false);
  });

  it('sends no check-off to a list its conditions hid while the check-off was held', async () => {
    const at = home('u-ben');
    const card = await mount(
      { todo_lists: [CHORES, { entity: SHOPPING, visibility: BEN_ONLY }] },
      at,
    );
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    await press(card, `[data-key="${CSS.escape(`uid\n${SHOPPING}\ne1`)}"] input`);
    await signIn(card, at, 'u-anna');
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
  });

  it('draws no lane of its own for a list its conditions hide, and its to-dos in it once shown', async () => {
    const at = home('u-anna');
    const card = await mount(
      {
        view: 'list',
        lanes: true,
        todo_lists: [CHORES, { entity: SHOPPING, lane: 'Errands', visibility: BEN_ONLY }],
      },
      at,
    );
    const lanes = () => [...new Set($$(card, '[data-lane]').map((lane) => lane.dataset.lane))];
    expect(lanes()).not.toContain('Errands');
    // Nothing draws it, so it is not subscribed, and nothing of it is kept for the next page.
    expect(at.fake.of(SHOPPING)).toHaveLength(0);
    await signIn(card, at, 'u-ben');
    expect(lanes()).toContain('Errands');
    // Shown, it is subscribed, and draws what Home Assistant sends.
    expect(at.fake.of(SHOPPING)).toHaveLength(1);
    at.fake.push(SHOPPING, SHOPPING_ITEMS);
    await settle([card]);
    // Its to-dos too, not only the lane's head: the lane was the configuration's all along.
    const cells = $$(card, '.lane-cell[data-lane="Errands"]').map((cell) => cell.textContent!);
    expect(cells.some((cell) => cell.includes('Milk'))).toBe(true);
  });

  it('draws a list shown again within its linger, not loading', async () => {
    const at = home('u-ben');
    const card = await mount(
      {
        view: 'list',
        lanes: true,
        todo_lists: [CHORES, { entity: SHOPPING, lane: 'Errands', visibility: BEN_ONLY }],
      },
      at,
    );
    const errands = () =>
      $$(card, '.lane-cell[data-lane="Errands"]')
        .map((cell) => cell.textContent!)
        .join(' ');
    expect(errands()).toContain('Milk');
    await signIn(card, at, 'u-anna');
    expect(errands()).not.toContain('Milk');
    // Shown again before the page let the list go: its subscription is live and pushes nothing.
    vi.advanceTimersByTime(LINGER - 1000);
    // In the very draw that shows it again, not one after.
    const drawn: string[] = [];
    const updated = (card as unknown as { updated(c: Map<string, unknown>): void }).updated.bind(
      card,
    );
    (card as unknown as { updated(c: Map<string, unknown>): void }).updated = (changed) => {
      drawn.push(errands());
      updated(changed);
    };
    await signIn(card, at, 'u-ben');
    expect(drawn[0]).toContain('Milk');
    expect(errands()).toContain('Milk');
    expect(at.fake.of(SHOPPING)).toHaveLength(1);
  });

  it('draws a list shown again that another card holds, not loading', async () => {
    const at = home('u-anna');
    const config = (visibility?: unknown) => ({
      view: 'list',
      lanes: true,
      todo_lists: [
        CHORES,
        { entity: SHOPPING, lane: 'Errands', ...(visibility ? { visibility } : {}) },
      ],
    });
    const other = await mount(config(), at);
    const card = await mount(config(BEN_ONLY), at);
    const errands = (of: Card) =>
      $$(of, '.lane-cell[data-lane="Errands"]')
        .map((cell) => cell.textContent!)
        .join(' ');
    expect(errands(other)).toContain('Milk');
    expect(errands(card)).not.toContain('Milk');

    await signIn(card, at, 'u-ben');
    expect(errands(card)).toContain('Milk');
    expect(at.fake.of(SHOPPING)).toHaveLength(1);
  });

  it('takes up a list a condition shows between a late todos.js and the card’s next draw', async () => {
    const at = home('u-anna');
    // Hidden until 10:30, which comes while todos.js is still on its way, the hold long over.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const load = vi.mocked(Loader.loadTodos);
    const real = load.getMockImplementation()!;
    load.mockImplementationOnce((url: string) => gate.then(() => real(url)) as never);
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      view: 'list',
      lanes: true,
      todo_lists: [
        CHORES,
        { entity: SHOPPING, lane: 'Errands', visibility: [{ condition: 'time', after: '10:30' }] },
      ],
    });
    card.hass = at.hass;
    document.body.appendChild(card);
    await settle([]);
    vi.advanceTimersByTime(Constants.TIMING.FIRST_PAINT_HOLD);
    await settle([card]);
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    vi.setSystemTime(new Date('2026-11-20T10:31:00Z'));
    release();
    await Promise.allSettled(load.mock.results.map((result) => result.value));
    await settle([card]);

    expect(at.fake.of(SHOPPING)).toHaveLength(1);
    at.fake.push(SHOPPING, SHOPPING_ITEMS);
    await settle([card]);
    const errands = $$(card, '.lane-cell[data-lane="Errands"]').map((cell) => cell.textContent!);
    expect(errands.join(' ')).toContain('Milk');
  });

  it('tells an open add form a list the viewer’s conditions now hide', async () => {
    const at = home('u-ben');
    const card = await mount(
      { todo_lists: [CHORES, { entity: SHOPPING, visibility: BEN_ONLY }] },
      at,
    );
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    // A list adds in its tile's add row; its (i) carries the draft to the form (backlog item 848).
    const row = `[data-group="board:${CHORES}"] .todo-add-row`;
    $(card, `${row} .todo-add-field`)!.dispatchEvent(
      new FocusEvent('focusin', { bubbles: true, composed: true }),
    );
    await settle([card]);
    await press(card, `${row} .todo-add-info`);
    const request = requests[requests.length - 1];
    const dialog = document.createElement(request.dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    dialog.hass = at.hass;
    dialog.showDialog(request.dialogParams);
    document.body.appendChild(dialog);
    await settle([dialog, card]);
    const options = () => choiceAt(dialog.shadowRoot!, '.cell.calendar')?.keys ?? [];
    expect(options()).toEqual([CHORES, SHOPPING]);
    await signIn(card, at, 'u-anna');
    await settle([dialog, card]);
    expect(options()).toEqual([CHORES]);
  });

  it('shows every list while the card is being edited', async () => {
    const at = home('u-anna');
    const card = await mount(
      { todo_lists: [CHORES, { entity: SHOPPING, visibility: BEN_ONLY }] },
      at,
    );
    (card as unknown as { editMode: boolean }).editMode = true;
    await settle([card]);
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
  });
});
