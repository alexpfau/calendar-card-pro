/**
 * Mounts an Example Stories card on the real card element, so a test can check what the card a
 * page prints actually draws.
 *
 * The four short stories promise things only the mounted card can show: a tap that expands
 * (`now-and-next.md`), a card that hides itself (`bin-day.md`), an entry retired on the card's
 * own clock without asking the feed again, weather that arrives over Home Assistant's websocket.
 * Calling the grouping and render functions directly would skip the host that does each of
 * those, so the card is configured, handed a `hass`, attached and left to load, in Home
 * Assistant's own order.
 *
 * 🚨 **The card comes from the page, never from a test file** — read with `readGuideCard`, for
 * the reason `tests/guide-config.ts` gives. A control arm is a copy of the page's card with one
 * option taken out, through `dropOption` or `dropFromBlocks`, or set, through `withOptions`. The
 * two that take an option out fail when the page does not set it, so a control can never be
 * the page's card unchanged because the option it meant to remove was renamed on the page.
 *
 * The `hass` answers each calendar from a payload, and only with the events overlapping the
 * window the card asked for, as Home Assistant does. A test about the window therefore sees the
 * card's own request as well as its own drawing.
 */
import { expect, vi } from 'vitest';

import { type GuideCard, STORY_GUIDES, readGuideCard } from './guide-config';
import { listState, type pushed } from './helpers/todo-fakes';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import { hasOwn } from '../src/utils/helpers';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: (url: string) => original.loadTodos(url, () => import('../src/todos/index')),
  };
});

/** An event as Home Assistant's calendar API returns it. */
export interface StoryEvent {
  summary: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  description?: string;
  location?: string;
  uid?: string;
}

/** What one card's `hass` holds besides its calendars' events. */
export interface StoryHass {
  /** Events per calendar entity id. A calendar not listed answers with none. */
  payload: Record<string, StoryEvent[]>;
  /** `hass.states`, for person pictures and calendar features. */
  states?: Record<string, unknown>;
  /** What the weather entity's forecast subscriptions deliver, in Home Assistant's shape. */
  forecasts?: { daily: unknown[]; hourly: unknown[] };
  /** Items per to-do list. Each entry also supplies the entity state, even for an empty list. */
  todoItems?: Record<string, ReturnType<typeof pushed>[]>;
  /** Collects every calendar request the card makes, as its path, when given. */
  requests?: string[];
}

/** The parts of the card element these tests drive or read. */
export interface StoryCard extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  hidden: boolean;
  readonly effectiveView: Types.EffectiveView;
  readonly updateComplete: Promise<boolean>;
}

/**
 * The path of one story page, by its file name, taken from `STORY_GUIDES`.
 *
 * @param page - File name without `.md`, such as `bin-day`
 * @returns The page's path
 */
export function storyGuide(page: string): string {
  const matches = STORY_GUIDES.filter((path) => path.endsWith(`/${page}.md`));
  expect(matches, `STORY_GUIDES should list ${page}.md exactly once`).toHaveLength(1);
  return matches[0];
}

/**
 * The card a story page prints.
 *
 * @param page - File name without `.md`
 * @returns The card, as `readGuideCard` reads it
 */
export function readStoryCard(page: string): GuideCard {
  return readGuideCard(storyGuide(page));
}

/** A deep copy of a card, so an arm can change it without touching the page's. */
function copyOf(config: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(config)) as Record<string, unknown>;
}

/**
 * The card with one option taken out, by dotted path (`list.compact_events_to_show`).
 *
 * @param config - The page's card
 * @param path - The option to drop; it must be on the page
 * @returns A copy without it
 */
export function dropOption(config: Record<string, unknown>, path: string): Record<string, unknown> {
  const copy = copyOf(config);
  const keys = path.split('.');
  let parent = copy;
  for (const key of keys.slice(0, -1)) {
    expect(parent[key], `${path}: the page has no ${key}`).toBeTypeOf('object');
    parent = parent[key] as Record<string, unknown>;
  }
  const last = keys[keys.length - 1];
  expect(Object.keys(parent), `${path}: the page does not set it`).toContain(last);
  delete parent[last];
  return copy;
}

/**
 * A card's calendar blocks, as written: each profile's calendars (backlog item 821), a block written
 * as a bare entity id made an object in place, or an older card's `entities`.
 *
 * @param card - The card, changed in place where a bare id becomes a block
 * @returns The blocks
 */
function calendarBlocks(card: Record<string, unknown>): Array<Record<string, unknown>> {
  if (!Array.isArray(card.profiles)) return (card.entities ?? []) as Array<Record<string, unknown>>;
  return (card.profiles as Array<Record<string, unknown>>).flatMap((profile) => {
    if (!Array.isArray(profile.calendars)) return [];
    profile.calendars = (profile.calendars as unknown[]).map((child) =>
      typeof child === 'string' ? { entity: child } : child,
    );
    return profile.calendars as Array<Record<string, unknown>>;
  });
}

/**
 * The card with one per-calendar option taken off the blocks `pick` selects.
 *
 * @param config - The page's card
 * @param key - The option to drop; every selected block must carry it
 * @param pick - Which blocks; every block when omitted
 * @returns A copy without it on those blocks
 */
export function dropFromBlocks(
  config: Record<string, unknown>,
  key: string,
  pick: (block: Record<string, unknown>) => boolean = () => true,
): Record<string, unknown> {
  const copy = copyOf(config);
  const blocks = calendarBlocks(copy).filter(pick);
  expect(blocks.length, `no block selected to drop ${key} from`).toBeGreaterThan(0);
  for (const block of blocks) {
    expect(Object.keys(block), `a selected block does not set ${key}`).toContain(key);
    delete block[key];
  }
  return copy;
}

/**
 * The card with an option set on the profiles `pick` selects, over a copy: `avatar: 'none'` is a
 * card with no faces, since an unset avatar is Automatic, which draws initials.
 *
 * @param config - The page's card
 * @param key - The option
 * @param value - Its value
 * @param pick - Which profiles; every one when omitted
 * @returns The changed copy
 */
export function setOnProfiles(
  config: Record<string, unknown>,
  key: string,
  value: unknown,
  pick: (profile: Record<string, unknown>) => boolean = () => true,
): Record<string, unknown> {
  const copy = copyOf(config);
  const profiles = ((copy.profiles ?? []) as Array<Record<string, unknown>>).filter(pick);
  expect(profiles.length, `no profile selected to set ${key} on`).toBeGreaterThan(0);
  for (const profile of profiles) profile[key] = value;
  return copy;
}

/**
 * The face each calendar's events lead with, as the card draws it (backlog item 821): the avatar
 * of the profile holding the calendar, or the person it links, unless the calendar sets
 * `show_avatar: false`; by its first block, `null` for none.
 *
 * @param config - The page's card
 * @returns Each calendar's face, by entity id
 */
export function facesOf(config: Record<string, unknown>): Record<string, string | null> {
  const faces: Record<string, string | null> = {};
  for (const profile of (config.profiles ?? []) as Array<Record<string, unknown>>) {
    for (const child of (profile.calendars ?? []) as unknown[]) {
      const block = (typeof child === 'string' ? { entity: child } : child) as Record<
        string,
        unknown
      >;
      const entity = String(block.entity);
      if (entity in faces) continue;
      // A profile linked to a person takes that person's picture where it writes no avatar.
      const avatar = profile.avatar ?? profile.person;
      faces[entity] = block.show_avatar === false || typeof avatar !== 'string' ? null : avatar;
    }
  }
  return faces;
}

/**
 * The card with card-level options set, over a copy.
 *
 * @param config - The page's card
 * @param patch - Options to set or replace
 * @returns The changed copy
 */
export function withOptions(
  config: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  return { ...copyOf(config), ...copyOf(patch) };
}

/** Local midnight of a `YYYY-MM-DD` date, as Home Assistant reads an all-day boundary. */
function instantOf(time: { dateTime?: string; date?: string }): number {
  return time.dateTime ? Date.parse(time.dateTime) : Date.parse(`${time.date}T00:00:00`);
}

/** The events of one calendar that overlap the window a request asks for. */
function answer(payload: Record<string, StoryEvent[]>, path: string): StoryEvent[] {
  const [route, query = ''] = path.split('?');
  const entityId = decodeURIComponent(route.replace(/^calendars\//, ''));
  const params = new URLSearchParams(query);
  const from = Date.parse(params.get('start') ?? '');
  const to = Date.parse(params.get('end') ?? '');
  return (payload[entityId] ?? []).filter(
    (event) => instantOf(event.end) > from && instantOf(event.start) < to,
  );
}

/** Home Assistant's English words for the forecast conditions the fixtures use. */
const CONDITION_WORDS: Record<string, string> = {
  cloudy: 'Cloudy',
  partlycloudy: 'Partly cloudy',
  rainy: 'Rainy',
  sunny: 'Sunny',
};

/** A read-only websocket connection that pushes one forecast or list snapshot per subscription. */
function connection({ forecasts, todoItems }: StoryHass) {
  const readItems = (entityId: unknown) => {
    if (typeof entityId !== 'string' || !todoItems || !hasOwn(todoItems, entityId)) {
      throw { code: 'not_found' };
    }
    return { items: structuredClone(todoItems[entityId]) };
  };
  return {
    async subscribeMessage(
      callback: (message: { forecast: unknown[] } | { items: unknown[] }) => void,
      message: { type: string; forecast_type?: 'daily' | 'hourly'; entity_id?: string },
    ) {
      const payload =
        message.type === 'todo/item/subscribe'
          ? readItems(message.entity_id)
          : message.type === 'weather/subscribe_forecast'
            ? { forecast: message.forecast_type ? (forecasts?.[message.forecast_type] ?? []) : [] }
            : null;
      // Calendar subscriptions are refused as on Home Assistant before 2026.5.
      if (payload === null) throw { code: 'unknown_command' };
      queueMicrotask(() => callback(payload));
      return () => undefined;
    },
    async sendMessagePromise(message: { type: string; entity_id?: string }) {
      if (message.type === 'todo/item/list') return readItems(message.entity_id);
      throw { code: 'unknown_command' };
    },
  };
}

/**
 * Let every render the card has asked for land.
 *
 * @param card - The mounted card
 */
export async function settle(card: StoryCard): Promise<void> {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

/**
 * Configure the card, hand it a `hass`, attach it and let it load.
 *
 * Each mount gets an empty `localStorage` and page store, so a card never draws the events
 * another arm of the same test cached.
 *
 * @param config - The card, from the page or an arm of it
 * @param hass - What Home Assistant holds
 * @returns The card, loaded and rendered
 */
export async function mountStory(
  config: Record<string, unknown>,
  hass: StoryHass,
): Promise<StoryCard> {
  vi.stubGlobal('localStorage', memoryStorage());
  EventUtils.clearPageStore();

  const card = document.createElement('calendar-card-pro-dev') as StoryCard;
  card.setConfig(copyOf(config));
  const listStates = Object.fromEntries(
    Object.entries(hass.todoItems ?? {}).map(([id, items]) => [
      id,
      listState(id, String(items.filter((item) => item.status === 'needs_action').length)),
    ]),
  );
  card.hass = {
    states: { ...listStates, ...hass.states },
    locale: { language: 'en' },
    localize: (key: string) => key,
    formatEntityState: (_state: unknown, value: string) => CONDITION_WORDS[value] ?? value,
    callApi: async (_method: string, path: string) => {
      hass.requests?.push(path);
      return answer(hass.payload, path);
    },
    ...(hass.forecasts || hass.todoItems ? { connection: connection(hass) } : {}),
  };
  document.body.appendChild(card);
  await settle(card);
  return card;
}

/**
 * Tap an element of the card: a primary pointer going down and up on it, unmoved.
 *
 * Dispatched as bubbling, composed events, so the card's own listener on `ha-card` sees the
 * path from the element tapped, which is how it tells a tap on an event from a tap on the card.
 *
 * @param card - The mounted card
 * @param target - What the finger lands on, inside the card's shadow root
 */
export async function tap(card: StoryCard, target: Element): Promise<void> {
  for (const type of ['pointerdown', 'pointerup']) {
    const event = new Event(type, { bubbles: true, composed: true });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      button: { value: 0 },
      isPrimary: { value: true },
      clientX: { value: 0 },
      clientY: { value: 0 },
    });
    target.dispatchEvent(event);
  }
  await settle(card);
}

/** The card's shadow root. */
export function shadow(card: StoryCard): ShadowRoot {
  expect(card.shadowRoot, 'the card has not rendered').not.toBeNull();
  return card.shadowRoot as ShadowRoot;
}

/**
 * An element's text as a reader sees it: whitespace collapsed, and without the invisible bidi
 * marks a 12-hour time is drawn inside (`isolateClockReadings`), or `null` when there is no
 * element.
 */
export function text(element: Element | null | undefined): string | null {
  return element
    ? (element.textContent ?? '')
        .replace(/[\u2066-\u2069\u200e\u200f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    : null;
}

/** One row of a list-view card, as the reader sees it. */
export interface ListRow {
  /** The day of the month the row sits under. */
  day: number;
  /** The date the row sits under, as its date column prints it: `Jun 17`. */
  date: string;
  title: string;
  /** The time row's text, `''` when the row has a time line with nothing in it. */
  time: string | null;
  countdown: string | null;
  /** The progress bar's fill, such as `50%`, or `null` without one. */
  progress: string | null;
  location: string | null;
  /** Every label before the title: an emoji's text, a picture's `alt`, an icon's name. */
  labels: string[];
  /** The all-day title pill's accent, or `null` without a pill. */
  pill: string | null;
  /** Whether this is the card's own notice for a day with nothing on it. */
  empty: boolean;
  /** The row's cell. */
  element: HTMLElement;
  /** The title, which is where a finger tapping the event lands. */
  target: Element;
}

/** What one label element stands for. */
function labelOf(element: Element): string {
  // A profile's avatar, read by its profile's name (backlog item 821).
  if (element.classList.contains('ccp-avatar')) return element.getAttribute('aria-label') ?? '';
  if (element.tagName === 'IMG') return element.getAttribute('alt') ?? '';
  if (element.tagName === 'HA-ICON') return element.getAttribute('icon') ?? '';
  return text(element) ?? '';
}

/** A custom property's value in an element's inline style. */
export function styleValue(element: Element | null, property: string): string | null {
  const style = element?.getAttribute('style') ?? '';
  const match = new RegExp(`${property}:\\s*([^;]+)`).exec(style);
  return match ? match[1].trim() : null;
}

/**
 * Every row a list-view card draws, in order.
 *
 * @param card - The mounted card
 * @returns One entry per row
 */
export function listRows(card: StoryCard): ListRow[] {
  return [...shadow(card).querySelectorAll('table.day-table')].flatMap((table) => {
    const day = Number(text(table.querySelector('.date-column .day')));
    const date = `${text(table.querySelector('.date-column .month'))} ${day}`;
    return [...table.querySelectorAll<HTMLElement>('td.event')].map((element) => {
      const title = element.querySelector('.event-title');
      return {
        day,
        date,
        title: text(title) ?? '',
        time: text(element.querySelector('.time-actual')),
        countdown: text(element.querySelector('.time-countdown')),
        progress: styleValue(element.querySelector('.progress-bar-filled'), 'width'),
        location: text(element.querySelector('.location')),
        labels: [
          ...element.querySelectorAll(
            '.summary > .ccp-avatar, .summary .calendar-label, .summary .label-image, .summary .label-icon',
          ),
        ].map(labelOf),
        pill: styleValue(
          element.querySelector('.allday-title-pill'),
          '--calendar-card-event-accent',
        ),
        empty: title?.classList.contains('empty-day-title') ?? false,
        element,
        target: title ?? element,
      };
    });
  });
}

/** Each row's title, in order. */
export function titles(card: StoryCard): string[] {
  return listRows(card).map((row) => row.title);
}

/** The single row titled `title`. */
export function rowTitled(card: StoryCard, title: string): ListRow {
  const rows = listRows(card).filter((row) => row.title === title);
  expect(rows, `exactly one row should read ${title}`).toHaveLength(1);
  return rows[0];
}
