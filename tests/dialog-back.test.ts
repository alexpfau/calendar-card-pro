/**
 * The browser's Back and the dialogs of the card's: every Back is the dialog's while one is open,
 * from the inside out, and leaves nothing behind that another would land on.
 */
import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { fakeDialogManager } from './helpers/fake-dialog-manager';
import { FakeHistory, fakeHistory } from './helpers/fake-history';
import type * as Types from '../src/config/types';
import { type HistoryDay, dayHistory } from '../src/interaction/day-history';
import type { PopoverParams } from '../src/interaction/popover-model';
import { openDateFieldPicker } from '../src/rendering/date-field-picker';
import type { DayPanelHandle, DayPanelParams, DayPanelSource } from '../src/rendering/day-panel';
import {
  DATE_PICKER_TAG,
  DAY_PANEL_TAG,
  EVENT_POPOVER_TAG,
  OVERLAY_TAG,
  SEARCH_PANEL_TAG,
} from '../src/rendering/dialog-names';
import type { OverlayParams } from '../src/rendering/overlay';
import type { SearchPanelParams } from '../src/rendering/search-panel';
import { openTimeFieldPicker } from '../src/rendering/time-picker';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';
import '../src/dialogs/index';
import '../src/rendering/date-picker';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));

type Dialog = HTMLElement & {
  readonly updateComplete: Promise<boolean>;
  closeDialog(): boolean;
};
type Popover = Dialog & {
  _update(changes: object): void;
  _ask(phase: 'update' | 'delete'): void;
  _requestClose(mode: 'save' | 'discard'): boolean;
  readonly _phase: string;
};

const BEN = { id: 'calendar.ben', name: 'Ben', color: 'rgb(51, 102, 204)' };
const ANNA = { id: 'calendar.anna', name: 'Anna', color: 'rgb(204, 51, 102)' };
const ENTRY = {
  summary: 'Swim',
  dtstart: '2026-11-03T16:00:00+00:00',
  dtend: '2026-11-03T17:00:00+00:00',
  uid: 'u-swim',
};

/** Full size's card, as far as the overlay asks: its day, and a menu of its own. */
class FrameCard extends HTMLElement {
  readonly updateComplete = Promise.resolve(true);
  dayOpen = false;
  day: HistoryDay = {
    isConnected: () => this.isConnected,
    showAgain: () => void (this.dayOpen = true),
    hide: () => void (this.dayOpen = false),
  };
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).append(document.createElement('dialog'));
  }
  setConfig(): void {}
  openOn(): void {}
  fitToWidth(): void {}
  openDay(): void {
    this.dayOpen = true;
    void dayHistory.opened(this.day);
  }
}
customElements.define('test-frame-card', FrameCard);

let browser: FakeHistory;
let added: ReturnType<typeof vi.spyOn>;

/** Long enough for a dialog to play its way out. */
const settle = async (ms = 700): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
};
const step = async (steps: number): Promise<void> => {
  added.mockClear();
  history.go(steps);
  await settle();
  // A browser skips what is added as it is answered, and the next one leaves the dashboard.
  expect(added).not.toHaveBeenCalled();
};
const back = (): Promise<void> => step(-1);

const isOpen = (dialog: Dialog): boolean =>
  dialog.shadowRoot!.querySelector('dialog')?.open === true;

/** The page before the dashboard, one Back away, with no dialog that Forward would bring up. */
async function expectNothingLeft(dialogs: Dialog[]): Promise<void> {
  expect(browser.path).toBe('/home');
  await back();
  expect(browser.path).toBe('/before');
  await step(1);
  await step(1);
  // A day's own entries are stepped off once the page is drawn (`day-history.ts`).
  await settle(4000);
  expect(browser.path).toBe('/home');
  expect(dialogs.map(isOpen)).toEqual(dialogs.map(() => false));
  expect(browser.state).not.toHaveProperty('dialog');
}

let panelHandle: DayPanelHandle;
/** What the Day Panel draws, a day or a page over it, its one row named. */
const source = (row: string): DayPanelSource => ({
  rows: () => html`<div class="row">${row}</div>`,
  titleFit: () => ({ cutLines: 1, capped: false, oneLine: false }),
  styles: () => ({}),
  attach: (panel) => {
    panelHandle = panel;
    return () => undefined;
  },
  activate: () => undefined,
});

/** Home Assistant on the dashboard; `answer` is what its calendars and its writes wait for. */
function page(levels = true, version = '2026.12.3') {
  const manager = fakeDialogManager(levels);
  let answers: Array<{ from?: string; give(refused?: object): void }> = [];
  let holds = false;
  const waits = <T>(value: T, from?: string): Promise<T> =>
    holds
      ? new Promise((resolve, reject) => {
          answers.push({
            from,
            give: (refused) => (refused ? reject(refused) : resolve(value)),
          });
        })
      : Promise.resolve(value);
  const row = {
    ...ENTRY,
    rrule: null,
    recurrence_id: null,
    start: { dateTime: ENTRY.dtstart },
    end: { dateTime: ENTRY.dtend },
  };
  const callWS = vi.fn((message: { type: string; entity_id?: string }) =>
    message.type.startsWith('calendar/')
      ? waits(undefined, message.entity_id)
      : Promise.reject({ code: 'unknown_command' }),
  );
  const hass = {
    config: { version },
    states: {},
    localize: () => '',
    callApi: vi.fn(() => waits([row])),
    callWS,
  } as unknown as Types.Hass;
  const show = async <T extends Dialog>(tag: string, params: unknown): Promise<T> => {
    // As the card asks for it (`_showDialog`).
    const over = Boolean((history.state as { dialog?: unknown } | null)?.dialog);
    const dialog = await manager.show<T & { showDialog(): void }>(tag, params, hass, over);
    await settle();
    expect(isOpen(dialog)).toBe(true);
    return dialog;
  };
  return {
    manager,
    hold: () => void (holds = true),
    /** Answers all that is asked, or what one calendar is. */
    answer: async (refused?: object, from?: string) => {
      const now = answers.filter((each) => from === undefined || each.from === from);
      answers = answers.filter((each) => !now.includes(each));
      for (const { give } of now) give(refused);
      await settle();
    },
    writes: () =>
      callWS.mock.calls.filter(([{ type }]) => type.startsWith('calendar/event/')).length,
    adding: () =>
      show<Popover>(EVENT_POPOVER_TAG, {
        mode: 'new',
        calendarId: BEN.id,
        canEdit: true,
        canDelete: false,
        calendars: [BEN, ANNA],
        language: 'en',
        hour24: true,
        dark: false,
        date: new Date(2026, 10, 3),
        updated: vi.fn(),
      } as unknown as PopoverParams),
    details: (entry: object = {}) =>
      show<Popover>(EVENT_POPOVER_TAG, {
        mode: 'event',
        calendarId: BEN.id,
        entry: { ...ENTRY, ...entry },
        canEdit: true,
        canDelete: true,
        calendars: [BEN, ANNA],
        language: 'en',
        hour24: true,
        dark: false,
        updated: vi.fn(),
      } as unknown as PopoverParams),
    search: () =>
      show(SEARCH_PANEL_TAG, {
        source: {
          loading: false,
          failed: [],
          find: () => [],
          attach: () => vi.fn(),
          pick: vi.fn(),
        },
        hang: 'left',
        dark: false,
        language: 'en',
        pastOpacity: 1,
      } as unknown as SearchPanelParams),
    datePicker: () =>
      show(DATE_PICKER_TAG, {
        dark: false,
        language: 'en',
        date: new Date(2026, 10, 3),
        firstDay: 1,
        todayColor: 'red',
        tints: {},
        isWeekend: () => false,
        pick: vi.fn(),
      }),
    dayPanel: () =>
      show(DAY_PANEL_TAG, {
        source: source('Dentist'),
        title: 'Tuesday',
        dark: false,
        language: 'en',
      } as unknown as DayPanelParams),
    fullSize: async () => {
      const overlay = await show(OVERLAY_TAG, {
        cardTag: 'test-frame-card',
        language: 'en',
        config: {},
        day: null,
        hidden: [],
        label: 'Family',
      } as OverlayParams);
      return { overlay, card: overlay.shadowRoot!.querySelector<FrameCard>('test-frame-card')! };
    },
  };
}

answerNullForFocusElsewhere();
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 3, 9));
  browser = fakeHistory();
  added = vi.spyOn(FakeHistory.prototype, 'pushState');
});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const SERIES = { rrule: 'FREQ=DAILY', recurrence_id: '20261103T160000' };

type Page = ReturnType<typeof page>;

/** An event's details asking whether to delete one or all. */
async function asking(on: Page): Promise<Popover> {
  const popover = await on.details(SERIES);
  popover._ask('delete');
  await settle();
  return popover;
}

/** An event's details whose change is on its way to the calendar. */
async function writing(on: Page): Promise<Popover> {
  const popover = await on.details();
  popover._update({ summary: 'Swim lesson' });
  popover._requestClose('save');
  on.hold();
  await settle(0);
  return popover;
}

interface Told {
  id: string;
  message?: string;
  duration?: number;
}

/** What Home Assistant's notices say from here on, each as it is told. */
function notices(all: Told[] = []): string[] {
  const told: string[] = [];
  const hear = (ev: Event) => {
    const { detail } = ev as CustomEvent<Told>;
    all.push(detail);
    told.push(detail.duration === 0 ? 'taken away' : detail.message!);
  };
  window.addEventListener('hass-notification', hear);
  onTestFinished(() => window.removeEventListener('hass-notification', hear));
  return told;
}

const asks = (popover: Popover): boolean => !!popover.shadowRoot!.querySelector('.ask');

describe('the browser’s Back and an open dialog', () => {
  /** What a Back closes inside an event's details, and what says that it is open. */
  const inside: Array<[string, (on: Page) => Promise<[Popover, () => unknown]>]> = [
    [
      'the question which events are meant',
      async (on) => {
        const popover = await asking(on);
        return [popover, () => asks(popover)];
      },
    ],
    [
      'a save that waits for the calendar',
      async (on) => {
        const popover = await on.details();
        popover._update({ summary: 'Swim lesson' });
        on.hold();
        popover._requestClose('save');
        return [popover, () => popover._phase === 'saving'];
      },
    ],
    [
      'a field’s date picker',
      async (on) => {
        const popover = await on.details();
        const root = popover.shadowRoot!;
        root.querySelector<HTMLElement>('button.cell.time')!.click();
        await settle();
        root.querySelector<HTMLElement>('button.date-field')!.click();
        return [popover, () => root.querySelector(DATE_PICKER_TAG)];
      },
    ],
    [
      'a choice’s menu',
      async (on) => {
        const popover = await on.details();
        popover.shadowRoot!.querySelector<HTMLElement>('button.cell.calendar')!.click();
        return [popover, () => popover.shadowRoot!.querySelector('dialog dialog[open]')];
      },
    ],
  ];

  it.each(inside)('closes %s, the next the details, and the next leaves', async (_what, start) => {
    const [popover, there] = await start(page());
    await settle();
    expect(there()).toBeTruthy();
    await back();
    expect([isOpen(popover), !!there(), browser.path]).toEqual([true, false, '/home']);
    await back();
    expect([isOpen(popover), browser.path]).toEqual([false, '/home']);
    await expectNothingLeft([popover]);
  });

  it.each(inside)('leaves no entry once %s was closed and then Cancel', async (_what, start) => {
    const [popover] = await start(page());
    await settle();
    await back();
    popover._requestClose('discard');
    await settle();
    await expectNothingLeft([popover]);
  });

  it('waits with the details for a write under way, however often it is pressed', async () => {
    const on = page();
    const popover = await writing(on);
    for (let times = 0; times < 3; times += 1) {
      await back();
      expect([isOpen(popover), popover._phase, browser.path]).toEqual([true, 'saving', '/home']);
    }
    // Saved between a Back and the step onto the entry again, too: nothing is left there.
    history.go(-1);
    await vi.advanceTimersByTimeAsync(7);
    await on.answer();
    expect(isOpen(popover)).toBe(false);
    await expectNothingLeft([popover]);
  });

  it.each<[string, (on: Page) => Promise<Dialog>]>([
    ['search', (on) => on.search()],
    ['the date picker', (on) => on.datePicker()],
    ['the Day Panel', (on) => on.dayPanel()],
    ['full size', async (on) => (await on.fullSize()).overlay],
  ])('closes %s, and the next leaves', async (_what, start) => {
    const dialog = await start(page());
    await back();
    expect([isOpen(dialog), browser.path]).toEqual([false, '/home']);
    await expectNothingLeft([dialog]);
  });

  it('closes what is open over another first, one at a time', async () => {
    const on = page();
    const { overlay, card } = await on.fullSize();
    const panel = await on.dayPanel();
    const all = [overlay, panel, await asking(on)];
    const steps: unknown[] = [];
    for (let times = 0; times < 4; times += 1) {
      await back();
      steps.push([all.filter(isOpen).length, browser.path]);
    }
    expect(steps).toEqual([
      [3, '/home'],
      [2, '/home'],
      [1, '/home'],
      [0, '/home'],
    ]);
    expect(card.isConnected).toBe(false);
    await expectNothingLeft(all);
  });

  it('closes the details over a day in full size, a menu over the day, the day, then full size', async () => {
    const on = page();
    const { overlay, card } = await on.fullSize();
    const menu = card.shadowRoot!.querySelector('dialog')!;
    card.openDay();
    await settle();
    const popover = await asking(on);
    const steps: unknown[] = [];
    const press = async (): Promise<void> => {
      await back();
      steps.push([asks(popover), isOpen(popover), menu.open, card.dayOpen, isOpen(overlay)]);
    };
    await press();
    await press();
    menu.showModal();
    await press();
    await press();
    await press();
    expect(steps).toEqual([
      [false, true, false, true, true],
      [false, false, false, true, true],
      [false, false, false, true, true],
      [false, false, false, false, true],
      [false, false, false, false, false],
    ]);
    await expectNothingLeft([popover, overlay]);
  });

  it('takes a day in full size along, however full size closes', async () => {
    const { overlay, card } = await page().fullSize();
    card.openDay();
    await settle();
    expect(browser.index).toBe(3);
    (overlay as unknown as { _dismiss(): boolean })._dismiss();
    await settle();
    expect(browser.index).toBe(1);
    await expectNothingLeft([overlay]);
  });

  it('turns the Day Panel’s pages back one by one before it closes, but not to navigate', async () => {
    const on = page();
    const { overlay } = await on.fullSize();
    const panel = await on.dayPanel();
    const turn = async (to: string): Promise<void> => {
      panelHandle.open(source(to), { label: 'Tuesday', refocus: () => null });
      await settle();
    };
    await turn('Overdue');
    await turn('Older');
    const steps: unknown[] = [];
    for (let times = 0; times < 4; times += 1) {
      steps.push([panel.shadowRoot!.querySelector('.row')?.textContent, isOpen(overlay)]);
      await back();
    }
    expect(steps).toEqual([
      ['Older', true],
      ['Overdue', true],
      ['Dentist', true],
      [undefined, true],
    ]);
    await expectNothingLeft([panel, overlay]);

    await on.dayPanel();
    await turn('Overdue');
    on.manager.navigate('/calendar');
    await settle();
    expect([isOpen(panel), browser.path]).toEqual([false, '/calendar']);
  });

  it('closes a menu of the card in full size before full size', async () => {
    const { overlay, card } = await page().fullSize();
    const menu = card.shadowRoot!.querySelector('dialog')!;
    menu.showModal();
    await back();
    expect([menu.open, isOpen(overlay)]).toEqual([false, true]);
    await back();
    expect(isOpen(overlay)).toBe(false);
    await expectNothingLeft([overlay]);
  });

  /** A picker beside a to-do's field in a card, another time chosen in the time's. */
  const picksIn = async (root: ShadowRoot, which: string) => {
    const field = root.appendChild(document.createElement('button'));
    const pick = vi.fn();
    const look = { dark: false, language: 'en', pick };
    const picker = (which === 'date'
      ? openDateFieldPicker(field, '2026-11-03', {
          ...look,
          calendar: { firstDay: 1, todayColor: 'red', tints: {}, isWeekend: () => false },
        })
      : openTimeFieldPicker(field, '10:00', {
          ...look,
          title: 'Time',
          at: (value) => new Date(`2026-11-03T${value}:00`),
          hour24: true,
        })) as unknown as Dialog;
    await settle();
    expect(isOpen(picker)).toBe(true);
    if (which === 'time') {
      picker.shadowRoot!.querySelectorAll<HTMLButtonElement>('[role="radio"]')[16].click();
      await picker.updateComplete;
    }
    return { picker, pick };
  };

  it.each(['date', 'time'])(
    'closes a to-do’s %s picker on the dashboard, and takes nothing of it (backlog item 1146)',
    async (which) => {
      page();
      const card = document.body.appendChild(document.createElement('div'));
      const { picker, pick } = await picksIn(card.attachShadow({ mode: 'open' }), which);
      await back();
      expect([browser.path, picker.isConnected]).toEqual(['/home', false]);
      expect(pick).not.toHaveBeenCalled();
      await expectNothingLeft([]);
    },
  );

  it.each(['date', 'time'])(
    'has one Back leave the dashboard once a %s is taken in its picker (backlog item 1146)',
    async (which) => {
      page();
      const card = document.body.appendChild(document.createElement('div'));
      const { picker, pick } = await picksIn(card.attachShadow({ mode: 'open' }), which);
      picker
        .shadowRoot!.querySelector<HTMLButtonElement>(which === 'date' ? '.day' : '.primary')!
        .click();
      await settle();
      expect(pick).toHaveBeenCalledTimes(1);
      await expectNothingLeft([]);
    },
  );

  it.each(['date', 'time'])(
    'closes a to-do’s %s picker in full size before full size, and takes nothing of it',
    async (which) => {
      const { overlay, card } = await page().fullSize();
      const { picker, pick } = await picksIn(card.shadowRoot!, which);
      await back();
      expect([picker.isConnected, isOpen(overlay)]).toEqual([false, true]);
      expect(pick).not.toHaveBeenCalled();
      await back();
      expect(isOpen(overlay)).toBe(false);
      await expectNothingLeft([overlay]);
    },
  );

  it('closes the details over an opened day, whose own entry the next Back takes', async () => {
    const on = page();
    let shown = true;
    const day: HistoryDay = {
      isConnected: () => true,
      showAgain: () => void (shown = true),
      hide: () => void (shown = false),
    };
    onTestFinished(() => dayHistory.closed(day));
    void dayHistory.opened(day);
    await settle();
    const popover = await asking(on);
    const steps: unknown[] = [];
    for (let times = 0; times < 3; times += 1) {
      await back();
      steps.push([isOpen(popover), shown, browser.path]);
    }
    expect(steps).toEqual([
      [true, true, '/home'],
      [false, true, '/home'],
      [false, false, '/home'],
    ]);
    await back();
    expect(browser.path).toBe('/before');
  });

  // Home Assistant adds an entry of its own for a dialog under one that closes, but none of the card's
  // is one to it.
  it.each([
    ['2026.5', false],
    ['2027.1', true],
  ])(
    'closes More Info over two of the card’s, then those, in Home Assistant %s',
    async (_, levels) => {
      const on = page(levels);
      const { overlay } = await on.fullSize();
      const panel = await on.dayPanel();
      const info = Object.assign(document.createElement('div'), { closed: 0 });
      vi.spyOn(document, 'createElement').mockReturnValueOnce(info);
      Object.assign(info, { showDialog: () => undefined, closeDialog: () => !!(info.closed += 1) });
      await on.manager.show('ha-more-info-dialog', {}, undefined);
      const steps: unknown[] = [];
      for (let times = 0; times < 3; times += 1) {
        await back();
        steps.push([info.closed, isOpen(panel), isOpen(overlay), browser.path]);
      }
      expect(steps).toEqual([
        [1, true, true, '/home'],
        [1, false, true, '/home'],
        [1, false, false, '/home'],
      ]);
      await expectNothingLeft([panel, overlay]);
    },
  );

  it('leaves the entry to Home Assistant where it opens over a dialog of its own', async () => {
    const on = page();
    const info = document.createElement('div');
    vi.spyOn(document, 'createElement').mockReturnValueOnce(info);
    Object.assign(info, { showDialog: () => undefined, closeDialog: () => true });
    await on.manager.show('ha-more-info-dialog', {}, undefined);
    for (const [by, path] of [
      [-1, '/home'],
      // Watched all the same, or it could stay over another page.
      [-2, '/before'],
    ] as const) {
      const panel = await on.dayPanel();
      await settle(2000);
      expect([browser.index, browser.state]).toEqual([2, { dialog: DAY_PANEL_TAG }]);
      history.go(by);
      await settle();
      expect([isOpen(panel), browser.path]).toEqual([false, path]);
    }
  });

  it('opens over a dialog closed by the same press once that one’s entry is stepped off', async () => {
    const on = page();
    const search = await on.search();
    (search as unknown as { _dismiss(): boolean })._dismiss();
    const popover = await on.details();
    expect([isOpen(search), isOpen(popover), browser.index]).toEqual([false, true, 2]);
    await back();
    await expectNothingLeft([search, popover]);
  });

  it('is one opening’s, not its element’s: what was asked of one never closes the next', async () => {
    const on = page();
    const { overlay } = await on.fullSize();
    const popover = await asking(on);
    // Another card opens an event of its own as the page is on its way back to the first one's entry.
    history.go(-1);
    await vi.advanceTimersByTimeAsync(7);
    const other = await on.details({ summary: 'Climbing', uid: 'u-climbing' });
    expect(other).toBe(popover);
    expect([isOpen(popover), isOpen(overlay)]).toEqual([true, true]);
    await back();
    expect([isOpen(popover), isOpen(overlay)]).toEqual([false, true]);
    await back();
    await expectNothingLeft([popover, overlay]);

    // Opened anew where it is, it has one entry too, and the first opening no say in it.
    await on.details();
    const first = (popover as unknown as { _inHistory: HistoryDay })._inHistory;
    await on.details({ summary: 'Climbing', uid: 'u-climbing' });
    expect([first.hide('left'), isOpen(popover), browser.index]).toEqual([true, true, 2]);
    await back();
    await expectNothingLeft([popover]);
  });

  it('puts nothing in the place of the browser’s own functions', async () => {
    const calls: string[] = [];
    for (const name of ['back', 'forward', 'go', 'pushState', 'replaceState'] as const) {
      const { [name]: own } = browser as unknown as Record<string, (...args: unknown[]) => void>;
      Object.defineProperty(browser, name, {
        configurable: false,
        writable: false,
        value: (...args: unknown[]) => {
          calls.push(name);
          own.apply(browser, args);
        },
      });
    }
    const popover = await asking(page());
    await back();
    await back();
    expect(isOpen(popover)).toBe(false);
    expect(calls).toContain('pushState');
    await expectNothingLeft([popover]);
  });
});

describe('a dialog and the page under it', () => {
  it.each<[string, (on: Page) => Promise<Dialog>]>([
    ['a question', asking],
    ['a write', writing],
    ['full size', async (on) => (await on.fullSize()).overlay],
  ])('never stays over a page the browser jumped to: %s', async (_what, start) => {
    const on = page();
    const dialog = await start(on);
    await step(-2);
    expect([isOpen(dialog), browser.path]).toEqual([false, '/before']);
    await on.answer();
    await step(1);
    await step(1);
    await settle(4000);
    expect([isOpen(dialog), browser.index]).toEqual([false, 1]);
  });

  it.each([
    ['in turn', false],
    // Chromium drops the step under way for the Back pressed over it.
    ['with the way back dropped', true],
  ])('nor after two Backs in no time, which close two things: %s', async (_what, drops) => {
    const quick = async (): Promise<void> => {
      history.go(-1);
      history.go(-1);
      await settle();
    };
    const on = page();
    if (drops) {
      let asked = 0;
      const { go } = FakeHistory.prototype;
      vi.spyOn(FakeHistory.prototype, 'go').mockImplementation(function (this: FakeHistory, by) {
        if (by > 0 && (asked += 1) === 1) return;
        go.call(this, by);
      });
    }
    const popover = await asking(on);
    await quick();
    expect([isOpen(popover), browser.path, browser.index]).toEqual([false, '/home', 1]);
    vi.restoreAllMocks();
    added = vi.spyOn(FakeHistory.prototype, 'pushState');
    await expectNothingLeft([popover]);

    // Over full size, which is a third thing.
    const { overlay } = await on.fullSize();
    await asking(on);
    await quick();
    expect([isOpen(popover), isOpen(overlay), browser.index]).toEqual([false, true, 2]);
    await back();
    await expectNothingLeft([popover, overlay]);
  });

  it('nor where it never got an entry', async () => {
    const on = page();
    browser.refuses = true;
    const popover = await asking(on);
    browser.refuses = false;
    expect(browser.index).toBe(1);
    await step(-1);
    expect([isOpen(popover), browser.path]).toEqual([false, '/before']);
  });

  it('is asked before a page is navigated to, which waits as for Home Assistant’s own', async () => {
    const on = page();
    const popover = await asking(on);
    const routes: string[] = [];
    const reader = () => routes.push(location.pathname);
    window.addEventListener('location-changed', reader);
    onTestFinished(() => window.removeEventListener('location-changed', reader));

    on.manager.navigate('/calendar');
    await settle();
    // Put back before anything could draw the other page.
    expect(routes).toEqual(['/home', '/home']);
    expect([isOpen(popover), asks(popover), browser.path, browser.index]).toEqual([
      true,
      false,
      '/home',
      2,
    ]);
    on.manager.navigate('/calendar');
    await settle();
    expect([isOpen(popover), browser.path]).toEqual([false, '/calendar']);
    // Back from there comes to the dashboard, past the entry the dialog had.
    history.go(-1);
    await settle(4000);
    expect([browser.path, browser.index]).toEqual(['/home', 1]);
  });

  it('keeps its page where another took its entry’s place, a write longer than a question', async () => {
    const on = page();
    const popover = await writing(on);
    for (let times = 0; times < 2; times += 1) {
      on.manager.navigate('/calendar', true);
      await settle();
      expect([isOpen(popover), browser.path, browser.index]).toEqual([true, '/home', 2]);
    }
    await on.answer();
    expect(isOpen(popover)).toBe(false);
    await expectNothingLeft([popover]);
  });

  it('writes on where it was left behind, and says so only where that failed', async () => {
    const told = notices();
    for (const refused of [undefined, { message: 'Read-only' }]) {
      const on = page();
      await writing(on);
      await step(-2);
      await on.answer(refused);
      expect(told).toEqual(refused ? ['Read-only'] : []);
      await step(1);
    }
  });

  it('checks and writes a save pressed before the browser jumped away, once', async () => {
    const told = notices();
    const on = page();
    const popover = await on.details();
    popover._update({ summary: 'Swim lesson' });
    on.hold();
    popover._requestClose('save');
    await settle(0);
    await step(-2);
    expect([isOpen(popover), on.writes()]).toEqual([false, 0]);
    await on.answer();
    expect(on.writes()).toBe(1);
    // Opened anew in the same element before the write fails, which is still said.
    await step(1);
    await on.details();
    await step(-1);
    await on.answer({ message: 'Read-only' });
    expect([on.writes(), told]).toEqual([1, ['Read-only']]);
  });

  it('writes nothing left behind once its times would mean others, and says so', async () => {
    const told = notices();
    const on = page();
    const popover = await on.details();
    popover._update({ summary: 'Swim lesson' });
    on.hold();
    popover._requestClose('save');
    await settle(0);
    await step(-2);
    // The card reads another time zone by the time the calendar answers.
    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    onTestFinished(() => Zone.use(undefined));
    await on.answer();
    expect(on.writes()).toBe(0);
    expect(told).toEqual([expect.stringContaining('This change wasn’t saved.')]);
  });

  it('names a calendar that never answered an add left behind', async () => {
    const told = notices();
    for (const alsoIn of [[], [ANNA.id]]) {
      const on = page();
      const popover = await on.adding();
      popover._update({ summary: 'Swim lesson', alsoIn });
      on.hold();
      popover._requestClose('save');
      await settle(0);
      await step(-2);
      await on.answer({ code: 3 });
      await step(1);
    }
    expect(told).toEqual(['Not confirmed yet: Ben', 'Not confirmed yet: Ben and Anna']);
  });

  /** An add to two calendars, left behind before either answered. */
  async function leftAdding(on: Page): Promise<void> {
    const popover = await on.adding();
    popover._update({ summary: 'Swim lesson', alsoIn: [ANNA.id] });
    on.hold();
    popover._requestClose('save');
    await settle(0);
    await step(-2);
  }

  it('says of an add left behind what each calendar did', async () => {
    const told = notices();
    for (const anna of [undefined, { code: 3 }]) {
      const on = page();
      await leftAdding(on);
      await on.answer(anna, ANNA.id);
      told.length = 0;
      await on.answer({ message: 'Read-only' }, BEN.id);
      expect(told).toEqual([
        `Not added to Ben: Read-only · ${anna ? 'Not confirmed yet: Anna' : 'Added to Anna'}`,
      ]);
      expect(on.writes()).toBe(2);
      await step(1);
    }
  });

  it('says a refusal at once, and in time which calendar never answered', async () => {
    const told = notices();
    const on = page();
    await leftAdding(on);
    await on.answer({ message: 'Read-only' }, BEN.id);
    expect(told.splice(0)).toEqual(['Not added to Ben: Read-only']);
    await settle(13000);
    expect(told).toEqual([]);
    await settle(2000);
    expect(told.splice(0)).toEqual(['Not added to Ben: Read-only · Not confirmed yet: Anna']);
    // It does answer after all.
    await on.answer(undefined, ANNA.id);
    expect(told.splice(0)).toEqual(['Not added to Ben: Read-only · Added to Anna']);
    await settle(60000);
    expect([told, on.writes()]).toEqual([[], 2]);
  });

  it('says a single write left behind isn’t confirmed, and never writes it again', async () => {
    const told = notices();
    const on = page();
    await writing(on);
    await step(-2);
    await settle(16000);
    expect(told.splice(0)).toEqual(['Not confirmed yet: Ben']);
    await on.answer();
    await settle(60000);
    expect([told, on.writes()]).toEqual([['taken away'], 1]);
  });

  it('corrects the one notice a save has, and never another save’s', async () => {
    const all: Told[] = [];
    const told = notices(all);
    const on = page();
    await leftAdding(on);
    await on.answer(undefined, BEN.id);
    await settle(16000);
    await on.answer(undefined, ANNA.id);
    expect(told.splice(0)).toEqual([
      'Not confirmed yet: Anna · Added to Ben',
      'Added to Ben and Anna',
    ]);
    await step(1);
    await leftAdding(on);
    await on.answer({ message: 'Read-only' });
    const [first, second, third] = all.map(({ id }) => id);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it.each([
    ['2026.5.4', []],
    ['2026.12.3', ['Added to Ben and Anna']],
  ])('leaves a newer notice standing where there is room for one: %s', async (version, late) => {
    const told = notices();
    const on = page(true, version);
    await leftAdding(on);
    await on.answer(undefined, BEN.id);
    await settle(16000);
    window.dispatchEvent(
      new CustomEvent('hass-notification', { detail: { id: 'newer', message: 'Newer' } }),
    );
    told.length = 0;
    await on.answer(undefined, ANNA.id);
    expect(told).toEqual(late);
  });

  it('says a refusal that came before it was left, but none its popover has shown', async () => {
    const told = notices();
    const on = page();
    let popover = await on.adding();
    popover._update({ summary: 'Swim lesson', alsoIn: [ANNA.id] });
    on.hold();
    popover._requestClose('save');
    await settle(0);
    await on.answer({ message: 'Read-only' }, BEN.id);
    await step(-2);
    expect(told.splice(0)).toEqual(['Not added to Ben: Read-only']);
    await on.answer();
    await step(1);
    told.length = 0;

    popover = await on.details();
    popover._update({ summary: 'Swim lesson' });
    popover._requestClose('save');
    await settle(0);
    await on.answer();
    await on.answer({ message: 'Read-only' });
    expect(popover._phase).toBe('edit');
    await step(-2);
    await settle(20000);
    expect(told).toEqual([]);
  });

  it('adds the next event to every calendar, whatever one left behind has done', async () => {
    const on = page();
    const add = async (): Promise<void> => {
      const popover = await on.adding();
      popover._update({ summary: 'Swim lesson', alsoIn: [ANNA.id] });
      on.hold();
      popover._requestClose('save');
      await settle(0);
    };
    await add();
    await step(-2);
    await step(1);
    const next = await on.adding();
    await on.answer();
    next._update({ summary: 'Swim', alsoIn: [ANNA.id] });
    next._requestClose('save');
    await settle(0);
    expect(on.writes()).toBe(4);
    await on.answer();
    expect(isOpen(next)).toBe(false);
  });

  it('closes after its date picker by two Backs pressed as one', async () => {
    const animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel: vi.fn() }));
    Object.assign(HTMLElement.prototype, { animate });
    onTestFinished(() => void delete (HTMLElement.prototype as { animate?: unknown }).animate);
    const popover = await page().details();
    const root = popover.shadowRoot!;
    root.querySelector<HTMLElement>('button.cell.time')!.click();
    await settle();
    root.querySelector<HTMLElement>('button.date-field')!.click();
    await settle();
    expect(root.querySelector(DATE_PICKER_TAG)).not.toBeNull();
    history.go(-1);
    await settle(60);
    history.go(-1);
    await settle(400);
    expect([isOpen(popover), browser.path, browser.index]).toEqual([false, '/home', 1]);
  });

  it('is gone at once where its page is, and plays its way out where it isn’t', async () => {
    const animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel: vi.fn() }));
    Object.assign(HTMLElement.prototype, { animate });
    onTestFinished(() => void delete (HTMLElement.prototype as { animate?: unknown }).animate);
    const popover = await asking(page());
    history.go(-2);
    await settle(10);
    expect([isOpen(popover), browser.path]).toEqual([false, '/before']);
    expect(animate).not.toHaveBeenCalled();

    await step(1);
    const again = await page().details();
    history.go(-1);
    await settle(10);
    expect([isOpen(again), animate.mock.calls.length > 0]).toEqual([true, true]);
    history.go(-1);
    await settle(10);
    expect([isOpen(again), browser.path]).toEqual([false, '/before']);
  });

  it('leaves the page a script went to with a copy of its state', async () => {
    const popover = await page().details();
    history.pushState({ ...(history.state as object), foreign: true }, '', '/calendar?from=kiosk');
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
    await settle(4000);
    expect([isOpen(popover), browser.path, browser.search]).toEqual([
      false,
      '/calendar',
      '?from=kiosk',
    ]);
    expect(browser.state).toMatchObject({ foreign: true });
  });

  it('is over with its page where a hidden page comes back without it', async () => {
    const popover = await asking(page());
    browser.index = 0;
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    await settle();
    expect(isOpen(popover)).toBe(false);
  });
});
