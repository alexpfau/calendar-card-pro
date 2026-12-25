/**
 * A lane whose calendar failed to load says so beside its name, in List and in Columns alike, in
 * place of a line at the card's foot (backlog item 770).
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
