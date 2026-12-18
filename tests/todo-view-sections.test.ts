/**
 * The To-dos view's sections (backlog item 720), with the real `todos.js` behind the card's own
 * loader: a to-do's notes under its title, Scheduled's near days with their dates, the rest of the
 * month, months and years with a small heading per day, and Completed by when each to-do was
 * completed, with its Remove Completed Items fold. Only Home Assistant is a fake. Where a day
 * falls in a real zone is `todo-destinations.dst.test.ts`'s.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { todoStyles } from '../src/todos/styles';
import { dayHeading, dayHeadingParts } from '../src/todos/text';
import { PAGE_ROWS, firstFutureHeading } from '../src/todos/view';
import { CARD_LANGUAGES } from '../src/translations/language-codes';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Chores keeps dates, times and notes; Shopping keeps none, as many providers do. */
const LISTS = {
  [CHORES]: { state: '4', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '2', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};

/** Friday, November 20, 2026, 10:00 UTC, the suite's zone. */
const NOW = '2026-11-20T10:00:00Z';

const NOTES = 'Bring the long hose\nAsk Ben for the key';

/** Open to-dos across Scheduled's sections. */
const OPEN = [
  pushed('w1', 'Water the plants', { due: '2026-11-19' }),
  pushed('b1', 'Bins out', { due: '2026-11-20' }),
  pushed('v1', 'Vacuum', { due: '2026-11-24', description: NOTES }),
  pushed('l1', 'Fix the gate', { due: '2026-11-27' }),
  pushed('l2', 'Book the vet', { due: '2026-11-30T09:00:00Z' }),
  pushed('m1', 'Order firewood', { due: '2026-12-03' }),
  pushed('j1', 'Renew the permit', { due: '2027-01-09' }),
  pushed('y1', 'Check the roof', { due: '2029-03-01' }),
  pushed('d1', 'Dust the shelves', { description: '  Top shelf first  \n' }),
];

/** Completed to-dos across Completed's sections. */
const DONE = [
  pushed('c1', 'Wrap the presents', { status: 'completed', completed: '2026-11-20T08:00:00Z' }),
  pushed('c2', 'Fix the bike light', { status: 'completed', completed: '2026-11-18T19:30:00Z' }),
  pushed('c3', 'Return the books', { status: 'completed', completed: '2026-11-05T10:15:00Z' }),
  pushed('c4', 'Buy winter tires', { status: 'completed', completed: '2026-10-01T16:00:00Z' }),
  pushed('c5', 'File the papers', { status: 'completed', completed: '2024-06-01T12:00:00Z' }),
  pushed('c6', 'Sort the photos', { status: 'completed' }),
];

const SHOPPING_ITEMS = [
  pushed('m1', 'Milk'),
  pushed('k1', 'Butter', { status: 'completed' }),
  pushed('k2', 'Coffee', { status: 'completed' }),
];

/** Home Assistant with two lists and one calendar. */
function home() {
  const fake = fakeTodoHass({ lists: LISTS });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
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

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

/**
 * Mounts a card measured at a width, `todos.js` in and both lists delivered, then opens the To-dos
 * view on a destination.
 */
async function mount(
  at: Home,
  destination: string,
  items: { chores?: unknown[]; shopping?: unknown[]; config?: Record<string, unknown> } = {},
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: [CHORES, SHOPPING],
    view: 'month',
    toolbar: { show: true },
    ...items.config,
  });
  card.hass = at.hass;
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, items.chores ?? [...OPEN, ...DONE]);
  at.fake.push(SHOPPING, items.shopping ?? SHOPPING_ITEMS);
  await settle([card]);
  await press(card, '[data-view="todos"]');
  await press(card, `.todo-rail [data-at="${destination}"]`);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

/** Presses something and lets the card draw. */
async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** The text of the element, its whitespace collapsed. */
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

/** A row by its list and uid. */
const row = (card: Card, list: string, uid: string) =>
  $(card, `[data-key="${CSS.escape(`uid\n${list}\n${uid}`)}"]`);

/**
 * A gathered row's list and line: the list it names after its title (backlog item 821), then what
 * the line under its title says.
 */
const lineOf = (element: Element) =>
  [
    text(element.querySelector('.todo-source')),
    text(element.querySelector('.todo-meta-due, .todo-meta:not(.todo-meta-sourced)')),
  ]
    .filter(Boolean)
    .join(' · ');

/** Each section's heading, then its days' small headings, in order. */
const outline = (card: Card) =>
  $$(card, '.todo-pane-body section.todo-group:not(.todo-clear-menu)').map((section) => [
    text(section.querySelector(':scope > h3')),
    ...[...section.querySelectorAll(':scope > .todo-day > h4')].map(text),
  ]);

describe('a to-do’s notes', () => {
  it('show under its title and before its line, as its description says them', async () => {
    const card = await mount(home(), 'scheduled');
    const vacuum = row(card, CHORES, 'v1')!;
    const notes = vacuum.querySelector('.todo-notes')!;
    // The writer's line breaks are kept: the stylesheet draws them (`pre-line`).
    expect(notes.textContent).toBe(NOTES);
    // After the title, which has its line to itself (backlog item 821).
    expect(notes.previousElementSibling!.classList.contains('todo-title')).toBe(true);
    // Before the line that names its list: its day is the heading's, so the source is the line.
    const line = notes.nextElementSibling!;
    expect(line.classList.contains('todo-meta')).toBe(true);
    expect(line.querySelector('.todo-meta-due')).toBeNull();
    expect(text(line.querySelector(':scope > .todo-source .todo-source-name'))).toBe('Chores');
    expect(line.nextElementSibling).toBeNull();
    // Read with the row: after its due and list, on both of its controls.
    for (const control of vacuum.querySelectorAll('.todo-ring, .todo-body')) {
      expect(control.getAttribute('aria-describedby')!.split(' ')).toContain(notes.id);
    }
    // A row without notes keeps the description it had.
    const gate = row(card, CHORES, 'l1')!;
    expect(gate.querySelector('.todo-notes')).toBeNull();
    expect(gate.querySelector('.todo-ring')!.getAttribute('aria-describedby')).toMatch(/-about$/);
  });

  it('show on a list’s page, trimmed, and on the board in a line or two (backlog item 755)', async () => {
    const at = home();
    const card = await mount(at, `list:${CHORES}`);
    expect(text(row(card, CHORES, 'd1')!.querySelector('.todo-notes'))).toBe('Top shelf first');
    expect(row(card, CHORES, 'd1')!.querySelector('.todo-notes')!.textContent).toBe(
      'Top shelf first',
    );
    await press(card, '.todo-rail [data-at="all"]');
    expect($$(card, '.todo-board-card [data-key]').length).toBeGreaterThan(0);
    const notes = $$(card, '.todo-board-card .todo-notes');
    expect(notes.length).toBeGreaterThan(0);
    for (const each of notes) {
      expect(each.classList.contains('todo-note-lines')).toBe(true);
      const lines = each.querySelectorAll('.todo-note-line');
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.length).toBeLessThanOrEqual(2);
    }
  });

  it('show nowhere under `show_notes: false`, nor in the sidebar', async () => {
    const off = await mount(home(), 'scheduled', { config: { todos: { show_notes: false } } });
    expect($(off, '.todo-notes')).toBeNull();
    expect(
      row(off, CHORES, 'v1')!.querySelector('.todo-ring')!.getAttribute('aria-describedby'),
    ).toMatch(/-about$/);
    off.remove();
    const card = await mount(home(), 'scheduled');
    await press(card, '.view-switcher-segment[data-view="month"]');
    expect($$(card, '.todo-sb [data-key]').length).toBeGreaterThan(0);
    expect($(card, '.todo-notes')).toBeNull();
  });

  it('stop at eight lines, the eighth ending in an ellipsis', () => {
    const source = todoStyles(css).cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = /\.todo-notes\s*\{([^}]*)\}/.exec(source)![1];
    expect(rule).toMatch(/-webkit-line-clamp:\s*8;/);
    expect(rule).toMatch(/(^|[^-])line-clamp:\s*8;/);
    expect(rule).toMatch(/-webkit-box-orient:\s*vertical;/);
    expect(rule).toMatch(/white-space:\s*pre-line;/);
  });
});

describe('Scheduled’s sections', () => {
  it('heads each near day with its date, then the rest of the month, months and years', async () => {
    const card = await mount(home(), 'scheduled');
    expect(outline(card)).toEqual([
      ['Overdue'],
      ['Today Nov 20'],
      ['Tuesday Nov 24'],
      ['Later This Month', 'Fri, Nov 27', 'Mon, Nov 30'],
      ['December', 'Thu, Dec 3'],
      ['January 2027', 'Sat, Jan 9'],
      ['2029', 'Thu, Mar 1'],
    ]);
    // Every row group is a day's, wherever its day is drawn.
    expect($$(card, '.todo-pane-body [data-group]').map((each) => each.dataset.group)).toEqual([
      'scheduled:overdue',
      'scheduled:day:2026-11-20',
      'scheduled:day:2026-11-24',
      'scheduled:day:2026-11-27',
      'scheduled:day:2026-11-30',
      'scheduled:day:2026-12-03',
      'scheduled:day:2027-01-09',
      'scheduled:day:2029-03-01',
    ]);
    // The day is the heading's, so a row says its list and its time.
    expect(lineOf(row(card, CHORES, 'l2')!)).toBe('Chores · 9:00');
    expect(lineOf(row(card, CHORES, 'm1')!)).toBe('Chores');
    expect(text(firstFutureHeading(card.shadowRoot!, Date.parse(NOW)))).toBe('Tuesday Nov 24');
  });

  it('draws no Later This Month where the week runs into the next month', async () => {
    vi.setSystemTime(new Date('2026-11-28T10:00:00Z'));
    const card = await mount(home(), 'scheduled', {
      chores: [
        pushed('a1', 'Sweep', { due: '2026-12-04' }),
        pushed('a2', 'Mop', { due: '2026-12-05' }),
        pushed('a3', 'Dust', { due: '2026-12-28' }),
      ],
      shopping: [],
    });
    expect(outline(card)).toEqual([['Friday Dec 4'], ['December', 'Sat, Dec 5', 'Mon, Dec 28']]);
  });

  it('pages each day of a longer section on its own', async () => {
    const many = Array.from({ length: PAGE_ROWS + 1 }, (_, at) =>
      pushed(`g${at}`, `Chore ${at}`, { due: '2026-11-27' }),
    );
    const card = await mount(home(), 'scheduled', { chores: many, shopping: [] });
    const day = '[data-group="scheduled:day:2026-11-27"]';
    expect($$(card, `${day} [data-key]`)).toHaveLength(PAGE_ROWS);
    expect(text($(card, `${day} .todo-more`))).toBe('+1 more');
    await press(card, `${day} .todo-more`);
    expect($$(card, `${day} [data-key]`)).toHaveLength(PAGE_ROWS + 1);
  });
});

describe('Completed by date', () => {
  it('sections by when each was completed, newest first, then those with no time', async () => {
    const card = await mount(home(), 'completed');
    expect(outline(card)).toEqual([
      ['Today Nov 20'],
      ['Previous 7 Days', 'Wed Nov 18'],
      ['Previous 30 Days', 'Thu Nov 5'],
      ['October', 'Thu Oct 1'],
      ['2024', 'Sat Jun 1'],
      ['No Completion Date'],
    ]);
    // Several lists' rows meet, so each names its list, and its time where it has one; those
    // with no time keep the lists' order, then each list's own.
    expect(lineOf(row(card, CHORES, 'c2')!)).toBe('Chores · 19:30');
    const none = $(card, '[data-group="completed:none"]')!;
    expect(
      [...none.querySelectorAll<HTMLElement>('[data-key]')].map((each) =>
        text(each.querySelector('.todo-title')),
      ),
    ).toEqual(['Sort the photos', 'Butter', 'Coffee']);
    expect(lineOf(none.querySelector('[data-key]')!)).toBe('Chores');
  });

  it('draws its sections as Reminders does: larger headings, a rule above each later section and day (DESIGN A31)', async () => {
    const card = await mount(home(), 'completed');
    const sections = $$(card, '.todo-pane-body section.todo-group:not(.todo-clear-menu)');
    expect(sections.length).toBe(6);
    for (const each of sections) expect(each.classList.contains('todo-done-group')).toBe(true);
    // The look is Completed's; Scheduled keeps its own.
    card.remove();
    const scheduled = await mount(home(), 'scheduled');
    expect($(scheduled, '.todo-done-group')).toBeNull();
    const all = declarations(todoStyles(css).cssText);
    const value = (selector: string, property: string) =>
      all.find((each) => each.selectors.includes(selector) && each.property === property)?.value;
    const px = (length: string | undefined) => Number(/^(\d+)px$/.exec(length ?? '')?.[1]);
    // A section's heading larger than a day's, which keeps its size.
    expect(px(value('.todo-done-group > .todo-group-heading', 'font-size'))).toBeGreaterThan(
      px(value('.todo-group-heading', 'font-size')),
    );
    expect(value('.todo-day-heading', 'font-size')).toBe('13px');
    // In the text's own color, where a day's heading keeps the quieter gray (DESIGN A44).
    expect(value('.todo-done-group > .todo-group-heading', 'color')).toBe(
      'var(--primary-text-color)',
    );
    expect(value('.todo-day-heading', 'color')).toBe('var(--secondary-text-color)');
    // Its first day sits right under it, as Reminders' does.
    expect(
      value(
        '.todo-done-group > .todo-group-heading + .todo-day > .todo-day-heading',
        'padding-block-start',
      ),
    ).toBe('0');
    // A thicker rule above a section after the first, a thin one above a day after a section's
    // first, and none between a heading and its first day: only those two selectors draw one.
    const section = '.todo-done-group + .todo-done-group::before';
    const day = '.todo-done-group .todo-day + .todo-day::before';
    expect(value(section, 'border-block-start-width')).toBe('2px');
    expect(value(day, 'border-block-start-width')).toBeUndefined();
    for (const rule of [section, day]) {
      // A border, which forced colors draw, as they would not a background.
      expect(value(rule, 'border-block-start')).toBe(
        '1px solid var(--divider-color, rgba(0, 0, 0, 0.12))',
      );
      expect(value(rule, 'content')).toBe("''");
      expect(value(rule, 'margin-inline-start')).toBe('var(--todo-edge)');
    }
    expect(
      [
        ...new Set(
          all
            .filter((each) => /todo-done-group/.test(each.selectors.join()))
            .flatMap((each) => each.selectors),
        ),
      ]
        .filter((each) => each.includes('::before'))
        .sort(),
    ).toEqual([section, day].sort());
  });

  it.each([
    ['en', 'Wed', ' Nov 18', 'Wed Nov 18'],
    ['de', 'Mi.', ' 18. Nov.', 'Mi. 18. Nov.'],
    ['he', 'יום ד׳', ' 18 בנוב׳', 'יום ד׳ 18 בנוב׳'],
  ])(
    'draws a day heading in %s with its weekday bold, its date regular and no comma (DESIGN A31)',
    async (language, weekday, after, whole) => {
      const card = await mount(home(), 'completed', { config: { language } });
      const heading = $(card, '.todo-done-group .todo-day > h4')!;
      expect(heading.classList.contains('todo-day-weekday')).toBe(true);
      // The weekday alone in its own element, the date after it as plain text, no comma between.
      const bold = heading.querySelector(':scope > .todo-weekday')!;
      expect(bold.textContent).toBe(weekday);
      expect(heading.lastChild?.nodeType).toBe(Node.TEXT_NODE);
      expect(
        heading.textContent!.slice(heading.textContent!.indexOf(weekday) + weekday.length),
      ).toBe(after);
      expect(text(heading)).toBe(whole);
      expect(heading.textContent).not.toMatch(/[,،]/u);
      // Bold for the weekday, regular for the rest of the heading.
      const all = declarations(todoStyles(css).cssText);
      const weight = (selector: string) =>
        all.find((each) => each.selectors.includes(selector) && each.property === 'font-weight')
          ?.value;
      expect(weight('.todo-day-weekday')).toBe('400');
      expect(weight('.todo-weekday')).toBe('600');
      // Scheduled keeps its own form.
      card.remove();
      const scheduled = await mount(home(), 'scheduled', { config: { language } });
      expect($(scheduled, '.todo-weekday')).toBeNull();
    },
  );

  it('sets a day heading’s weekday apart, its comma gone, in every card language (DESIGN A31)', () => {
    const key = 'day:2026-12-09';
    expect(dayHeadingParts(key, 'en')).toEqual({ before: '', weekday: 'Wed', after: ' Dec 9' });
    expect(dayHeadingParts(key, 'en-gb')).toEqual({ before: '', weekday: 'Wed', after: ' 9 Dec' });
    expect(dayHeadingParts(key, 'de')).toEqual({ before: '', weekday: 'Mi.', after: ' 9. Dez.' });
    // The weekday last, and inside its brackets, where the language puts it there.
    expect(dayHeadingParts(key, 'ja')).toEqual({ before: '12月9日(', weekday: '水', after: ')' });
    // Lower case first letters go up as the whole heading's do.
    expect(dayHeadingParts(key, 'fr').weekday).toBe('Mer.');
    const bare = (words: string) => words.replace(/[\s,،，]/gu, '');
    for (const language of CARD_LANGUAGES) {
      const { before, weekday, after } = dayHeadingParts(key, language);
      expect(weekday, language).not.toBe('');
      // No comma left beside the weekday, and nothing else lost or added.
      expect(before, language).not.toMatch(/[,،，]\s*$/u);
      expect(after, language).not.toMatch(/^\s*[,،，]/u);
      expect(bare(`${before}${weekday}${after}`), language).toBe(bare(dayHeading(key, language)));
    }
  });

  it('keeps seven days back in Previous 7 Days and thirty in Previous 30 Days', async () => {
    const done = (uid: string, completed: string) =>
      pushed(uid, uid, { status: 'completed', completed });
    const card = await mount(home(), 'completed', {
      chores: [
        done('d1', '2026-11-19T09:00:00Z'),
        done('d7', '2026-11-13T09:00:00Z'),
        done('d8', '2026-11-12T09:00:00Z'),
        done('d30', '2026-10-21T09:00:00Z'),
        done('d31', '2026-10-20T09:00:00Z'),
        done('y1', '2025-12-31T09:00:00Z'),
        done('y2', '2024-12-31T09:00:00Z'),
      ],
      shopping: [],
    });
    expect(outline(card)).toEqual([
      ['Previous 7 Days', 'Thu Nov 19', 'Fri Nov 13'],
      ['Previous 30 Days', 'Thu Nov 12', 'Wed Oct 21'],
      ['October', 'Tue Oct 20'],
      ['December 2025', 'Wed Dec 31'],
      ['2024', 'Tue Dec 31'],
    ]);
  });

  it('groups by list as before where no list gives a time', async () => {
    const card = await mount(home(), 'completed', {
      chores: [...OPEN, pushed('c6', 'Sort the photos', { status: 'completed' })],
    });
    expect($$(card, 'section[data-group^="completed:"]').map((each) => each.dataset.group)).toEqual(
      [`completed:${CHORES}`, `completed:${SHOPPING}`],
    );
    expect($(card, '.todo-clear-menu')).toBeNull();
    expect($$(card, '.todo-clear')).toHaveLength(2);
  });

  it('removes a list’s completed to-dos from a fold naming each list, all of its sections', async () => {
    const card = await mount(home(), 'completed');
    const fold = '.todo-clear-menu .todo-fold';
    expect($(card, fold)!.getAttribute('aria-expanded')).toBe('false');
    expect(text($(card, fold))).toBe('Remove completed items');
    expect($(card, '.todo-clear')).toBeNull();
    await press(card, fold);
    expect($(card, fold)!.getAttribute('aria-expanded')).toBe('true');
    expect($$(card, '.todo-clear-menu .todo-group-head').map(text)).toEqual([
      'Chores 6 Clear',
      'Shopping 2 Clear',
    ]);
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    // Every completed to-do of the list, whatever section it sits in.
    expect(text($(card, '.todo-confirm'))).toContain(
      '6 items will be permanently removed from the to-do list.',
    );
    expect(text($(card, '.todo-confirm b'))).toBe('Remove completed items? Chores');
    await press(card, '.todo-confirm-cancel');
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBe($(card, `.todo-clear[data-list="${CHORES}"]`));
  });

  it('hands focus to the fold where the list of a focused Clear leaves it', async () => {
    const at = home();
    const shopping = [
      ...SHOPPING_ITEMS,
      pushed('k3', 'Tea', { status: 'completed', completed: '2026-11-19T09:00:00Z' }),
    ];
    const card = await mount(at, 'completed', { shopping });
    await press(card, '.todo-clear-menu .todo-fold');
    $(card, `.todo-clear[data-list="${CHORES}"]`)!.focus();
    // Chores' completed to-dos go elsewhere: its Clear goes with them, never becoming Shopping's.
    at.fake.push(CHORES, OPEN);
    await settle([card]);
    expect($(card, `.todo-clear[data-list="${CHORES}"]`)).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe($(card, '.todo-clear-menu .todo-fold'));
  });

  it('keeps a run’s progress under the fold, closed or once its list is empty', async () => {
    const at = home();
    const card = await mount(at, 'completed');
    await press(card, '.todo-clear-menu .todo-fold');
    await press(card, `.todo-clear[data-list="${SHOPPING}"]`);
    await press(card, '.todo-danger');
    at.fake.calls[0].resolve(null);
    at.fake.push(SHOPPING, [SHOPPING_ITEMS[0], SHOPPING_ITEMS[2]]);
    await settle([card]);
    at.fake.calls[1].resolve(null);
    at.fake.push(SHOPPING, [SHOPPING_ITEMS[0]]);
    await settle([card]);
    // Shopping holds nothing completed now, and its result stays.
    expect($(card, `.todo-clear[data-list="${SHOPPING}"]`)).toBeNull();
    expect(text($(card, '.todo-clear-menu .todo-progress'))).toBe('Removed 2 of 2');
    // The fold closes on a press: the result keeps its place, the lists' Clears go.
    await press(card, '.todo-clear-menu .todo-fold');
    expect($(card, '.todo-clear-menu .todo-fold')!.getAttribute('aria-expanded')).toBe('false');
    expect($(card, '.todo-clear')).toBeNull();
    expect(text($(card, '.todo-clear-menu .todo-progress'))).toBe('Removed 2 of 2');
  });

  it('dates a completion ahead of the device’s clock, under today', async () => {
    const card = await mount(home(), 'completed', {
      chores: [
        pushed('f1', 'Water the roses', { status: 'completed', completed: '2026-11-21T08:00:00Z' }),
      ],
      shopping: [],
    });
    expect(outline(card)).toEqual([['Today Nov 20']]);
    expect(lineOf(row(card, CHORES, 'f1')!)).toBe('Chores · Nov 21, 8:00');
  });

  /** Chores with one to-do completed at a time, Shopping's with none, as many providers give. */
  const ONE_TIMED = [...OPEN, DONE[0]];

  it.each([
    ['the last list with times', SHOPPING_ITEMS, `section[data-group="completed:${SHOPPING}"]`],
    ['the only list', [pushed('m1', 'Milk')], '.todo-empty'],
  ])('keeps a run’s line where its list was %s', async (_, shopping, after) => {
    const at = home();
    const card = await mount(at, 'completed', { chores: ONE_TIMED, shopping });
    await press(card, '.todo-clear-menu .todo-fold');
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    await press(card, '.todo-danger');
    at.fake.calls[0].resolve(null);
    at.fake.push(CHORES, OPEN);
    await settle([card]);
    // Completed draws by list, or nothing completed: the run's line stays all the same.
    expect($(card, after)).not.toBeNull();
    expect(text($(card, '.todo-progress'))).toBe('Removed 1 of 1');
  });

  it('hands focus to the title where a focused Clear’s list leaves the last times', async () => {
    const at = home();
    const card = await mount(at, 'completed', { chores: ONE_TIMED });
    await press(card, '.todo-clear-menu .todo-fold');
    $(card, `.todo-clear[data-list="${CHORES}"]`)!.focus();
    at.fake.push(CHORES, OPEN);
    await settle([card]);
    expect($(card, '.todo-clear-menu')).toBeNull();
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
  });

  it('ends a confirmation whose list empties, focus to the fold, and asks no more', async () => {
    const at = home();
    const shopping = [
      pushed('m1', 'Milk'),
      pushed('k3', 'Tea', { status: 'completed', completed: '2026-11-19T09:00:00Z' }),
    ];
    const card = await mount(at, 'completed', { shopping });
    await press(card, '.todo-clear-menu .todo-fold');
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-confirm-cancel')).toBe(true);
    at.fake.push(CHORES, OPEN);
    await settle([card]);
    expect($(card, '.todo-confirm')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe($(card, '.todo-clear-menu .todo-fold'));
    // A to-do completed there later brings back no confirmation of the old count.
    at.fake.push(CHORES, [...OPEN, DONE[1]]);
    await settle([card]);
    expect($(card, '.todo-confirm')).toBeNull();
    expect(at.fake.calls).toEqual([]);
  });

  it('closes a confirmation with the fold, and Cancel hands focus back to its Clear', async () => {
    const card = await mount(home(), 'completed');
    const fold = '.todo-clear-menu .todo-fold';
    await press(card, fold);
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    await press(card, fold);
    expect($(card, fold)!.getAttribute('aria-expanded')).toBe('false');
    expect($(card, '.todo-confirm')).toBeNull();
    await press(card, fold);
    expect($(card, fold)!.getAttribute('aria-expanded')).toBe('true');
    expect($(card, '.todo-confirm')).toBeNull();
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    await press(card, '.todo-confirm-cancel');
    expect(card.shadowRoot!.activeElement).toBe($(card, `.todo-clear[data-list="${CHORES}"]`));
  });

  it('keeps focus on a confirmation as Completed turns to dates, and Cancel hands it to its Clear', async () => {
    const at = home();
    const card = await mount(at, 'completed', {
      chores: [...OPEN, DONE[5]],
      shopping: [pushed('m1', 'Milk')],
    });
    expect($(card, '.todo-clear-menu')).toBeNull();
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    // Shopping completes a to-do at a time: Completed now draws by date, the confirmation in the
    // fold it opens.
    at.fake.push(SHOPPING, [
      pushed('m1', 'Milk'),
      pushed('k3', 'Tea', { status: 'completed', completed: '2026-11-19T09:00:00Z' }),
    ]);
    await settle([card]);
    expect($(card, '.todo-clear-menu .todo-confirm')).not.toBeNull();
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-confirm-cancel')).toBe(true);
    await press(card, '.todo-confirm-cancel');
    expect($(card, '.todo-clear-menu .todo-fold')!.getAttribute('aria-expanded')).toBe('true');
    expect(card.shadowRoot!.activeElement).toBe($(card, `.todo-clear[data-list="${CHORES}"]`));
  });

  it('keeps focus on a confirmation as Completed turns from dates to lists', async () => {
    const at = home();
    const card = await mount(at, 'completed', { chores: [...OPEN, DONE[0]] });
    await press(card, '.todo-clear-menu .todo-fold');
    await press(card, `.todo-clear[data-list="${SHOPPING}"]`);
    // Chores' one time leaves: Completed draws by list, Shopping's confirmation in its group.
    at.fake.push(CHORES, OPEN);
    await settle([card]);
    expect($(card, '.todo-clear-menu')).toBeNull();
    expect($(card, `[data-group="completed:${SHOPPING}"] .todo-confirm`)).not.toBeNull();
    expect(card.shadowRoot!.activeElement?.classList.contains('todo-confirm-cancel')).toBe(true);
  });

  it('keeps a run’s line beside a list still loading', async () => {
    const at = home();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: [CHORES, SHOPPING],
      view: 'month',
      toolbar: { show: true },
    });
    card.hass = at.hass;
    document.body.appendChild(card);
    await settle([card]);
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((each) => each.value));
    await settle([card]);
    // Shopping has not answered yet.
    at.fake.push(CHORES, [...OPEN, DONE[5]]);
    await settle([card]);
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="completed"]');
    await press(card, `.todo-clear[data-list="${CHORES}"]`);
    await press(card, '.todo-danger');
    // The removal's push lands before Home Assistant's reply to it.
    at.fake.push(CHORES, OPEN);
    await settle([card]);
    at.fake.calls[0].resolve(null);
    await settle([card]);
    expect(text($(card, '.todo-progress'))).toBe('Removed 1 of 1');
  });
});
