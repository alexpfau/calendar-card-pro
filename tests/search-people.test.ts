/**
 * Who a search result is for (backlog item 821, A43), on the real card with the real `todos.js`
 * behind its loader: an event's result names its calendar's profile, and every profile a merge
 * drew it for, as its row draws their avatars; a to-do's names whoever it is assigned to, or its
 * list's profile while nobody is, as its row on a calendar day does (decision D11). The panel draws
 * them ahead of the title, several stacked as a merged row's are, and adopts the profiles'
 * stylesheet only while it draws any. Only Home Assistant and its dialog manager are fakes; every
 * name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { identityStyles } from '../src/rendering/identity-styles';
import { heldPictures } from '../src/rendering/picture';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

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

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

type Panel = HTMLElement & {
  hass?: unknown;
  showDialog(params: SearchPanelParams): void;
  updateComplete: Promise<unknown>;
};

const event = (summary: string, day: number) => ({
  summary,
  start: { dateTime: `2026-11-${day}T16:00:00Z` },
  end: { dateTime: `2026-11-${day}T17:00:00Z` },
  uid: summary,
});

/** Anna's swim; a zoo trip both calendars hold; Ben's piano. */
const EVENTS: Record<string, object[]> = {
  [ANNA]: [event('Swim', 21), event('Zoo trip', 23)],
  [BEN]: [event('Zoo trip', 23), event('Piano', 24)],
};

const line = (who: string) => `CCP-META/1: assignee=${who}`;

/** Chores is Anna's, and keeps notes, so its to-dos can be given to either profile. */
const CHORE_ITEMS = [
  pushed('w1', 'Water the plants', { due: '2026-11-22' }),
  pushed('b1', 'Buy a watering can', { due: '2026-11-24', description: line('ben') }),
  pushed('s1', 'Wash the car', { due: '2026-11-25', description: line('anna,ben') }),
];

const PROFILES = [
  { id: 'anna', name: 'Anna', color: '#e91e63', calendars: [ANNA], todo_lists: [CHORES] },
  { id: 'ben', name: 'Ben', color: '#3f51b5', calendars: [BEN] },
];

const CARD = {
  config_version: 7,
  profiles: PROFILES,
  view: 'list',
  days_to_show: 7,
  toolbar: { show: true, search: true },
};

function home(people: Record<string, unknown> = {}) {
  const fake = fakeTodoHass({
    lists: {
      [CHORES]: { state: '3', attributes: { supported_features: 127, friendly_name: 'Chores' } },
    },
  });
  const calendar = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name, supported_features: 7 },
    last_changed: '2026-11-20T08:00:00Z',
  });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: calendar(ANNA, 'Anna'),
      [BEN]: calendar(BEN, 'Ben'),
      ...people,
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    localize: (key: string) => (key === 'ui.common.search' ? 'Search' : ''),
    callApi: (_method: string, path: string) => {
      const id = /^calendars\/([^?]+)/.exec(path)?.[1] ?? '';
      return Promise.resolve(EVENTS[id] ?? []);
    },
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

let requests: Array<{ dialogTag: string; dialogParams: unknown }>;

/** The card `openSearch` last mounted, and the Home Assistant it was handed. */
let mounted: { card: Card; hass: Types.Hass };

/**
 * happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, here the
 * panel's field, where a browser answers null.
 */
const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

beforeEach(() => {
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
    ...activeElement,
    get(this: ShadowRoot) {
      try {
        return activeElement.get!.call(this);
      } catch {
        return null;
      }
    },
  });
  requests = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  // An image that decodes, as a picture Home Assistant serves does, so the card's holder keeps it.
  vi.spyOn(globalThis, 'Image').mockImplementation(function () {
    return { decoding: '', src: '', decode: () => Promise.resolve() };
  } as unknown as typeof Image);
});

afterEach(() => {
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  document.body.replaceChildren();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Mounts a card, measured, `todos.js` in and its list delivered, and opens its search. */
async function openSearch(
  config: Record<string, unknown>,
  people?: Record<string, unknown>,
): Promise<SearchPanelParams> {
  const at = home(people);
  const card = document.createElement('calendar-card-pro-dev') as Card;
  mounted = { card, hass: at.hass };
  card.setConfig({ type: 'custom:calendar-card-pro', ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, CHORE_ITEMS);
  await settle([card]);
  card.shadowRoot!.querySelector<HTMLElement>('.search-button')!.click();
  await settle([card]);
  const request = requests.filter((each) => each.dialogTag === SEARCH_PANEL_TAG).pop();
  expect(request).toBeDefined();
  const params = request!.dialogParams as SearchPanelParams;
  params.source.attach({ changed: () => {}, close: () => {} });
  await settle([card]);
  return params;
}

/** Each result a term finds, by its title, with the names of who it is for. */
function people(params: SearchPanelParams, term: string): Record<string, string[] | undefined> {
  return Object.fromEntries(
    params.source
      .find(term)
      .groups.flatMap((group) => group.hits)
      .map(({ row }) => [row.title, row.people?.map((person) => person.name)]),
  );
}

/** Shows the panel as Home Assistant's dialog manager does, and types a term into it. */
async function showPanel(params: SearchPanelParams, term: string): Promise<ShadowRoot> {
  const panel = document.createElement(SEARCH_PANEL_TAG) as Panel;
  panel.showDialog(params);
  document.body.appendChild(panel);
  await panel.updateComplete;
  const field = panel.shadowRoot!.querySelector<HTMLInputElement>('input')!;
  field.value = term;
  field.dispatchEvent(new Event('input'));
  await panel.updateComplete;
  await panel.updateComplete;
  return panel.shadowRoot!;
}

const option = (root: ShadowRoot, title: string) =>
  [...root.querySelectorAll('[role="option"]')].find((each) =>
    each.querySelector('.result-title')?.textContent?.includes(title),
  )!;

const adoptsIdentities = (root: ShadowRoot) =>
  root.adoptedStyleSheets.includes(identityStyles.styleSheet!);

describe('an event’s result', () => {
  it('names its calendar’s profile, and every profile a merge drew it for, its own first', async () => {
    const params = await openSearch({ ...CARD, filter_duplicates: true });
    expect(people(params, 'swim')).toEqual({ Swim: ['Anna'] });
    expect(people(params, 'zoo')).toEqual({ 'Zoo trip': ['Anna', 'Ben'] });
    expect(people(params, 'piano')).toEqual({ Piano: ['Ben'] });
  });

  it('names nobody where its row draws no avatar', async () => {
    const hidden = await openSearch({ ...CARD, show_labels: false });
    expect(people(hidden, 'swim')).toEqual({ Swim: undefined });
    document.body.replaceChildren();
    const off = await openSearch({
      ...CARD,
      profiles: [
        { ...PROFILES[0], calendars: [{ entity: ANNA, show_avatar: false }] },
        PROFILES[1],
      ],
    });
    expect(people(off, 'swim')).toEqual({ Swim: undefined });
  });
});

describe('a person’s new picture', () => {
  it('reaches an event’s result as soon as Home Assistant gives it (backlog item 850)', async () => {
    // The rows were kept while the card's language stayed, and a result's face stayed the old
    // picture after the person's changed.
    const anna = (id: string) => ({
      entity_id: 'person.anna',
      state: 'home',
      attributes: { friendly_name: 'Anna', entity_picture: `/api/image/serve/${id}/256x256` },
    });
    const params = await openSearch(
      { ...CARD, profiles: [{ ...PROFILES[0], person: 'person.anna' }, PROFILES[1]] },
      { 'person.anna': anna('one') },
    );
    const face = () =>
      params.source.find('swim').groups.flatMap((group) => group.hits)[0].row.people?.[0].shape;
    expect(face()).toMatchObject({ kind: 'picture', src: '/api/image/serve/one/256x256' });
    expect(heldPictures()).toContain('/api/image/serve/one/256x256');
    const { card, hass } = mounted;
    card.hass = { ...hass, states: { ...hass.states, 'person.anna': anna('two') } } as Types.Hass;
    await settle([card]);
    expect(face()).toMatchObject({ kind: 'picture', src: '/api/image/serve/two/256x256' });
    // The card let the old picture go, as Home Assistant no longer gives it to Anna.
    expect(heldPictures()).toContain('/api/image/serve/two/256x256');
    expect(heldPictures()).not.toContain('/api/image/serve/one/256x256');
    // A card configured before it is handed Home Assistant knows nothing of Anna's picture yet, and
    // lets nothing go.
    const early = document.createElement('calendar-card-pro-dev') as Card;
    early.setConfig({
      type: 'custom:calendar-card-pro',
      ...CARD,
      profiles: [{ ...PROFILES[0], person: 'person.anna' }, PROFILES[1]],
    });
    document.body.appendChild(early);
    await settle([early]);
    expect(heldPictures()).toContain('/api/image/serve/two/256x256');
  });

  it('reaches an open panel on a card without lists, its term kept', async () => {
    const anna = (id: string) => ({
      entity_id: 'person.anna',
      state: 'home',
      attributes: { friendly_name: 'Anna', entity_picture: `/api/image/serve/${id}/256x256` },
    });
    const params = await openSearch(
      {
        ...CARD,
        profiles: [
          { id: 'anna', name: 'Anna', person: 'person.anna', calendars: [ANNA] },
          PROFILES[1],
        ],
      },
      { 'person.anna': anna('one') },
    );
    const root = await showPanel(params, 'swim');
    const src = () => option(root, 'Swim').querySelector('.row-avatar img')?.getAttribute('src');
    expect(src()).toBe('/api/image/serve/one/256x256');
    const { card, hass } = mounted;
    card.hass = { ...hass, states: { ...hass.states, 'person.anna': anna('two') } } as Types.Hass;
    await settle([card]);
    const panel = document.querySelector(SEARCH_PANEL_TAG) as Panel;
    await panel.updateComplete;
    expect(src()).toBe('/api/image/serve/two/256x256');
  });
});

describe('a to-do’s result', () => {
  it('names whoever it is given to, or its list’s profile while nobody is (D11)', async () => {
    const params = await openSearch(CARD);
    expect(people(params, 'water the')).toEqual({ 'Water the plants': ['Anna'] });
    expect(people(params, 'buy a')).toEqual({ 'Buy a watering can': ['Ben'] });
    // Its list's own profile among several is drawn as its list's avatar, in the order given.
    expect(people(params, 'wash')).toEqual({ 'Wash the car': ['Anna', 'Ben'] });
  });

  it('keeps an assignee’s face while show_labels takes its list’s avatar away', async () => {
    const params = await openSearch({ ...CARD, show_labels: false });
    expect(people(params, 'water the')).toEqual({ 'Water the plants': undefined });
    expect(people(params, 'buy a')).toEqual({ 'Buy a watering can': ['Ben'] });
  });

  it('follows the show_labels of the layout on screen, not the card’s', async () => {
    const off = await openSearch({ ...CARD, list: { show_labels: false } });
    expect(people(off, 'water the')).toEqual({ 'Water the plants': undefined });
    expect(people(off, 'swim')).toEqual({ Swim: undefined });
    document.body.replaceChildren();
    const on = await openSearch({ ...CARD, show_labels: false, list: { show_labels: true } });
    expect(people(on, 'water the')).toEqual({ 'Water the plants': ['Anna'] });
    expect(people(on, 'swim')).toEqual({ Swim: ['Anna'] });
  });
});

describe('the panel', () => {
  it('draws them ahead of the title, several stacked, and names them for assistive technology', async () => {
    const params = await openSearch({ ...CARD, filter_duplicates: true });
    const root = await showPanel(params, 'zoo');
    const zoo = option(root, 'Zoo trip');
    const stack = zoo.querySelector('.result-title > .ccp-avatar-stack');
    expect(stack?.getAttribute('data-count')).toBe('2');
    expect(stack?.querySelectorAll(':scope > .ccp-avatar.row-avatar')).toHaveLength(2);
    expect(zoo.getAttribute('aria-label')).toMatch(/, Anna, Ben$/);
    // The option's name says so, so no image inside it says it again.
    expect(stack?.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('[role="img"]')).toBeNull();
    expect(adoptsIdentities(root)).toBe(true);
  });

  it('names whose each result is where nothing drawn says so, once (backlog item 783)', async () => {
    const off = { show_avatar: false };
    const params = await openSearch({
      ...CARD,
      filter_duplicates: true,
      profiles: [
        {
          id: 'anna',
          name: 'Mia',
          calendars: [{ entity: ANNA, ...off }],
          todo_lists: [{ entity: CHORES, ...off }],
        },
        { id: 'ben', name: 'Ben', calendars: [{ entity: BEN, ...off }] },
      ],
    });
    const said = async (term: string, title: string) => {
      document.querySelector(SEARCH_PANEL_TAG)?.remove();
      return option(await showPanel(params, term), title).getAttribute('aria-label');
    };
    expect(await said('swim', 'Swim')).toMatch(/, Anna, Mia$/);
    expect(await said('piano', 'Piano')).toMatch(/[^,]*, Ben$/);
    expect((await said('piano', 'Piano'))!.match(/Ben/g)).toHaveLength(1);
    expect(await said('zoo', 'Zoo trip')).toMatch(/, Anna, Ben, Mia$/);
    expect(await said('water the', 'Water the plants')).toMatch(/, Chores, Mia$/);
    expect(await said('buy a', 'Buy a watering can')).toMatch(/, Chores, Ben$/);
  });

  it('names two calendars of one name once (backlog item 783)', async () => {
    const named = (entity: string) => [{ entity, name: 'Community', show_avatar: false }];
    const params = await openSearch({
      ...CARD,
      filter_duplicates: true,
      profiles: [
        { id: 'anna', name: 'Anna', calendars: named(ANNA) },
        { id: 'ben', name: 'Ben', calendars: named(BEN) },
      ],
    });
    const zoo = option(await showPanel(params, 'zoo'), 'Zoo trip');
    expect(zoo.getAttribute('aria-label')).toMatch(/, Community, Anna, Ben$/);
    expect(zoo.getAttribute('aria-label')!.match(/Community/g)).toHaveLength(1);
  });

  it('draws one avatar alone, and a shared to-do’s faces stacked', async () => {
    const params = await openSearch(CARD);
    const swim = option(await showPanel(params, 'swim'), 'Swim');
    const alone = swim.querySelector('.result-title > .ccp-avatar.row-avatar');
    expect(alone?.getAttribute('aria-hidden')).toBe('true');
    expect(swim.querySelector('.ccp-avatar-stack')).toBeNull();
    document.querySelector(SEARCH_PANEL_TAG)?.remove();
    const wash = option(await showPanel(params, 'wash'), 'Wash the car');
    expect(
      wash.querySelector('.result-title > .ccp-avatar-stack')?.getAttribute('data-count'),
    ).toBe('2');
  });

  it('adopts no stylesheet of the profiles while it draws nobody', async () => {
    const params = await openSearch({ ...CARD, profiles: undefined, entities: [ANNA, BEN] });
    const root = await showPanel(params, 'swim');
    expect(option(root, 'Swim').querySelector('.ccp-avatar')).toBeNull();
    expect(adoptsIdentities(root)).toBe(false);
  });
});
