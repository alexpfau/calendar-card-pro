/**
 * `dialogs.js`, fetched by a page as it is needed (`src/utils/dialogs-loader.ts`): quietly once a
 * card has drawn, or for a press that comes before that, which waits for it.
 *
 * The rest of the suite has the dialogs from the start (`tests/setup/dialogs.ts`). Here each test
 * begins as a page does, without them, and says itself when and how the file arrives. What is in
 * the built file is `check:bundle`'s, which runs it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Recorder } from './helpers/zero-impact';
import { EVENT_POPOVER_TAG, OVERLAY_TAG } from '../src/rendering/dialog-names';
import type * as Loader from '../src/utils/dialogs-loader';
import '../src/calendar-card-pro';

const page = vi.hoisted(() => ({ loader: undefined as unknown as typeof Loader }));
vi.mock('../src/utils/dialogs-loader', () => ({
  DIALOGS_FILE: 'dialogs-dev.js',
  withDialogs: (...all: Parameters<typeof Loader.withDialogs>) => page.loader.withDialogs(...all),
  fetchWhenIdle: (...all: Parameters<typeof Loader.fetchWhenIdle>) =>
    page.loader.fetchWhenIdle(...all),
}));

type File = Awaited<ReturnType<Parameters<typeof Loader.setDialogsImporter>[0]>>;
interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: unknown;
  preview: boolean;
  readonly updateComplete: Promise<boolean>;
  _openTodoPopover(session: unknown, anchor?: Element): void;
  _openPopover(params: Record<string, unknown>): void;
  _openTodoPeek(peek: unknown, anchor: HTMLElement): void;
  _openDayPanel(day: Date, anchor: HTMLElement): void;
  readonly _dayPanelOrigin: { readonly anchor: Element } | null;
}

/** What was asked for, and how each answers. */
let asked: string[];
let arrive: (file?: Partial<File>) => Promise<void>;
let fail: () => Promise<void>;
/** What Home Assistant was asked to show. */
let shown: string[];
let notices: string[];
const picker = { remove: vi.fn() };
const openDateFieldPicker = vi.fn((_field, _value, _options) => picker as never);

beforeEach(async () => {
  vi.resetModules();
  page.loader = await vi.importActual('../src/utils/dialogs-loader');
  vi.useFakeTimers({ now: new Date('2026-06-17T10:00:00Z') });
  asked = [];
  shown = [];
  notices = [];
  page.loader.setDialogsImporter((href) => {
    asked.push(href);
    return new Promise((resolve, reject) => {
      const settled = () => vi.advanceTimersByTimeAsync(0).then(() => undefined);
      arrive = (file = {}) => {
        resolve({ STAMP: 'DIALOGS_STAMP', install: () => ({ openDateFieldPicker }), ...file });
        return settled();
      };
      fail = () => {
        reject(new TypeError('Failed to fetch dynamically imported module'));
        return settled();
      };
    });
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  document.addEventListener('show-dialog', show);
  document.addEventListener('hass-notification', notify);
});
afterEach(() => {
  document.removeEventListener('show-dialog', show);
  document.removeEventListener('hass-notification', notify);
  document.body.replaceChildren();
  picker.remove.mockClear();
  openDateFieldPicker.mockClear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const show = (ev: Event) =>
  void shown.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag);
const notify = (ev: Event) =>
  void notices.push((ev as CustomEvent<{ message: string }>).detail.message);

const event = (summary: string, hour: number) => ({
  summary,
  start: { dateTime: `2026-06-17T${hour}:00:00Z` },
  end: { dateTime: `2026-06-17T${hour + 1}:00:00Z` },
});
let answer: (() => void) | undefined;
/** A card on the page, its events answered unless a test holds them back. */
async function mount(config: Record<string, unknown> = {}, held = false): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({ type: 'custom:calendar-card-pro-dev', entities: ['calendar.anna'], ...config });
  card.hass = {
    states: {},
    locale: { language: 'en', time_format: '24' },
    config: { time_zone: 'UTC' },
    callApi: () =>
      new Promise((resolve) => {
        answer = () => resolve([event('Piano', 14), event('Football', 16)]);
        if (!held) answer();
      }),
    callWS: () => Promise.reject({ code: 'unknown_command' }),
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  };
  document.body.append(card);
  await vi.advanceTimersByTimeAsync(100);
  return card;
}
const row = (card: Card, title: string) =>
  [...card.shadowRoot!.querySelectorAll<HTMLElement>('[role="button"]')].find((el) =>
    el.textContent!.includes(title),
  )!;
/** A press on an event, found under the pointer as a browser would. */
const press = (card: Card, title: string) => {
  const target = row(card, title);
  Object.assign(card.shadowRoot!, { elementFromPoint: () => target });
  target.click();
  return target;
};
const idle = () => vi.advanceTimersByTimeAsync(3000);

describe('the page', () => {
  it('fetches the file once its first card has drawn its events, and once for all', async () => {
    await mount({}, true);
    await idle();
    expect(asked).toEqual([]);
    answer!();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked, 'not before the browser is idle').toEqual([]);
    await idle();
    await mount({ title: 'Kitchen' });
    await idle();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/\/dialogs-dev\.js$/);
    await arrive();
    const card = await mount({ title: 'Hall' });
    await idle();
    press(card, 'Piano');
    expect([shown, asked.length]).toEqual([[EVENT_POPOVER_TAG], 1]);
  });

  it('leaves it at one try where that failed, however often the card draws', async () => {
    const card = await mount();
    await idle();
    await fail();
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await idle();
    expect([asked.length, notices]).toEqual([1, []]);
  });

  it('does nothing else for it, on any card', async () => {
    const day = async (quiet: boolean) => {
      vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
      localStorage.clear();
      const recorder = new Recorder();
      recorder.install();
      const fetch = page.loader.fetchWhenIdle;
      if (quiet) page.loader = { ...page.loader, fetchWhenIdle: () => undefined };
      const card = await mount();
      await idle();
      card.remove();
      await idle();
      recorder.uninstall();
      page.loader = { ...page.loader, fetchWhenIdle: fetch };
      const { timers, ...rest } = recorder.activity();
      return { timers: timers.map((line) => line.replace(/#\d+/, '#')), rest };
    };
    const [without, withIt] = [await day(true), await day(false)];
    const left = [...without.timers];
    const added = withIt.timers.filter((line) => {
      const at = left.indexOf(line);
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    });
    expect([added, left]).toEqual([
      ['# setTimeout(200) by Object.fetchWhenIdle @ src/utils/dialogs-loader.ts'],
      [],
    ]);
    expect(withIt.rest).toEqual(without.rest);
    expect(asked).toHaveLength(1);
  });

  it('fetches nothing for a card in the editor’s preview', async () => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.preview = true;
    document.body.append(card);
    card.setConfig({ type: 'custom:calendar-card-pro-dev', entities: [] });
    card.hass = { states: {}, locale: { language: 'en' }, config: {} };
    await idle();
    expect(asked).toEqual([]);
  });

  it('takes the card’s query along, for an update to reach both files', async () => {
    void page.loader.loadDialogs('http://ha/hacsfiles/card/calendar-card-pro.js?hacstag=800');
    expect(asked).toEqual(['http://ha/hacsfiles/card/dialogs-dev.js?hacstag=800']);
  });
});

describe('a press before the file is there', () => {
  it('waits on what was pressed, and opens once the file is in', async () => {
    const card = await mount();
    const target = press(card, 'Piano');
    expect([asked.length, shown, target.getAttribute('aria-busy')]).toEqual([1, [], 'true']);
    await arrive();
    expect([shown, target.hasAttribute('aria-busy')]).toEqual([[EVENT_POPOVER_TAG], false]);
    await idle();
    expect(asked, 'the quiet fetch has nothing left to do').toHaveLength(1);
  });

  it('gives way to the next, on another card too', async () => {
    const card = await mount({ toolbar: { show: true, overlay: true } });
    const other = await mount({ title: 'Kitchen' });
    const first = press(card, 'Piano');
    press(other, 'Football');
    expect(first.hasAttribute('aria-busy')).toBe(false);
    card.shadowRoot!.querySelector<HTMLElement>('.overlay-button')!.click();
    await arrive();
    expect(shown).toEqual([OVERLAY_TAG]);
  });

  it.each([
    ['has left the page', (card: Card) => card.remove()],
    ['is being edited by then', (card: Card) => (card.preview = true)],
  ])('opens nothing on a card that %s', async (_what, go) => {
    const card = await mount();
    press(card, 'Piano');
    go(card);
    await arrive();
    expect([shown, notices]).toEqual([[], []]);
  });

  it('lets go of what it held where it never opens', async () => {
    const card = await mount();
    const session = { dispose: vi.fn(), render: () => '' };
    const [half, closed, peek] = [
      { dispose: vi.fn() },
      vi.fn(),
      { closed: vi.fn(), title: () => '' },
    ];
    card._openTodoPopover(session);
    card._openPopover({ mode: 'new', shared: { todo: half }, closed });
    expect(session.dispose).toHaveBeenCalledTimes(1);
    card._openTodoPeek(peek, row(card, 'Piano'));
    expect([half.dispose.mock.calls.length, closed.mock.calls.length]).toEqual([1, 1]);
    await fail();
    expect(peek.closed).toHaveBeenCalledTimes(1);
  });
});

describe('a day’s panel', () => {
  it('knows the button it opens from, also where another day’s was pressed before', async () => {
    const card = await mount({ view: 'grid', days_to_show: 3 });
    const [one, two] = card.shadowRoot!.querySelectorAll<HTMLElement>('.column-day-header');
    card._openDayPanel(new Date('2026-06-17T00:00:00Z'), one);
    card._openDayPanel(new Date('2026-06-18T00:00:00Z'), two);
    expect(card._dayPanelOrigin?.anchor).toBe(two);
    await fail();
    expect(card._dayPanelOrigin).toBeNull();
  });
});

describe('a file that cannot be used', () => {
  it('is said on a press, and asked for anew on the next, under a URL of its own', async () => {
    const card = await mount();
    const target = press(card, 'Piano');
    await fail();
    expect([notices, shown]).toEqual([["Couldn't load: dialogs-dev.js"], []]);
    expect(target.hasAttribute('aria-busy')).toBe(false);
    press(card, 'Piano');
    expect(asked[1]).toMatch(/\/dialogs-dev\.js\?dialogs_retry=1$/);
    await arrive();
    expect([shown, notices.length]).toEqual([[EVENT_POPOVER_TAG], 1]);
  });

  it('says nothing where nobody pressed, and the next press tries again', async () => {
    const card = await mount();
    await idle();
    await fail();
    expect(notices).toEqual([]);
    press(card, 'Piano');
    await arrive();
    expect([shown, asked.length]).toEqual([[EVENT_POPOVER_TAG], 2]);
  });

  it('is said after ten seconds, and opens nothing long after the press', async () => {
    const card = await mount();
    press(card, 'Piano');
    await vi.advanceTimersByTimeAsync(9_000);
    expect(notices).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(notices).toHaveLength(1);
    await arrive();
    expect(shown).toEqual([]);
    press(card, 'Piano');
    expect(shown).toEqual([EVENT_POPOVER_TAG]);
  });

  it('is refused where it was built with another card', async () => {
    const card = await mount();
    const install = vi.fn();
    press(card, 'Piano');
    await arrive({ STAMP: 'another', install });
    expect([notices.length, shown, install.mock.calls.length]).toEqual([1, [], 0]);
  });
});

describe('a date field of a to-do', () => {
  type Host = {
    openDatePicker(
      field: HTMLButtonElement,
      value: string,
      pick: () => void,
      didClose: () => void,
      rect: DOMRect,
    ): (() => void) | undefined;
  };
  const open = async () => {
    const card = await mount();
    const host = (card as unknown as { _todoHost: Host })._todoHost;
    const field = document.createElement('button');
    const didClose = vi.fn();
    const discard = host.openDatePicker(field, '', vi.fn(), didClose, new DOMRect());
    return { field, didClose, discard };
  };

  it('waits for its picker, and its row can still take it back', async () => {
    const { field, didClose, discard } = await open();
    expect(field.getAttribute('aria-busy')).toBe('true');
    discard!();
    await arrive();
    expect([openDateFieldPicker.mock.calls.length, didClose.mock.calls.length]).toEqual([0, 0]);
  });

  it('opens its picker, which the row can close', async () => {
    const { discard } = await open();
    await arrive();
    expect(openDateFieldPicker).toHaveBeenCalledTimes(1);
    discard!();
    expect(picker.remove).toHaveBeenCalledTimes(1);
  });

  it('is told that none opens', async () => {
    const { didClose } = await open();
    await fail();
    expect(didClose).toHaveBeenCalledTimes(1);
  });
});
