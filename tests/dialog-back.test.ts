/**
 * The browser's Back and the dialogs of the card's: every Back is the dialog's while one is open,
 * from the inside out, and leaves nothing behind that another would land on.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { fakeDialogManager } from './helpers/fake-dialog-manager';
import { FakeHistory, fakeHistory } from './helpers/fake-history';
import type * as Types from '../src/config/types';
import { type HistoryDay, dayHistory } from '../src/interaction/day-history';
import type { PopoverParams } from '../src/interaction/popover-model';
import type { DayPanelParams } from '../src/rendering/day-panel';
import {
  DATE_PICKER_TAG,
  DAY_PANEL_TAG,
  EVENT_POPOVER_TAG,
  OVERLAY_TAG,
  SEARCH_PANEL_TAG,
} from '../src/rendering/dialog-names';
import type { OverlayParams } from '../src/rendering/overlay';
import type { SearchPanelParams } from '../src/rendering/search-panel';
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
  _requestClose(mode: 'save'): boolean;
  readonly _phase: string;
};

const RELEASES: Array<[string, boolean]> = [
  ['2026.5', false],
  ['2027.1', true],
];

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
    inFullSize: () => true,
    dialogLevels: () => true,
    showAgain: () => void (this.dayOpen = true),
    hide: () => void (this.dayOpen = false),
  };
  readonly dayInHistory = this.day;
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
  expect(Object.keys(browser)).not.toContain('back');
  expect(Object.keys(browser)).not.toContain('pushState');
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

/** Home Assistant on the dashboard; `answer` is what its calendars and its writes wait for. */
function page(levels: boolean) {
  const manager = fakeDialogManager(levels);
  let answer: (() => void) | undefined;
  let holds = false;
  const waits = <T>(value: T): Promise<T> =>
    holds ? new Promise((resolve) => (answer = () => resolve(value))) : Promise.resolve(value);
  const row = {
    ...ENTRY,
    rrule: null,
    recurrence_id: null,
    start: { dateTime: ENTRY.dtstart },
    end: { dateTime: ENTRY.dtend },
  };
  const hass = {
    states: {},
    localize: () => '',
    callApi: vi.fn(() => waits([row])),
    callWS: vi.fn((message: { type: string }) =>
      message.type.startsWith('calendar/')
        ? waits(undefined)
        : Promise.reject({ code: 'unknown_command' }),
    ),
  } as unknown as Types.Hass;
  const show = async <T extends Dialog>(tag: string, params: unknown): Promise<T> => {
    const dialog = await manager.show<T & { showDialog(): void }>(tag, params, hass);
    await settle();
    expect(isOpen(dialog)).toBe(true);
    return dialog;
  };
  return {
    manager,
    hold: () => void (holds = true),
    answer: async () => {
      answer?.();
      await settle();
    },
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
        source: {
          rows: () => '',
          titleFit: () => ({ cutLines: 1, capped: false, oneLine: false }),
          styles: () => ({}),
          attach: () => vi.fn(),
          activate: vi.fn(),
        },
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

describe.each(RELEASES)('a Back in Home Assistant %s', (_release, levels) => {
  const SERIES = { rrule: 'FREQ=DAILY', recurrence_id: '20261103T160000' };
  /** What a Back closes inside an event's details, and what says that it is open. */
  const inside: Array<
    [string, (on: ReturnType<typeof page>) => Promise<[Popover, () => unknown]>]
  > = [
    [
      'the question which events are meant',
      async (on) => {
        const popover = await on.details(SERIES);
        popover._ask('delete');
        return [popover, () => popover.shadowRoot!.querySelector('.ask')];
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
    const [popover, there] = await start(page(levels));
    await settle();
    expect(there()).toBeTruthy();
    await back();
    expect([isOpen(popover), !!there(), browser.path]).toEqual([true, false, '/home']);
    await back();
    expect([isOpen(popover), browser.path]).toEqual([false, '/home']);
    await expectNothingLeft([popover]);
  });

  it.each(inside)('leaves no entry once %s was closed and then Cancel', async (_what, start) => {
    const [popover] = await start(page(levels));
    await settle();
    await back();
    popover.closeDialog();
    await settle();
    await expectNothingLeft([popover]);
  });

  it('waits with the details for a write under way, however often it is pressed', async () => {
    const on = page(levels);
    const popover = await on.details();
    popover._update({ summary: 'Swim lesson' });
    popover._requestClose('save');
    on.hold();
    await settle(0);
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

  it.each<[string, (on: ReturnType<typeof page>) => Promise<Dialog>]>([
    ['search', (on) => on.search()],
    ['the date picker', (on) => on.datePicker()],
    ['the Day Panel', (on) => on.dayPanel()],
    ['full size', async (on) => (await on.fullSize()).overlay],
  ])('closes %s, and the next leaves', async (_what, start) => {
    const dialog = await start(page(levels));
    await back();
    expect([isOpen(dialog), browser.path]).toEqual([false, '/home']);
    await expectNothingLeft([dialog]);
  });

  it('closes what is open over another first, adding no entry for the one under it', async () => {
    const on = page(levels);
    const { overlay, card } = await on.fullSize();
    const panel = await on.dayPanel();
    const popover = await on.details(SERIES);
    popover._ask('delete');
    await settle();
    const all = [overlay, panel, popover];
    const steps: unknown[] = [];
    for (let times = 0; times < 4; times += 1) {
      await back();
      steps.push([all.filter(isOpen).length, on.manager.open().length, browser.path]);
    }
    expect(steps).toEqual([
      [3, 3, '/home'],
      [2, 2, '/home'],
      [1, 1, '/home'],
      [0, 0, '/home'],
    ]);
    expect(card.isConnected).toBe(false);
    await expectNothingLeft(all);
  });

  it('closes a menu of the card in full size before full size', async () => {
    const { overlay, card } = await page(levels).fullSize();
    const menu = card.shadowRoot!.querySelector('dialog')!;
    menu.showModal();
    await back();
    expect([menu.open, isOpen(overlay)]).toEqual([false, true]);
    await back();
    expect(isOpen(overlay)).toBe(false);
    await expectNothingLeft([overlay]);
  });

  it('closes for a page navigated to from a dialog of Home Assistant’s above it', async () => {
    const on = page(levels);
    const { overlay } = await on.fullSize();
    const panel = await on.dayPanel();
    // Closing still, its entry with it, as Home Assistant asks the next.
    history.replaceState({ dialog: 'ha-more-info-dialog' }, '');
    expect([panel.closeDialog(), overlay.closeDialog()]).toEqual([true, true]);
  });

  it('is Home Assistant’s where a dialog of its own is open above two of the card’s', async () => {
    const on = page(levels);
    await on.fullSize();
    const panel = await on.dayPanel();
    const info = Object.assign(document.createElement('div'), { closed: 0 });
    vi.spyOn(document, 'createElement').mockReturnValueOnce(info);
    Object.assign(info, { showDialog: () => undefined, closeDialog: () => !!(info.closed += 1) });
    await on.manager.show('ha-more-info-dialog', {}, undefined);
    history.go(-1);
    await settle();
    expect([info.closed, isOpen(panel), browser.path]).toEqual([1, true, '/home']);
    expect(browser.state).toEqual({ dialog: DAY_PANEL_TAG });
  });

  it('hands the entry on where the details close by themselves on the way back to it', async () => {
    const on = page(levels);
    const panel = await on.dayPanel();
    const popover = await on.details();
    popover._update({ summary: 'Swim lesson' });
    popover._requestClose('save');
    on.hold();
    await settle(0);
    history.go(-1);
    await vi.advanceTimersByTimeAsync(7);
    await on.answer();
    expect([isOpen(popover), isOpen(panel)]).toEqual([false, true]);
    expect(browser.state).toEqual({ dialog: DAY_PANEL_TAG });
    await back();
    expect(isOpen(panel)).toBe(false);
    await expectNothingLeft([popover, panel]);
  });

  it('gives the history back where the browser never arrives', async () => {
    const popover = await page(levels).details(SERIES);
    popover._ask('delete');
    vi.spyOn(FakeHistory.prototype, 'forward').mockImplementation(() => undefined);
    history.go(-1);
    await settle(1100);
    expect(isOpen(popover)).toBe(true);
    expect(Object.keys(browser)).not.toContain('back');
  });

  it('leaves a step to another page alone, a dialog once opened there', async () => {
    Object.assign(browser.entries[0], { state: { opensDialog: true } });
    const popover = await page(levels).details(SERIES);
    popover._ask('delete');
    await step(-2);
    expect(browser.path).toBe('/before');
  });
});

it('closes the details over a day in full size, then the day, then full size', async () => {
  const on = page(true);
  const { overlay, card } = await on.fullSize();
  card.openDay();
  await settle();
  const popover = await on.details({ rrule: 'FREQ=DAILY', recurrence_id: '20261103T160000' });
  popover._ask('delete');
  await settle();
  const steps: unknown[] = [];
  for (let times = 0; times < 4; times += 1) {
    await back();
    steps.push([
      !!popover.shadowRoot!.querySelector('.ask'),
      isOpen(popover),
      card.dayOpen,
      isOpen(overlay),
    ]);
  }
  expect(steps).toEqual([
    [false, true, true, true],
    [false, false, true, true],
    [false, false, false, true],
    [false, false, false, false],
  ]);
  await expectNothingLeft([popover, overlay]);
});

it('closes the details over an opened day, whose own entry the next Back takes', async () => {
  const on = page(true);
  let shown = true;
  const day: HistoryDay = {
    isConnected: () => true,
    inFullSize: () => false,
    dialogLevels: () => true,
    showAgain: () => void (shown = true),
    hide: () => void (shown = false),
  };
  onTestFinished(() => dayHistory.closed(day));
  void dayHistory.opened(day);
  await settle();
  const popover = await on.details({ rrule: 'FREQ=DAILY', recurrence_id: '20261103T160000' });
  popover._ask('delete');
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
