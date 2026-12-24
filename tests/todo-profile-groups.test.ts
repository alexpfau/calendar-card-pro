/**
 * Several lists under one profile (backlog item 821): the grouping rule the sidebar and the To-dos
 * view's rail share, one queue for a profile's lists in the sidebar, each row naming its source
 * list after its title, rows naming profiles where the lists of several meet, and a profile's
 * overview in the To-dos view. The model is tested pure; the surfaces in a card with the real
 * `todos.js`, Home Assistant faked. Friday, November 20, 2026, 10:00 UTC.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import type { ListModel, RowModel } from '../src/todos/model';
import { type GroupProfile, groupProfiles, keptWidth } from '../src/todos/profile-groups';
import {
  floorOf,
  listBlocks,
  mergedRows,
  pickRows,
  profileTotals,
} from '../src/todos/sidebar-model';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const profile = (id: string, lists: string[]): GroupProfile => ({ id, name: id, lists });

describe('the grouping rule (A11)', () => {
  it('groups a profile with two visible lists where another profile has one', () => {
    const groups = groupProfiles(
      [profile('anna', ['todo.a1', 'todo.a2']), profile('ben', ['todo.b'])],
      new Set(['todo.a1', 'todo.a2', 'todo.b']),
    );
    expect([...groups.grouped]).toEqual([['anna', ['todo.a1', 'todo.a2']]]);
    expect(groups.meets).toBe(true);
  });

  it('keeps a lone profile flat, as the café whose one profile holds every list', () => {
    const groups = groupProfiles(
      [profile('cafe', ['todo.cafe', 'todo.groceries'])],
      new Set(['todo.cafe', 'todo.groceries']),
    );
    expect(groups.grouped.size).toBe(0);
    expect(groups.meets).toBe(false);
  });

  it('counts only the lists the viewer may see', () => {
    const profiles = [profile('anna', ['todo.a1', 'todo.a2']), profile('ben', ['todo.b'])];
    // One of Anna's two hidden: nothing left to separate.
    expect(groupProfiles(profiles, new Set(['todo.a1', 'todo.b'])).grouped.size).toBe(0);
    // Ben's one hidden: Anna alone.
    expect(groupProfiles(profiles, new Set(['todo.a1', 'todo.a2'])).grouped.size).toBe(0);
  });

  it('leaves a list with the first profile that names it', () => {
    const groups = groupProfiles(
      [profile('anna', ['todo.a1', 'todo.a2']), profile('ben', ['todo.a2', 'todo.b'])],
      new Set(['todo.a1', 'todo.a2', 'todo.b']),
    );
    expect(groups.ownerOf.get('todo.a2')?.id).toBe('anna');
    expect(groups.grouped.has('ben')).toBe(false);
  });
});

/** A row as the model holds it, due on a date, at a time, or never. */
function row(listId: string, uid: string, due?: string, overdue = false, index = 0): RowModel {
  const parsed = due
    ? due.includes('T')
      ? { kind: 'datetime' as const, at: Date.parse(due) }
      : {
          kind: 'date' as const,
          y: Number(due.slice(0, 4)),
          m: Number(due.slice(5, 7)),
          d: Number(due.slice(8, 10)),
        }
    : { kind: 'none' as const };
  return {
    key: `uid\n${listId}\n${uid}`,
    listId,
    item: { uid, summary: uid, due: parsed, providerIndex: index } as RowModel['item'],
    done: false,
    due: { overdue, dueToday: false, dueSoon: false } as RowModel['due'],
    checkable: true,
  };
}

/** A list holding rows. */
const list = (id: string, rows: RowModel[], extra: Partial<ListModel> = {}): ListModel =>
  ({
    id,
    name: id,
    status: 'ready',
    available: true,
    rows,
    openCount: rows.length,
    overdueCount: rows.filter((each) => each.due.overdue).length,
    ...extra,
  }) as unknown as ListModel;

describe("a profile's queue", () => {
  const work = list('todo.work', [
    row('todo.work', 'w-undated-1', undefined, false, 0),
    row('todo.work', 'w-timed', '2026-11-22T09:00:00Z', false, 1),
    row('todo.work', 'w-undated-2', undefined, false, 2),
  ]);
  const errands = list('todo.errands', [
    row('todo.errands', 'e-old', '2026-11-10', true, 0),
    row('todo.errands', 'e-undated', undefined, false, 1),
    row('todo.errands', 'e-date', '2026-11-22', false, 2),
    row('todo.errands', 'e-older', '2026-11-05', true, 3),
  ]);

  it('puts overdue first, oldest first, a date before a time, then each list undated in its own order', () => {
    expect(mergedRows([work, errands]).map((each) => each.item.uid)).toEqual([
      'e-older',
      'e-old',
      'e-date',
      'w-timed',
      'w-undated-1',
      'w-undated-2',
      'e-undated',
    ]);
  });

  it('keeps every list in view at its floor, then takes the queue in order', () => {
    const rows = mergedRows([work, errands]);
    // Errands' dated rows lead the queue; Work keeps one row of its own all the same.
    expect(pickRows(rows, 1, 2).map((each) => each.item.uid)).toEqual(['e-older', 'w-timed']);
    expect(pickRows(rows, 1, 3).map((each) => each.item.uid)).toEqual([
      'e-older',
      'e-old',
      'w-timed',
    ]);
    expect(pickRows(rows, 2, 4).map((each) => each.item.uid)).toEqual([
      'e-older',
      'e-old',
      'w-timed',
      'w-undated-1',
    ]);
    expect(pickRows(rows, 1, 99)).toHaveLength(rows.length);
  });

  it('draws one block where its first list is, counted together, and floors each list', () => {
    const ben = list('todo.ben', [row('todo.ben', 'b')]);
    const anna = profile('anna', ['todo.work', 'todo.errands']);
    const blocks = listBlocks([work, ben, errands], (id) =>
      anna.lists.includes(id) ? anna : undefined,
    );
    expect(blocks.map((block) => block.key)).toEqual(['profile:anna', 'list:todo.ben']);
    expect(blocks[0].count).toBe(7);
    expect(blocks[0].lists?.map((each) => each.id)).toEqual(['todo.work', 'todo.errands']);
    expect(floorOf(blocks[0], 1)).toBe(2);
    expect(floorOf(blocks[0], 3)).toBe(6);
    expect(floorOf(blocks[1], 3)).toBe(1);
  });

  it('counts "12+" while a list loads, and says which list failed', () => {
    const loading = list('todo.loading', [], { status: 'loading', available: true });
    const failed = list('todo.failed', [], { status: 'failed', available: true });
    const anna = profile('anna', ['todo.work', 'todo.loading', 'todo.failed']);
    const [block] = listBlocks([work, loading, failed], () => anna);
    expect(block.partial).toBe(true);
    expect(block.count).toBe(3);
    expect(block.failures?.map((each) => each.id)).toEqual(['todo.failed']);
    expect(block.status).toBeUndefined();
  });

  it('says why a list draws nothing, on a line of its own or once where every list says it', () => {
    const old = list('todo.old', [], { status: 'needsVersion', available: true });
    const unset = list('todo.unset', [], { status: 'notSetUp', available: true });
    const anna = profile('anna', ['todo.work', 'todo.old']);
    const [mixed] = listBlocks([work, old], () => anna);
    expect(mixed.failures?.map((each) => each.id)).toEqual(['todo.old']);
    const [alike] = listBlocks([old, { ...old, id: 'todo.old2' } as ListModel], () => anna);
    expect(alike.status).toBe('needsVersion');
    expect(alike.failures).toBeUndefined();
    const [differ] = listBlocks([old, unset], () => anna);
    expect(differ.status).toBeUndefined();
    expect(differ.failures?.map((each) => each.id)).toEqual(['todo.old', 'todo.unset']);
    // Gone from Home Assistant, or kept from its last snapshot: Unavailable, on its own line.
    const gone = list('todo.gone', [], { status: 'notFound', available: false });
    const stale = list('todo.stale', [row('todo.stale', 's')], { available: false });
    const [held] = listBlocks([work, gone, stale], () => anna);
    expect(held.failures?.map((each) => each.id)).toEqual(['todo.gone', 'todo.stale']);
  });

  it('counts a failed list holding an old snapshot nowhere, on every surface alike', () => {
    const failed = list('todo.failed', [row('todo.failed', 'f', '2026-11-10', true)], {
      status: 'failed',
      available: true,
    });
    expect(profileTotals([work, failed])).toEqual({ count: 3, overdue: 0, partial: true });
    expect(profileTotals([work, errands])).toEqual({ count: 7, overdue: 2, partial: false });
  });
});

// -------------------------------------------------------------------------------------------------
// The surfaces, in a card
// -------------------------------------------------------------------------------------------------

const ANNA = 'calendar.anna';
const WORK = 'todo.work';
const ERRANDS = 'todo.errands';
const BEN = 'todo.ben';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

const LISTS = {
  [WORK]: { state: '2', attributes: { supported_features: 127, friendly_name: 'Work' } },
  [ERRANDS]: { state: '2', attributes: { supported_features: 127, friendly_name: 'Errands' } },
  [BEN]: { state: '1', attributes: { supported_features: 127, friendly_name: 'Ben' } },
};

/** Anna's calendar and two lists, and Ben's one list, as profiles. */
const FAMILY = {
  view: 'month',
  toolbar: { show: true },
  config_version: 7,
  entities: undefined,
  profiles: [
    {
      id: 'anna',
      name: 'Anna',
      color: '#e91e63',
      calendars: [ANNA],
      todo_lists: [{ entity: WORK, label: '💼' }, { entity: ERRANDS }],
    },
    { id: 'ben', name: 'Ben', color: '#2196f3', todo_lists: [{ entity: BEN }] },
  ],
  todos: { sidebar: 'open', sidebar_mode: 'lists' },
};

const frames = { request: window.requestAnimationFrame, cancel: window.cancelAnimationFrame };
let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  window.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
  window.requestAnimationFrame = frames.request;
  window.cancelAnimationFrame = frames.cancel;
});

/** The last mounted card's Home Assistant, which pushes a list's items to it. */
let lastFake: ReturnType<typeof fakeTodoHass> | undefined;
const pushedTo = (listId: string, items: ReturnType<typeof pushed>[]) =>
  lastFake!.push(listId, items);

/** Mounts a card, `todos.js` in, every list delivered. */
async function mount(
  config: Record<string, unknown>,
  workItems = [pushed('w1', 'Slides'), pushed('w2', 'Report', { due: '2026-11-21' })],
  errandsLoad = true,
  benItems = [pushed('b1', 'Bike', { due: '2026-11-20' })],
): Promise<Card> {
  const fake = fakeTodoHass({ lists: LISTS });
  lastFake = fake;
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
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass;
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  fake.push(WORK, workItems);
  if (errandsLoad) {
    fake.push(ERRANDS, [pushed('e1', 'Stamps'), pushed('e2', 'Pharmacy', { due: '2026-11-19' })]);
  }
  fake.push(BEN, benItems);
  await settle([card]);
  return card;
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

/** Hands the sidebar's observer its sizes, room for every row, and lets it commit them. */
async function measure(card: Card, room = 200, faces = 0): Promise<void> {
  const tell = (selector: string, inline: number, block: number) => {
    for (const element of $$(card, selector)) deliverWidth(element, inline, block);
  };
  tell('.todo-sb', 320, 900);
  tell('.todo-sb-scroll', 304, 800);
  tell('[data-measure="head"]', 304, 45);
  tell('[data-measure="row"]', 304, 44);
  tell('[data-measure="row2"]', 304, 60);
  tell('[data-measure="status"]', 304, 44);
  tell('[data-measure="more"]', 304, 28);
  tell('[data-measure="room"]', room, 20);
  tell('.todo-sb-due', 50, 18);
  tell('.todo-sb-due-long', 50, 18);
  tell('.todo-sb-source', 60, 18);
  if (faces) tell('[data-measure="faces"]', faces, 18);
  await vi.advanceTimersByTimeAsync(20);
  await settle([card]);
}

describe('the sidebar with several lists under one profile', () => {
  it("draws Anna's lists as one block, each row naming its list after its title", async () => {
    const card = await mount(FAMILY);
    await measure(card, 400);
    expect($$(card, '.todo-sb-scroll > .todo-sb-block').map((b) => b.dataset.blockKey)).toEqual([
      'profile:anna',
      `list:${BEN}`,
    ]);
    const anna = $(card, '[data-block-key="profile:anna"]')!;
    expect(text(anna.querySelector('.todo-sb-head .todo-list-name'))).toBe('Anna');
    expect(anna.querySelector('.todo-sb-head .ccp-avatar')).not.toBeNull();
    const rows = [...anna.querySelectorAll<HTMLElement>('.todo-rows > .todo-row')];
    expect(rows.map((each) => text(each.querySelector('.todo-title')))).toEqual([
      'Pharmacy',
      'Report',
      'Slides',
      'Stamps',
    ]);
    expect(rows.map((each) => text(each.querySelector('.todo-source')))).toEqual([
      'Errands',
      '💼Work',
      '💼Work',
      'Errands',
    ]);
    // The source follows the title on its line, before the due.
    const line = rows[0].querySelector('.todo-title-line')!;
    expect([...line.children].map((each) => each.className)).toEqual(['todo-title', 'todo-source']);
    // Each list's undated rows are a run of their own, so they reorder as a list's do; the dated
    // rows are the block's own group, so they drag onto another list.
    expect(
      [...anna.querySelectorAll<HTMLElement>('.todo-rows[data-group]')].map(
        (each) => each.dataset.group,
      ),
    ).toEqual(['profile:anna', `list:${WORK}`, `list:${ERRANDS}`]);
    // A flat block names its list in its header, and its rows name nothing.
    expect($(card, `[data-block-key="list:${BEN}"] .todo-source`)).toBeNull();
  });

  it('colors a profile’s "+N more" and its whole header in its color (A22)', async () => {
    const card = await mount(FAMILY);
    await measure(card);
    for (const element of $$(card, '.todo-sb-scroll')) deliverWidth(element, 304, 150);
    await vi.advanceTimersByTimeAsync(20);
    await settle([card]);
    const more = $(card, '[data-block-key="profile:anna"] > button.todo-sb-more')!;
    expect(text(more)).toMatch(/^\+\d+ more$/);
    const ring = more.style.getPropertyValue('--calendar-card-todo-ring');
    expect(ring).not.toBe('');
    // The route's chevron and washes, and the +'s, read it from their own buttons, as a list's do.
    for (const part of ['.todo-list-name', 'button.todo-route', '.todo-add-to']) {
      const element = $(card, `[data-block-key="profile:anna"] .todo-sb-head ${part}`)!;
      expect(element.style.getPropertyValue('--calendar-card-todo-ring'), part).toBe(ring);
    }
  });

  it("takes two lines where a title would lose its room beside its list's name, naming it in full under it", async () => {
    const card = await mount(FAMILY);
    const work = () =>
      $$(card, '[data-block-key="profile:anna"] .todo-row').find(
        (each) => text(each.querySelector('.todo-title')) === 'Slides',
      )!;
    // 400 - 50 due - 8 - 60 source - 6 = 276: one line, the name beside the title.
    await measure(card, 400);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    expect(work().querySelector('.todo-title-line > .todo-source')).not.toBeNull();
    expect(text(work().querySelector('.todo-source-name'))).toBe('Work');
    // 200 - 50 - 8 - 60 - 6 = 76, under the 110 a title keeps: two lines, the list under the title
    // after the due, its name in full (DESIGN A45, N5). Before, the title kept its line and a
    // label stood in for the name.
    await measure(card, 200);
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    expect(work().querySelector('.todo-title-line')).toBeNull();
    expect(work().querySelector('.todo-meta.todo-meta-sourced > .todo-source')).not.toBeNull();
    expect(text(work().querySelector('.todo-source-name'))).toBe('Work');
    expect(work().querySelector('.todo-source .todo-label .todo-visually-hidden')).toBeNull();
    // 180 - 50 - 8 = 122 would have kept one line while the source did not count.
    await measure(card, 180);
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    // With room, one line again.
    await measure(card, 400);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
  });

  it('keeps an overdue day under a two-line title only where the whole line holds it beside the name', async () => {
    const card = await mount(FAMILY);
    const overdue = () =>
      text($(card, '[data-block-key="profile:anna"] .todo-row .todo-overdue-word'));
    // 200 - 50 long word - 8 - 60 source - 6 = 76 to spare: the day stays.
    await measure(card, 200);
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    expect(overdue()).toMatch(/^Overdue, \S/);
    // 100 leaves the line 24 short: the day gives way, so the list keeps its name.
    await measure(card, 100);
    expect(overdue()).toBe('Overdue');
  });

  it('counts the widest run of faces a one-line row draws, and takes two lines where they leave the title short', async () => {
    const assigned = [
      pushed('b1', 'Bike', { due: '2026-11-20', description: 'CCP-META/1: assignee=anna,ben' }),
      pushed('b2', 'Pump', { description: 'CCP-META/1: assignee=anna' }),
    ];
    const card = await mount(FAMILY, undefined, true, assigned);
    // The probe holds the run with the most faces, Anna's and Ben's.
    const probe = $(card, '[data-measure="faces"]')!;
    expect(probe.querySelectorAll('.todo-face')).toHaveLength(2);
    // 400 - 50 - 8 - 60 - 6 - 40 faces - 8 = 228: one line, the faces before the due.
    await measure(card, 400, 40);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    expect($(card, `[data-block-key="list:${BEN}"] .todo-faces-due`)).not.toBeNull();
    // 260 - 50 - 8 - 60 - 6 = 136 keeps one line without them, 88 with them: two lines, the faces
    // first on the line under the title, which keeps its whole line (N5).
    await measure(card, 260, 40);
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    const bike = $(card, `[data-block-key="list:${BEN}"] .todo-row`)!;
    expect(bike.querySelector('.todo-faces-end, .todo-faces-due')).toBeNull();
    const below = bike.querySelector('.todo-text > .todo-meta-line')!;
    expect(below.firstElementChild?.classList.contains('todo-faces-below')).toBe(true);
    expect(below.querySelector('.todo-meta')).not.toBeNull();
    // Nobody assigned any more: the probe leaves, the sidebar reads its sizes again without being
    // resized, and the rows take one line again.
    pushedTo(BEN, [pushed('b1', 'Bike', { due: '2026-11-20' }), pushed('b2', 'Pump')]);
    await settle([card]);
    expect($(card, '[data-measure="faces"]')).toBeNull();
    await vi.advanceTimersByTimeAsync(20);
    await settle([card]);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
  });

  it('keeps about four characters of a longer source name, and all of a shorter one (DESIGN A26)', async () => {
    const card = await mount(FAMILY);
    await measure(card, 400);
    const named = (title: string) =>
      $$(card, '[data-block-key="profile:anna"] .todo-row')
        .find((each) => text(each.querySelector('.todo-title')) === title)!
        .querySelector('.todo-source-name')!;
    expect(named('Stamps').classList.contains('todo-source-keep')).toBe(true);
    expect(named('Slides').classList.contains('todo-source-keep')).toBe(false);
    // Sized by its first four characters and the ellipsis, a wide character a whole em.
    expect(named('Stamps').getAttribute('style')).toBe('--todo-source-keep:3.2em');
    expect([
      keptWidth('Errands'),
      keptWidth('家庭の用事リスト'),
      keptWidth('Bills'),
      keptWidth('Errand'),
      keptWidth('Work'),
    ]).toEqual(['3.2em', '4.8em', '', '3.2em', '']);
    // On the title's line the source asks for what it holds that cannot give way: its label, a
    // short name whole, and about four characters of a longer one, one line, cut anywhere.
    const rules = declarations(todoStyles(css).cssText)
      .filter((d) => d.selectors.some((each) => each.startsWith('.todo-title-line > .todo-source')))
      .map((d) => [d.selectors.join(), d.property, d.value]);
    expect(rules).toEqual([
      ['.todo-title-line > .todo-source', 'min-inline-size', 'auto'],
      ['.todo-title-line > .todo-source > .todo-source-keep', 'display', '-webkit-box'],
      ['.todo-title-line > .todo-source > .todo-source-keep', '-webkit-box-orient', 'vertical'],
      ['.todo-title-line > .todo-source > .todo-source-keep', '-webkit-line-clamp', '1'],
      [
        '.todo-title-line > .todo-source > .todo-source-keep',
        'min-inline-size',
        'var(--todo-source-keep, 3.2em)',
      ],
      ['.todo-title-line > .todo-source > .todo-source-keep', 'white-space', 'normal'],
      ['.todo-title-line > .todo-source > .todo-source-keep', 'word-break', 'break-all'],
    ]);
  });

  it("draws no avatar for a profile that writes none, and both letters at a source's size", async () => {
    const none = await mount({
      ...FAMILY,
      profiles: [{ ...FAMILY.profiles[0], avatar: 'none' }, FAMILY.profiles[1]],
    });
    expect($(none, '[data-block-key="profile:anna"] .todo-sb-head .ccp-avatar')).toBeNull();
    none.remove();
    const two = await mount({
      ...FAMILY,
      profiles: [{ ...FAMILY.profiles[0], name: 'Anna Lee' }, FAMILY.profiles[1]],
      todos: { sidebar: 'open', sidebar_mode: 'today' },
    });
    const avatars = $$(two, '.todo-sb-scroll .todo-source .ccp-avatar');
    expect(avatars.length).toBeGreaterThan(0);
    for (const each of avatars) expect(text(each)).toBe('AL');
  });

  it("opens Anna's overview from her header", async () => {
    const card = await mount(FAMILY);
    $(card, '[data-block-key="profile:anna"] .todo-sb-head .todo-route')!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(400);
    await settle([card]);
    expect(text($(card, '#todo-pane-title'))).toContain('Anna');
    expect($$(card, '.todo-board-card').map((each) => each.dataset.group)).toEqual([
      `board:${WORK}`,
      `board:${ERRANDS}`,
    ]);
    // The title carries Anna's avatar; her cards under it carry none of their own.
    expect($(card, '#todo-pane-title .ccp-avatar')).not.toBeNull();
    expect($(card, '.todo-board-card .ccp-avatar')).toBeNull();
  });

  it('draws a lone profile with two lists flat, naming no source', async () => {
    const card = await mount({
      ...FAMILY,
      profiles: [
        {
          id: 'anna',
          name: 'Anna',
          calendars: [ANNA],
          todo_lists: [{ entity: WORK }, { entity: ERRANDS }],
        },
      ],
    });
    expect($$(card, '.todo-sb-scroll > .todo-sb-block').map((b) => b.dataset.blockKey)).toEqual([
      `list:${WORK}`,
      `list:${ERRANDS}`,
    ]);
    expect($(card, '.todo-source')).toBeNull();
  });

  it('names each list in full under a narrow Today row’s title', async () => {
    const card = await mount({ ...FAMILY, todos: { sidebar: 'open', sidebar_mode: 'today' } });
    await measure(card, 150);
    // The source has the line under the title, so no label stands in for a list's name there, as
    // one does beside a title in Lists mode.
    const sources = $$(card, '.todo-sb-scroll .todo-row .todo-source');
    const work = sources.find((each) => text(each.querySelector('.todo-source-name')) === 'Work');
    expect(work?.querySelector('.ccp-avatar')).not.toBeNull();
    expect(work?.querySelector('.todo-label')).toBeNull();
    expect(work?.parentElement?.classList.contains('todo-meta')).toBe(true);
    expect(
      sources.some((each) => text(each.querySelector('.todo-source-name')) === 'Errands'),
    ).toBe(true);
  });

  it("names each row's profile and list in Today mode, where profiles meet", async () => {
    const card = await mount({ ...FAMILY, todos: { sidebar: 'open', sidebar_mode: 'today' } });
    const rows = $$(card, '.todo-sb-scroll .todo-rows > .todo-row');
    expect(rows.length).toBeGreaterThan(0);
    for (const each of rows) {
      const source = each.querySelector('.todo-source')!;
      // Anna's avatar leads her lists; Ben's one list, named as he is, says him already.
      const list = text(source.querySelector('.todo-source-name, .todo-visually-hidden'));
      expect(!!source.querySelector('.ccp-avatar'), list).toBe(list !== 'Ben');
      // The line under the title names it once, after its due, which does not repeat it.
      expect(source.parentElement!.classList.contains('todo-meta')).toBe(true);
      expect(text(each.querySelector('.todo-meta-due') ?? null) ?? '').not.toContain(
        text(source.querySelector('.todo-source-name')),
      );
    }
  });
});

describe('the To-dos view with several lists under one profile', () => {
  it('draws Anna as a group in My Lists, its lists under it, folding apart from her row', async () => {
    const card = await mount({ ...FAMILY, view: 'todos' });
    const rail = $(card, '.todo-rail');
    if (!rail) return expect.unreachable('the rail is drawn');
    expect(rail.querySelector<HTMLElement>('.todo-rail-group-row')?.dataset.at).toBe(
      'profile:anna',
    );
    expect(
      [...rail.querySelectorAll<HTMLElement>('.todo-rail-children .todo-rail-row')].map(
        (each) => each.dataset.at,
      ),
    ).toEqual([`list:${WORK}`, `list:${ERRANDS}`]);
    // Anna's avatar heads her group once; her lists under it carry their own marks alone.
    expect(rail.querySelector('.todo-rail-group-row .ccp-avatar')).not.toBeNull();
    expect(rail.querySelector('.todo-rail-children .ccp-avatar')).toBeNull();
    expect(rail.querySelector(`[data-at="list:${WORK}"] .todo-head-label`)?.textContent).toContain(
      '💼',
    );
    const fold = rail.querySelector<HTMLElement>('.todo-rail-fold')!;
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    fold.click();
    await settle([card]);
    expect($(card, '.todo-rail-children')).toBeNull();
    expect($(card, '.todo-rail-fold')!.getAttribute('aria-expanded')).toBe('false');
    // Ben's one list stays a flat row.
    expect($(card, `.todo-rail-scroll > .todo-rail-row[data-at="list:${BEN}"]`)).not.toBeNull();
  });

  /** Opens a list's page from the rail. */
  const openList = async (card: Card, id: string) => {
    $(card, `.todo-rail-row[data-at="list:${id}"]`)!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(400);
    await settle([card]);
  };

  it('names a grouped list after Anna, her name first to go where both do not fit (DESIGN A25)', async () => {
    const card = await mount({ ...FAMILY, view: 'todos' });
    await openList(card, WORK);
    const heading = $(card, '#todo-pane-title')!;
    // Her avatar, then the names: hers with the separator, then the list's label and name.
    expect(heading.querySelector(':scope > .ccp-avatar, :scope .todo-head-avatar')).not.toBeNull();
    const fit = heading.querySelector('.todo-pane-fit')!;
    expect([...fit.children].map((each) => each.className)).toEqual([
      'todo-pane-whose',
      'todo-pane-own',
    ]);
    expect(text(fit.querySelector('.todo-pane-whose .todo-pane-profile'))).toBe('Anna');
    expect(fit.querySelector('.todo-pane-whose .todo-dot')).toBeNull();
    expect(text(fit.querySelector('.todo-pane-own .todo-head-label'))).toBe('💼');
    expect(text(fit.querySelector('.todo-pane-own .todo-pane-name'))).toBe('Work');
    // A list with no label keeps its dot with her name, so the short line is a tile's header on
    // All: the avatar, the label where one is, and the name.
    await openList(card, ERRANDS);
    const errands = $(card, '#todo-pane-title .todo-pane-fit')!;
    expect(errands.querySelector('.todo-pane-whose .todo-dot')).not.toBeNull();
    expect(errands.querySelector('.todo-pane-own .todo-head-label')).toBeNull();
    // The list's part comes first along a line that runs backward and wraps, and only the first
    // line is drawn, so her part is the one that goes, whole.
    const all = declarations(todoStyles(css).cssText);
    const value = (selector: string, property: string) =>
      all.find((each) => each.selectors.includes(selector) && each.property === property)?.value;
    expect(value('.todo-pane-fit', 'flex-flow')).toBe('row-reverse wrap');
    expect(value('.todo-pane-fit', 'justify-content')).toBe('flex-end');
    expect(value('.todo-pane-fit', 'max-block-size')).toBe('max(1.2em, var(--todo-mark))');
    expect(value('.todo-pane-own', 'order')).toBe('-1');
    expect(value('.todo-pane-whose', 'flex')).toBe('none');
  });

  it("puts a list's counts at its title row's end, before Sort by, as the sidebar does (DESIGN A30)", async () => {
    const card = await mount({ ...FAMILY, view: 'todos' });
    await openList(card, ERRANDS);
    const counts = $(card, '.todo-pane-title > .todo-counts')!;
    expect(text(counts.querySelector('.todo-badge'))).toBe('⊙ 1');
    expect(text(counts.querySelector('.todo-count'))).toBe('2');
    expect(counts.getAttribute('aria-hidden')).toBe('true');
    expect(counts.nextElementSibling?.classList.contains('todo-sort')).toBe(true);
    // None beside the name, which says them in words instead.
    const heading = $(card, '#todo-pane-title')!;
    expect(heading.querySelector('.todo-count')).toBeNull();
    expect(text(heading.querySelector('.todo-visually-hidden'))).toBe(', 2 to-dos, 1 overdue');
    // The same counts the rail's row draws.
    const rail = $(card, `.todo-rail-row[data-at="list:${ERRANDS}"] .todo-counts`)!;
    expect(text(counts)).toBe(text(rail));
    card.remove();
    // An empty list says its zero, as its rail row does.
    const empty = await mount({ ...FAMILY, view: 'todos' }, []);
    await openList(empty, WORK);
    expect(text($(empty, '.todo-pane-title > .todo-counts'))).toBe('0');
    expect(text($(empty, '#todo-pane-title .todo-visually-hidden'))).toBe(', 0 to-dos');
  });

  it("puts a profile's counts, and every other page's, at the title row's end, none beside the title (DESIGN A44)", async () => {
    const card = await mount({ ...FAMILY, view: 'todos' });
    $(card, '.todo-rail-group-row[data-at="profile:anna"]')!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(400);
    await settle([card]);
    const heading = $(card, '#todo-pane-title')!;
    expect(text(heading.querySelector('.todo-pane-name'))).toBe('Anna');
    expect(heading.querySelector('.todo-count')).toBeNull();
    const counts = $(card, '.todo-pane-title > .todo-counts')!;
    expect(counts.getAttribute('aria-hidden')).toBe('true');
    // The same counts her rail row draws, said in words in the heading.
    const rail = $(card, '.todo-rail-group-row[data-at="profile:anna"] .todo-counts')!;
    expect(text(counts)).toBe(text(rail));
    expect(text(heading.querySelector('.todo-visually-hidden'))).toMatch(/^, \d+ to-dos?/);
    card.remove();
    // A list still loading leaves her total open, "2+" at the end and "2 to-dos+" in words.
    const loading = await mount({ ...FAMILY, view: 'todos' }, undefined, false);
    $(loading, '.todo-rail-group-row[data-at="profile:anna"]')!.click();
    await settle([loading]);
    await vi.advanceTimersByTimeAsync(400);
    await settle([loading]);
    expect(text($(loading, '.todo-pane-title > .todo-counts'))).toBe('2+');
    expect(text($(loading, '#todo-pane-title .todo-visually-hidden'))).toBe(', 2 to-dos+');
    loading.remove();
    // Today, Scheduled and All say their totals at the end too, as their tiles do.
    const tiles = await mount({ ...FAMILY, view: 'todos' });
    for (const at of ['today', 'scheduled', 'all']) {
      $(tiles, `.todo-tile[data-at="${at}"]`)!.click();
      await settle([tiles]);
      await vi.advanceTimersByTimeAsync(400);
      await settle([tiles]);
      expect($(tiles, '#todo-pane-title .todo-count'), at).toBeNull();
      expect(text($(tiles, '.todo-pane-title > .todo-counts')), at).toBe(
        text($(tiles, `.todo-tile[data-at="${at}"] .todo-tile-count`)),
      );
    }
  });

  it("clamps notes on Anna's profile overview board to two lines, as All does", async () => {
    const card = await mount({ ...FAMILY, view: 'todos', todos: { show_notes: true } }, [
      pushed('w1', 'Slides', { description: 'First line\nSecond line\nThird line' }),
      pushed('w2', 'Report', { due: '2026-11-21' }),
    ]);
    $(card, '.todo-rail-group-row[data-at="profile:anna"]')!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(400);
    await settle([card]);
    expect(text($(card, '#todo-pane-title'))).toContain('Anna');
    const notes = $(card, '.todo-board-card .todo-notes');
    expect(notes).not.toBeNull();
    expect(notes!.classList.contains('todo-note-lines')).toBe(true);
    const lines = [...notes!.querySelectorAll('.todo-note-line')].map((el) => el.textContent);
    expect(lines).toEqual(['First line', 'Second line …']);
  });
});
