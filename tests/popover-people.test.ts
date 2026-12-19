/**
 * Who an event is for, in its popover (backlog item 821, A43): the avatar run its row draws ahead
 * of its title, drawn ahead of the popover's title, one avatar, or several stacked for a merged
 * duplicate, its own calendar's first. Driven through the real card from the fetch to the click,
 * because the avatars the popover is handed are read off the row's event as the card stamped it,
 * then shown in the popover as Home Assistant's dialog manager does. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FROZEN_NOW } from './fixtures';
import { choose } from './helpers/choice';
import type { PopoverRequest } from './popover-spy';
import type * as Types from '../src/config/types';
import type { PopoverParams } from '../src/interaction/popover-model';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { identityStyles } from '../src/rendering/identity-styles';

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
}

type Popover = HTMLElement & {
  hass?: Types.Hass;
  showDialog(params: PopoverParams): void;
  readonly updateComplete: Promise<boolean>;
};

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const LEO = 'calendar.leo';

const event = (summary: string, hour: number) => ({
  summary,
  start: { dateTime: `2026-06-17T${hour}:00:00Z` },
  end: { dateTime: `2026-06-17T${hour + 1}:00:00Z` },
  uid: `${summary}-${hour}`,
});

/** Anna's swim; a zoo trip both calendars hold. */
const EVENTS: Record<string, object[]> = {
  [ANNA]: [event('Swim', 14), event('Zoo trip', 12)],
  [BEN]: [event('Zoo trip', 12)],
};

const PROFILES = [
  { id: 'anna', name: 'Anna', color: '#e91e63', calendars: [ANNA] },
  { id: 'ben', name: 'Ben', color: '#3f51b5', calendars: [BEN] },
  // Leo's profile draws no avatar.
  { id: 'leo', name: 'Leo', avatar: 'none', calendars: [LEO] },
];

const CARD = {
  config_version: 7,
  profiles: PROFILES,
  days_to_show: 3,
  filter_duplicates: true,
  event_tap_action: { action: 'details' },
};

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.useRealTimers();
});

const states = Object.fromEntries(
  [ANNA, BEN, LEO].map((id) => [
    id,
    { entity_id: id, state: 'off', attributes: { supported_features: 7, friendly_name: id } },
  ]),
);

/** Mounts a card and opens the popover on the row showing `title`. */
async function details(
  config: Record<string, unknown>,
  title: string,
  style = '',
): Promise<PopoverParams> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.style.cssText = style;
  card.setConfig(config);
  card.hass = {
    states: states as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: async (_method: string, path: string) =>
      EVENTS[/^calendars\/([^?]+)/.exec(path)?.[1] ?? ''] ?? [],
    callService: vi.fn(),
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
    },
  } as unknown as Types.Hass;
  const dialogs: PopoverRequest[] = [];
  card.addEventListener('show-dialog', (ev) =>
    dialogs.push((ev as Event & { detail: PopoverRequest }).detail),
  );
  document.body.appendChild(card);
  const rows = () =>
    [...(card.shadowRoot?.querySelectorAll<HTMLElement>('[role="button"]') ?? [])].filter((el) =>
      el.textContent?.includes(title),
    );
  await vi.waitFor(() => expect(rows().length).toBeGreaterThan(0));
  rows()[0].click();
  await settle();
  const request = dialogs.filter((each) => each.dialogTag === EVENT_POPOVER_TAG).pop();
  expect(request).toBeDefined();
  return request!.dialogParams;
}

const names = (params: PopoverParams | undefined) => params?.people?.map((each) => each.name);

/** Shows the popover as Home Assistant's dialog manager does. */
async function show(
  params: PopoverParams,
  el = document.createElement(EVENT_POPOVER_TAG) as Popover,
): Promise<ShadowRoot> {
  el.hass = { states: {}, callWS: vi.fn(), localize: () => '' } as unknown as Types.Hass;
  el.showDialog(params);
  if (!el.isConnected) document.body.appendChild(el);
  await el.updateComplete;
  await el.updateComplete;
  return el.shadowRoot!;
}

const adoptsIdentities = (root: ShadowRoot) =>
  root.adoptedStyleSheets.includes(identityStyles.styleSheet!);

describe('the avatars an event’s popover is handed', () => {
  it('are its row’s: its profile’s, and every profile a merge drew it for, its own first', async () => {
    expect(names(await details(CARD, 'Swim'))).toEqual(['Anna']);
    document.body.replaceChildren();
    const merged = await details(CARD, 'Zoo trip');
    expect(names(merged)).toEqual(['Anna', 'Ben']);
    // One calendar's own copy opens with its own profile alone.
    expect(names(merged.copy?.(BEN))).toEqual(['Ben']);
  });

  it('carry their colors out of the card, where its own properties are not defined', async () => {
    const params = await details(
      {
        ...CARD,
        profiles: [
          { ...PROFILES[0], color: 'var(--calendar-card-anna)' },
          { ...PROFILES[1], color: 'var(--calendar-card-ben)' },
        ],
      },
      'Swim',
      '--calendar-card-anna: rgb(204, 51, 102); --calendar-card-ben: rgb(51, 102, 204)',
    );
    expect(params.people?.[0].color).toBe('rgb(204, 51, 102)');
    // And so does who it would be for once moved to Ben's calendar.
    expect(params.calendars.find((each) => each.id === BEN)?.people?.[0].color).toBe(
      'rgb(51, 102, 204)',
    );
  });

  it('are none where its row draws none', async () => {
    const hidden = await details({ ...CARD, show_labels: false }, 'Swim');
    expect(hidden).not.toHaveProperty('people');
    document.body.replaceChildren();
    const off = await details(
      {
        ...CARD,
        profiles: [{ ...PROFILES[0], calendars: [{ entity: ANNA, show_avatar: false }] }],
      },
      'Swim',
    );
    expect(off).not.toHaveProperty('people');
    document.body.replaceChildren();
    const plain = await details(
      { entities: [ANNA, BEN], days_to_show: 3, event_tap_action: { action: 'details' } },
      'Swim',
    );
    expect(plain).not.toHaveProperty('people');
    // Nor would it be for anyone once moved.
    expect(plain.calendars.length).toBeGreaterThan(1);
    expect(plain.calendars.filter((each) => each.people !== undefined)).toEqual([]);
  });
});

describe('the popover’s title', () => {
  it('follows one avatar where the event may be changed, the field keeping its focus ring', async () => {
    const root = await show(await details(CARD, 'Swim'));
    const row = root.querySelector('.joined > .popover-title-row')!;
    expect(row).not.toBeNull();
    const avatar = row.firstElementChild!;
    expect(avatar.matches('.ccp-avatar.row-avatar')).toBe(true);
    expect(avatar.getAttribute('aria-label')).toBe('Anna');
    const field = row.querySelector('textarea.title') as HTMLTextAreaElement;
    expect(field.value).toBe('Swim');
    expect(adoptsIdentities(root)).toBe(true);
    // A press on the avatar goes into the field, as one on its padding did.
    (avatar as HTMLElement).click();
    expect(root.activeElement).toBe(field);
  });

  it('follows the stack for a merged duplicate, which is not changed here', async () => {
    const params = await details(CARD, 'Zoo trip');
    const root = await show(params);
    const stack = root.querySelector('.popover-title-row > .ccp-avatar-stack')!;
    expect(stack.getAttribute('aria-label')).toBe('Anna, Ben');
    expect(stack.getAttribute('data-count')).toBe('2');
    expect(root.querySelector('.popover-title-row > div.cell.title')?.textContent).toContain(
      'Zoo trip',
    );
    // The Calendar row keeps its dots, one per calendar.
    expect(root.querySelectorAll('.cell.calendar .dot')).toHaveLength(2);
  });

  it('is drawn as it always was, and adopts nothing, for an event nobody’s avatar leads', async () => {
    const root = await show(
      await details(
        { entities: [ANNA, BEN], days_to_show: 3, event_tap_action: { action: 'details' } },
        'Swim',
      ),
    );
    expect(root.querySelector('.popover-title-row')).toBeNull();
    expect(root.querySelector('.joined > textarea.title')).not.toBeNull();
    expect(adoptsIdentities(root)).toBe(false);
  });

  it('follows the calendar it is moved to, as its row there would draw it', async () => {
    const root = await show(await details(CARD, 'Swim'));
    const run = () =>
      root.querySelector('.popover-title-row > :first-child')?.getAttribute('aria-label') ?? null;
    expect(run()).toBe('Anna');
    choose(root, '.cell.calendar', BEN);
    await (root.host as Popover).updateComplete;
    expect(run()).toBe('Ben');
    // Leo's calendar draws no avatar, so the title stands alone, and the sheets go.
    choose(root, '.cell.calendar', LEO);
    await (root.host as Popover).updateComplete;
    expect(root.querySelector('.popover-title-row')).toBeNull();
    expect(adoptsIdentities(root)).toBe(false);
    choose(root, '.cell.calendar', ANNA);
    await (root.host as Popover).updateComplete;
    expect(run()).toBe('Anna');
  });

  it('gives its sheets back once the same popover shows an event nobody’s avatar leads', async () => {
    const plain = await details(
      { entities: [ANNA, BEN], days_to_show: 3, event_tap_action: { action: 'details' } },
      'Swim',
    );
    document.body.replaceChildren();
    const merged = await details(CARD, 'Zoo trip');
    const el = document.createElement(EVENT_POPOVER_TAG) as Popover;
    const root = await show(plain, el);
    const sheets = root.adoptedStyleSheets.length;
    await show({ ...merged, dark: true }, el);
    // The profiles' sheet and the title row's own.
    expect(root.adoptedStyleSheets).toHaveLength(sheets + 2);
    expect(adoptsIdentities(root)).toBe(true);
    expect(el.style.length).toBeGreaterThan(0);
    await show(plain, el);
    expect(root.adoptedStyleSheets).toHaveLength(sheets);
    expect(adoptsIdentities(root)).toBe(false);
    expect(el.style.length).toBe(0);
    expect(root.querySelector('.popover-title-row')).toBeNull();
  });
});
