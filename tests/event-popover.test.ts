import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { choiceAt, choose } from './helpers/choice';
import { declarations } from './helpers/css-declarations';
import { openEventDatePicker, pickEventDate } from './helpers/event-date-picker';
import { labelsAlike } from './helpers/field-labels';
import { fakePinch, fakeViewport } from './helpers/visual-viewport';
import type * as Types from '../src/config/types';
import { PLACES_STORAGE_KEY, resetMapTilesToken } from '../src/interaction/event-map';
import type { PopoverParams } from '../src/interaction/popover-model';
import { BEAK_EDGE, EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { keepInView, roomOf, shellStyles } from '../src/rendering/popover-shell';
import { editAt, keepLineBreaks, placeInField } from '../src/todos/field-text';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

/**
 * The event popover as Home Assistant's dialog manager drives it: `showDialog` before the
 * element is attached, then the native modal, then `dialog-closed` once it is gone. Every write
 * goes through `hass.callWS`, which these tests stub and read back.
 */

type Popover = HTMLElement & {
  hass?: Types.Hass;
  showDialog(params: PopoverParams): void;
  closeDialog(): boolean;
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
};

const SWIM = {
  summary: '🏊 Swim',
  dtstart: '2026-11-03T16:00:00+00:00',
  dtend: '2026-11-03T17:00:00+00:00',
  location: 'Riverside Pool',
  description: 'Bring goggles',
  uid: 'u-swim',
};

const WEEKLY = { ...SWIM, rrule: 'FREQ=WEEKLY;BYDAY=TU', recurrence_id: '20261103T160000Z' };

const BEN = { id: 'calendar.ben', name: 'Ben', color: 'rgb(51, 102, 204)' };
const ANNA = { id: 'calendar.anna', name: 'Anna', color: 'rgb(204, 51, 102)' };

const POOL_ZONE = {
  'zone.swim_club': {
    entity_id: 'zone.swim_club',
    state: '0',
    attributes: { friendly_name: 'Riverside Pool', latitude: 52.5, longitude: 13.45 },
  },
};

interface Options {
  locale?: Types.Hass['locale'];
  strings?: Record<string, string>;
  states?: Record<string, unknown>;
  write?: (message: Record<string, unknown>) => Promise<unknown>;
  tiles?: boolean;
  /** Home Assistant's interface language, with the metadata that says which way it runs. */
  dashboard?: 'en' | 'he';
}

/** Lets a save read its event before it writes: the calendar answers a few turns later. */
const asked = async () => {
  for (let turn = 0; turn < 40; turn++) await Promise.resolve();
};

/**
 * Open a popover the way Home Assistant does, and wait for it to draw.
 *
 * @param params - What differs from an editable, deletable event on Ben's calendar
 * @param options - Home Assistant's strings and states, and how its writes answer
 */
async function open(params: Partial<PopoverParams>, options: Options = {}) {
  const callWS = vi.fn(async (message: Record<string, unknown>) => {
    if (message.type === 'map_tiles/access_token') {
      if (options.tiles === false) throw { code: 'unknown_command' };
      return { token: 'tok' };
    }
    return options.write ? options.write(message) : undefined;
  });
  const updated = vi.fn((..._calendarIds: string[]) => undefined);
  const closed = vi.fn();

  const el = document.createElement(EVENT_POPOVER_TAG) as Popover;
  el.hass = {
    locale: options.locale,
    states: options.states ?? {},
    ...(options.dashboard && {
      language: options.dashboard,
      translationMetadata: { translations: { en: { isRTL: false }, he: { isRTL: true } } },
    }),
    callWS,
    // What its calendar holds as a series is saved: the event as it was opened.
    callApi: async () => {
      const { dtstart, dtend, ...entry } = params.entry ?? SWIM;
      const at = (bound: string) => ({ [bound.includes('T') ? 'dateTime' : 'date']: bound });
      return [{ ...entry, start: at(dtstart), end: at(dtend) }];
    },
    localize: (key: string) => options.strings?.[key] ?? '',
  } as unknown as Types.Hass;
  el.addEventListener('dialog-closed', (ev) => closed((ev as CustomEvent).detail));
  el.showDialog({
    mode: 'event',
    calendarId: BEN.id,
    entry: SWIM,
    display: { title: 'Swim', location: SWIM.location, description: SWIM.description },
    canEdit: true,
    canDelete: true,
    color: BEN.color,
    calendars: [BEN],
    language: 'en',
    hour24: true,
    dark: false,
    updated,
    ...params,
  });
  document.body.appendChild(el);
  await el.updateComplete;
  await el.updateComplete;

  const root = el.shadowRoot!;
  const writes = () =>
    callWS.mock.calls
      .map(([message]) => message)
      .filter((message) => String(message.type).startsWith('calendar/event/'));
  const buttons = (selector = 'button') =>
    Array.from(root.querySelectorAll<HTMLButtonElement>(selector));
  const button = (text: string) => {
    const found = buttons().find((b) => b.textContent?.trim() === text);
    if (!found)
      throw new Error(`No button "${text}" in ${buttons().map((b) => b.textContent?.trim())}`);
    return found;
  };
  const type = async (selector: string, value: string) => {
    const input = root.querySelector<HTMLInputElement>(selector)!;
    input.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await el.updateComplete;
  };
  const press = async (target: Element) => {
    (target as HTMLElement).click();
    await el.updateComplete;
  };
  /** A repeating event's answers, each with whether it is chosen. */
  const answers = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('.ask input[type="radio"]'), (input) => ({
      input,
      text: input.closest('label')?.textContent?.trim(),
      chosen: input.checked,
    }));
  /** Chooses which occurrences, as a press on the answer does, confirming nothing. */
  const chooseScope = async (text: string) => {
    const found = answers().find((each) => each.text === text);
    if (!found) throw new Error(`No answer "${text}" in ${answers().map((each) => each.text)}`);
    found.input.click();
    await el.updateComplete;
  };
  const confirm = () => root.querySelector<HTMLButtonElement>('.foot .confirm')!;
  /** Chooses which occurrences, then presses the question's Save or Delete. */
  const answer = async (text: string) => {
    await chooseScope(text);
    await press(confirm());
  };
  return {
    el,
    root,
    callWS,
    updated,
    closed,
    writes,
    buttons,
    button,
    type,
    press,
    answers,
    chooseScope,
    confirm,
    answer,
  };
}

/**
 * Saves as the Save button, or Return in the title, does, and answers as closing does: false
 * while it asks which occurrences, says why a change was refused, or writes. Reaches into the
 * popover because the button is drawn only once something changed, and answers nothing.
 *
 * @param el - The popover
 * @returns Whether it closed at once
 */
function save(el: Popover): boolean {
  return (el as unknown as { _requestClose(mode: 'save'): boolean })._requestClose('save');
}

// A location that reads as a place name is looked up in Open-Meteo, and tests must never reach
// the network: every test starts with a fetch that finds nothing, and one that wants a place
// stubs its own. The places kept in local storage go with each test.
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results: [] }) })),
  );
  localStorage.removeItem(PLACES_STORAGE_KEY);
});

afterEach(() => {
  window.dispatchEvent(new Event('blur'));
  document.body.innerHTML = '';
  resetMapTilesToken();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.removeItem(PLACES_STORAGE_KEY);
});

describe('opening', () => {
  it('opens as a modal once Home Assistant attaches it', async () => {
    const { root, closed } = await open({});
    expect(root.querySelector('dialog')?.open).toBe(true);
    expect(closed).not.toHaveBeenCalled();
  });

  it("puts focus on the event's title, for a screen reader to announce", async () => {
    const { root } = await open({});
    expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
  });

  it('shows the title as the card does, and what is stored once you edit it', async () => {
    const { el, root } = await open({});
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    expect(title.value).toBe('Swim');
    title.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    expect(title.value).toBe('🏊 Swim');
  });

  it('closes at once on an event whose start it cannot read, and tells Home Assistant', async () => {
    const { closed, root } = await open({ entry: { ...SWIM, dtstart: 'soon' } });
    expect(closed).toHaveBeenCalledWith({ dialog: EVENT_POPOVER_TAG });
    expect(root.querySelector('dialog')?.open).not.toBe(true);
  });

  it("words its cells in Home Assistant's language", async () => {
    const { root } = await open({}, { strings: { 'ui.common.delete': 'Löschen' } });
    expect(root.querySelector('.foot button')?.textContent?.trim()).toBe('Löschen');
  });
});

/**
 * A finger lifts where it pressed, and a browser sends the mouse events and click it derives
 * from the touch there, after the popover has opened over that spot. Those must not start
 * editing a field: the title would raise a phone's keyboard, the times would open.
 */
describe('the touch that opened it', () => {
  // Each counts the tap, as a browser's do; a click no pointer made counts none.
  const ghost = (target: Element) => {
    for (const type of ['mousedown', 'mouseup', 'click']) {
      target.dispatchEvent(
        new MouseEvent(type, { bubbles: true, composed: true, cancelable: true, detail: 1 }),
      );
    }
  };
  const touched = { anchor: { x: 10, y: 10, pointerType: 'touch' } };

  it.each(['touch', 'pen'])('leaves the times closed for the click a %s derives', async (kind) => {
    const { el, root } = await open({ anchor: { x: 10, y: 10, pointerType: kind } });
    ghost(root.querySelector('button.time')!);
    await el.updateComplete;
    expect(root.querySelector('button.time')).not.toBeNull();
    expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
  });

  it('answers a click that comes after the derived one, as a key pressing a button sends', async () => {
    const { el, root, press } = await open(touched);
    ghost(root.querySelector('button.time')!);
    await el.updateComplete;
    await press(root.querySelector('button.time')!);
    expect(root.querySelector('button.time')).toBeNull();
  });

  it('guards only for a moment after it opened', async () => {
    const { el, root } = await open(touched);
    const opened = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(opened + 1000);
    onTestFinished(() => vi.mocked(Date.now).mockRestore());
    ghost(root.querySelector('button.time')!);
    await el.updateComplete;
    expect(root.querySelector('button.time')).toBeNull();
  });

  it('guards the touch that hands it the next event while it is still open', async () => {
    const { el, root } = await open(touched);
    const opened = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(opened + 1000);
    onTestFinished(() => vi.mocked(Date.now).mockRestore());
    // Home Assistant reuses the element for the next event, as while a save is under way.
    el.showDialog({
      mode: 'event',
      calendarId: ANNA.id,
      entry: { ...SWIM, summary: 'Piano', uid: 'u-piano' },
      display: { title: 'Piano', location: '', description: '' },
      canEdit: true,
      canDelete: true,
      calendars: [ANNA],
      language: 'en',
      hour24: true,
      dark: false,
      updated: () => undefined,
      ...touched,
    });
    await el.updateComplete;
    await el.updateComplete;
    ghost(root.querySelector('button.time')!);
    await el.updateComplete;
    expect(root.querySelector('button.time')).not.toBeNull();
    expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
  });

  it('keeps the focus off a field the derived events focus anyway', async () => {
    const { el, root } = await open(touched);
    root.querySelector<HTMLTextAreaElement>('textarea.title')!.focus();
    await el.updateComplete;
    expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
  });

  it("answers the popover's own presses: one that begins with a pointer-down", async () => {
    const { el, root } = await open(touched);
    const time = root.querySelector('button.time')!;
    time.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    ghost(time);
    await el.updateComplete;
    expect(root.querySelector('button.time')).toBeNull();
  });

  it('answers assistive technology at once, whose click no pointer made, and guards on', async () => {
    const { el, root } = await open(touched);
    const time = root.querySelector('button.time')!;
    time.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }),
    );
    await el.updateComplete;
    expect(root.querySelector('button.time')).toBeNull();
    expect(root.querySelector('.cell.time.open')).not.toBeNull();
    // The derived one may still come, on the title now where the times were.
    const title = root.querySelector('textarea.title')!;
    const down = new MouseEvent('mousedown', { bubbles: true, composed: true, cancelable: true });
    title.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
  });

  it('opens the description for assistive technology at once, its text focused', async () => {
    const { el, root } = await open(touched);
    root
      .querySelector('.notes')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    await Promise.resolve();
    const notes = root.querySelector('textarea.notes:not(.under)');
    expect(notes).not.toBeNull();
    expect(root.activeElement).toBe(notes);
  });

  it('leaves a field the keyboard focuses, and still swallows what the finger may owe', async () => {
    const { el, root } = await open(touched);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true }),
    );
    title.focus();
    await el.updateComplete;
    expect(root.activeElement).toBe(title);
    ghost(root.querySelector('button.time')!);
    await el.updateComplete;
    expect(root.querySelector('button.time')).not.toBeNull();
  });

  it('guards nothing after a mouse press or a key, which click what they mean to', async () => {
    const { el, root } = await open({ anchor: { x: 10, y: 10, pointerType: 'mouse' } });
    ghost(root.querySelector('button.time')!);
    await el.updateComplete;
    expect(root.querySelector('button.time')).toBeNull();
  });
});

describe('a new event opened by finger or pen', () => {
  it.each(['touch', 'pen'])(
    'opens on its title heading after a %s, no field editing',
    async (kind) => {
      const { root } = await open({
        mode: 'new',
        entry: undefined,
        display: undefined,
        times: { allDay: false, start: new Date(2026, 10, 3, 9), end: new Date(2026, 10, 3, 10) },
        canDelete: false,
        anchor: { x: 10, y: 10, pointerType: kind },
      });
      // Not the title field: a field taking the focus raises a phone's keyboard unasked.
      expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
      expect(root.querySelector('button.time')).not.toBeNull();
    },
  );
});

describe("Home Assistant's shortcuts", () => {
  it('never hears a letter typed in the popover, outside a text field too', async () => {
    const { root } = await open({});
    const heard: string[] = [];
    const listen = (ev: Event) => heard.push((ev as KeyboardEvent).key);
    document.addEventListener('keydown', listen);
    onTestFinished(() => document.removeEventListener('keydown', listen));
    const key = (target: Element, init: KeyboardEventInit) =>
      target.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, composed: true, ...init }),
      );

    key(root.querySelector('h2#popover-title')!, { key: 'a' });
    key(root.querySelector('button.time')!, { key: 'E', shiftKey: true });
    key(root.querySelector('h2#popover-title')!, { key: 'c', metaKey: true });
    key(root.querySelector('h2#popover-title')!, { key: 'Tab' });
    expect(heard).toEqual(['c', 'Tab']);
  });
});

describe('telling the card', () => {
  it('reports every change to the draft, and its closing once', async () => {
    const changed = vi.fn();
    const hook = vi.fn();
    const { el, closed, type } = await open({ changed, closed: hook });
    await type('textarea.title', 'Swim practice');
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ summary: 'Swim practice' }));
    expect(hook).not.toHaveBeenCalled();

    el.closeDialog();
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it('opens again with no field being edited, whatever was when it last closed', async () => {
    const { el, root, closed, press } = await open({});
    await press(root.querySelector('button.time')!);
    expect(root.querySelector('button.time')).toBeNull();
    el.closeDialog();
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());

    el.showDialog({
      mode: 'event',
      calendarId: BEN.id,
      entry: SWIM,
      display: { title: 'Swim', location: SWIM.location, description: SWIM.description },
      canEdit: true,
      canDelete: true,
      color: BEN.color,
      calendars: [BEN],
      language: 'en',
      hour24: true,
      dark: false,
      updated: vi.fn(),
    });
    await el.updateComplete;
    await el.updateComplete;
    expect(root.querySelector('button.time')).not.toBeNull();
  });
});

describe('saving and closing', () => {
  it('closes without writing when nothing changed, even after a field was focused', async () => {
    const { el, root, writes, closed, updated } = await open({});
    root.querySelector('textarea.title')!.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    expect(el.closeDialog()).toBe(true);
    expect(writes()).toEqual([]);
    expect(updated).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledWith({ dialog: EVENT_POPOVER_TAG });
  });

  it('writes a changed title once, on Save, and refreshes the calendar', async () => {
    const { el, type, writes, closed, updated } = await open({});
    await type('textarea.title', 'Swim lesson');
    await type('input.plain', '12 Mill Road');
    expect(writes()).toEqual([]);

    // Home Assistant reads the answer at once, so a save under way is a plain false, and the
    // popover closes itself, through dialog-closed, once Home Assistant has saved.
    expect(save(el)).toBe(false);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      {
        type: 'calendar/event/update',
        entity_id: 'calendar.ben',
        uid: 'u-swim',
        event: {
          summary: 'Swim lesson',
          dtstart: '2026-11-03T16:00:00Z',
          dtend: '2026-11-03T17:00:00Z',
          description: 'Bring goggles',
          location: '12 Mill Road',
        },
      },
    ]);
    expect(updated).toHaveBeenCalledWith('calendar.ben');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('throws the changes away on Escape', async () => {
    const { root, type, writes, closed } = await open({});
    await type('textarea.title', 'Swim lesson');
    const cancel = new Event('cancel', { cancelable: true });
    root.querySelector('dialog')!.dispatchEvent(cancel);
    await Promise.resolve();
    expect(cancel.defaultPrevented).toBe(true);
    expect(writes()).toEqual([]);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('throws the changes away on a press that starts and ends on the backdrop, but not on the one that opened it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T08:00:00Z'));
    const { root, type, writes, closed } = await open({});
    await type('textarea.title', 'Swim lesson');
    const dialog = root.querySelector('dialog')!;
    const backdropPress = () => {
      dialog.dispatchEvent(new Event('pointerdown'));
      dialog.dispatchEvent(new MouseEvent('click'));
    };

    backdropPress();
    await Promise.resolve();
    expect(closed).not.toHaveBeenCalled();

    vi.setSystemTime(new Date('2026-11-03T08:00:01Z'));
    // A press that started inside the panel and ended on the backdrop is not one.
    root.querySelector('.panel')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    dialog.dispatchEvent(new MouseEvent('click'));
    await Promise.resolve();
    expect(closed).not.toHaveBeenCalled();

    backdropPress();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([]);
  });

  it("throws the changes away on Home Assistant's Back, as Cancel does", async () => {
    const { el, type, writes, closed, updated } = await open({});
    await type('textarea.title', 'Swim lesson');
    expect(el.closeDialog()).toBe(true);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([]);
    expect(updated).not.toHaveBeenCalled();
  });

  it('throws a new event away on Back, adding nothing', async () => {
    const { el, type, writes, closed } = await open({
      mode: 'new',
      entry: undefined,
      display: undefined,
      times: {
        allDay: false,
        start: new Date('2026-11-03T16:00:00Z'),
        end: new Date('2026-11-03T17:00:00Z'),
      },
    });
    await type('textarea.title', 'Swim lesson');
    expect(el.closeDialog()).toBe(true);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([]);
  });

  it('keeps it open on Back while a save is under way, and closes once it is saved', async () => {
    let answer!: () => void;
    const { el, type, writes, closed } = await open(
      {},
      { write: () => new Promise<undefined>((resolve) => (answer = () => resolve(undefined))) },
    );
    await type('textarea.title', 'Swim lesson');
    expect(save(el)).toBe(false);
    await asked();
    expect(el.closeDialog()).toBe(false);
    expect(closed).not.toHaveBeenCalled();
    answer();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toHaveLength(1);
  });

  it("keeps the popover open and says why when Home Assistant refuses, in its words or HA's own", async () => {
    let answer: unknown = { code: 'failed', message: 'Calendar is read-only' };
    const { el, root, type, closed } = await open(
      {},
      { write: async () => Promise.reject(answer) },
    );
    await type('textarea.title', 'Swim lesson');

    expect(save(el)).toBe(false);
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toBe('Calendar is read-only'),
    );
    expect(root.querySelector('dialog')?.open).toBe(true);

    answer = { code: 'failed' };
    expect(save(el)).toBe(false);
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toBe('Unknown error'),
    );
    expect(closed).not.toHaveBeenCalled();
  });

  it('does not offer to send Add again when its acknowledgment was lost', async () => {
    const unconfirmed = vi.fn(() => undefined);
    const added = vi.fn();
    const renderTodo = vi.fn(() => html`<p>New to-do</p>`);
    const { el, root, type, button, writes, updated, closed } = await open(
      {
        mode: 'new',
        entry: undefined,
        times: {
          allDay: false,
          start: new Date('2026-11-03T16:00Z'),
          end: new Date('2026-11-03T17:00Z'),
        },
        unconfirmed,
        shared: {
          mode: 'event',
          todo: { render: renderTodo, dispose: vi.fn() },
          renderSwitch: (_mode, choose, busy) =>
            html`<button ?disabled=${busy} @click=${() => choose('todo')}>To-do</button>`,
          added,
        },
      },
      {
        write: async () =>
          Promise.reject({
            type: 'result',
            success: false,
            error: { code: 3, message: 'Connection lost' },
          }),
      },
    );
    await type('textarea.title', 'Swim lesson');
    const switcher = button('To-do');
    button('Add').click();
    const close = () => root.querySelector<HTMLButtonElement>('.foot button');
    await vi.waitFor(() => {
      expect(root.querySelector('[role="alert"]')?.textContent).toBe('Not confirmed yet');
      expect(close()?.textContent?.trim()).toBe('Close');
      expect(root.activeElement).toBe(close());
    });
    // Close finishes in words, as the To-dos view's Done does (backlog item 757).
    expect(close()?.className).toBe('btn end words finish');
    expect(writes().map(({ type }) => type)).toEqual(['calendar/event/create']);
    expect(updated).not.toHaveBeenCalled();
    expect(added).not.toHaveBeenCalled();
    expect(unconfirmed).toHaveBeenCalledExactlyOnceWith(BEN.id);
    expect(root.querySelectorAll('.foot button')).toHaveLength(1);
    expect(root.contains(switcher)).toBe(false);
    switcher.click();
    await el.updateComplete;
    expect(renderTodo).not.toHaveBeenCalled();
    close()?.click();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toHaveLength(1);
  });

  it.each(['date', 'time'])('refuses an end %s before the start without writing', async (kind) => {
    const { el, root, writes, press } = await open({});
    await press(root.querySelector('button.time')!);
    if (kind === 'date') {
      const [, end] = root.querySelectorAll<HTMLButtonElement>('.date-field');
      await pickEventDate(end, '2026-11-02');
    } else {
      const [, end] = root.querySelectorAll<HTMLInputElement>('input[type="time"]');
      end.value = '15:59';
      end.dispatchEvent(new Event('input'));
      await el.updateComplete;
    }

    expect(save(el)).toBe(false);
    await el.updateComplete;
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      'The duration of the event is not valid. Please check start and end date.',
    );
    expect(writes()).toEqual([]);
  });

  it.each([
    [undefined, '300'],
    [1, '60'],
    [15, '900'],
  ])('steps the start and end minutes by minuteStep %s (issue #1123)', async (minuteStep, step) => {
    const { root, press } = await open({ minuteStep });
    await press(root.querySelector('button.time')!);
    const times = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'));
    expect(times.map((each) => each.getAttribute('step'))).toEqual([step, step]);
  });

  it('shows and saves a time off the step as it is (issue #1123)', async () => {
    const { el, root, writes, press, type } = await open({
      minuteStep: 5,
      entry: { ...SWIM, dtstart: '2026-11-03T18:47:00+00:00', dtend: '2026-11-03T19:47:00+00:00' },
    });
    await press(root.querySelector('button.time')!);
    const times = () =>
      Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]')).map(
        (each) => each.value,
      );
    expect(times()).toEqual(['18:47', '19:47']);
    // A field off the step steps by single minutes, so no picker offers it only times it lacks.
    expect(
      Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]')).map((each) =>
        each.getAttribute('step'),
      ),
    ).toEqual(['60', '60']);
    // Another field changed: the times are written as stored, never moved onto a step.
    await type('textarea.title', 'Swim lesson');
    save(el);
    await asked();
    expect(writes()[0].event).toMatchObject({
      dtstart: '2026-11-03T18:47:00Z',
      dtend: '2026-11-03T19:47:00Z',
    });
  });

  it('keeps a time field’s step while it has focus, and steps it anew once left (issue #1123)', async () => {
    const { el, root, press } = await open({ minuteStep: 5 });
    await press(root.querySelector('button.time')!);
    const endTime = () =>
      Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'))[1];
    endTime().dispatchEvent(new Event('focus'));
    // Chromium sends each digit of the minutes as a value: "4" then "7" from 17:05. A step changed
    // at 17:04 would start its two-digit entry over, and the "7" would make 17:07.
    for (const value of ['17:04', '17:47']) {
      endTime().value = value;
      endTime().dispatchEvent(new Event('input'));
      await el.updateComplete;
      expect([endTime().value, endTime().getAttribute('step')]).toEqual([value, '300']);
    }
    endTime().dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect([endTime().value, endTime().getAttribute('step')]).toEqual(['17:47', '60']);
  });

  it('keeps the start’s step while it has focus too, and moves the end’s once it is left (issue #1123)', async () => {
    const { el, root, press } = await open({ minuteStep: 5 });
    await press(root.querySelector('button.time')!);
    const times = () => Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'));
    times()[0].dispatchEvent(new Event('focus'));
    for (const value of ['16:04', '16:47']) {
      times()[0].value = value;
      times()[0].dispatchEvent(new Event('input'));
      await el.updateComplete;
      expect([times()[0].value, times()[0].getAttribute('step')]).toEqual([value, '300']);
    }
    // The end moved with the start, and is not the field being typed in.
    expect([times()[1].value, times()[1].getAttribute('step')]).toEqual(['17:47', '60']);
    times()[0].dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(times().map((each) => each.getAttribute('step'))).toEqual(['60', '60']);
  });

  it('takes a time typed off the step as typed (issue #1123)', async () => {
    const { el, root, writes, press } = await open({ minuteStep: 15 });
    await press(root.querySelector('button.time')!);
    const [, endTime] = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'));
    endTime.value = '17:02';
    endTime.dispatchEvent(new Event('input'));
    await el.updateComplete;
    endTime.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect([endTime.value, endTime.getAttribute('step')]).toEqual(['17:02', '60']);
    save(el);
    await asked();
    expect(writes()[0].event).toMatchObject({
      dtstart: '2026-11-03T16:00:00Z',
      dtend: '2026-11-03T17:02:00Z',
    });
  });

  it('moves the end with the start, keeping the length', async () => {
    const { el, root, writes, press } = await open({});
    await press(root.querySelector('button.time')!);
    const [startTime] = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'));
    startTime.value = '18:30';
    startTime.dispatchEvent(new Event('change'));
    await el.updateComplete;

    save(el);
    await asked();
    expect(writes()[0].event).toMatchObject({
      dtstart: '2026-11-03T18:30:00Z',
      dtend: '2026-11-03T19:30:00Z',
    });
  });

  it('reads time typed in Safari and combines it with the picked dates', async () => {
    const { el, root, writes, press, button, type } = await open({});
    await press(root.querySelector('button.time')!);
    expect(root.querySelector('.foot .btn.primary')).toBeNull();
    // Nothing but `input`: Safari sends `change` only once the field loses focus, and a press
    // outside that ends the field also ends the popover.
    await type('.time.open input[type="time"]', '18:30');
    expect(root.querySelector('.foot .btn.primary')?.textContent?.trim()).toBe('Save');
    const [startDate, endDate] = root.querySelectorAll<HTMLButtonElement>('.date-field');
    await pickEventDate(startDate, '2026-11-05');
    const [, endTime] = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'));
    endTime.value = '20:15';
    endTime.dispatchEvent(new Event('input'));
    await el.updateComplete;
    await pickEventDate(endDate, '2026-11-06');
    await press(button('Save'));
    await asked();
    expect(writes()[0].event).toMatchObject({
      dtstart: '2026-11-05T18:30:00Z',
      dtend: '2026-11-06T20:15:00Z',
    });
  });

  it('offers one accessible date button per bound in the card language and cancels above the form', async () => {
    const { el, root, closed, writes, press } = await open({ cardLanguage: 'de' });
    await press(root.querySelector('button.time')!);
    expect(root.querySelector('input[type="date"]')).toBeNull();
    expect(root.querySelectorAll('input[type="time"]')).toHaveLength(2);
    const fields = root.querySelectorAll<HTMLButtonElement>('.date-field');
    expect(fields).toHaveLength(2);
    const [start, end] = fields;
    expect(start.querySelector('bdi')?.textContent).toBe('11/3/2026');
    for (const [field, label] of [
      [start, 'Start'],
      [end, 'End'],
    ] as const) {
      const [name, date] = field
        .getAttribute('aria-labelledby')!
        .split(' ')
        .map((id) => root.getElementById(id));
      expect(name?.textContent).toBe(label);
      expect(date?.textContent).toBe('Dienstag, 3. November 2026');
      expect(date?.lang).toBe('de');
      expect(field.getAttribute('aria-haspopup')).toBe('dialog');
      expect(field.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    }

    const picker = await openEventDatePicker(start);
    const calendar = picker.shadowRoot!;
    expect(calendar.querySelector('dialog')?.open).toBe(true);
    expect(calendar.querySelector('[aria-selected="true"]')?.getAttribute('data-key')).toBe(
      '2026-11-03',
    );
    calendar.querySelector<HTMLButtonElement>('.step:last-child')!.click();
    await picker.updateComplete;
    calendar.querySelector<HTMLButtonElement>('.foot button:last-child')!.click();
    await picker.updateComplete;
    expect(root.activeElement).toBe(start);
    expect(picker.isConnected).toBe(false);

    const again = await openEventDatePicker(end);
    expect(el.closeDialog()).toBe(false);
    await again.updateComplete;
    expect(root.activeElement).toBe(end);
    expect(root.querySelector('dialog')?.open).toBe(true);
    expect(fields[0].value).toBe('2026-11-03');
    expect(writes()).toEqual([]);
    expect(closed).not.toHaveBeenCalled();
  });

  it.each([
    ['language', '3/7/2026'],
    ['system', new Intl.DateTimeFormat().format(new Date('2026-03-07T12:00:00Z'))],
    ['DMY', '7/3/2026'],
    ['MDY', '3/7/2026'],
    ['YMD', '2026/3/7'],
    ['custom', '2026-03-07', 'YYYY-MM-DD'],
    ['custom', '7.3.26', 'D.M.YY'],
    ['custom', '3/7/2026', 'YYYY-MMM-DD'],
    ['custom', '3/7/2026', undefined],
    ['DMY', '7/3/2026', 'YYYY-MM-DD'],
  ])(
    'uses the HA numeric date setting %s only on the date buttons, as %s',
    async (date_format, expected, date_format_custom?: string) => {
      const { root, press } = await open(
        {
          cardLanguage: 'de',
          entry: { ...SWIM, dtstart: '2026-03-07T12:00:00Z', dtend: '2026-03-07T13:00:00Z' },
        },
        { locale: { language: 'en-US', date_format, date_format_custom } },
      );
      const before = root.querySelector('.when')?.textContent;
      await press(root.querySelector('button.time')!);
      const start = root.querySelector<HTMLButtonElement>('.date-field')!;
      expect(start.querySelector('bdi')?.textContent).toBe(expected);
      expect(start.value).toBe('2026-03-07');
      expect(start.textContent).toContain('Samstag, 7. März 2026');
      expect(root.querySelector('input[type="time"]')?.getAttribute('type')).toBe('time');
      await press(root.querySelector('button.done')!);
      expect(root.querySelector('.when')?.textContent).toBe(before);
    },
  );

  it('does not re-create the second occurrence of a repeated hour on a same-day pick', async () => {
    Zone.use(createZoneEngine('Europe/Berlin')!);
    onTestFinished(() => Zone.use(undefined));
    const changed = vi.fn();
    const dtstart = '2026-10-25T01:15:12Z';
    const dtend = '2026-10-25T01:45:37Z';
    const { el, root, writes, press, type } = await open({
      entry: { ...SWIM, dtstart, dtend },
      changed,
    });
    await press(root.querySelector('button.time')!);
    for (const field of root.querySelectorAll<HTMLButtonElement>('.date-field')) {
      await pickEventDate(field, '2026-10-25');
    }
    expect(changed).not.toHaveBeenCalled();
    await type('textarea.title', 'Swim practice');
    save(el);
    await asked();
    expect(writes()[0].event).toMatchObject({ dtstart, dtend });
  });

  it.each([
    ['.day[data-key="2026-11-04"]', 'timeout', '2026-11-04'],
    ['.day[data-key="2026-11-04"]', 'elsewhere', '2026-11-04'],
    ['.today', 'keyboard', '2026-11-08'],
  ] as const)(
    'ignores a second press near the opener before allowing %s by %s',
    async (selector, deliberate, expected) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const now = Date.parse('2026-11-08T10:00:00Z');
      vi.setSystemTime(now);
      const changed = vi.fn();
      const { root, press } = await open({ changed });
      await press(root.querySelector('button.time')!);
      const start = root.querySelector<HTMLButtonElement>('.date-field')!;
      vi.spyOn(start, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 80, 28));
      const pointer = (clientX: number, clientY: number, pointerType = 'mouse') =>
        new PointerEvent('click', {
          bubbles: true,
          detail: 1,
          pointerType,
          clientX,
          clientY,
        });
      const opener = deliberate === 'elsewhere' ? 'touch' : 'mouse';
      const picker = await openEventDatePicker(start, pointer(140, 115, opener));
      const button = picker.shadowRoot!.querySelector<HTMLButtonElement>(selector)!;
      if (deliberate !== 'elsewhere') {
        for (const delay of deliberate === 'timeout' ? [60, 150, 350, 999] : [60]) {
          vi.setSystemTime(now + delay);
          button.dispatchEvent(pointer(183, 115));
          expect(picker.shadowRoot?.querySelector('dialog')?.open).toBe(true);
          expect(changed).not.toHaveBeenCalled();
        }
      }
      if (deliberate === 'keyboard')
        button.dispatchEvent(
          new MouseEvent('click', { bubbles: true, clientX: 140, clientY: 115 }),
        );
      else if (deliberate === 'elsewhere') button.dispatchEvent(pointer(140, 140, 'touch'));
      else {
        vi.setSystemTime(now + 1000);
        button.dispatchEvent(pointer(140, 115));
      }
      await picker.updateComplete;
      expect(changed).toHaveBeenCalledTimes(1);
      expect(start.value).toBe(expected);
    },
  );

  it.each(['day', 'cancel', 'backdrop'] as const)(
    'keeps a repeat press after closing the picker by %s off the edited form',
    async (closeBy) => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      const { el, root, closed, press, type } = await open({});
      await type('textarea.title', 'Swim practice');
      await press(root.querySelector('button.time')!);
      const end = root.querySelectorAll<HTMLButtonElement>('.date-field')[1];
      const picker = await openEventDatePicker(end);
      const calendar = picker.shadowRoot!;
      const pickerDialog = calendar.querySelector('dialog')!;
      const target =
        closeBy === 'day'
          ? calendar.querySelector('.day[data-key="2026-11-04"]')!
          : closeBy === 'cancel'
            ? calendar.querySelector('.foot button:last-child')!
            : pickerDialog;
      const mouse = (event: string, clientX = 120) =>
        new PointerEvent(event, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'mouse',
          clientX,
          clientY: 180,
          detail: event === 'click' ? 1 : 0,
        });
      vi.advanceTimersByTime(1000);
      target.dispatchEvent(mouse('pointerdown'));
      target.dispatchEvent(mouse('click'));
      await picker.updateComplete;
      expect(picker.isConnected).toBe(false);
      expect(end.value).toBe(closeBy === 'day' ? '2026-11-04' : '2026-11-03');

      const dialog = root.querySelector('dialog')!;
      const allDay = root.querySelector<HTMLInputElement>('.time.open input[type="checkbox"]')!;
      const received = vi.fn();
      dialog.addEventListener('pointerdown', received);
      vi.advanceTimersByTime(250);
      dialog.dispatchEvent(mouse('pointerdown', 126));
      dialog.dispatchEvent(mouse('pointerup', 126));
      dialog.dispatchEvent(mouse('click', 126));
      allDay.dispatchEvent(mouse('pointerdown', 124));
      allDay.dispatchEvent(mouse('pointerup', 124));
      const repeated = mouse('click', 124);
      allDay.dispatchEvent(repeated);
      expect(received).not.toHaveBeenCalled();
      expect(repeated.defaultPrevented).toBe(true);
      expect(allDay.checked).toBe(false);
      expect(root.querySelector<HTMLTextAreaElement>('textarea.title')?.value).toBe(
        'Swim practice',
      );
      expect(closed).not.toHaveBeenCalled();

      const other = document.createElement('button');
      document.body.append(other);
      const clicked = vi.fn();
      other.addEventListener('click', clicked);
      other.dispatchEvent(mouse('pointerdown', 240));
      other.dispatchEvent(mouse('pointerup', 240));
      other.dispatchEvent(mouse('click', 240));
      expect(clicked).toHaveBeenCalledOnce();
      other.remove();

      allDay.dispatchEvent(mouse('pointerdown'));
      allDay.dispatchEvent(mouse('pointerup'));
      expect(allDay.dispatchEvent(mouse('click'))).toBe(false);
      expect(allDay.checked).toBe(false);

      allDay.click();
      await el.updateComplete;
      expect(allDay.checked).toBe(true);

      vi.advanceTimersByTime(250);
      allDay.dispatchEvent(mouse('pointerdown'));
      expect(received).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['Save', 'Delete'] as const)(
    'blocks an off-origin press on %s through its late click, but allows keyboard activation',
    async (label) => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      const { root, type, press, button, writes } = await open({});
      await type('textarea.title', 'Swim practice');
      await press(root.querySelector('button.time')!);
      const end = root.querySelectorAll<HTMLButtonElement>('.date-field')[1];
      const picker = await openEventDatePicker(end);
      const cancel = picker.shadowRoot!.querySelector('.foot button:last-child')!;
      const pointer = (kind: string, clientX: number) =>
        new PointerEvent(kind, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 5,
          pointerType: 'touch',
          clientX,
          clientY: 180,
          detail: kind === 'click' ? 1 : 0,
        });
      cancel.dispatchEvent(pointer('click', 120));
      await picker.updateComplete;
      const action = button(label);
      vi.advanceTimersByTime(490);
      expect(action.dispatchEvent(pointer('pointerdown', 138))).toBe(false);
      vi.advanceTimersByTime(140);
      action.dispatchEvent(pointer('pointerup', 138));
      expect(action.dispatchEvent(pointer('click', 138))).toBe(false);
      expect(writes()).toEqual([]);
      expect(root.querySelector('.ask')).toBeNull();

      await press(action);
      await asked();
      if (label === 'Save') expect(writes()[0]?.type).toBe('calendar/event/update');
      else expect(root.querySelector('.ask')).not.toBeNull();
    },
  );

  it('discards the picker when the form updates after its field is disconnected', async () => {
    const { el, root, press, writes } = await open({});
    await press(root.querySelector('button.time')!);
    const [start, end] = root.querySelectorAll<HTMLButtonElement>('.date-field');
    const picker = await openEventDatePicker(start);
    start.remove();
    el.requestUpdate();
    await el.updateComplete;
    expect(picker.isConnected).toBe(false);
    expect(writes()).toEqual([]);
    expect((await openEventDatePicker(end)).isConnected).toBe(true);
  });

  it('releases the repeat press guard on window blur even if a blocked pointer never lifts', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { root, press } = await open({});
    await press(root.querySelector('button.time')!);
    const end = root.querySelectorAll<HTMLButtonElement>('.date-field')[1];
    const picker = await openEventDatePicker(end);
    const point = { bubbles: true, cancelable: true, clientX: 120, clientY: 180 };
    picker
      .shadowRoot!.querySelector('.foot button:last-child')!
      .dispatchEvent(new MouseEvent('click', { ...point, detail: 1 }));
    await picker.updateComplete;
    expect(picker.isConnected).toBe(false);

    const target = document.createElement('button');
    document.body.append(target);
    const down = () => new PointerEvent('pointerdown', { ...point, pointerId: 1 });
    expect(target.dispatchEvent(down())).toBe(false);
    window.dispatchEvent(new Event('blur'));
    expect(target.dispatchEvent(down())).toBe(true);
    expect(target.dispatchEvent(new MouseEvent('click', { ...point, detail: 1 }))).toBe(true);
    target.remove();
  });

  it.each(['release', 'scroll', 'off-origin release'] as const)(
    'lets touch events pass through %s after 500 ms and guards by where the press began',
    async (endBy) => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      const { el, root, press } = await open({});
      await press(root.querySelector('button.time')!);
      const end = root.querySelectorAll<HTMLButtonElement>('.date-field')[1];
      const picker = await openEventDatePicker(end);
      const pointer = (type: string, clientX = 100) =>
        new PointerEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 7,
          pointerType: 'touch',
          detail: type === 'click' ? 1 : 0,
          clientX,
          clientY: 100,
        });
      picker
        .shadowRoot!.querySelector('.foot button:last-child')!
        .dispatchEvent(
          new MouseEvent('click', { bubbles: true, detail: 1, clientX: 100, clientY: 100 }),
        );
      await picker.updateComplete;
      expect(picker.isConnected).toBe(false);

      const control = root.querySelector<HTMLInputElement>('.time.open input[type="checkbox"]')!;
      const touch = (type: string, clientX: number) => {
        const finger = new Touch({ identifier: 7, target: control, clientX, clientY: 100 });
        const event = new TouchEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          touches: type === 'touchstart' ? [finger] : [],
          changedTouches: [finger],
        });
        const received = vi.fn();
        control.addEventListener(type, received, { once: true });
        expect(control.dispatchEvent(event)).toBe(true);
        expect(received).toHaveBeenCalledOnce();
      };
      vi.advanceTimersByTime(499);
      const near = endBy !== 'off-origin release';
      const startX = near ? 112 : 113;
      const endX = near ? 125 : 100;
      expect(control.dispatchEvent(pointer('pointerdown', startX))).toBe(!near);
      touch('touchstart', startX);

      vi.advanceTimersByTime(101);
      const scrolled = endBy === 'scroll';
      expect(control.dispatchEvent(pointer(scrolled ? 'pointercancel' : 'pointerup', endX))).toBe(
        scrolled || !near,
      );
      touch(scrolled ? 'touchcancel' : 'touchend', endX);
      if (!scrolled) {
        const click = new MouseEvent('click', {
          bubbles: true,
          composed: true,
          cancelable: true,
          detail: 1,
          clientX: endX,
          clientY: 100,
        });
        expect(control.dispatchEvent(click)).toBe(!near);
        expect(control.checked).toBe(!near);
      }

      expect(control.dispatchEvent(pointer('pointerdown'))).toBe(true);
      expect(control.dispatchEvent(pointer('pointerup'))).toBe(true);
      expect(control.dispatchEvent(pointer('click'))).toBe(true);
      await el.updateComplete;
      expect(control.checked).toBe(near);
    },
  );

  it('cleans up an open embedded picker when the Day Panel discards its form', async () => {
    let discard!: () => void;
    const detach = vi.fn();
    const { root, writes, closed, press } = await open({
      attach: (close) => {
        discard = close;
        return detach;
      },
    });
    await press(root.querySelector('button.time')!);
    const picker = await openEventDatePicker(root.querySelector<HTMLButtonElement>('.date-field')!);
    expect(picker.shadowRoot?.querySelector('dialog')?.classList.contains('embedded')).toBe(true);
    expect(root.querySelector('dialog')?.open).toBe(true);
    discard();
    await vi.waitFor(() => {
      expect(closed).toHaveBeenCalledTimes(1);
      expect(detach).toHaveBeenCalledTimes(1);
    });
    expect(picker.isConnected).toBe(false);
    expect(writes()).toEqual([]);
  });

  it('lets an event with an older date move to a supported day without changing it on Cancel', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T10:00:00Z'));
    const { el, root, writes, press } = await open({
      entry: { ...SWIM, dtstart: '0202-11-03', dtend: '0202-11-04' },
    });
    await press(root.querySelector('button.time')!);
    const start = root.querySelector<HTMLButtonElement>('.date-field')!;
    const picker = await openEventDatePicker(start);
    expect(picker.shadowRoot?.querySelector('.day[tabindex="0"]')?.getAttribute('data-key')).toBe(
      '2026-11-03',
    );
    picker.shadowRoot!.querySelector<HTMLButtonElement>('.foot button:last-child')!.click();
    await picker.updateComplete;
    expect(start.value).toBe('0202-11-03');
    await pickEventDate(start, '2026-11-05');
    save(el);
    await asked();
    expect(writes()[0].event).toMatchObject({ dtstart: '2026-11-05', dtend: '2026-11-06' });
  });

  it('writes the last day picked for a repeat independently of the event dates', async () => {
    const { el, root, writes, press, answer } = await open({
      entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20261222T160000Z' },
    });
    await press(root.querySelector('button.time')!);
    const until = root.querySelectorAll<HTMLButtonElement>('.date-field')[2];
    expect(until.textContent).toContain('Repeat, End');
    await pickEventDate(until, '2026-12-29');
    save(el);
    await el.updateComplete;
    await answer('This and all future events');
    await vi.waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].event).toMatchObject({
      dtstart: '2026-11-03T16:00:00Z',
      dtend: '2026-11-03T17:00:00Z',
      rrule: expect.stringMatching(/^FREQ=WEEKLY;BYDAY=TU;UNTIL=20261229T\d{6}Z$/),
    });
  });

  it.each([
    // Friday Dec 25, the last Friday, moved to Dec 31 by way of Dec 3, which has no last weekday:
    // rebased from Dec 3, it came out on day 31, skipping every shorter month.
    ['FREQ=MONTHLY;BYDAY=-1FR', '20261225T160000Z', ['2026-12-03', '2026-12-31'], 'BYDAY=-1TH'],
    // Thursdays from a Friday, moved to Saturday by way of a Thursday: rebased from that Thursday,
    // the rule followed it to Saturday, where a single move leaves Thursdays alone.
    ['FREQ=WEEKLY;BYDAY=TH', '20261225T160000Z', ['2026-12-03', '2026-12-26'], 'BYDAY=TH'],
  ])(
    'moves %s with the start once while its date field holds focus',
    async (rrule, recurrence, picked, kept) => {
      const { el, root, writes, press, answer } = await open({
        entry: {
          ...SWIM,
          dtstart: '2026-12-25T16:00:00+00:00',
          dtend: '2026-12-25T17:00:00+00:00',
          rrule,
          recurrence_id: recurrence,
        },
      });
      await press(root.querySelector('button.time')!);
      const start = root.querySelector<HTMLButtonElement>('.date-field')!;
      for (const value of picked) await pickEventDate(start, value);
      save(el);
      await el.updateComplete;
      await answer('This and all future events');
      await vi.waitFor(() => expect(writes()).toHaveLength(1));
      expect(writes()[0].event).toMatchObject({
        rrule: rrule.replace(/BYDAY=.*$/, kept),
        dtstart: `${picked[picked.length - 1]}T16:00:00Z`,
      });
    },
  );
});

describe('a repeating event', () => {
  const display = { title: 'Swim', location: '', description: '' };

  it.each(['Close', 'Back'])(
    'discards changes from the visible %s during a question',
    async (label) => {
      const detach = vi.fn();
      const attach = label === 'Back' ? vi.fn(() => detach) : undefined;
      const { el, root, type, writes, closed, press } = await open({
        entry: WEEKLY,
        display,
        attach,
      });
      await type('textarea.title', 'Swim lesson');
      expect(save(el)).toBe(false);
      await el.updateComplete;
      expect(root.querySelector('.ask')).not.toBeNull();

      const exit = root.querySelector<HTMLButtonElement>('.details-exit')!;
      expect(exit.getAttribute('aria-label')).toBe(label);
      expect(exit.textContent?.trim()).toBe(attach ? 'Back' : '');
      expect(exit.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      await press(exit);
      await vi.waitFor(() => {
        expect(closed).toHaveBeenCalledTimes(1);
        if (attach) expect(detach).toHaveBeenCalledTimes(1);
      });
      expect(writes()).toEqual([]);
    },
  );

  it.each([
    ['This and all future events', 'THISANDFUTURE', { rrule: 'FREQ=WEEKLY;BYDAY=TU' }],
    ['Only this event', '', {}],
  ])('asks once which occurrences a change covers: %s', async (choice, range, rule) => {
    const { el, root, type, writes, answer, closed } = await open({
      entry: WEEKLY,
      display,
    });
    await type('textarea.title', 'Swim lesson');

    expect(save(el)).toBe(false);
    await el.updateComplete;
    expect(root.querySelector('.ask')).not.toBeNull();
    expect(writes()).toEqual([]);

    await answer(choice);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      {
        type: 'calendar/event/update',
        entity_id: 'calendar.ben',
        uid: 'u-swim',
        recurrence_id: '20261103T160000Z',
        recurrence_range: range,
        event: expect.objectContaining({ summary: 'Swim lesson', ...rule }),
      },
    ]);
    if (!range) expect(writes()[0].event).not.toHaveProperty('rrule');
  });

  it.each([
    ['a change', 'Save'],
    ['a delete', 'Delete'],
  ])('chooses nothing itself for %s, and writes nothing until %s confirms', async (_what, name) => {
    const { el, root, type, writes, button, press, answers, chooseScope, confirm } = await open({
      entry: WEEKLY,
      display,
    });
    if (name === 'Save') await type('textarea.title', 'Swim lesson');
    await press(button(name));

    expect(root.querySelector('.ask')?.getAttribute('role')).toBe('radiogroup');
    expect(answers().map(({ text, chosen }) => [text, chosen])).toEqual([
      ['Only this event', false],
      ['This and all future events', false],
    ]);
    // A second press meant for the form's own button finds one that waits.
    expect(confirm().textContent?.trim()).toBe(name);
    expect(confirm().disabled).toBe(true);
    await press(confirm());
    expect(writes()).toEqual([]);

    // A slip changes the choice alone.
    await chooseScope('This and all future events');
    await chooseScope('Only this event');
    expect(writes()).toEqual([]);
    expect(answers().map((each) => each.chosen)).toEqual([true, false]);
    expect(confirm().disabled).toBe(false);

    // Backed out of and asked again, it starts over.
    await press(button('Cancel'));
    expect(root.querySelector('.ask')).toBeNull();
    await press(button(name));
    await el.updateComplete;
    expect(answers().map((each) => each.chosen)).toEqual([false, false]);

    await chooseScope('Only this event');
    await press(confirm());
    await asked();
    expect(writes()).toEqual([expect.objectContaining({ recurrence_range: '' })]);
  });

  /** A pointer's click, or the keyboard's with no count, reaching the window as a browser's does. */
  const clickOn = async (el: Popover, target: Element, detail = 1, clientY = 400) => {
    const init = { bubbles: true, composed: true, cancelable: true, clientX: 200, clientY };
    if (detail) {
      for (const type of ['pointerdown', 'pointerup']) {
        target.dispatchEvent(new PointerEvent(type, { ...init, isPrimary: true }));
      }
    }
    target.dispatchEvent(new MouseEvent('click', { ...init, detail }));
    await el.updateComplete;
  };
  /** Runs a case on a fake clock, and lets the shared guard's own timer end before it goes. */
  const onFakeClock = (run: () => Promise<void>) => async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      await run();
    } finally {
      vi.advanceTimersByTime(1000);
      vi.useRealTimers();
    }
  };

  it(
    'takes no answer from the rest of the press that asked, and any after Return asked',
    onFakeClock(async () => {
      const { el, root, type, button, press, answers, writes } = await open({
        entry: WEEKLY,
        display,
      });
      await type('textarea.title', 'Swim lesson');
      await clickOn(el, button('Save'));
      const chosen = () => answers().map((each) => each.chosen);
      vi.advanceTimersByTime(200);
      // Where Save was, once the panel has grown downward.
      await clickOn(el, answers()[1].input);
      expect(chosen()).toEqual([false, false]);
      vi.advanceTimersByTime(400);
      await clickOn(el, answers()[1].input);
      expect(chosen()).toEqual([false, true]);

      // A quick press well away from the one that asked is another press, and counts.
      await clickOn(el, button('Cancel'), 0);
      await clickOn(el, button('Save'));
      vi.advanceTimersByTime(200);
      await clickOn(el, answers()[0].input, 1, 280);
      expect(chosen()).toEqual([true, false]);
      vi.advanceTimersByTime(600);

      // Nothing was pressed there when Return asks, so a pointer may answer at once.
      await press(button('Cancel'));
      root
        .querySelector('textarea.title')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      await el.updateComplete;
      expect(chosen()).toEqual([false, false]);
      await clickOn(el, answers()[0].input);
      expect(chosen()).toEqual([true, false]);
      expect(writes()).toEqual([]);
    }),
  );

  it.each(['Save', 'Delete'])(
    'writes once for a double press on %s that fails at once, and again for one meant',
    (name) =>
      onFakeClock(async () => {
        const { el, root, type, button, chooseScope, writes } = await open(
          { entry: WEEKLY, display },
          { write: async () => Promise.reject({ message: 'Connection lost' }) },
        );
        if (name === 'Save') await type('textarea.title', 'Swim lesson');
        await clickOn(el, button(name), 0);
        await chooseScope('Only this event');
        await clickOn(el, button(name));
        for (let step = 0; step < 30; step++) await Promise.resolve();
        await el.updateComplete;
        expect(root.querySelector('[role="alert"]')).not.toBeNull();
        // A failed save is back on the form, a failed delete still on its question.
        const asks = () => root.querySelector('.ask') !== null;
        expect(asks()).toBe(name === 'Delete');
        // The second tap of a quick pair drifts: 36 px off, and still on the button.
        vi.advanceTimersByTime(65);
        await clickOn(el, button(name), 1, 436);
        expect(writes()).toHaveLength(1);
        expect(asks(), 'the second press asks nothing').toBe(name === 'Delete');

        vi.advanceTimersByTime(500);
        await clickOn(el, button(name));
        if (name === 'Save') {
          // A failed save goes back to the form, so it asks again.
          await chooseScope('Only this event');
          await clickOn(el, button(name), 0);
          await asked();
        }
        expect(writes()).toHaveLength(2);
      })(),
  );

  it(
    'takes no drifted second tap of Save for the one answer left, and that answer once meant',
    onFakeClock(async () => {
      const { el, root, type, button, writes } = await open({
        entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' },
        display,
        calendars: [BEN, ANNA],
      });
      await type('textarea.title', 'Swim lesson');
      choose(root, '.cell.calendar', 'calendar.anna');
      await el.updateComplete;
      await clickOn(el, button('Save'));
      expect(root.querySelectorAll('.ask button')).toHaveLength(2);
      vi.advanceTimersByTime(90);
      await clickOn(el, button('Only this event'), 1, 436);
      expect(writes()).toEqual([]);
      expect(root.querySelector('.ask')).not.toBeNull();
      vi.advanceTimersByTime(600);
      await clickOn(el, button('Only this event'));
      await asked();
      expect(writes().length).toBeGreaterThan(0);
    }),
  );

  it(
    'goes back once for a double press on the question’s Cancel, keeping the change',
    onFakeClock(async () => {
      const { el, root, type, button, closed, writes } = await open({ entry: WEEKLY, display });
      await type('textarea.title', 'Swim lesson');
      await clickOn(el, button('Save'));
      // A second tap of Save that drifts onto Cancel goes nowhere either.
      vi.advanceTimersByTime(90);
      await clickOn(el, button('Cancel'), 1, 436);
      expect(root.querySelector('.ask')).not.toBeNull();

      vi.advanceTimersByTime(600);
      await clickOn(el, button('Cancel'));
      expect(root.querySelector('.ask')).toBeNull();
      vi.advanceTimersByTime(90);
      // The form's own Cancel now, which would throw the change away.
      await clickOn(el, button('Cancel'), 1, 402);
      expect(closed).not.toHaveBeenCalled();
      expect(root.querySelector<HTMLTextAreaElement>('textarea.title')!.value).toBe('Swim lesson');
      expect(writes()).toEqual([]);

      vi.advanceTimersByTime(600);
      await clickOn(el, button('Cancel'));
      vi.advanceTimersByTime(600);
      expect(closed).toHaveBeenCalledOnce();
    }),
  );

  it(
    'takes no click a browser sends to the form’s Cancel for a press that began beside it',
    onFakeClock(async () => {
      const { el, root, type, button, closed } = await open({ entry: WEEKLY, display });
      await type('textarea.title', 'Swim lesson');
      await clickOn(el, button('Save'));
      vi.advanceTimersByTime(600);
      await clickOn(el, button('Cancel'));
      vi.advanceTimersByTime(80);
      // As WebKit does for a finger 36 px off: the pointer on the foot, the click on its button.
      const at = { bubbles: true, composed: true, cancelable: true, clientX: 236, clientY: 400 };
      const finger = { ...at, pointerType: 'touch', pointerId: 7 };
      const foot = root.querySelector('.foot')!;
      expect(foot.dispatchEvent(new PointerEvent('pointerdown', finger))).toBe(true);
      expect(foot.dispatchEvent(new PointerEvent('pointerup', finger))).toBe(true);
      const click = () =>
        button('Cancel').dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
      expect(click()).toBe(false);
      vi.advanceTimersByTime(300);
      expect(closed).not.toHaveBeenCalled();
      expect(root.querySelector<HTMLTextAreaElement>('textarea.title')!.value).toBe('Swim lesson');

      // A click no pointer made is a press of its own.
      await clickOn(el, button('Cancel'), 0);
      vi.advanceTimersByTime(600);
      expect(closed).toHaveBeenCalledOnce();
    }),
  );

  it('forgets an answer the question stopped offering a choice of', async () => {
    const { el, root, press, button, answers, chooseScope, confirm } = await open({
      entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' },
      display,
      calendars: [BEN, ANNA],
    });
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.value = 'Swim lesson';
    title.dispatchEvent(new Event('input'));
    await el.updateComplete;
    await press(button('Save'));
    await chooseScope('Only this event');
    expect(confirm().disabled).toBe(false);
    // A counted series moves one occurrence alone; back in its calendar both answers apply.
    choose(root, '.cell.calendar', 'calendar.anna');
    await el.updateComplete;
    expect(answers()).toEqual([]);
    choose(root, '.cell.calendar', 'calendar.ben');
    await el.updateComplete;
    expect(answers().map((each) => each.chosen)).toEqual([false, false]);
    expect(confirm().disabled).toBe(true);
  });

  it('scrolls a short panel to its question, whose foot would cover the answers', async () => {
    const { root, button, press } = await open({ entry: WEEKLY });
    const panel = root.querySelector<HTMLElement>('.panel-body')!;
    const rect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === panel) return new DOMRect(0, 40, 320, 400);
      if (this.classList.contains('ask')) return new DOMRect(0, 340, 320, 150);
      return rect.call(this);
    });
    onTestFinished(() => void vi.restoreAllMocks());
    await press(button('Delete'));
    // Clear of the 32px fade at its top.
    expect(panel.scrollTop).toBe(268);
  });

  it('keeps the answer chosen through a delete that failed, to try again with one press', async () => {
    const { root, button, press, answer, answers, confirm } = await open(
      { entry: WEEKLY },
      { write: async () => Promise.reject({ message: 'Not found' }) },
    );
    await press(button('Delete'));
    await answer('This and all future events');
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());
    expect(answers().map((each) => each.chosen)).toEqual([false, true]);
    expect(confirm().disabled).toBe(false);
    expect(root.activeElement).toBe(answers()[1].input);
  });

  it('goes back to editing on Escape while it asks, closing nothing', async () => {
    const { el, root, type, closed } = await open({ entry: WEEKLY, display });
    await type('textarea.title', 'Swim lesson');
    save(el);
    await el.updateComplete;

    root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await el.updateComplete;
    expect(root.querySelector('.ask')).toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it("goes back to editing on Home Assistant's Back while it asks, as Escape does", async () => {
    const { el, root, type, writes, closed } = await open({ entry: WEEKLY, display });
    await type('textarea.title', 'Swim lesson');
    save(el);
    await el.updateComplete;
    expect(root.querySelector('.ask')).not.toBeNull();

    expect(el.closeDialog()).toBe(false);
    await el.updateComplete;
    expect(root.querySelector('.ask')).toBeNull();
    expect(closed).not.toHaveBeenCalled();
    expect(writes()).toEqual([]);
  });

  describe('dropped by a drag in a grid', () => {
    // Wednesday at 18:00, from Tuesday at 16:00: the weekly rule moves to Wednesday with it.
    /** The question's last button, Cancel. */
    const cancel = (root: ShadowRoot) => root.querySelector<HTMLElement>('.foot .cancel')!;
    const moved = {
      allDay: false,
      start: new Date('2026-11-04T18:00:00Z'),
      end: new Date('2026-11-04T19:00:00Z'),
    };

    it.each([
      ['This and all future events', 'THISANDFUTURE', { rrule: 'FREQ=WEEKLY;BYDAY=WE' }],
      ['Only this event', '', {}],
    ])('asks at once which occurrences move, and moves them: %s', async (choice, range, rule) => {
      const { root, writes, closed, updated, answer } = await open({
        entry: WEEKLY,
        display,
        moved,
      });
      expect(root.querySelector('.ask')).not.toBeNull();
      await vi.waitFor(() => expect(root.activeElement).toBe(root.querySelector('.ask input')));
      expect(writes()).toEqual([]);

      await answer(choice);
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(writes()).toEqual([
        {
          type: 'calendar/event/update',
          entity_id: 'calendar.ben',
          uid: 'u-swim',
          recurrence_id: '20261103T160000Z',
          recurrence_range: range,
          event: expect.objectContaining({
            summary: '🏊 Swim',
            dtstart: '2026-11-04T18:00:00Z',
            dtend: '2026-11-04T19:00:00Z',
            ...rule,
          }),
        },
      ]);
      if (!range) expect(writes()[0].event).not.toHaveProperty('rrule');
      expect(updated).toHaveBeenCalledWith('calendar.ben');
    });

    it.each([
      ['Cancel', (root: ShadowRoot) => cancel(root).click()],
      [
        'Escape',
        (root: ShadowRoot) =>
          root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true })),
      ],
      ["Home Assistant's Back", (root: ShadowRoot) => (root.host as Popover).closeDialog()],
    ])('throws the move away on %s, writing nothing', async (_name, back) => {
      const { el, root, writes, closed, updated } = await open({
        entry: WEEKLY,
        display,
        moved,
      });
      expect(cancel(root).textContent?.trim()).toBe('Cancel');
      back(root);
      await el.updateComplete;

      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(writes()).toEqual([]);
      expect(updated).not.toHaveBeenCalled();
    });

    it('offers Save for a series stored with its rule, writing the rule moved with it', async () => {
      const { entry, ...rest } = { entry: { ...SWIM, rrule: 'FREQ=WEEKLY;BYDAY=TU' }, display };
      const { root, writes, button, press, closed } = await open({ entry, ...rest, moved });
      expect(root.querySelector('.ask')).toBeNull();

      await press(button('Save'));
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(writes()).toEqual([
        {
          type: 'calendar/event/update',
          entity_id: 'calendar.ben',
          uid: 'u-swim',
          event: expect.objectContaining({
            dtstart: '2026-11-04T18:00:00Z',
            rrule: 'FREQ=WEEKLY;BYDAY=WE',
          }),
        },
      ]);
    });

    it('leaves a question asked about an ordinary change as it was', async () => {
      const { el, root, type, closed } = await open({ entry: WEEKLY, display });
      await type('textarea.title', 'Swim lesson');
      save(el);
      await el.updateComplete;
      cancel(root).click();
      await el.updateComplete;
      expect(root.querySelector('.ask')).toBeNull();
      expect(closed).not.toHaveBeenCalled();
    });
  });

  it("words its rule in Home Assistant's strings", async () => {
    const strings = {
      'ui.components.calendar.event.rrule.every': 'every',
      'ui.components.calendar.event.rrule.week': 'week',
      'ui.components.calendar.event.rrule.weeks': 'weeks',
      'ui.components.calendar.event.rrule.on': 'on',
    };
    const { root } = await open({ entry: WEEKLY, display }, { strings });
    expect(root.querySelector('.cell.time .sub')?.textContent).toBe('Every week on Tuesday');
  });
});

describe('the dialog’s buttons (backlog item 757)', () => {
  const sheet = () =>
    declarations(
      (customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }).styles
        .cssText,
    );
  const rules = (selector: string, at = '') =>
    sheet()
      .filter((d) => d.selectors.includes(selector) && d.at.join(' ') === at)
      .map((d) => `${d.property}: ${d.value}`);
  const classes = (root: ShadowRoot, selector: string) =>
    Array.from(root.querySelectorAll(selector), (b) => `${b.textContent?.trim()}: ${b.className}`);

  it('draws the foot’s and a question’s buttons as the add row’s pills, 44px under a finger', () => {
    expect(rules('.foot .btn')).toEqual(rules('.ask .btn').slice(0, 4));
    expect(rules('.foot .btn')).toEqual([
      'height: auto',
      'min-height: 36px',
      'padding: 0 12px',
      'border-radius: 18px',
    ]);
    expect(rules('.foot .btn.primary')).toEqual(['padding: 0 16px']);
    expect(rules('.foot .btn', '@media (pointer: coarse)')).toEqual([
      'min-height: 44px',
      'border-radius: 22px',
    ]);
    // The round close and back keep their own size.
    expect(rules('.btn')[0]).toBe('height: 28px');
  });

  it('keeps a fill on the button the dialog is for, and draws the rest in words', async () => {
    const { root, type } = await open({});
    await type('textarea.title', 'Swim lesson');
    expect(classes(root, '.foot .btn')).toEqual([
      'Delete: btn words',
      'Cancel: btn end words cancel',
      'Save: btn primary',
    ]);
    expect(rules('.btn.words')).toEqual(['background-color: transparent']);
  });

  it('asks with the answer filled and Cancel last in words, pulled up by the gap', async () => {
    const { root, button, press } = await open({});
    await press(button('Delete'));
    expect(classes(root, '.ask .btn')).toEqual(['Delete: btn danger', 'Cancel: btn words cancel']);
    expect(rules('.ask .btn.words')).toEqual(['margin-top: -6px']);
    expect(rules('.ask')).toContain('gap: 6px');
  });

  it('asks a repeating event’s choice over the form’s own foot, filled for what it does', async () => {
    const { root, button, press, type } = await open({ entry: WEEKLY });
    await press(button('Delete'));
    expect(classes(root, '.ask .btn')).toEqual([
      'Only this event: btn scope',
      'This and all future events: btn scope',
    ]);
    expect(classes(root, '.foot .btn')).toEqual([
      'Cancel: btn end words cancel',
      'Delete: btn danger confirm',
    ]);
    expect(button('Delete').disabled).toBe(true);
    expect(getComputedStyle(button('Delete')).opacity).toBe('0.5');
    await press(button('Cancel'));
    await type('textarea.title', 'Swim lesson');
    await press(button('Save'));
    expect(classes(root, '.foot .btn')).toEqual([
      'Cancel: btn end words cancel',
      'Save: btn primary confirm',
    ]);
    expect(button('Save').disabled).toBe(true);
    expect(getComputedStyle(button('Save')).opacity).toBe('0.5');
    expect(rules('.foot .confirm:disabled')).toEqual(['pointer-events: none']);
    expect(rules('.scope input')).toEqual(
      expect.arrayContaining(['position: absolute', 'inset: 0', 'appearance: none']),
    );
  });
});

describe('deleting', () => {
  it('asks, then deletes a single event and refreshes its calendar', async () => {
    const { root, button, press, writes, updated, closed } = await open({});
    await press(button('Delete'));
    expect(root.querySelector('.ask b')?.textContent).toBe('Do you want to delete this event?');
    expect(writes()).toEqual([]);

    await press(button('Delete'));
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      { type: 'calendar/event/delete', entity_id: 'calendar.ben', uid: 'u-swim' },
    ]);
    expect(updated).toHaveBeenCalledWith('calendar.ben');
  });

  it('deletes the occurrences chosen of a repeating event', async () => {
    const { button, press, writes, closed, answer } = await open({ entry: WEEKLY });
    await press(button('Delete'));
    await answer('This and all future events');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      {
        type: 'calendar/event/delete',
        entity_id: 'calendar.ben',
        uid: 'u-swim',
        recurrence_id: '20261103T160000Z',
        recurrence_range: 'THISANDFUTURE',
      },
    ]);
  });

  it('keeps the popover open when the delete fails', async () => {
    const { root, button, press, closed } = await open(
      {},
      { write: async () => Promise.reject({ message: 'Not found' }) },
    );
    await press(button('Delete'));
    await press(button('Delete'));
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toBe('Not found'),
    );
    expect(closed).not.toHaveBeenCalled();
  });
});

describe('a private event', () => {
  it('draws a private event’s placeholders as text, with no map and nothing to edit', async () => {
    // The control: the same event, not private, is editable and asks for the zone's map.
    const shown = await open({}, { states: POOL_ZONE });
    expect(shown.root.querySelector('input.plain')).not.toBeNull();
    await vi.waitFor(() => expect(shown.root.querySelector('a.map-link')).not.toBeNull());
    shown.el.remove();

    const { el, root, callWS } = await open(
      {
        entry: { ...SWIM, summary: 'Private', location: 'Private', description: 'Private' },
        display: { title: 'Private', location: 'Private', description: 'Private' },
        private: { title: true, location: true, description: true },
        canEdit: false,
        canDelete: false,
      },
      {
        states: {
          ...POOL_ZONE,
          // A zone the placeholder would find: only privacy keeps the map away.
          'zone.private': {
            entity_id: 'zone.private',
            state: '0',
            attributes: { friendly_name: 'Private', latitude: 52.5, longitude: 13.45 },
          },
        },
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
    expect(root.querySelector('input, textarea')).toBeNull();
    expect(root.querySelector('a.pin, a.map-link')).toBeNull();
    expect(callWS.mock.calls.map(([message]) => message.type)).not.toContain(
      'map_tiles/access_token',
    );
    for (const cell of ['.cell.title', '.cell.with-pin', '.cell.notes']) {
      const drawn = root.querySelector(cell)!;
      expect(drawn.querySelector('.private-lock')).not.toBeNull();
      expect(drawn.textContent?.trim()).toBe('Private');
    }
  });
});

describe('an event that counts its years', () => {
  const BIRTHDAY = {
    summary: 'Anna’s Birthday',
    dtstart: '2026-11-03',
    dtend: '2026-11-04',
    location: '',
    description: 'Loves lemon cake\nYEAR=1976',
    uid: 'u-anna',
    rrule: 'FREQ=YEARLY',
    recurrence_id: '20261103',
  };
  const ONCE = { rrule: undefined, recurrence_id: undefined };
  const params = (over: Partial<PopoverParams> = {}, entry = {}): Partial<PopoverParams> => ({
    entry: { ...BIRTHDAY, ...entry },
    display: undefined,
    ...over,
  });
  type Opened = Awaited<ReturnType<typeof open>>;
  const titleOf = ({ root }: Opened) =>
    root.querySelector<HTMLTextAreaElement>('textarea.title')!.value;
  const notesOf = ({ root }: Opened) => root.querySelector('.notes .lines')?.textContent;
  const yearOf = ({ root }: Opened) => root.querySelector<HTMLInputElement>('input.year');
  const sent = ({ writes }: Opened) =>
    writes()[0].event as { summary: string; description: string };
  const editNotes = async (popover: Opened, words: string) => {
    if (!popover.root.querySelector('textarea.notes:not(.under)')) {
      await popover.press(popover.root.querySelector('.cell.notes')!);
    }
    await popover.type('textarea.notes', words);
  };
  const leave = async ({ el, root }: Opened, selector: string) => {
    root.querySelector(selector)!.dispatchEvent(new Event('blur'));
    await el.updateComplete;
  };

  /** Types in the year's field without coming to it anew, as `type` does. */
  const inputYear = async (popover: Opened, value: string) => {
    yearOf(popover)!.value = value;
    yearOf(popover)!.dispatchEvent(new Event('input'));
    await popover.el.updateComplete;
  };

  it('shows the count in the title, the notes without the marker, and the year in a row', async () => {
    const popover = await open(params());
    expect(titleOf(popover)).toBe('Anna’s Birthday (50)');
    expect(notesOf(popover)).toBe('Loves lemon cake');
    expect(yearOf(popover)!.value).toBe('1976');
    expect(yearOf(popover)!.closest('label')!.textContent!.trim()).toBe('Since');
    expect(yearOf(popover)!.getAttribute('aria-label')).toBe('Since, Year');
    expect(popover.root.textContent).not.toMatch(/YEAR=/);
  });

  it('draws the year’s label as every other field’s, its times folded or open', async () => {
    const { root, press } = await open(params());
    expect(labelsAlike(root, 'folded')).toEqual(['Since', 'Calendar']);
    await press(root.querySelector('button.time')!);
    expect(labelsAlike(root, 'open')).toEqual([
      'All day',
      'Start',
      'End',
      'Repeat',
      'End',
      'Since',
      'Calendar',
    ]);
    await press(root.querySelector('button.done')!);
    expect(labelsAlike(root, 'folded again')).toEqual(['Since', 'Calendar']);
  });

  it('shows the same where the event can’t be edited', async () => {
    const popover = await open(params({ canEdit: false }));
    const { root } = popover;
    expect(root.querySelector('.cell.title')!.textContent).toBe('Anna’s Birthday (50)');
    expect(notesOf(popover)).toBe('Loves lemon cake');
    expect(root.querySelector('.cell.since')!.textContent!.trim()).toMatch(/^Since\s*1976$/);
    expect(labelsAlike(root, 'read only')).toEqual(['Since', 'Calendar']);
    expect(root.querySelector('input, textarea')).toBeNull();
  });

  it('draws no notes for a marker alone, and no row for none', async () => {
    const alone = await open(params({ canEdit: false }, { description: 'YEAR=1976' }));
    expect(alone.root.querySelector('.cell.notes')).toBeNull();
    alone.el.remove();
    const none = await open(params({}, { description: 'Loves lemon cake' }));
    expect(yearOf(none)).toBeNull();
    expect(titleOf(none)).toBe('Anna’s Birthday');
  });

  it('shows a year it counts nothing from, with no count, and text that is no marker as notes', async () => {
    const future = await open(params({}, { description: 'YEAR=2030' }));
    expect(titleOf(future)).toBe('Anna’s Birthday');
    expect(yearOf(future)!.value).toBe('2030');
    future.el.remove();
    const words = await open(params({}, { description: 'YEAR = 1976' }));
    expect(notesOf(words)).toBe('YEAR = 1976');
    expect(yearOf(words)).toBeNull();
  });

  it('edits and saves the title without the count, which follows the year', async () => {
    const popover = await open(params({}, ONCE));
    const title = popover.root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.dispatchEvent(new Event('focus'));
    await popover.el.updateComplete;
    expect(titleOf(popover)).toBe('Anna’s Birthday');
    await popover.type('textarea.title', 'Anna turns');
    await leave(popover, 'textarea.title');
    expect(titleOf(popover)).toBe('Anna turns (50)');
    await popover.type('input.year', '1986');
    expect(titleOf(popover)).toBe('Anna turns (40)');
    save(popover.el);
    await vi.waitFor(() => expect(popover.writes()).toHaveLength(1));
    expect(sent(popover)).toMatchObject({
      summary: 'Anna turns',
      description: 'Loves lemon cake\nYEAR=1986',
    });
  });

  it('holds the notes as stored while they are edited, and saves what stands there', async () => {
    const stored = 'Loves <b>YEAR=1976</b> cake\nyear:1980';
    const popover = await open(params({}, { description: stored }));
    await popover.press(popover.root.querySelector('.cell.notes')!);
    const field = popover.root.querySelector<HTMLTextAreaElement>('textarea.notes')!;
    expect(field.value).toBe(stored);
    const typed = `👩 ${stored}!`;
    await popover.type('textarea.notes', typed);
    expect(field.value).toBe(typed);
    await leave(popover, 'textarea.notes');
    expect(notesOf(popover)).toBe('👩 Loves  cake\n!');
    save(popover.el);
    await popover.el.updateComplete;
    await popover.answer('This and all future events');
    await vi.waitFor(() => expect(popover.writes()).toHaveLength(1));
    expect(sent(popover).description).toBe(typed);
  });

  it('keeps it where the event moves to another calendar', async () => {
    const popover = await open(
      params({ calendars: [BEN, ANNA] }, { ...ONCE, description: '<p>YEAR=1976</p>' }),
    );
    choose(popover.root, '.cell.calendar', ANNA.id);
    await popover.el.updateComplete;
    save(popover.el);
    await vi.waitFor(() => expect(popover.writes().length).toBeGreaterThan(0));
    expect(popover.writes()[0]).toMatchObject({ type: 'calendar/event/create' });
    expect(sent(popover).description).toBe('<p>YEAR=1976</p>');
  });

  it('leaves nothing to save once an edit is taken back', async () => {
    const popover = await open(params());
    await editNotes(popover, 'Loves plum cake\nYEAR=1976');
    await editNotes(popover, 'Loves lemon cake\nYEAR=1976');
    await leave(popover, 'textarea.notes');
    for (const year of ['19', '1986', '', '1976']) await inputYear(popover, year);
    expect(save(popover.el)).toBe(true);
    expect(popover.writes()).toEqual([]);
  });

  it('takes a marker typed into the notes, and moves it into the row once they are left', async () => {
    const popover = await open(params({}, { description: 'Loves lemon cake' }));
    await editNotes(popover, 'Loves lemon cake YEAR=1976');
    expect(popover.root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe(
      'Loves lemon cake YEAR=1976',
    );
    await leave(popover, 'textarea.notes');
    expect(notesOf(popover)).toBe('Loves lemon cake');
    expect(yearOf(popover)!.value).toBe('1976');
    expect(titleOf(popover)).toBe('Anna’s Birthday (50)');
  });

  it('counts nothing in a new event’s title while it is empty', async () => {
    const popover = await open({ mode: 'new', entry: undefined, display: undefined });
    await editNotes(popover, 'YEAR=1976');
    await leave(popover, 'textarea.notes');
    expect(yearOf(popover)!.value).toBe('1976');
    expect(titleOf(popover)).toBe('');
    await popover.type('textarea.title', 'Anna');
    await leave(popover, 'textarea.title');
    expect(titleOf(popover)).toMatch(/^Anna \(\d+\)$/);
  });

  it('takes another year in the same visit, and forgets the marker once an emptied field is left', async () => {
    const popover = await open(params({}, ONCE));
    await inputYear(popover, '');
    expect(titleOf(popover)).toBe('Anna’s Birthday');
    expect(yearOf(popover)!.value).toBe('');
    await inputYear(popover, '1980');
    expect(titleOf(popover)).toBe('Anna’s Birthday (46)');
    await inputYear(popover, '');
    await leave(popover, 'input.year');
    expect(yearOf(popover)).toBeNull();
    expect(titleOf(popover)).toBe('Anna’s Birthday');
    save(popover.el);
    await vi.waitFor(() => expect(popover.writes()).toHaveLength(1));
    expect(sent(popover).description).toBe('Loves lemon cake');
  });

  it('keeps the row of an emptied year until the press that left it has ended', async () => {
    const popover = await open(params({}, ONCE));
    await popover.type('input.year', '');
    const calendar = popover.root.querySelector('.cell.calendar')!;
    calendar.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true, isPrimary: true }),
    );
    await leave(popover, 'input.year');
    expect(yearOf(popover)).not.toBeNull();
    calendar.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, composed: true, isPrimary: true }),
    );
    calendar.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await vi.waitFor(() => expect(yearOf(popover)).toBeNull());
  });

  /** Edits, each saved from the notes given, as a viewer makes them: a field entered, typed in, left. */
  const saved = async (description: string, edits: Array<['notes' | 'year' | 'title', string]>) => {
    const popover = await open(params({}, { ...ONCE, description }));
    for (const [field, value] of edits) {
      if (field === 'notes') {
        await editNotes(popover, value);
        await leave(popover, 'textarea.notes');
      } else {
        const selector = field === 'year' ? 'input.year' : 'textarea.title';
        await popover.type(selector, value);
        await leave(popover, selector);
      }
    }
    return popover;
  };
  const written = async (popover: Opened) => {
    save(popover.el);
    await vi.waitFor(() => expect(popover.writes()).toHaveLength(1));
    return sent(popover).description;
  };

  type Edits = Array<['notes' | 'year' | 'title', string]>;

  it.each<[string, string, Edits, string]>([
    [
      'a year changed beside another marker',
      'Tickets\r\nYEAR=1976 year:1980 👩  ',
      [['year', '1999']],
      'Tickets\r\nYEAR=1999 year:1980 👩  ',
    ],
    [
      'that year emptied',
      'Tickets\r\nYEAR=1976 year:1980 👩  ',
      [['year', '']],
      'Tickets\r\nyear:1980 👩  ',
    ],
    [
      'one of two emptied, and the other changed',
      'Cake YEAR=1976 year:1980',
      [
        ['year', ''],
        ['year', '1999'],
      ],
      'Cake year:1999',
    ],
    [
      'the title alone',
      'Cake\r\nyear:<i>1976</i>',
      [['title', 'Anna']],
      'Cake\r\nyear:<i>1976</i>',
    ],
    [
      'a year after the notes were typed over',
      'Cake YEAR=1976 YEAR=1980',
      [
        ['notes', 'Cake year:1990'],
        ['year', '1999'],
      ],
      'Cake year:1999',
    ],
    [
      'a year, the notes, and a year again',
      'Cake YEAR=1976',
      [
        ['year', '1986'],
        ['notes', 'Buy Cake YEAR=1986!'],
        ['year', '1976'],
      ],
      'Buy Cake YEAR=1976!',
    ],
    [
      'a year deleted in the notes once another was emptied and changed',
      'Cake YEAR=1976 year:1980',
      [
        ['year', ''],
        ['year', '1999'],
        ['notes', 'Cake year:1999'],
        ['year', '1976'],
      ],
      'Cake year:1976',
    ],
    ['digits of another script', 'Cake YEAR=1976', [['year', '١٩٨٥']], 'Cake YEAR=1985'],
  ])('sends whole: %s', async (_name, description, edits, expected) => {
    expect(await written(await saved(description, edits))).toBe(expected);
  });

  it.each([
    ['a link and a marker in one piece', '<a href="#x">Tickets</a><br>YEAR=1976', 'Tickets'],
    [
      'one that isn’t',
      '<a href="https://example.org">Tickets</a> YEAR=<i>1976</i>',
      'Tickets YEAR=1976',
    ],
  ])(
    'only shows the year in notes with markup, and keeps their links: %s',
    async (_, description, shown) => {
      const popover = await open(params({}, { ...ONCE, description }));
      expect(yearOf(popover)).toBeNull();
      expect(popover.root.querySelector('.cell.since')!.textContent!.trim()).toMatch(/1976$/);
      expect(titleOf(popover)).toBe('Anna’s Birthday (50)');
      expect(notesOf(popover)).toBe(shown);
      expect(popover.root.querySelectorAll('.notes a')).toHaveLength(
        description.includes('https') ? 1 : 0,
      );
    },
  );

  it('keeps the year and the count still while the notes are edited, and follows once they are left', async () => {
    const popover = await open(params({}, ONCE));
    await editNotes(popover, 'Cake YEAR=1986');
    expect([titleOf(popover), yearOf(popover)!.value]).toEqual(['Anna’s Birthday (50)', '1976']);
    await editNotes(popover, 'Cake');
    expect([titleOf(popover), yearOf(popover)!.value]).toEqual(['Anna’s Birthday (50)', '1976']);
    await editNotes(popover, 'Cake YEAR=1996');
    await leave(popover, 'textarea.notes');
    expect([titleOf(popover), yearOf(popover)!.value]).toEqual(['Anna’s Birthday (30)', '1996']);
    // None before: no row comes up under the field either.
    popover.el.remove();
    const none = await open(params({}, { ...ONCE, description: 'Cake' }));
    await editNotes(none, 'Cake YEAR=1996');
    expect([titleOf(none), yearOf(none)]).toEqual(['Anna’s Birthday', null]);
    await leave(none, 'textarea.notes');
    expect([titleOf(none), yearOf(none)!.value]).toEqual(['Anna’s Birthday (30)', '1996']);
  });

  it('forgets a year typed once its field went without a blur, or the notes were changed', async () => {
    const popover = await open(params({}, ONCE));
    // As WebKit takes a focused field away: no blur is told.
    await popover.type('input.year', '1999');
    await editNotes(popover, 'New details 🎄 <b>x</b> YEAR=1985');
    await leave(popover, 'textarea.notes');
    expect(yearOf(popover)).toBeNull();
    await editNotes(popover, 'New details 🎄 YEAR=1985');
    await leave(popover, 'textarea.notes');
    expect(yearOf(popover)!.value).toBe('1985');
    await popover.type('input.year', '2002');
    expect(await written(popover)).toBe('New details 🎄 YEAR=2002');
  });

  it('brings long notes back no taller than their field was', async () => {
    const popover = await open(params({}, ONCE));
    await editNotes(popover, 'Cake\n'.repeat(40));
    const field = popover.root.querySelector('textarea.notes')!;
    Object.defineProperty(field, 'offsetHeight', { value: 85 });
    await leave(popover, 'textarea.notes');
    const cell = popover.root.querySelector<HTMLElement>('.cell.notes')!;
    expect([cell.style.maxHeight, cell.style.overflowY]).toEqual(['85px', 'auto']);
  });

  it('keeps the time’s button, and the focus on it, as the row comes and goes', async () => {
    const popover = await open(params({}, { ...ONCE, description: 'Cake' }));
    const time = popover.root.querySelector<HTMLElement>('button.time')!;
    for (const [words, rows] of [
      ['Cake YEAR=1976', 1],
      ['Cake', 0],
    ] as const) {
      await editNotes(popover, words);
      time.focus();
      await leave(popover, 'textarea.notes');
      expect(popover.root.querySelectorAll('.cell.since')).toHaveLength(rows);
      expect(popover.root.querySelector('button.time')).toBe(time);
      expect(popover.root.activeElement).toBe(time);
    }
  });

  it('writes a year onto the notes as they are, though its field was never left', async () => {
    const popover = await open(params({}, ONCE));
    await popover.type('input.year', '1999');
    await editNotes(popover, 'New details YEAR=1985');
    await leave(popover, 'textarea.notes');
    expect(yearOf(popover)!.value).toBe('1985');
    await popover.type('input.year', '2002');
    expect(await written(popover)).toBe('New details YEAR=2002');
  });

  it('closes on Escape with half a year typed', async () => {
    const popover = await open(params());
    await popover.type('input.year', '19');
    const field = yearOf(popover)!;
    (popover.el as unknown as { _requestClose(mode: string): boolean })._requestClose('discard');
    (popover.el as unknown as { _draft: undefined })._draft = undefined;
    expect(() => field.dispatchEvent(new Event('blur'))).not.toThrow();
  });

  it.each(['x', ' ', '19', '19876', '2090', '0976'])(
    'refuses %j as a year: it stays, says why, and keeps Save',
    async (typed) => {
      const popover = await saved('Cake\nyear:1976\nYEAR=1980', [['year', typed]]);
      const error = () => popover.root.querySelector('.error')?.textContent;
      const says = 'Enter a year from 1000 to 2026.';
      expect([yearOf(popover)!.value, error()]).toEqual([typed, says]);
      expect(popover.root.querySelector('.foot .primary')).not.toBeNull();
      expect(save(popover.el)).toBe(false);
      // Another edit takes the message away, and Save says it again, however often it is pressed.
      await popover.type('textarea.title', 'Anna');
      await leave(popover, 'textarea.title');
      expect([yearOf(popover)!.value, error()]).toEqual([typed, undefined]);
      for (let i = 0; i < 2; i++) {
        expect(save(popover.el)).toBe(false);
        await popover.el.updateComplete;
        expect(error()).toBe(says);
      }
      expect(popover.writes()).toEqual([]);
      await popover.type('input.year', '1986');
      await leave(popover, 'input.year');
      expect(await written(popover)).toBe('Cake\nyear:1986\nYEAR=1980');
    },
  );

  it.each(['at once', 'from its field'])(
    'takes a refused year once the event moves to a day it counts on, saved %s',
    async (from) => {
      const popover = await saved('Cake YEAR=1976', [['year', '2027']]);
      const el = popover.el as unknown as {
        _draft: { times: { start: Date; end: Date } };
        _setTimes(times: { start: Date; end: Date }): void;
      };
      const { times } = el._draft;
      el._setTimes({ ...times, start: new Date(2028, 10, 3), end: new Date(2028, 10, 4) });
      await popover.el.updateComplete;
      expect(yearOf(popover)!.value).toBe('2027');
      expect(titleOf(popover)).toBe('Anna’s Birthday (1)');
      if (from === 'from its field') yearOf(popover)!.dispatchEvent(new Event('focus'));
      expect(await written(popover)).toBe('Cake YEAR=2027');
    },
  );

  it('keeps a year to come that stands there, typed again or not', async () => {
    const popover = await saved('YEAR=2090', [['year', '2090']]);
    expect(popover.root.querySelector('.error')).toBeNull();
    expect(save(popover.el)).toBe(true);
  });

  it('keeps the row, and the focus in it, for a year only typed since it opened', async () => {
    const popover = await saved('Cake', [['notes', 'Cake YEAR=1990']]);
    const field = yearOf(popover)!;
    await inputYear(popover, '');
    expect(yearOf(popover)).toBe(field);
    await inputYear(popover, '1986');
    await leave(popover, 'input.year');
    expect(await written(popover)).toBe('Cake YEAR=1986');
  });

  /**
   * Edits in any order, beside notes kept as lines of words, whose first year is what the field
   * changes: worked out anew at each input from the lines as they stood when the focus came.
   */
  it('sends what a list of words would hold, whatever is typed in either field', async () => {
    let seed = 981;
    const random = (below: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return Math.floor((seed / 0x80000000) * below);
    };
    const pick = <T>(from: readonly T[]) => from[random(from.length)];
    type Lines = string[][];
    const isMarker = (word: string) => /^year[:=]/i.test(word);
    const text = (lines: Lines) => lines.map((line) => line.join(' ')).join('\n');
    const lines = (markers: number): Lines => {
      const all = Array.from({ length: 1 + random(3) }, () =>
        Array.from({ length: 1 + random(2) }, () => pick(['Cake', 'Tea', '👩', 'a@b', '>'])),
      );
      for (let i = 0; i < markers; i++) {
        const marker = pick(['YEAR=', 'year:']) + pick(['1976', '1980', '0089', '2090']);
        if (random(2)) all.splice(random(all.length + 1), 0, [marker]);
        else all[random(all.length)].splice(random(2), 0, marker);
      }
      return all;
    };
    const change = (from: Lines, year: string): Lines => {
      const at = from.findIndex((line) => line.some(isMarker));
      const all = from.map((line) => [...line]);
      const index = all[at].findIndex(isMarker);
      if (year) all[at][index] = all[at][index].slice(0, 5) + year;
      else all[at].splice(index, 1);
      return all[at].length > 0 ? all : all.filter((_, i) => i !== at);
    };
    const yearIn = (from: Lines) => from.flat().find(isMarker)?.slice(5);
    const counts = (typed: string, from: Lines) =>
      typed === '' ||
      typed === yearIn(from) ||
      (/^[12]\d{3}$/.test(typed) && Number(typed) <= 2026);

    let sends = 0;
    for (let round = 0; round < 60; round++) {
      let model = lines(1 + random(3));
      const opened = text(model);
      const popover = await open(params({}, { ...ONCE, description: opened }));
      const log: unknown[] = [opened];
      for (let step = 0; step < 8; step++) {
        if (random(3) > 0 && yearOf(popover)) {
          const from = model;
          yearOf(popover)!.dispatchEvent(new Event('focus'));
          for (let input = 0; input < 1 + random(3); input++) {
            const typed = pick(['', '19', '1976', '1999', '2090', '2026', '1000']);
            log.push(`year ${typed}`);
            await inputYear(popover, typed);
            model = counts(typed, from)
              ? typed || yearIn(from)
                ? change(from, typed)
                : from
              : from;
          }
          log.push('left');
          await leave(popover, 'input.year');
        } else {
          model = random(2) ? lines(random(3)) : [...model, ['Pie']];
          log.push(text(model));
          await editNotes(popover, text(model));
          await leave(popover, 'textarea.notes');
        }
        const field = yearOf(popover);
        if (field && !counts(field.value, model)) {
          expect(save(popover.el), log.join(' | ')).toBe(false);
        } else {
          expect(field?.value, log.join(' | ')).toBe(yearIn(model));
        }
      }
      const field = yearOf(popover);
      if (field && !counts(field.value, model)) {
        yearOf(popover)!.dispatchEvent(new Event('focus'));
        await popover.type('input.year', '1986');
        await leave(popover, 'input.year');
        model = change(model, '1986');
      }
      if (text(model) !== opened) {
        expect(await written(popover), log.join(' | ')).toBe(text(model));
        sends++;
      }
      popover.el.remove();
    }
    expect(sends).toBeGreaterThan(50);
  }, 60_000);

  it('counts by what the card would, as title, notes and calendar stand now', async () => {
    const countsFrom = vi.fn((id: string, title: string, notes: string) =>
      id === ANNA.id ? null : Number(/\d{4}/.exec(title + notes)?.[0] ?? 0) || null,
    );
    const popover = await open(
      params({ countsFrom, calendars: [BEN, ANNA] }, { ...ONCE, description: 'YEAR=1976' }),
    );
    expect(titleOf(popover)).toBe('Anna’s Birthday (50)');
    await popover.type('input.year', '1986');
    expect(titleOf(popover)).toBe('Anna’s Birthday (40)');
    await popover.type('textarea.title', 'Birthday 1996');
    await leave(popover, 'textarea.title');
    expect(titleOf(popover)).toBe('Birthday 1996 (30)');
    choose(popover.root, '.cell.calendar', ANNA.id);
    await popover.el.updateComplete;
    expect(titleOf(popover)).toBe('Birthday 1996');
  });
});

describe('what an event may not do', () => {
  it('shows an event it may not change as text, and closes without writing', async () => {
    const { el, root, writes } = await open({ canEdit: false, canDelete: false });
    expect(root.querySelectorAll('input, textarea, select')).toHaveLength(0);
    expect(root.querySelector('.cell.title')?.textContent).toBe('Swim');
    expect(root.querySelector('button.time')).toBeNull();
    expect(root.querySelector('.foot')).toBeNull();
    expect(el.closeDialog()).toBe(true);
    expect(writes()).toEqual([]);
  });

  it('names every calendar a merged duplicate was drawn for, each with its own dot', async () => {
    const { root } = await open({ canEdit: false, canDelete: false, merged: [BEN, ANNA] });
    const cell = root.querySelector('.cell.calendar')!;
    expect(
      Array.from(cell.querySelectorAll('.one')).map((one) => [
        one.textContent?.trim(),
        one.querySelector<HTMLElement>('.dot')?.style.background,
      ]),
    ).toEqual([
      ['Ben', BEN.color],
      ['Anna', ANNA.color],
    ]);
  });

  it("opens each calendar's own copy of a merged duplicate, to change or delete it there", async () => {
    const annaCopy: PopoverParams = {
      mode: 'event',
      calendarId: ANNA.id,
      entry: { ...SWIM, uid: 'u-swim-anna' },
      display: { title: 'Swim', location: SWIM.location, description: SWIM.description },
      canEdit: true,
      canDelete: true,
      color: ANNA.color,
      calendars: [ANNA, BEN],
      language: 'en',
      hour24: true,
      dark: false,
      updated: vi.fn((..._calendarIds: string[]) => undefined),
    };
    const copy = vi.fn((id: string) => (id === ANNA.id ? annaCopy : undefined));
    const { el, root, buttons, button, press, writes } = await open({
      canEdit: false,
      canDelete: false,
      merged: [BEN, ANNA],
      copy,
    });
    expect(root.querySelector('textarea.title')).toBeNull();
    const names = buttons('.cell.calendar .one.copy');
    expect(names.map((name) => name.textContent?.trim())).toEqual(['Ben', 'Anna']);

    await press(names[1]);
    await el.updateComplete;
    expect(copy).toHaveBeenCalledWith(ANNA.id);
    expect(root.querySelector('dialog')!.open).toBe(true);
    expect(root.querySelector('.cell.calendar.merged')).toBeNull();
    expect(root.querySelector('textarea.title')).not.toBeNull();

    await press(button('Delete'));
    await press(button('Delete'));
    await vi.waitFor(() => expect(annaCopy.updated).toHaveBeenCalledWith(ANNA.id));
    expect(writes()).toEqual([
      { type: 'calendar/event/delete', entity_id: ANNA.id, uid: 'u-swim-anna' },
    ]);
  });

  it('keeps a copy opened from a merged duplicate above the Day Panel it opened over', async () => {
    const detach = vi.fn();
    const attach = vi.fn((_close: () => void) => detach);
    const copy = vi.fn((id: string): PopoverParams => ({
      mode: 'event',
      calendarId: id,
      entry: SWIM,
      canEdit: true,
      canDelete: true,
      calendars: [BEN],
      language: 'en',
      hour24: true,
      dark: false,
      updated: () => undefined,
    }));
    const { el, buttons, press } = await open({
      canEdit: false,
      canDelete: false,
      merged: [BEN, ANNA],
      copy,
      attach,
    });
    await press(buttons('.cell.calendar .one.copy')[0]);
    await el.updateComplete;
    expect(attach).toHaveBeenCalledTimes(1);
    expect(detach).not.toHaveBeenCalled();
    expect(el.closeDialog()).toBe(true);
    await vi.waitFor(() => expect(detach).toHaveBeenCalledTimes(1));
  });

  it('names a merged duplicate’s calendars as text where no copy can be opened', async () => {
    const { buttons } = await open({ canEdit: false, canDelete: false, merged: [BEN, ANNA] });
    expect(buttons('.cell.calendar button')).toEqual([]);
  });

  it('draws a location listing several places as text, with no map and no pin', async () => {
    const several = 'Riverside Pool · Hall B';
    const { el, root, callWS } = await open(
      {
        display: { title: 'Swim', location: several, description: SWIM.description },
        severalPlaces: true,
        canEdit: false,
        canDelete: false,
        merged: [BEN, ANNA],
      },
      {
        states: {
          ...POOL_ZONE,
          // A zone named as the whole list would be found: only the flag keeps the map away.
          'zone.list': {
            entity_id: 'zone.list',
            state: '0',
            attributes: { friendly_name: several, latitude: 52.5, longitude: 13.45 },
          },
        },
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
    expect(root.querySelector('.cell.with-pin')?.textContent?.trim()).toBe(several);
    expect(root.querySelector('a.pin, a.map-link')).toBeNull();
    expect(callWS.mock.calls.map(([message]) => message.type)).not.toContain(
      'map_tiles/access_token',
    );
  });

  it('offers Delete alone where only deleting is allowed', async () => {
    const { root, buttons } = await open({ canEdit: false, canDelete: true });
    expect(root.querySelector('textarea.title')).toBeNull();
    expect(buttons('.foot button').map((b) => b.textContent?.trim())).toEqual(['Delete']);
  });
});

describe('a new event', () => {
  const times = {
    allDay: false,
    start: new Date('2026-11-04T09:00:00Z'),
    end: new Date('2026-11-04T10:00:00Z'),
  };
  const fresh: Partial<PopoverParams> = {
    mode: 'new',
    entry: undefined,
    display: undefined,
    times,
    canDelete: false,
    calendars: [BEN, ANNA],
  };

  it('opens in its title field by mouse or key, and adds nothing without a title', async () => {
    const { el, root, writes, closed } = await open(fresh);
    expect(root.activeElement).toBe(root.querySelector('textarea.title'));
    expect(el.closeDialog()).toBe(true);
    expect(writes()).toEqual([]);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('adds it on Save, to the calendar picked in place of the one it opened on', async () => {
    const { el, root, type, writes, updated } = await open(fresh);
    expect(choiceAt(root, '.cell.calendar')!.labels).toEqual(['Ben', 'Anna']);
    // A choice of several (backlog item 861): Anna is added, then Ben taken off.
    choose(root, '.cell.calendar', 'calendar.anna');
    await el.updateComplete;
    choose(root, '.cell.calendar', 'calendar.ben');
    await el.updateComplete;
    await type('textarea.title', 'Piano');

    expect(save(el)).toBe(false);
    await vi.waitFor(() => expect(updated).toHaveBeenCalledWith('calendar.anna'));
    expect(writes()).toEqual([
      {
        type: 'calendar/event/create',
        entity_id: 'calendar.anna',
        event: {
          summary: 'Piano',
          dtstart: '2026-11-04T09:00:00Z',
          dtend: '2026-11-04T10:00:00Z',
          description: '',
          location: '',
        },
      },
    ]);
    expect(updated).toHaveBeenCalledWith('calendar.anna');
  });

  it('has nothing to delete, and throws it away on Cancel once anything was typed', async () => {
    const { root, type, button, press, writes, closed } = await open(fresh);
    expect(root.querySelector('.foot')).toBeNull();
    await type('textarea.title', 'Piano');
    expect(
      Array.from(root.querySelectorAll('.foot button')).map((b) => b.textContent?.trim()),
    ).toEqual(['Cancel', 'Add']);
    await press(button('Cancel'));
    expect(writes()).toEqual([]);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  describe('on several calendars (backlog item 861)', () => {
    const MIA = { id: 'calendar.mia', name: 'Mia', color: 'rgb(51, 153, 51)' };
    const several = { ...fresh, calendars: [BEN, ANNA, MIA] };
    /** The calendars the Calendar menu holds checked. */
    const held = (root: ShadowRoot) =>
      choiceAt(root, '.cell.calendar')!
        .options.filter((option) => option.getAttribute('aria-selected') === 'true')
        .map((option) => option.dataset.key);
    const creates = (writes: () => Record<string, unknown>[]) =>
      writes()
        .filter((message) => message.type === 'calendar/event/create')
        .map((message) => message.entity_id);

    it('opens on the calendar preselected alone, and adds to it alone', async () => {
      const { el, root, type, writes, updated, closed } = await open(several);
      expect(held(root)).toEqual([BEN.id]);
      const list = choiceAt(root, '.cell.calendar')!.options[0].closest('[role="listbox"]');
      expect(list?.getAttribute('aria-multiselectable')).toBe('true');
      await type('textarea.title', 'Piano');
      save(el);
      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
      expect(creates(writes)).toEqual([BEN.id]);
      expect(updated).toHaveBeenCalledWith(BEN.id);
    });

    it('adds a copy to every calendar checked, and names them all', async () => {
      const { el, root, type, writes, updated, closed } = await open(several);
      choose(root, '.cell.calendar', MIA.id);
      await el.updateComplete;
      expect(choiceAt(root, '.cell.calendar')!.menu.open).toBe(true);
      choose(root, '.cell.calendar', ANNA.id);
      await el.updateComplete;
      expect(held(root)).toEqual([BEN.id, ANNA.id, MIA.id]);
      const trigger = choiceAt(root, '.cell.calendar')!.trigger;
      expect(trigger.getAttribute('aria-label')).toBe('Calendar, Ben, Anna, and Mia');
      expect(trigger.querySelectorAll('.dots .dot')).toHaveLength(3);

      await type('textarea.title', 'Parents’ evening');
      save(el);
      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
      expect(creates(writes)).toEqual([BEN.id, ANNA.id, MIA.id]);
      expect(new Set(writes().map((message) => JSON.stringify(message.event))).size).toBe(1);
      expect(updated).toHaveBeenCalledWith(BEN.id, ANNA.id, MIA.id);
    });

    it('keeps the last calendar: pressing it closes the menu and changes nothing', async () => {
      const { el, root } = await open(several);
      choose(root, '.cell.calendar', BEN.id);
      await el.updateComplete;
      expect(choiceAt(root, '.cell.calendar')!.menu.open).toBe(false);
      expect(held(root)).toEqual([BEN.id]);
    });

    it('stays open on the calendars that refused it, and tries those alone again', async () => {
      let refuse = true;
      const { el, root, type, writes, updated, closed } = await open(several, {
        write: async (message) => {
          if (refuse && message.entity_id !== BEN.id) throw { message: 'Calendar is read-only' };
          return null;
        },
      });
      choose(root, '.cell.calendar', ANNA.id);
      await el.updateComplete;
      choose(root, '.cell.calendar', MIA.id);
      await el.updateComplete;
      await type('textarea.title', 'Piano');
      save(el);

      await vi.waitFor(() =>
        expect(root.querySelector('.error')?.textContent?.trim()).toBe(
          'Not added to Anna and Mia: Calendar is read-only',
        ),
      );
      expect(updated).toHaveBeenCalledWith(BEN.id);
      expect(closed).not.toHaveBeenCalled();
      expect(choiceAt(root, '.cell.calendar')!.trigger.getAttribute('aria-label')).toBe(
        'Calendar, Anna and Mia',
      );

      refuse = false;
      save(el);
      await vi.waitFor(() => expect(closed).toHaveBeenCalled());
      expect(creates(writes)).toEqual([BEN.id, ANNA.id, MIA.id, ANNA.id, MIA.id]);
      expect(updated).toHaveBeenLastCalledWith(ANNA.id, MIA.id);
    });

    it('never offers again a calendar it was added to, or may have been', async () => {
      const unconfirmed = vi.fn((_calendarId: string) => undefined);
      let refuse = true;
      const { el, root, type, writes, closed } = await open(
        { ...several, unconfirmed },
        {
          write: async (message) => {
            if (message.entity_id === ANNA.id && refuse) throw { message: 'Busy' };
            if (message.entity_id === MIA.id && refuse) throw { code: 3 };
            return null;
          },
        },
      );
      choose(root, '.cell.calendar', ANNA.id);
      await el.updateComplete;
      choose(root, '.cell.calendar', MIA.id);
      await el.updateComplete;
      await type('textarea.title', 'Piano');
      save(el);
      await vi.waitFor(() =>
        expect(root.querySelector('.error')?.textContent?.trim()).toBe(
          'Not added to Anna: Busy Not confirmed yet: Mia',
        ),
      );
      expect(unconfirmed).toHaveBeenCalledWith(MIA.id);

      // Ben's copy landed and Mia's may have: both stay checked, and neither can be pressed.
      const menu = choiceAt(root, '.cell.calendar')!;
      expect(
        menu.options.map((option) => [
          option.dataset.key,
          option.getAttribute('aria-selected'),
          option.getAttribute('aria-disabled'),
        ]),
      ).toEqual([
        [BEN.id, 'true', 'true'],
        [ANNA.id, 'true', null],
        [MIA.id, 'true', 'true'],
      ]);
      choose(root, '.cell.calendar', BEN.id);
      await el.updateComplete;
      expect(held(root)).toEqual([BEN.id, ANNA.id, MIA.id]);

      // Anna takes it this time; Mia is still unconfirmed, so the popover keeps saying so.
      refuse = false;
      save(el);
      await vi.waitFor(() =>
        expect(root.querySelector('.error')?.textContent?.trim()).toBe('Not confirmed yet: Mia'),
      );
      expect(creates(writes)).toEqual([BEN.id, ANNA.id, MIA.id, ANNA.id]);
      expect(closed).not.toHaveBeenCalled();
      expect(el.closeDialog()).toBe(true);
    });

    it('names each reason with the calendars that gave it', async () => {
      const { el, root, type } = await open(several, {
        write: async (message) => {
          if (message.entity_id === ANNA.id) throw { message: 'Busy' };
          if (message.entity_id === MIA.id) throw { message: 'Read-only' };
          return null;
        },
      });
      choose(root, '.cell.calendar', ANNA.id);
      await el.updateComplete;
      choose(root, '.cell.calendar', MIA.id);
      await el.updateComplete;
      await type('textarea.title', 'Piano');
      save(el);
      await vi.waitFor(() =>
        expect(root.querySelector('.error')?.textContent?.trim()).toBe(
          'Not added to Anna: Busy Not added to Mia: Read-only',
        ),
      );
    });

    it('refreshes a calendar whose write went unanswered, and offers no retry for it', async () => {
      const unconfirmed = vi.fn((_calendarId: string) => undefined);
      const { el, root, type, writes, updated } = await open(
        { ...several, unconfirmed },
        {
          write: async (message) => {
            if (message.entity_id === ANNA.id) throw { code: 3 };
            return null;
          },
        },
      );
      choose(root, '.cell.calendar', ANNA.id);
      await el.updateComplete;
      await type('textarea.title', 'Piano');
      save(el);
      await vi.waitFor(() =>
        expect(root.querySelector('.error')?.textContent?.trim()).toBe('Not confirmed yet: Anna'),
      );
      expect(updated).toHaveBeenCalledWith(BEN.id);
      expect(unconfirmed).toHaveBeenCalledWith(ANNA.id);
      expect(root.querySelector('textarea.title')).toBeNull();
      expect(creates(writes)).toEqual([BEN.id, ANNA.id]);
    });
  });

  it('names its one calendar without a picker', async () => {
    const { root } = await open({ ...fresh, calendars: [BEN] });
    expect(choiceAt(root, '.cell.calendar')).toBeNull();
    expect(root.querySelector('.cell.calendar .field-value')?.textContent?.trim()).toBe('Ben');
  });
});

describe('its fields, in a to-do’s order', () => {
  const fresh: Partial<PopoverParams> = {
    mode: 'new',
    entry: undefined,
    display: undefined,
    times: {
      allDay: false,
      start: new Date('2026-11-04T09:00:00Z'),
      end: new Date('2026-11-04T10:00:00Z'),
    },
    canDelete: false,
    calendars: [BEN, ANNA],
  };
  /** The panel's rows and the title tile's parts, each named by its tag and first two classes. */
  const layout = (root: ShadowRoot) => {
    const name = (el: Element) =>
      [el.tagName.toLowerCase(), ...Array.from(el.classList).slice(0, 2)].join('.');
    return {
      rows: Array.from(root.querySelector('.panel-body')!.children)
        .filter((el) => el.matches('.group, .cell'))
        .map(name),
      // Not the notes' field, which waits hidden under their text.
      tile: Array.from(root.querySelectorAll('.group > .stack > .joined > :not(.under)'), name),
    };
  };

  it('draws the title and the notes in one tile, then the time, the calendar and the location', async () => {
    const { root } = await open({ calendars: [BEN, ANNA] });
    expect(layout(root)).toEqual({
      rows: ['div.group', 'button.cell.time', 'button.cell.calendar', 'div.cell.with-pin'],
      tile: ['textarea.cell.title', 'div.joined-rule', 'div.cell.notes'],
    });
    // A new event's form is the same, its notes still empty.
    document.body.innerHTML = '';
    const added = await open(fresh);
    expect(layout(added.root)).toEqual({
      rows: ['div.group', 'button.cell.time', 'button.cell.calendar', 'div.cell.with-pin'],
      tile: ['textarea.cell.title', 'div.joined-rule', 'div.cell.notes'],
    });
  });

  it('leaves the title alone in its tile where there are no notes to show', async () => {
    const { root } = await open({
      canEdit: false,
      canDelete: false,
      entry: { ...SWIM, description: '' },
      display: { title: 'Swim', location: SWIM.location, description: '' },
    });
    expect(layout(root).tile).toEqual(['div.cell.title']);
  });

  it('names a new event’s title Add event, an existing one’s Title, and its notes Notes, in the card’s language', async () => {
    const strings = {
      'ui.components.calendar.event.summary': 'Zusammenfassung',
      'ui.components.calendar.event.description': 'Beschreibung',
      'ui.components.calendar.event.add': 'Ereignis hinzufügen',
    };
    const english = await open(fresh, { strings });
    const title = english.root.querySelector('textarea.title')!;
    // The field and the dialog it names, as the add form's to-do half says "Add to-do".
    expect([title.getAttribute('placeholder'), title.getAttribute('aria-label')]).toEqual([
      'Add event',
      'Add event',
    ]);
    expect(english.root.querySelector('#popover-title')!.textContent!.trim()).toBe('Add event');
    expect(english.root.querySelector('.cell.notes .lines')!.textContent!.trim()).toBe('Notes');
    expect(
      english.root.querySelector('.cell.notes button.reveal')!.getAttribute('aria-label'),
    ).toBe('Edit: Notes');
    document.body.innerHTML = '';
    const german = await open({ ...fresh, language: 'de' }, { strings });
    expect(german.root.querySelector('textarea.title')!.getAttribute('placeholder')).toBe(
      'Termin hinzufügen',
    );
    expect(german.root.querySelector('.cell.notes .lines')!.textContent!.trim()).toBe('Notizen');
    document.body.innerHTML = '';
    // An event that exists, its title emptied, keeps the field's name: it adds nothing.
    const existing = await open(
      { display: { title: '', location: SWIM.location, description: SWIM.description } },
      { strings },
    );
    const named = existing.root.querySelector('textarea.title')!;
    expect([named.getAttribute('placeholder'), named.getAttribute('aria-label')]).toEqual([
      'Title',
      'Title',
    ]);
    expect(existing.root.querySelector('#popover-title')!.textContent!.trim()).toBe('Title');
  });

  it('reads its own words in the card’s language where Home Assistant speaks another or a region of it', async () => {
    // Home Assistant in English, the card in German: the card's words follow the card, as the add
    // form's to-do half does, and Home Assistant's own stay in English.
    const existing = await open({
      language: 'en',
      cardLanguage: 'de',
      display: { title: '', location: SWIM.location, description: '' },
    });
    expect(existing.root.querySelector('textarea.title')!.getAttribute('placeholder')).toBe(
      'Titel',
    );
    expect(existing.root.querySelector('.cell.notes .lines')!.textContent!.trim()).toBe('Notizen');
    document.body.innerHTML = '';
    // A regional locale Home Assistant names, which the card resolves to its language.
    const brazil = await open({ ...fresh, language: 'pt-BR', cardLanguage: 'pt' });
    expect(brazil.root.querySelector('textarea.title')!.getAttribute('placeholder')).toBe(
      'Adicionar evento',
    );
  });

  it('says how it repeats under the time, and nothing under one that does not repeat', async () => {
    const once = await open({});
    expect(once.root.querySelector('button.cell.time .sub')).toBeNull();
    document.body.innerHTML = '';
    const weekly = await open({ entry: WEEKLY });
    expect(weekly.root.querySelector('button.cell.time .sub')!.textContent!.trim()).not.toBe('');
  });

  describe('run in their words’ own direction', () => {
    const dirs = (root: ShadowRoot) =>
      ['.cell.title', '.cell.notes > .lines, textarea.notes', '.with-pin > :is(.text, .plain)'].map(
        (selector) => root.querySelector(selector)!.getAttribute('dir'),
      );

    it.each([true, false])('with something in them, where canEdit is %s', async (canEdit) => {
      const entry = { ...SWIM, location: 'Pool', description: 'Towel' };
      const { root } = await open({ entry, canEdit });
      expect(dirs(root)).toEqual(['auto', 'auto', 'auto']);
    });

    it('from the first letter, and in the panel’s while they are empty', async () => {
      const entry = { ...SWIM, summary: '', location: '', description: '' };
      const display = { title: '', location: '', description: '' };
      const { root, type, press } = await open({ entry, display });
      expect(dirs(root)).toEqual([null, null, null]);
      await press(root.querySelector('.cell.notes')!);
      expect(dirs(root)[1]).toBeNull();
      await type('textarea.notes', 'Towel');
      expect(dirs(root)).toEqual([null, 'auto', null]);
      await type('textarea.title', 'Swimming');
      await type('input.plain', 'Pool');
      expect(dirs(root)).toEqual(['auto', 'auto', 'auto']);
    });
  });

  it('insets a tentative event’s badge in its tile on the side its words start, in either direction', async () => {
    const { root } = await open({
      canEdit: false,
      canDelete: false,
      entry: { ...SWIM, status: 'tentative' },
    });
    expect(root.querySelector('.joined > .badge')).not.toBeNull();
    const badge = declarations(
      (customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }).styles
        .cssText,
    )
      .filter((d) => d.selectors.join() === '.joined > .badge')
      .map((d) => `${d.property}: ${d.value}`);
    expect(badge).toEqual(['margin-block: 0 10px', 'margin-inline: 14px 0']);
  });

  it('folds the open time editor from its range, which points up and saves nothing', async () => {
    const { root, press, writes } = await open({});
    await press(root.querySelector('button.cell.time')!);
    const fold = root.querySelector<HTMLButtonElement>('.cell.time.open button.done')!;
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(fold.querySelector('svg.field-end')).not.toBeNull();
    await press(fold);
    expect(root.querySelector('.cell.time.open')).toBeNull();
    expect(root.querySelector('button.cell.time')!.getAttribute('aria-expanded')).toBe('false');
    expect(writes()).toEqual([]);
  });

  it.each([true, false])(
    'keeps the dates with their times and the dash with the start (editable: %s)',
    async (canEdit) => {
      // Dates of another year than this one name theirs.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-20T08:00:00Z'));
      const { root, press } = await open({
        entry: { ...SWIM, dtend: '2026-11-04T17:00:00+00:00' },
        canEdit,
        hour24: false,
      });
      const parts = (where: string) =>
        [...root.querySelectorAll(`${where} .time-part`)].map((part) =>
          part.textContent?.replace(/\u202f/g, ' '),
        );
      const expected = ['Tue, Nov 3, 4:00\u00a0PM –', 'Wed, Nov 4, 5:00\u00a0PM'];
      expect(parts('.when')).toEqual(expected);
      if (canEdit) {
        await press(root.querySelector('button.cell.time')!);
        expect(parts('button.done')).toEqual(expected);
        expect(
          root
            .querySelector('.time.open')
            ?.getAttribute('aria-label')
            ?.replace(/\u202f/g, ' '),
        ).toBe(expected.join(' ').replace(/\u00a0/g, ' '));
      }
    },
  );

  it('keeps a one-day event’s times together, its day before them', async () => {
    // Dates of another year than this one name theirs.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-20T08:00:00Z'));
    const { root } = await open({
      entry: { ...SWIM, dtstart: '2027-01-09T13:00:00Z', dtend: '2027-01-09T14:00:00Z' },
    });
    const when = root.querySelector('.when')!;
    expect([...when.querySelectorAll('.time-part')].map((part) => part.textContent)).toEqual([
      'Sat, Jan 9, 2027,',
      '13:00 – 14:00',
    ]);
    expect(when.textContent).toBe('Sat, Jan 9, 2027, 13:00 – 14:00');
  });

  /**
   * The bidi algorithm orders digits by the line's direction, so "9:00 – 10:00" read end first on a
   * dashboard running the other way; between two marks of the language it reads as written. The two
   * parts are boxes of their own, which only marks outside both of them order.
   */
  it.each([
    ['en', 'he', '\u200e'],
    ['he', 'en', '\u200f'],
    ['en', 'en', ''],
    ['he', 'he', ''],
  ] as const)(
    'keeps the range in its language’s direction: a card in %s on a dashboard in %s',
    async (cardLanguage, dashboard, mark) => {
      const { root, press } = await open(
        {
          entry: { ...SWIM, dtstart: '2026-11-08T09:00:00Z', dtend: '2026-11-08T10:00:00Z' },
          cardLanguage,
        },
        { dashboard },
      );
      const check = (words: Element) => {
        const parts = [...words.querySelectorAll('.time-part')];
        expect(parts).toHaveLength(2);
        for (const part of parts) {
          const text = part.textContent!;
          expect([text.startsWith(mark), text.endsWith(mark)]).toEqual([true, true]);
          expect(/[\u200e\u200f]/.test(text)).toBe(mark !== '');
        }
        const own = [...words.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
        const outside = (at: 'before' | 'after') =>
          own
            .filter((node) => {
              const place = parts[at === 'before' ? 0 : 1].compareDocumentPosition(node);
              return Boolean(place & (at === 'before' ? 2 : 4));
            })
            .map((node) => node.textContent!.trim())
            .join('');
        expect([outside('before'), outside('after')]).toEqual([mark, mark]);
        expect(words.closest('[dir]')).toBeNull();
      };
      check(root.querySelector('.when')!);
      await press(root.querySelector('button.cell.time')!);
      check(root.querySelector('button.done > span')!);
      expect(root.querySelector('.time.open')!.getAttribute('aria-label')).not.toMatch(
        /[\u200e\u200f]/,
      );
    },
  );

  it('moves Tomorrow on to Today at midnight, while it is open', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      vi.setSystemTime(new Date('2026-11-02T23:58:00Z'));
      const { el, root } = await open({});
      const when = () => root.querySelector('.when')!.textContent;
      expect(when()).toBe('Tomorrow, 16:00 – 17:00');
      await vi.advanceTimersByTimeAsync(119_000);
      await el.updateComplete;
      expect(when()).toBe('Tomorrow, 16:00 – 17:00');
      await vi.advanceTimersByTimeAsync(1_000);
      await el.updateComplete;
      expect(when()).toBe('Today, 16:00 – 17:00');
      // The next midnight too: the timer is set again.
      await vi.advanceTimersByTimeAsync(86_400_000);
      await el.updateComplete;
      expect(when()).toBe('Tue, Nov 3, 16:00 – 17:00');
      el.remove();
      expect(vi.getTimerCount()).toBe(0);
      // Nor does an update after that, such as a save's answer, start it again; its return does.
      el.requestUpdate();
      await el.updateComplete;
      expect(vi.getTimerCount()).toBe(0);
      document.body.append(el);
      expect(vi.getTimerCount()).toBe(1);
      el.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps Start and End in columns of their own to share, so their fields break together or not at all', async () => {
    const { root, press } = await open({});
    await press(root.querySelector('button.cell.time')!);
    const bounds = root.querySelector('.cell.time.open > .bounds')!;
    expect(
      [...bounds.children].map((row) => [
        row.className,
        [...row.children].map((part) => part.getAttribute('class')),
      ]),
    ).toEqual([
      ['row', ['field-icon', 'key', 'fields']],
      ['row', ['field-icon', 'key', 'fields']],
    ]);
    const rules = declarations(
      root.adoptedStyleSheets
        .map((sheet) => Array.from(sheet.cssRules, ({ cssText }) => cssText).join('\n'))
        .join('\n'),
    );
    const of = (selector: string, property: string) =>
      rules.find((rule) => rule.selectors.includes(selector) && rule.property === property)?.value;
    expect(of('.bounds', 'display')).toBe('grid');
    expect(of('.bounds', 'grid-template-columns')).toBe('28px minmax(0, auto) minmax(0, 1fr)');
    // The rows' boxes are gone, so their parts are the grid's own.
    expect(of('.bounds > .row', 'display')).toBe('contents');
  });

  it('starts the question before deleting on Cancel, so Return alone never deletes', async () => {
    const { root, press, button, writes } = await open({});
    await press(button('Delete'));
    const cancel = root.querySelector<HTMLButtonElement>('.ask .btn.cancel')!;
    expect(root.activeElement).toBe(cancel);
    await press(cancel);
    expect(root.querySelector('.ask')).toBeNull();
    expect(writes()).toEqual([]);
  });

  it('draws an open editor’s rows as the closed one’s, for an event and a to-do alike', async () => {
    const { root } = await open({});
    const rules = declarations(
      root.adoptedStyleSheets
        .map((sheet) => Array.from(sheet.cssRules, ({ cssText }) => cssText).join('\n'))
        .join('\n'),
    );
    const of = (selector: string) =>
      rules
        .filter((rule) => rule.selectors.includes(selector))
        .map((rule) => `${rule.property}: ${rule.value}`);
    // Its label in the text's ink, and a switch's row as high as the line it opens from.
    expect(of('.key')).toEqual(['text-align: start']);
    expect(of('.row:has(> .switch)')).toEqual(['min-block-size: 24px']);
    // One line of a place in the middle of its 44px tile: 10px of padding, and 20px between 2px.
    expect(of('.with-pin > :is(.field-icon, .text, .plain)')).toEqual(['margin-block: 2px']);
    expect(of(':is(.cell.time, .todo-due-summary) > .field-end:dir(rtl)')).toEqual([
      'transform: scaleX(-1)',
    ]);
  });

  it('allows the range to wrap within a part only when the part itself cannot fit', async () => {
    const { root } = await open({});
    const rule = declarations(
      root.adoptedStyleSheets
        .map((sheet) => Array.from(sheet.cssRules, ({ cssText }) => cssText).join('\n'))
        .join('\n'),
    ).filter(({ selectors }) => selectors.includes('.time-part'));
    expect(rule).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'display', value: 'inline-block' }),
        expect.objectContaining({ property: 'white-space', value: 'pre-wrap' }),
      ]),
    );
  });
});

describe('links', () => {
  const description =
    'Plan: https://swim.example.com/plan and <a href="javascript:alert(1)">this</a>';

  it('links web addresses in the description, and nothing else', async () => {
    const { root } = await open({
      entry: { ...SWIM, description },
      display: { title: 'Swim', location: SWIM.location, description },
    });
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.notes a'));
    expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.target, a.rel])).toEqual([
      [
        'https://swim.example.com/plan',
        'https://swim.example.com/plan',
        '_blank',
        'noopener noreferrer',
      ],
    ]);
    expect(root.querySelector('.notes')?.textContent).toContain('this');
  });

  it('follows a link without editing, and edits the stored text on a press beside it', async () => {
    const { root, press } = await open({
      entry: { ...SWIM, description },
      display: { title: 'Swim', location: SWIM.location, description },
    });
    root
      .querySelector<HTMLAnchorElement>('.notes a')!
      .addEventListener('click', (ev) => ev.preventDefault());
    await press(root.querySelector('.notes a')!);
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();

    await press(root.querySelector('.notes')!);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes:not(.under)')?.value).toBe(
      description,
    );
  });

  /** Whether a field lies under its text, where neither Tab nor a screen reader comes to it. */
  const under = (field: HTMLElement) => [
    field.classList.contains('under'),
    field.tabIndex,
    field.getAttribute('aria-hidden'),
  ];

  it('takes what Undo and Redo change in a field under its text, and shows it', async () => {
    const CALL = 'https://example.org/b';
    const { el, root, writes } = await open({
      entry: { ...SWIM, location: `Gate 2 ${CALL}`, description: `Note ${CALL}` },
      display: { title: 'Swim', location: `Gate 2 ${CALL}`, description: `Note ${CALL}` },
    });
    for (const [field, lines] of [
      ['.with-pin .plain', '.with-pin .lines'],
      ['textarea.notes', '.notes .lines'],
    ]) {
      const box = root.querySelector<HTMLInputElement>(field)!;
      const stored = box.value;
      const change = async (value: string) => {
        box.value = value;
        box.dispatchEvent(new InputEvent('input', { inputType: 'historyUndo' }));
        await el.updateComplete;
      };
      await change(`${stored}/c`);
      expect([...under(box), root.querySelector(lines)!.textContent]).toEqual([
        true,
        -1,
        'true',
        `${stored}/c`,
      ]);
      expect(root.querySelector('.foot .btn.primary')).not.toBeNull();
      await change(stored);
      expect(root.querySelector(lines)!.textContent).toBe(stored);
      expect(root.querySelector('.foot .btn.primary')).toBeNull();
    }
    expect(writes()).toEqual([]);
  });

  it('keeps the notes’ field under their text, for Undo in it, and reads what was typed as written', async () => {
    const { el, root, type, press, writes } = await open({
      entry: { ...SWIM, description: 'Bring\r\ngoggles' },
      display: { title: 'Swim', location: '', description: 'Bring\r\ngoggles' },
    });
    const field = root.querySelector<HTMLTextAreaElement>('textarea.notes')!;
    expect(under(field)).toEqual([true, -1, 'true']);
    await press(root.querySelector('.notes')!);
    expect([...under(field), field.value, root.activeElement]).toEqual([
      false,
      0,
      null,
      'Bring\ngoggles',
      field,
    ]);
    const TYPED = 'Bring\ngoggles, https://example.org/r?id=2&copy=1 and <https://example.org/b>';
    await type('textarea.notes', TYPED);
    field.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(root.querySelector('textarea.notes')).toBe(field);
    expect(under(field)).toEqual([true, -1, 'true']);
    const lines = root.querySelector('.notes .lines')!;
    expect(lines.textContent).toBe(TYPED.replace('\n', '\r\n'));
    expect(Array.from(lines.querySelectorAll('a'), (link) => link.getAttribute('href'))).toEqual([
      'https://example.org/r?id=2&copy=1',
      'https://example.org/b',
    ]);
    save(el);
    await vi.waitFor(() => expect(writes()).toHaveLength(1));
    // The line break is the one it came with.
    expect(writes()[0].event).toMatchObject({ description: TYPED.replace('\n', '\r\n') });
  });

  it('links the location of an event it may not change', async () => {
    const location = 'Online: https://meet.example.com/swim';
    const { root } = await open({
      canEdit: false,
      entry: { ...SWIM, location },
      display: { title: 'Swim', location, description: '' },
    });
    expect(root.querySelector('.with-pin .text a')?.getAttribute('href')).toBe(
      'https://meet.example.com/swim',
    );
  });

  describe('in a place that can be changed', () => {
    const CALL = 'https://meet.example.com/swim';
    const MIXED = `Room 4, ${CALL}`;
    const at = (location: string, params: Partial<PopoverParams> = {}) =>
      open({
        entry: { ...SWIM, location },
        display: { title: 'Swim', location, description: '' },
        ...params,
      });
    const cellOf = (root: ShadowRoot) => {
      const cell = root.querySelector('.with-pin')!;
      return {
        input: cell.querySelector<HTMLInputElement | HTMLTextAreaElement>('.plain:not(.under)'),
        link: cell.querySelector<HTMLAnchorElement>('.lines a'),
        lines: cell.querySelector('.lines'),
        edit: cell.querySelector<HTMLButtonElement>('.reveal'),
        pin: cell.querySelector<HTMLAnchorElement>('a.pin'),
        icon: cell.querySelector('.field-icon')!,
      };
    };

    it('is a link, and a press beside it, on its icon or on Edit gives the field', async () => {
      for (const part of ['lines', 'icon', 'edit'] as const) {
        const { el, root, press } = await at(MIXED);
        const { link, input } = cellOf(root);
        expect(input).toBeNull();
        expect(link!.getAttribute('href')).toBe(CALL);
        link!.addEventListener('click', (ev) => ev.preventDefault());
        await press(link!);
        expect(cellOf(root).input).toBeNull();
        expect(cellOf(root).edit!.getAttribute('aria-label')).toBe('Edit: Location');
        cellOf(root)[part]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await el.updateComplete;
        const field = cellOf(root).input!;
        expect([field.value, root.activeElement, field.selectionStart], part).toEqual([
          MIXED,
          field,
          MIXED.length,
        ]);
        el.remove();
      }
    });

    it.each([
      ['location', '.with-pin .lines', '.with-pin input'],
      ['description', '.notes .lines', 'textarea.notes'],
    ] as const)(
      'puts the caret where the press fell in the %s, unless the card shows other words than are stored',
      async (field, lines, input) => {
        // Each letter 10px wide, on one line.
        const read = vi
          .spyOn(Range.prototype, 'getBoundingClientRect')
          .mockImplementation(function (this: Range) {
            const from = this.startContainer.parentElement?.localName === 'a' ? 1000 : 0;
            return new DOMRect(from + this.startOffset * 10, 0, 10, 20);
          });
        onTestFinished(() => read.mockRestore());
        for (const [shown, caret] of [
          [MIXED, 5],
          [`Lane 4, ${CALL}`, MIXED.length],
        ] as const) {
          const { el, root } = await open({
            entry: { ...SWIM, [field]: MIXED },
            display: { title: 'Swim', location: '', description: '', [field]: shown },
          });
          root
            .querySelector(lines)!
            .dispatchEvent(
              new MouseEvent('click', { bubbles: true, detail: 1, clientX: 52, clientY: 10 }),
            );
          await el.updateComplete;
          const edited = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(input)!;
          expect([edited.value, edited.selectionStart], shown).toEqual([MIXED, caret]);
          el.remove();
        }
      },
    );

    it('is a link again once its field is left, with what was typed kept', async () => {
      const { el, root, type } = await at('Pool');
      expect(cellOf(root).lines).toBeNull();
      await type('.with-pin input', MIXED);
      expect(cellOf(root).input).not.toBeNull();
      cellOf(root).input!.dispatchEvent(new Event('blur'));
      await el.updateComplete;
      expect([cellOf(root).input, cellOf(root).link?.getAttribute('href')]).toEqual([null, CALL]);
      expect(cellOf(root).lines!.textContent).toBe(MIXED);
    });

    it('keeps its pin, for the focus to go on to, and its field, for Undo in it, as they were', async () => {
      const { el, root } = await at(MIXED);
      const { pin, lines } = cellOf(root);
      const field = root.querySelector('.with-pin .plain');
      expect(pin).not.toBeNull();
      lines!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await el.updateComplete;
      expect([cellOf(root).pin, cellOf(root).input]).toEqual([pin, field]);
      cellOf(root).input!.dispatchEvent(new Event('blur'));
      await el.updateComplete;
      expect(cellOf(root).pin).toBe(pin);
    });

    it('has the caret before the focus, which brings it into sight in a long place', async () => {
      const { el, root } = await at(MIXED);
      const field = root.querySelector<HTMLInputElement>('.with-pin input')!;
      field.setSelectionRange(0, 0);
      let caret: number | null = null;
      field.addEventListener('focus', () => (caret = field.selectionStart));
      cellOf(root).edit!.click();
      await el.updateComplete;
      expect(caret).toBe(MIXED.length);
    });

    it.each([
      ['\n', 'with an address', CALL],
      ['\r\n', 'with an address', CALL],
      ['\r\n', 'with words alone', 'Second floor'],
    ])('keeps the line breaks %j of a place %s through an edit', async (br, _, middle) => {
      // Each line of its own, each letter 10px wide.
      const read = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Range,
      ) {
        const node = this.startContainer as Text;
        const upTo = (node.previousSibling ? 'Room 32\n' + CALL : '') + node.data;
        const before = (node.parentElement?.localName === 'a' ? 'Room 32\n' : '') + upTo;
        const text = before.slice(0, before.length - node.data.length + this.startOffset);
        const line = text.replace(/\r/g, '').split('\n');
        return new DOMRect(line[line.length - 1].length * 10, (line.length - 1) * 20, 10, 20);
      });
      onTestFinished(() => read.mockRestore());
      const PLACE = ['Room 32', middle, 'After lunch'].join(br);
      const { el, root, writes } = await at(PLACE);
      if (middle === CALL) {
        const lines = cellOf(root).lines!;
        expect(lines.textContent).toBe(PLACE);
        lines.dispatchEvent(
          new MouseEvent('click', { bubbles: true, detail: 1, clientX: 2, clientY: 50 }),
        );
        await el.updateComplete;
      }
      const field = cellOf(root).input!;
      const shown = PLACE.replace(/\r/g, '');
      expect(field.value).toBe(shown);
      if (middle === CALL) expect(field.selectionStart).toBe(shown.indexOf('After'));
      field.dispatchEvent(new Event('focus'));
      field.value = shown.replace('After', 'ZAfter');
      field.dispatchEvent(new Event('input'));
      await el.updateComplete;
      save(el);
      await vi.waitFor(() => expect(writes()).toHaveLength(1));
      expect(writes()[0].event).toMatchObject({ location: PLACE.replace('After', 'ZAfter') });
    });

    it.each([
      [CALL, false],
      [` ${CALL}, `, false],
      [`${CALL} ${CALL}/2`, false],
      [MIXED, true],
      ['Pool', true],
    ])('has a pin beside %j: %s, whether it can be changed or not', async (location, has) => {
      for (const canEdit of [true, false]) {
        const { el, root } = await at(location, { canEdit });
        expect(cellOf(root).pin !== null, String(canEdit)).toBe(has);
        el.remove();
      }
    });
  });
});

describe('the map', () => {
  it('does not add a pin when focusing an unchanged location with a text replacement', async () => {
    const storedLocation = 'Riverside Pool, Main St 12';
    const { el, root } = await open(
      { entry: { ...SWIM, location: storedLocation } },
      { states: POOL_ZONE },
    );
    const location = root.querySelector<HTMLInputElement>('.with-pin input')!;
    await vi.waitFor(() => expect(root.querySelector('a.map-link')).not.toBeNull());
    expect(location.value).toBe(SWIM.location);
    expect(root.querySelector('a.pin')).toBeNull();

    location.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    expect(location.value).toBe(storedLocation);
    expect(root.querySelector('a.map-link')).toBeNull();
    expect(root.querySelector('a.pin')).toBeNull();

    location.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(location.value).toBe(SWIM.location);
    expect(root.querySelector('a.map-link')).not.toBeNull();
    expect(root.querySelector('a.pin')).toBeNull();
  });

  it('does not show the original map after the location changes in the draft', async () => {
    const { el, root, type } = await open({}, { states: POOL_ZONE });
    await vi.waitFor(() => expect(root.querySelector('a.map-link')).not.toBeNull());
    await type('.with-pin input', 'Community Center');
    root.querySelector('.with-pin input')!.dispatchEvent(new Event('blur'));
    await el.updateComplete;

    expect(root.querySelector('a.map-link')).toBeNull();
    expect(root.querySelector('a.pin')?.getAttribute('href')).toContain('Community%20Center');
  });

  it('draws a place Home Assistant knows from its own tiles, and links it to Google Maps', async () => {
    const { root, callWS } = await open({}, { states: POOL_ZONE });
    await vi.waitFor(() => expect(root.querySelector('a.map-link')).not.toBeNull());
    const map = root.querySelector<HTMLAnchorElement>('a.map-link')!;
    expect(map.getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Riverside%20Pool',
    );
    const images = Array.from(map.querySelectorAll('img'));
    expect(images.length).toBeGreaterThan(0);
    expect(
      images.every((img) =>
        /^\/api\/map_tiles\/raster\/\d+\/\d+\/\d+\.png\?token=tok$/.test(img.getAttribute('src')!),
      ),
    ).toBe(true);
    // The credit sits beside the map's link, not in it, linking to OpenStreetMap's terms; a
    // zone owes Open-Meteo nothing.
    const credit = root.querySelector('.map > .attribution')!;
    expect(
      Array.from(credit.querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([['OpenStreetMap', 'https://www.openstreetmap.org/copyright']]);
    expect(map.contains(credit)).toBe(false);
    // The map is the location's link now; the pin beside the text would be a second one.
    expect(root.querySelector('a.pin')).toBeNull();
    expect(callWS).toHaveBeenCalledWith({ type: 'map_tiles/access_token' });
  });

  it('shows a zone drawn around a city whole, and one around a spot up close', async () => {
    const zoomOf = (root: ShadowRoot) =>
      new Set(
        Array.from(root.querySelectorAll('a.map-link img')).map(
          (img) => Number(/raster\/(\d+)\//.exec(img.getAttribute('src')!)![1]) - dense,
        ),
      );
    const dense = window.devicePixelRatio >= 1.5 ? 1 : 0;
    const city = {
      'zone.hannover': {
        entity_id: 'zone.hannover',
        state: '0',
        attributes: { friendly_name: 'Hannover', latitude: 52.37, longitude: 9.73, radius: 13000 },
      },
    };
    const wide = await open(
      { display: { title: 'Swim', location: 'Hannover', description: '' } },
      { states: city },
    );
    await vi.waitFor(() => expect(wide.root.querySelector('a.map-link')).not.toBeNull());
    // 26 km across fits the 312-pixel map at zoom 10.
    expect(zoomOf(wide.root)).toEqual(new Set([10]));
    wide.el.remove();

    const close = await open({}, { states: POOL_ZONE });
    await vi.waitFor(() => expect(close.root.querySelector('a.map-link')).not.toBeNull());
    expect(zoomOf(close.root)).toEqual(new Set([15]));
  });

  it('draws no map, and asks nothing, for a street address', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const { root, callWS } = await open(
      { display: { title: 'Swim', location: '12 Mill Road', description: '' } },
      { states: POOL_ZONE },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch).not.toHaveBeenCalled();
    expect(root.querySelector('.map')).toBeNull();
    expect(root.querySelector('a.pin')?.getAttribute('href')).toContain('query=12%20Mill%20Road');
    expect(callWS).not.toHaveBeenCalled();
  });

  it('draws no map where Home Assistant has no tile proxy', async () => {
    const { root, callWS } = await open({}, { states: POOL_ZONE, tiles: false });
    await vi.waitFor(() => expect(callWS).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(root.querySelector('.map')).toBeNull();
    expect(root.querySelector('a.pin')).not.toBeNull();
  });

  it('places a town Open-Meteo knows, and credits it beside OpenStreetMap', async () => {
    localStorage.removeItem('calendar-card-pro-places');
    const fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            name: 'Rosenheim',
            latitude: 47.86,
            longitude: 12.12,
            country_code: 'DE',
            feature_code: 'PPLA3',
            population: 61844,
          },
        ],
      }),
    }));
    vi.stubGlobal('fetch', fetch);
    onTestFinished(() => {
      vi.unstubAllGlobals();
      localStorage.removeItem('calendar-card-pro-places');
    });
    const { root } = await open({
      // This Home Assistant names no home country, so the town needs its region beside it.
      display: { title: 'Swim', location: 'Rosenheim, Bayern', description: '' },
    });
    await vi.waitFor(() => expect(root.querySelector('a.map-link')).not.toBeNull());
    expect(fetch).toHaveBeenCalledTimes(1);
    // A town is drawn closer than a city: zoom 13, one finer on a dense screen.
    const zooms = Array.from(root.querySelectorAll('a.map-link img')).map((img) =>
      Number(/raster\/(\d+)\//.exec(img.getAttribute('src')!)![1]),
    );
    expect(new Set(zooms)).toEqual(new Set([window.devicePixelRatio >= 1.5 ? 14 : 13]));
    const credit = root.querySelector('.map > .attribution')!;
    expect(Array.from(credit.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual([
      'https://www.openstreetmap.org/copyright',
      'https://open-meteo.com/',
    ]);
  });

  it('looks nothing up for a new event, even one handed a place', async () => {
    // Nothing hands a new event a location today, so this gives it one: without it the test
    // would pass on the empty location alone and say nothing about new events.
    const { callWS } = await open(
      {
        mode: 'new',
        entry: undefined,
        display: { title: '', location: 'Riverside Pool', description: '' },
        calendars: [BEN],
      },
      { states: POOL_ZONE },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(callWS).not.toHaveBeenCalled();
  });
});

describe('placing', () => {
  it('opens beside the event pressed, to its right where there is room', async () => {
    const { root } = await open({
      anchor: { x: 150, y: 215, rect: { left: 80, right: 300, top: 200, bottom: 230 } },
    });
    const dialog = root.querySelector('dialog')!;
    expect(dialog.classList.contains('popover')).toBe(true);
    expect(dialog.style.left).toBe('310px');
    expect(root.querySelector('.arrow.left')).not.toBeNull();
  });

  it('opens to its left where the right has no room', async () => {
    const { root } = await open({
      anchor: { x: 900, y: 215, rect: { left: 700, right: 980, top: 200, bottom: 230 } },
    });
    expect(root.querySelector('dialog')!.style.left).toBe(`${700 - 10 - 340}px`);
    expect(root.querySelector('.arrow.right')).not.toBeNull();
  });

  it('is a sheet from the bottom on a narrow screen', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    try {
      const { root } = await open({ anchor: { x: 100, y: 200 } });
      expect(root.querySelector('dialog')!.classList.contains('sheet')).toBe(true);
      expect(root.querySelector('.arrow')).toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    }
  });
});

describe('a panel taller than the screen', () => {
  // The panel scrolls once its rows run past its height. A row allowed to shrink was squeezed
  // instead: a long description spilled out of its cell under the foot, and the map and the
  // sheet's grabber, which have no automatic minimum, were squeezed to nothing. Layout is out of
  // reach here, so this reads what the browser lays out by: every row, in each state it can be
  // in, computes flex-shrink 0.
  it('keeps every row at its height, so the panel scrolls instead', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    try {
      const description = Array.from({ length: 40 }, (_, i) => `${i + 1}. Stir and wait`).join(
        '\n',
      );
      const { root, press, button } = await open(
        {
          entry: { ...SWIM, description },
          display: { title: 'Swim', location: SWIM.location, description },
        },
        { states: POOL_ZONE },
      );
      await vi.waitFor(() => expect(root.querySelector('.map')).not.toBeNull());
      // The notes share the title's tile, so its children are rows of the panel's as well.
      const rows = () => [
        ...Array.from(root.querySelector('.panel-body')!.children),
        ...Array.from(root.querySelector('.joined')!.children),
      ];
      const shrinking = () =>
        rows()
          .filter((row) => getComputedStyle(row).flexShrink !== '0')
          .map((row) => row.className || row.tagName);
      const holds = (selector: string) =>
        expect(rows().some((row) => row.matches(selector))).toBe(true);

      for (const selector of ['.grabber', 'div.notes', '.map', '.foot']) holds(selector);
      expect(shrinking()).toEqual([]);

      await press(root.querySelector('.notes')!);
      holds('textarea.notes:not(.under)');
      expect(shrinking()).toEqual([]);

      await press(button('Delete'));
      holds('.ask');
      expect(shrinking()).toEqual([]);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    }
  });
});

/** Whether a wheel over the page scrolls it, as it does once no popover holds it. */
function pageScrolls(): boolean {
  const wheel = new WheelEvent('wheel', { bubbles: true, composed: true, cancelable: true });
  document.body.dispatchEvent(wheel);
  return !wheel.defaultPrevented;
}

/** A write Home Assistant answers only when the test says so. */
function deferredWrite() {
  let settle!: (fail?: unknown) => void;
  const write = vi.fn(
    () =>
      new Promise<unknown>((resolve, reject) => {
        settle = (fail?: unknown) => (fail ? reject(fail) : resolve(undefined));
      }),
  );
  return {
    write,
    settle: async (fail?: unknown) => {
      await asked();
      settle(fail);
    },
  };
}

describe('while Home Assistant is saving', () => {
  it('takes no input, so nothing typed meanwhile is silently left out', async () => {
    const { write, settle } = deferredWrite();
    const { el, root, type, writes, closed } = await open({}, { write });
    await type('textarea.title', 'First');
    expect(save(el)).toBe(false);
    await el.updateComplete;
    // While it asks the calendar only what can be pressed to stop it is left; then nothing is.
    expect(root.querySelector('textarea.title')?.closest('[inert]')).not.toBeNull();
    expect(root.querySelector('.panel')?.hasAttribute('inert')).toBe(false);
    await asked();
    expect(root.querySelector('.panel')?.hasAttribute('inert')).toBe(true);

    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.value = 'Second';
    title.dispatchEvent(new Event('input'));
    await settle();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toHaveLength(1);
    expect(writes()[0].event).toMatchObject({ summary: 'First' });
  });

  it('closes on nothing else, and a delete Escape cannot call back still closes once', async () => {
    const { write, settle } = deferredWrite();
    const { el, root, button, press, writes, closed } = await open({}, { write });
    await press(button('Delete'));
    await press(button('Delete'));

    root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(el.closeDialog()).toBe(false);
    await el.updateComplete;
    expect(closed).not.toHaveBeenCalled();
    expect(root.querySelector('dialog')?.open).toBe(true);

    await settle();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      { type: 'calendar/event/delete', entity_id: 'calendar.ben', uid: 'u-swim' },
    ]);
  });

  it('opens again if the browser closes it during a save, and shows the failure there', async () => {
    // Chromium closes a modal at a second Escape with no press in between, refusing or not.
    const { write, settle } = deferredWrite();
    const { el, root, type, closed } = await open({}, { write });
    await type('textarea.title', 'Swim lesson');
    save(el);
    await asked();
    const dialog = root.querySelector('dialog')!;
    dialog.close();
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(closed).not.toHaveBeenCalled();
    expect(pageScrolls()).toBe(false);

    await settle({ message: 'Calendar is read-only' });
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toContain('read-only'),
    );
    expect(dialog.open).toBe(true);
    expect(closed).not.toHaveBeenCalled();
  });

  it('closes as Cancel does if the browser closes it with nothing under way', async () => {
    const { root, closed } = await open({});
    root.querySelector('dialog')!.close();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(root.querySelector('dialog')?.open).toBe(false);
    expect(pageScrolls()).toBe(true);
  });

  it.each([
    ['fails', { message: 'Calendar is read-only' }],
    ['succeeds', undefined],
  ])('leaves the event opened next alone when an earlier save %s', async (outcome, failure) => {
    const { write, settle } = deferredWrite();
    const { el, root, type, updated, closed } = await open({}, { write });
    await type('textarea.title', 'Swim lesson');
    save(el);

    // Home Assistant reuses the element for the next event before the first save is back.
    el.showDialog({
      mode: 'event',
      calendarId: ANNA.id,
      entry: { ...SWIM, summary: 'Piano', uid: 'u-piano' },
      display: { title: 'Piano', location: '', description: '' },
      canEdit: true,
      canDelete: true,
      calendars: [ANNA],
      language: 'en',
      hour24: true,
      dark: false,
      updated: () => undefined,
    });
    await el.updateComplete;
    await settle(failure);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;

    expect(root.querySelector('dialog')?.open).toBe(true);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.title')?.value).toBe('Piano');
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('.panel')?.hasAttribute('inert')).toBe(false);
    expect(closed).not.toHaveBeenCalled();
    // A save that went through still refreshes the calendar it wrote to.
    expect(updated.mock.calls).toEqual(outcome === 'succeeds' ? [['calendar.ben']] : []);
  });
});

describe('a new event changed but not titled', () => {
  it('stays open and asks for a title rather than losing the change', async () => {
    const { el, root, writes, closed } = await open({
      mode: 'new',
      entry: undefined,
      display: undefined,
      times: {
        allDay: false,
        start: new Date('2026-11-04T09:00:00Z'),
        end: new Date('2026-11-04T10:00:00Z'),
      },
      canDelete: false,
      calendars: [BEN, ANNA],
    });
    choose(root, '.cell.calendar', 'calendar.anna');
    await el.updateComplete;

    expect(save(el)).toBe(false);
    await el.updateComplete;
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      'Not all required fields are filled in',
    );
    expect(writes()).toEqual([]);
    expect(closed).not.toHaveBeenCalled();
  });
});

/**
 * Switching All day on and off again. Before, switching it off started the event at the hour
 * it was switched in, whatever times it had had: a slot tapped in a grid, or an event's own.
 */
describe('switching All day off again', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // An hour no event below starts at, so the current hour cannot pass for a restored one.
    vi.setSystemTime(new Date(2026, 10, 1, 7, 42));
  });
  afterEach(() => vi.useRealTimers());

  /** The popover opened and its time cell open, with a way to flip All day. */
  async function openTimes(params: Partial<PopoverParams>) {
    const opened = await open(params);
    await opened.press(opened.root.querySelector('button.time')!);
    const allDay = async (on: boolean) => {
      const toggle = opened.root.querySelector<HTMLInputElement>('input.switch')!;
      toggle.checked = on;
      toggle.dispatchEvent(new Event('change'));
      await opened.el.updateComplete;
    };
    const dates = () => Array.from(opened.root.querySelectorAll<HTMLButtonElement>('.date-field'));
    const shown = () =>
      Array.from(
        opened.root.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
          '.date-field, input[type="time"]',
        ),
      ).map((input) => input.value);
    return { ...opened, allDay, dates, shown };
  }

  const tapped = {
    mode: 'new' as const,
    entry: undefined,
    display: undefined,
    times: {
      allDay: false,
      start: new Date(2026, 10, 4, 15, 30),
      end: new Date(2026, 10, 4, 16, 30),
    },
    canDelete: false,
  };

  it('gives a new event back the slot it was tapped in, not the hour it is now', async () => {
    const { el, allDay, shown, type, writes } = await openTimes(tapped);
    await allDay(true);
    expect(shown()).toEqual(['2026-11-04', '2026-11-04']);
    await allDay(false);

    expect(shown()).toEqual(['2026-11-04', '15:30', '2026-11-04', '16:30']);
    await type('textarea.title', 'Swim');
    save(el);
    await asked();
    expect(writes()[0].event).toMatchObject({
      dtstart: new Date(2026, 10, 4, 15, 30).toISOString().slice(0, 19) + 'Z',
      dtend: new Date(2026, 10, 4, 16, 30).toISOString().slice(0, 19) + 'Z',
    });
  });

  it('gives an event its own times back, on the day it was moved to while all day', async () => {
    const { allDay, dates, shown } = await openTimes({});
    await allDay(true);
    const [startDate] = dates();
    await pickEventDate(startDate, '2026-11-05');
    await allDay(false);

    expect(shown()).toEqual(['2026-11-05', '16:00', '2026-11-05', '17:00']);
  });

  it('keeps an event that runs past midnight as it was', async () => {
    const { allDay, shown } = await openTimes({
      ...tapped,
      times: {
        allDay: false,
        start: new Date(2026, 10, 4, 23, 0),
        end: new Date(2026, 10, 5, 0, 30),
      },
    });
    await allDay(true);
    await allDay(false);

    expect(shown()).toEqual(['2026-11-04', '23:00', '2026-11-05', '00:30']);
  });

  it('gives back the times it had when All day was last switched on', async () => {
    const { el, root, allDay, shown } = await openTimes(tapped);
    await allDay(true);
    await allDay(false);
    const [startTime] = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="time"]'));
    startTime.value = '11:15';
    startTime.dispatchEvent(new Event('change'));
    await el.updateComplete;
    expect(shown()).toEqual(['2026-11-04', '11:15', '2026-11-04', '12:15']);

    await allDay(true);
    await allDay(false);
    expect(shown()).toEqual(['2026-11-04', '11:15', '2026-11-04', '12:15']);
  });

  it('starts a draft that began all day at the hour it is now, as before', async () => {
    const { allDay, shown } = await openTimes({
      ...tapped,
      times: { allDay: true, start: new Date(2026, 10, 4), end: new Date(2026, 10, 4) },
    });
    await allDay(false);

    expect(shown()).toEqual(['2026-11-04', '07:00', '2026-11-04', '08:00']);
  });

  it('forgets the times once the same popover opens again', async () => {
    // Home Assistant's dialog manager keeps the element and opens it again.
    const { el, root, allDay, shown, press } = await openTimes(tapped);
    await allDay(true);
    await allDay(false);
    expect(el.closeDialog()).toBe(true);
    await el.updateComplete;

    el.showDialog({
      mode: 'new',
      calendarId: BEN.id,
      times: { allDay: true, start: new Date(2026, 10, 4), end: new Date(2026, 10, 4) },
      canEdit: true,
      canDelete: false,
      color: BEN.color,
      calendars: [BEN],
      language: 'en',
      hour24: true,
      dark: false,
      updated: () => undefined,
    });
    await el.updateComplete;
    // Opened, the title takes the focus; the time is pressed after that, as it can be.
    await el.updateComplete;
    await press(root.querySelector('button.time')!);
    await allDay(false);

    expect(shown()).toEqual(['2026-11-04', '07:00', '2026-11-04', '08:00']);
  });
});

describe('moving a repeating event', () => {
  it('moves its weekday with it', async () => {
    const { el, root, type, press, answer, writes, closed } = await open({ entry: WEEKLY });
    await press(root.querySelector('button.time')!);
    const startDate = root.querySelector<HTMLButtonElement>('.date-field')!;
    await pickEventDate(startDate, '2026-11-04');
    await type('textarea.title', 'Swim lesson');

    save(el);
    await el.updateComplete;
    await answer('This and all future events');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).toMatchObject({
      dtstart: '2026-11-04T16:00:00Z',
      rrule: 'FREQ=WEEKLY;BYDAY=WE',
    });
  });
});

describe('the keyboard', () => {
  it('moves into the time editor as it opens, and back to the time once Done closes it', async () => {
    // The time's button and the editor are drawn in turn, so the focus on one would fall to the
    // page as it went.
    const { el, root } = await open({});
    const cell = root.querySelector<HTMLButtonElement>('button.cell.time')!;
    cell.focus();
    cell.click();
    await el.updateComplete;
    await el.updateComplete;
    expect(root.activeElement).toBe(root.querySelector('.cell.time.open input[role="switch"]'));

    root.querySelector<HTMLButtonElement>('.cell.time.open button.done')!.click();
    await el.updateComplete;
    await el.updateComplete;
    expect(root.activeElement).toBe(root.querySelector('button.cell.time'));
  });

  it.each([
    ['Save', SWIM],
    ['Only this event', WEEKLY],
  ])('lands on Save after a save from %s fails', async (from, entry) => {
    // The panel takes no input while it saves, which drops the focus, and the control pressed is
    // drawn anew or gone once it is back.
    const { write, settle } = deferredWrite();
    const { el, root, type, button, press, chooseScope } = await open({ entry }, { write });
    await type('textarea.title', 'Swim lesson');
    if (from !== 'Save') {
      save(el);
      await el.updateComplete;
    }
    if (from !== 'Save') await chooseScope(from);
    button('Save').focus();
    await press(button('Save'));
    await asked();
    expect(root.querySelector('.panel')?.hasAttribute('inert')).toBe(true);

    await settle({ message: 'Calendar is read-only' });
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());
    await el.updateComplete;
    await el.updateComplete;
    expect(root.activeElement).toBe(button('Save'));
  });

  it('lands on the choices of a question, and back where it started once it is backed out of', async () => {
    const { el, root, type, answers } = await open({ entry: WEEKLY });
    await type('textarea.title', 'Swim lesson');
    save(el);
    await el.updateComplete;
    await el.updateComplete;
    expect(root.activeElement).toBe(root.querySelector('.ask input'));
    expect(answers().map((each) => each.chosen)).toEqual([false, false]);

    root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await el.updateComplete;
    await el.updateComplete;
    expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
  });

  it('reaches the description through a button, and leaves its text as text', async () => {
    const { el, root } = await open({});
    const notes = root.querySelector('.notes')!;
    expect(notes.getAttribute('role')).toBeNull();
    const edit = notes.querySelector<HTMLButtonElement>('button.reveal')!;
    expect(edit.getAttribute('aria-label')).toBe('Edit: Notes');
    edit.click();
    await el.updateComplete;
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes:not(.under)')?.value).toBe(
      'Bring goggles',
    );
  });
});

describe('Cancel', () => {
  const foot = (root: ShadowRoot) =>
    Array.from(root.querySelectorAll('.foot button')).map((b) => [
      b.textContent?.trim(),
      b.classList.contains('end'),
    ]);

  it('appears with Save at the end of the row, beside Delete, once anything was changed', async () => {
    const { root, type } = await open({});
    expect(foot(root)).toEqual([['Delete', false]]);
    await type('textarea.title', 'Swim lesson');
    expect(foot(root)).toEqual([
      ['Delete', false],
      ['Cancel', true],
      ['Save', false],
    ]);
    expect(root.querySelector('.foot .btn.primary')?.textContent?.trim()).toBe('Save');
    // Typed back to what it was, there is nothing to cancel.
    await type('textarea.title', '🏊 Swim');
    expect(foot(root)).toEqual([['Delete', false]]);
  });

  it('throws every change away and closes, writing nothing', async () => {
    const { root, type, press, button, writes, closed, updated } = await open({});
    await type('textarea.title', 'Swim lesson');
    await type('input.plain', '12 Mill Road');
    await press(button('Cancel'));
    expect(writes()).toEqual([]);
    expect(updated).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(root.querySelector('dialog')?.open).not.toBe(true));
  });

  it('is never offered on an event that may not be changed', async () => {
    const { root } = await open({ canEdit: false, canDelete: false });
    expect(root.querySelector('.foot')).toBeNull();
  });
});

describe('opening and closing', () => {
  // As measured from a screen recording of Calendar on macOS.
  const css = () =>
    (customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }).styles
      .cssText;
  const played = () => {
    const animate = vi.spyOn(HTMLElement.prototype, 'animate');
    onTestFinished(() => animate.mockRestore());
    return () =>
      animate.mock.calls.map(([keyframes, options]) => ({
        keyframes,
        options: options as KeyframeAnimationOptions,
      }));
  };

  it('grows out of its arrow from a tenth of its size, and fades in a little faster', () => {
    const rule = (selector: string) =>
      new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(
        css(),
      )?.[1] ?? '';
    for (const part of ['.panel', '.arrow']) {
      const animation = rule(`dialog.popover[open][data-placed] > ${part}`);
      expect(animation).toContain('230ms cubic-bezier(0.33, 1, 0.68, 1)');
      expect(animation).toContain('pop-fade 180ms cubic-bezier(0, 0, 0.58, 1)');
    }
    expect(css()).toMatch(/@keyframes pop-grow\s*\{\s*from\s*\{\s*transform:\s*scale\(0\.1\)/);
    // None of it where the system asks for less motion, the sheet included.
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\}\s*\}/.exec(
      css(),
    )?.[1];
    for (const selector of [
      'dialog.popover[open][data-placed] > .panel',
      'dialog.popover[open][data-placed] > .arrow',
      'dialog.sheet[open][data-placed] > .panel',
    ]) {
      expect(reduced).toContain(selector);
    }
  });

  it('starts growing only once it is placed, so none of it plays unseen', async () => {
    const { root } = await open({});
    const dialog = root.querySelector('dialog')!;
    expect(dialog.hasAttribute('data-placed')).toBe(true);
    expect(dialog.style.visibility).not.toBe('hidden');
  });

  it('tells Home Assistant at once, then shrinks toward its arrow and fades before it closes', async () => {
    const calls = played();
    const { el, root, closed } = await open({ anchor: { x: 150, y: 300 } });
    expect(root.querySelector('.arrow')).not.toBeNull();
    const dialog = root.querySelector('dialog')!;
    expect(el.closeDialog()).toBe(true);
    expect(closed).toHaveBeenCalledTimes(1);
    // Still drawn while it plays out, and nothing in it can be pressed.
    await el.updateComplete;
    expect(dialog.open).toBe(true);
    expect(root.querySelector('.panel')!.hasAttribute('inert')).toBe(true);
    expect(calls()).toEqual([
      {
        keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(0.15)' }],
        options: { duration: 180, easing: 'cubic-bezier(0.37, 0, 0.63, 1)', fill: 'forwards' },
      },
      {
        keyframes: [{ opacity: 1 }, { opacity: 0 }],
        options: { duration: 180, easing: 'ease', fill: 'forwards' },
      },
      {
        keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(0.15)' }],
        options: { duration: 180, easing: 'cubic-bezier(0.37, 0, 0.63, 1)', fill: 'forwards' },
      },
      {
        keyframes: [{ opacity: 1 }, { opacity: 0 }],
        options: { duration: 180, easing: 'ease', fill: 'forwards' },
      },
    ]);
    // A second request while it plays out is already answered.
    expect(el.closeDialog()).toBe(true);
    expect(closed).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    expect(root.querySelector('.panel')).toBeNull();
  });

  it('closes at once where the system asks for less motion', async () => {
    const calls = played();
    const media = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation(
        (query: string) =>
          ({ matches: query.includes('prefers-reduced-motion: reduce') }) as MediaQueryList,
      );
    onTestFinished(() => media.mockRestore());
    const { el, root, closed } = await open({});
    el.closeDialog();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(root.querySelector('dialog')!.open).toBe(false);
    expect(calls()).toEqual([]);
  });

  it('sinks away as a sheet on a narrow screen', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    const calls = played();
    const { el, root } = await open({});
    expect(root.querySelector('dialog')!.classList.contains('sheet')).toBe(true);
    el.closeDialog();
    expect(calls()).toEqual([
      {
        keyframes: [
          { transform: 'none', opacity: 1 },
          { transform: 'translateY(24px)', opacity: 0 },
        ],
        options: { duration: 180, easing: 'ease-in', fill: 'forwards' },
      },
    ]);
  });

  it('opens afresh when opened again while it plays its way out', async () => {
    const animate = vi.spyOn(HTMLElement.prototype, 'animate');
    onTestFinished(() => animate.mockRestore());
    const { el, root, closed } = await open({});
    el.closeDialog();
    const leaving = animate.mock.results.map((result) => result.value as Animation);
    expect(leaving.length).toBeGreaterThan(0);
    el.showDialog({
      mode: 'event',
      calendarId: BEN.id,
      entry: { ...SWIM, summary: 'Piano', uid: 'u-piano' },
      display: { title: 'Piano', location: '', description: '' },
      canEdit: true,
      canDelete: true,
      calendars: [BEN],
      language: 'en',
      hour24: true,
      dark: false,
      updated: () => undefined,
    });
    await el.updateComplete;
    await el.updateComplete;
    // Well past the way out the first one was playing, the second is still open, unchanged.
    await new Promise((resolve) => setTimeout(resolve, 450));
    await el.updateComplete;
    const dialog = root.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.title')?.value).toBe('Piano');
    expect(root.querySelector('.panel')!.hasAttribute('inert')).toBe(false);
    // The way out is canceled, not left filling: the panel is drawn again, not held shrunk.
    expect(leaving.map((animation) => animation.playState)).toEqual(leaving.map(() => 'idle'));
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

describe('the beak and the outline', () => {
  const css = () =>
    (customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }).styles
      .cssText;
  // A rule's body by its exact selector, whitespace collapsed, so wrapping does not matter.
  const rule = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const body = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css())?.[1] ?? '';
    return body.replace(/\s+/g, ' ').replace(/\(\s/g, '(').replace(/\s\)/g, ')');
  };

  it('outlines the panel with one hairline, and no second ring outside it', () => {
    const panel = rule('.panel');
    // A half-pixel line just inside the edge, the one the beak's outline continues, and the
    // shadow below; no border and no ring outside.
    expect(panel).toContain(
      'box-shadow: inset 0 0 0 0.5px var(--pop-outline), 0 18px 50px rgba(0, 0, 0, 0.35);',
    );
    expect(panel.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/(^|;)\s*border:/);
  });

  it('points with a rounded beak whose outline continues the hairline', async () => {
    const { root } = await open({ anchor: { x: 150, y: 300 } });
    const arrow = root.querySelector('.arrow.left')!;
    expect(arrow.querySelector('.beak > .glass')).not.toBeNull();
    expect(arrow.querySelector('.beak > svg path')!.getAttribute('d')).toBe(BEAK_EDGE);
    // Its outline is the panel's own line, half a pixel wide.
    expect(rule('.beak path')).toMatch(/stroke:\s*var\(--pop-outline\);\s*stroke-width:\s*0\.5;/);
    // The glass is cut to the same curve, closed along the border's inner side.
    expect(rule('.glass')).toContain(`clip-path: path('${BEAK_EDGE}L15 7L0 7Z')`);
    // Drawn pointing up, and turned toward its side.
    expect(rule('.arrow.left .beak')).toContain('rotate(-90deg)');
    expect(rule('.arrow.right .beak')).toContain('rotate(90deg)');
    expect(rule('.arrow.bottom .beak')).toContain('rotate(180deg)');
  });
});

describe('placing at the press', () => {
  const arrowTop = (root: ShadowRoot) =>
    Number.parseFloat((root.querySelector('.arrow') as HTMLElement).style.top);
  const top = (root: ShadowRoot) => Number.parseFloat(root.querySelector('dialog')!.style.top);

  it('opens right at a pointer press, the arrow on it, whatever it was pressed on', async () => {
    // happy-dom lays nothing out; the panel is given the height a browser would measure.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    // A list row's title near the left of a row across the card: no box comes with the press.
    const { root } = await open({ anchor: { x: 150, y: 300 } });
    expect(root.querySelector('dialog')!.style.left).toBe(`${150 + 10}px`);
    expect(root.querySelector('.arrow.left')).not.toBeNull();
    expect(top(root) + arrowTop(root)).toBe(300);
  });

  it('grows out of its arrow as it opens', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    const { root } = await open({ anchor: { x: 150, y: 300 } });
    const panel = root.querySelector<HTMLElement>('.panel')!;
    expect(panel.style.transformOrigin).toBe(`left ${arrowTop(root)}px`);
  });

  it('turns to the left of the press where the right has no room', async () => {
    const { root } = await open({ anchor: { x: 900, y: 300 } });
    expect(root.querySelector('dialog')!.style.left).toBe(`${900 - 10 - 340}px`);
    expect(root.querySelector('.arrow.right')).not.toBeNull();
  });

  it('opens beside the box a press without a position comes with, from the keyboard', async () => {
    // A wide box with no room on either side opens in the middle, without an arrow.
    const { root } = await open({
      anchor: { x: 590, y: 220, rect: { left: 80, right: 1000, top: 200, bottom: 240 } },
    });
    expect(root.querySelector('dialog')!.style.left).toBe(`${(window.innerWidth - 340) / 2}px`);
    expect(root.querySelector('.arrow')).toBeNull();
  });
});

describe('moving to another calendar', () => {
  const pick = async (root: ShadowRoot, el: Popover, id: string) => {
    choose(root, '.cell.calendar', id);
    await el.updateComplete;
  };

  it("offers the calendars the card names, the event's own first", async () => {
    const { root } = await open({ calendars: [BEN, ANNA] });
    const picker = choiceAt(root, '.cell.calendar')!;
    expect(picker.options.map((o) => [o.dataset.key, o.getAttribute('aria-selected')])).toEqual([
      ['calendar.ben', 'true'],
      ['calendar.anna', 'false'],
    ]);
  });

  it('offers no picker on an event that may not be changed', async () => {
    const { root } = await open({ calendars: [BEN, ANNA], canEdit: false });
    expect(choiceAt(root, '.cell.calendar')).toBeNull();
    expect(root.querySelector('.cell.calendar .field-value')?.textContent?.trim()).toBe('Ben');
  });

  it('adds the event to the new calendar, then deletes it from its own, and refreshes both', async () => {
    const { el, root, writes, updated, closed } = await open({ calendars: [BEN, ANNA] });
    await pick(root, el, 'calendar.anna');
    save(el);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      {
        type: 'calendar/event/create',
        entity_id: 'calendar.anna',
        event: {
          summary: '🏊 Swim',
          dtstart: '2026-11-03T16:00:00Z',
          dtend: '2026-11-03T17:00:00Z',
          description: 'Bring goggles',
          location: 'Riverside Pool',
        },
      },
      { type: 'calendar/event/delete', entity_id: 'calendar.ben', uid: 'u-swim' },
    ]);
    expect(updated).toHaveBeenCalledWith('calendar.anna', 'calendar.ben');
  });

  it('moves one occurrence of a repeating event as a single event', async () => {
    const { el, root, writes, closed, answer } = await open({
      entry: WEEKLY,
      calendars: [BEN, ANNA],
    });
    await pick(root, el, 'calendar.anna');
    save(el);
    await el.updateComplete;
    await answer('Only this event');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0]).toMatchObject({
      type: 'calendar/event/create',
      entity_id: 'calendar.anna',
    });
    expect(writes()[0].event).not.toHaveProperty('rrule');
    expect(writes()[1]).toEqual({
      type: 'calendar/event/delete',
      entity_id: 'calendar.ben',
      uid: 'u-swim',
      recurrence_id: '20261103T160000Z',
      recurrence_range: '',
    });
  });

  it('moves a series from the occurrence pressed on, keeping a rule without a count', async () => {
    const { el, root, writes, closed, answer } = await open({
      entry: WEEKLY,
      calendars: [BEN, ANNA],
    });
    await pick(root, el, 'calendar.anna');
    save(el);
    await el.updateComplete;
    await answer('This and all future events');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).toMatchObject({ rrule: 'FREQ=WEEKLY;BYDAY=TU' });
    expect(writes()[1]).toMatchObject({
      type: 'calendar/event/delete',
      recurrence_range: 'THISANDFUTURE',
    });
  });

  it.each([
    ['ends after a count', { rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' }],
    ['was changed on its own, and so has no rule', { rrule: undefined }],
  ])('moves only the occurrence pressed of a series that %s', async (_name, change) => {
    const { el, root, writes, closed, press, button, buttons } = await open({
      entry: { ...WEEKLY, ...change },
      calendars: [BEN, ANNA],
    });
    await pick(root, el, 'calendar.anna');
    save(el);
    await el.updateComplete;
    expect(buttons('.ask button').map((b) => b.textContent?.trim())).toEqual([
      'Only this event',
      'Cancel',
    ]);
    await press(button('Only this event'));
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).not.toHaveProperty('rrule');
    expect(writes()[1]).toMatchObject({ type: 'calendar/event/delete', recurrence_range: '' });
  });

  it('writes nothing if the series of a counted rule is asked to move anyway', async () => {
    // The question does not offer it; the move checks again before it deletes anything.
    const { el, root, writes, closed } = await open({
      entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' },
      calendars: [BEN, ANNA],
    });
    await pick(root, el, 'calendar.anna');
    (el as unknown as { _requestClose(mode: string, range: string): boolean })._requestClose(
      'save',
      'THISANDFUTURE',
    );
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());
    expect(writes()).toEqual([]);
    expect(closed).not.toHaveBeenCalled();
  });

  it('moves a counted series whole once its end is set to a date', async () => {
    const { el, root, writes, closed, press, answer } = await open({
      entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' },
      calendars: [BEN, ANNA],
    });
    await pick(root, el, 'calendar.anna');
    await press(root.querySelector('button.time')!);
    choose(root, '[aria-controls="event-repeat-end-menu-list"]', 'on');
    await el.updateComplete;
    save(el);
    await el.updateComplete;
    await answer('This and all future events');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).toMatchObject({
      rrule: expect.stringMatching(/^FREQ=WEEKLY;BYDAY=TU;UNTIL=\d{8}T\d{6}Z$/),
    });
    expect(writes()[1]).toMatchObject({ recurrence_range: 'THISANDFUTURE' });
  });

  describe('says that dates deleted from the series will come back', () => {
    const LINE = 'Dates you deleted from this series will come back.';
    /** What the line says, `undefined` where there is none; its room kept unseen says nothing. */
    const heard = (root: ShadowRoot) =>
      [...root.querySelectorAll<HTMLElement>('.returning')].map((line) =>
        [...line.querySelectorAll('span')]
          .filter((words) => words.style.visibility !== 'hidden')
          .map((words) => words.textContent)
          .join(),
      )[0];
    const saveButton = (root: ShadowRoot) =>
      root.querySelector<HTMLButtonElement>('.foot .primary')!;

    it('once all future events are chosen, in room and a status there before', async () => {
      const { el, root, press, chooseScope, confirm, writes, closed } = await open({
        entry: WEEKLY,
        calendars: [BEN, ANNA],
      });
      expect(heard(root)).toBeUndefined();
      await pick(root, el, 'calendar.anna');
      expect(heard(root)).toBeUndefined();
      await press(saveButton(root));
      const line = root.querySelector('.ask .returning')!;
      expect(line.getAttribute('role')).toBe('status');
      expect(heard(root)).toBe('');
      expect(line.textContent?.trim()).toBe(LINE);
      await chooseScope('Only this event');
      expect(heard(root)).toBe('');
      const room = line.querySelector('span');
      await chooseScope('This and all future events');
      expect(heard(root)).toBe(LINE);
      // The same status with other words in it, which is what a screen reader reads out.
      expect(root.querySelector('.ask .returning')).toBe(line);
      expect(line.querySelector('span')).not.toBe(room);
      expect(writes()).toEqual([]);
      await press(confirm());
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(writes()).toHaveLength(2);
    });

    it.each([
      ['out from under the foot', 600, 1],
      ['where it is in sight already', 480, 0],
    ])('%s', async (_where, bottom, scrolls) => {
      const { el, root, press, chooseScope } = await open({
        entry: WEEKLY,
        calendars: [BEN, ANNA],
      });
      await pick(root, el, 'calendar.anna');
      await press(saveButton(root));
      const at = (edges: object) => () => edges as DOMRect;
      root.querySelector('.returning')!.getBoundingClientRect = at({ bottom });
      root.querySelector('.foot')!.getBoundingClientRect = at({ top: 500 });
      const scrolled = vi.fn();
      Object.defineProperty(root.querySelector('.panel-body')!, 'scrollTop', {
        get: () => 0,
        set: scrolled,
      });
      await chooseScope('Only this event');
      expect(scrolled).not.toHaveBeenCalled();
      await chooseScope('This and all future events');
      expect(scrolled).toHaveBeenCalledTimes(scrolls);
      if (scrolls) expect(scrolled.mock.calls[0][0]).toBeGreaterThanOrEqual(bottom - 500);
    });

    it('not where the calendar stays, was put back, or the series is deleted', async () => {
      const { el, root, type, press, button, chooseScope } = await open({
        entry: WEEKLY,
        calendars: [BEN, ANNA],
      });
      await type('textarea.title', 'Swim lesson');
      await pick(root, el, 'calendar.anna');
      await pick(root, el, 'calendar.ben');
      await press(saveButton(root));
      await chooseScope('This and all future events');
      expect(heard(root)).toBeUndefined();
      await press(button('Cancel'));
      await pick(root, el, 'calendar.anna');
      await press(button('Delete'));
      await chooseScope('This and all future events');
      expect(heard(root)).toBeUndefined();
    });

    it('not for a series dropped at another time, nor for one that cannot move whole', async () => {
      const at = (hour: number) => new Date(Date.UTC(2026, 10, 3, hour));
      const dropped = await open({
        entry: WEEKLY,
        calendars: [BEN, ANNA],
        moved: { allDay: false, start: at(18), end: at(19) },
      });
      await dropped.chooseScope('This and all future events');
      expect(heard(dropped.root)).toBeUndefined();
      dropped.el.remove();
      const counted = await open({
        entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' },
        calendars: [BEN, ANNA],
      });
      await pick(counted.root, counted.el, 'calendar.anna');
      await counted.press(saveButton(counted.root));
      expect(counted.root.querySelector('.ask')).not.toBeNull();
      expect(heard(counted.root)).toBeUndefined();
    });

    it('again after a refusal, once chosen again', async () => {
      const { el, root, press, chooseScope, confirm } = await open(
        { entry: WEEKLY, calendars: [BEN, ANNA] },
        { write: async () => Promise.reject({ message: 'Calendar is read-only' }) },
      );
      await pick(root, el, 'calendar.anna');
      await press(saveButton(root));
      await chooseScope('This and all future events');
      await press(confirm());
      await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());
      expect(heard(root)).toBeUndefined();
      await press(saveButton(root));
      expect(heard(root)).toBe('');
      await chooseScope('This and all future events');
      expect(heard(root)).toBe(LINE);
    });

    it('under the calendar for a series named as a whole, which moves without a question', async () => {
      const { el, root, press, writes, closed } = await open({
        entry: { ...WEEKLY, recurrence_id: undefined },
        calendars: [BEN, ANNA],
      });
      const line = root.querySelector('.returning')!;
      expect(line.getAttribute('role')).toBe('status');
      expect(heard(root)).toBe('');
      expect(line.textContent?.trim()).toBe('');
      await pick(root, el, 'calendar.anna');
      expect(heard(root)).toBe(LINE);
      expect(root.querySelector('.returning')).toBe(line);
      await pick(root, el, 'calendar.ben');
      expect(heard(root)).toBe('');
      await pick(root, el, 'calendar.anna');
      // Repeating no more, it is added there as one event, with no date to bring back.
      await press(root.querySelector('button.time')!);
      choose(root, '[aria-controls="event-repeat-menu-list"]', 'none');
      await el.updateComplete;
      expect(heard(root)).toBe('');
      choose(root, '[aria-controls="event-repeat-menu-list"]', 'weekly');
      await el.updateComplete;
      expect(heard(root)).toBe(LINE);
      await press(saveButton(root));
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(writes()[0]).toMatchObject({ event: { rrule: expect.any(String) } });
    });

    it('out from under the foot where it comes under the calendar, too', async () => {
      const { el, root } = await open({
        entry: { ...WEEKLY, recurrence_id: undefined },
        calendars: [BEN, ANNA],
      });
      const at = (edges: object) => () => edges as DOMRect;
      root.querySelector('.returning')!.getBoundingClientRect = at({ bottom: 535 });
      root.querySelector('.foot')!.getBoundingClientRect = at({ top: 500 });
      const scrolled = vi.fn();
      Object.defineProperty(root.querySelector('.panel-body')!, 'scrollTop', {
        get: () => 0,
        set: scrolled,
      });
      await pick(root, el, 'calendar.anna');
      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(scrolled.mock.calls[0][0]).toBeGreaterThanOrEqual(35);
    });

    it('scrolls nothing for its room alone, as a calendar is picked under the question', async () => {
      const { el, root, type, press } = await open({ entry: WEEKLY, calendars: [BEN, ANNA] });
      await type('textarea.title', 'Swim lesson');
      await press(saveButton(root));
      const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        return { bottom: 600, top: this.matches('.foot') ? 500 : 0 } as DOMRect;
      });
      onTestFinished(() => box.mockRestore());
      const scrolled = vi.fn();
      Object.defineProperty(root.querySelector('.panel-body')!, 'scrollTop', {
        get: () => 0,
        set: scrolled,
      });
      await pick(root, el, 'calendar.anna');
      expect(root.querySelector('.ask .returning')).not.toBeNull();
      expect(scrolled).not.toHaveBeenCalled();
    });

    it('not while a series named as a whole is deleted, and again once that is canceled', async () => {
      let refuse = (_error: unknown): void => undefined;
      const { el, root, press, button, writes } = await open(
        { entry: { ...WEEKLY, recurrence_id: undefined }, calendars: [BEN, ANNA] },
        { write: () => new Promise((_done, reject) => (refuse = reject)) },
      );
      await pick(root, el, 'calendar.anna');
      expect(heard(root)).toBe(LINE);
      await press(button('Delete'));
      expect(root.querySelector('.ask b')?.textContent).toBe('Do you want to delete this event?');
      expect(heard(root)).toBe('');
      await press(button('Cancel'));
      expect(heard(root)).toBe(LINE);
      await press(button('Delete'));
      await press(root.querySelector('.ask .danger')!);
      expect(writes().map((each) => each.type)).toEqual(['calendar/event/delete']);
      expect(heard(root)).toBe('');
      refuse({ message: 'Calendar is read-only' });
      await vi.waitFor(() => expect(root.querySelector('[role="alert"]')).not.toBeNull());
      expect(heard(root)).toBe('');
      await press(button('Cancel'));
      expect(heard(root)).toBe(LINE);
    });

    it('for a calendar picked under the question, which asks afresh, as does going back', async () => {
      const { el, root, type, press, answers, chooseScope, confirm, writes, closed } = await open({
        entry: WEEKLY,
        calendars: [BEN, ANNA],
      });
      const chosen = () => answers().filter((each) => each.chosen).length;
      await type('textarea.title', 'Swim lesson');
      await press(saveButton(root));
      await chooseScope('This and all future events');
      expect(confirm().disabled).toBe(false);
      await pick(root, el, 'calendar.anna');
      expect([chosen(), confirm().disabled, heard(root)]).toEqual([0, true, '']);
      confirm().click();
      await el.updateComplete;
      expect(writes()).toEqual([]);
      await chooseScope('This and all future events');
      expect([confirm().disabled, heard(root)]).toEqual([false, LINE]);
      // The calendar it holds already changes nothing.
      await pick(root, el, 'calendar.anna');
      expect([chosen(), heard(root)]).toEqual([1, LINE]);
      await pick(root, el, 'calendar.ben');
      expect([chosen(), confirm().disabled, heard(root)]).toEqual([0, true, undefined]);
      await pick(root, el, 'calendar.anna');
      await chooseScope('This and all future events');
      await press(confirm());
      await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
      expect(writes().map((each) => each.type)).toEqual([
        'calendar/event/create',
        'calendar/event/delete',
      ]);
    });

    it('not for an event that repeats only from now on', async () => {
      const { el, root, press } = await open({ calendars: [BEN, ANNA] });
      await pick(root, el, 'calendar.anna');
      await press(root.querySelector('button.time')!);
      choose(root, '[aria-controls="event-repeat-menu-list"]', 'weekly');
      await el.updateComplete;
      expect(heard(root)).toBeUndefined();
    });
  });

  it('still asks both for a change that stays in its calendar', async () => {
    const { el, type, answers } = await open({
      entry: { ...WEEKLY, rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=6' },
      calendars: [BEN, ANNA],
    });
    await type('textarea.title', 'Swim lesson');
    save(el);
    await el.updateComplete;
    expect(answers().map((each) => each.text)).toEqual([
      'Only this event',
      'This and all future events',
    ]);
  });

  it('changes nothing and says why when the new calendar refuses the event', async () => {
    const { el, root, writes, closed } = await open(
      { calendars: [BEN, ANNA] },
      {
        write: async (message) =>
          message.type === 'calendar/event/create'
            ? Promise.reject({ message: 'Calendar is read-only' })
            : undefined,
      },
    );
    await pick(root, el, 'calendar.anna');
    save(el);
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toBe('Calendar is read-only'),
    );
    expect(writes().map((w) => w.type)).toEqual(['calendar/event/create']);
    expect(closed).not.toHaveBeenCalled();
    expect(choiceAt(root, '.cell.calendar')).not.toBeNull();
  });

  it('offers nothing more to write once it is in both calendars, after the delete failed', async () => {
    const { el, root, writes, updated, closed, type } = await open(
      { calendars: [BEN, ANNA] },
      {
        states: POOL_ZONE,
        write: async (message) =>
          message.type === 'calendar/event/delete'
            ? Promise.reject({ message: 'Not found' })
            : undefined,
      },
    );
    await vi.waitFor(() => expect(root.querySelector('a.map-link')).not.toBeNull());
    await type('.with-pin input', 'Community Center');
    root.querySelector('.with-pin input')!.dispatchEvent(new Event('blur'));
    await pick(root, el, 'calendar.anna');
    save(el);
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toBe('Not found'),
    );
    expect(updated.mock.calls).toEqual([['calendar.anna']]);
    expect(root.querySelectorAll('input, textarea, select')).toHaveLength(0);
    expect(root.querySelector('.foot')).toBeNull();
    expect(root.querySelector('a.map-link')).toBeNull();
    expect(root.querySelector('a.pin')?.getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Community%20Center',
    );

    expect(save(el)).toBe(true);
    expect(writes().map((w) => w.type)).toEqual(['calendar/event/create', 'calendar/event/delete']);
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

describe('Save and Add', () => {
  it('saves a change and closes, as closing the popover does', async () => {
    const { el, type, press, button, writes, closed, updated } = await open({});
    await type('textarea.title', 'Swim lesson');
    await press(button('Save'));
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([expect.objectContaining({ type: 'calendar/event/update' })]);
    expect(writes()[0].event).toMatchObject({ summary: 'Swim lesson' });
    expect(updated).toHaveBeenCalledWith('calendar.ben');
    expect(el.isConnected).toBe(true);
  });

  it('adds a new event', async () => {
    const { type, press, button, writes, closed } = await open({
      mode: 'new',
      entry: undefined,
      display: undefined,
      times: {
        allDay: false,
        start: new Date('2026-11-04T09:00:00Z'),
        end: new Date('2026-11-04T10:00:00Z'),
      },
      canDelete: false,
    });
    await type('textarea.title', 'Piano');
    await press(button('Add'));
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([
      expect.objectContaining({ type: 'calendar/event/create', entity_id: 'calendar.ben' }),
    ]);
  });

  it('asks which occurrences first, for a repeating event', async () => {
    const { root, type, press, button, writes } = await open({ entry: WEEKLY });
    await type('textarea.title', 'Swim lesson');
    await press(button('Save'));
    expect(root.querySelector('.ask')).not.toBeNull();
    expect(writes()).toEqual([]);
  });

  it('saves on Return in the title, but not while an input method composes', async () => {
    const { root, type, writes, closed } = await open({});
    await type('textarea.title', 'Swim lesson');
    const title = root.querySelector('textarea.title')!;
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    await Promise.resolve();
    expect(writes()).toEqual([]);
    // Safari's committing Return: composing is already false, and keyCode is 229.
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229 }));
    await Promise.resolve();
    expect(writes()).toEqual([]);
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toHaveLength(1);
  });

  // Backlog item 472: the title is a field of several lines, so a long one wraps rather than
  // hiding its end, and it still holds one line of words, as an event's summary is.
  it('holds the title to one line of words, a line break put in read as a space', async () => {
    const { el, root, writes, closed } = await open({});
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    title.value = 'Swim\r\nlesson\nat the pool';
    // The caret after "lesson", as a paste there leaves it.
    title.setSelectionRange(12, 12);
    title.dispatchEvent(new Event('input'));
    await el.updateComplete;
    expect(title.value).toBe('Swim lesson at the pool');
    expect([title.selectionStart, title.selectionEnd]).toEqual([11, 11]);
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).toMatchObject({ summary: 'Swim lesson at the pool' });
  });

  it('saves on a line break a keyboard sends as input, as Return does, and puts none in', async () => {
    // A phone's keyboard may send its return key as input rather than as a key, which a
    // one-line field dropped and a field of several lines would take as a new line.
    const { root, type, writes, closed } = await open({});
    await type('textarea.title', 'Swim lesson');
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    const composing = new InputEvent('beforeinput', {
      inputType: 'insertParagraph',
      isComposing: true,
      cancelable: true,
    });
    title.dispatchEvent(composing);
    await Promise.resolve();
    expect(composing.defaultPrevented).toBe(false);
    expect(writes()).toEqual([]);
    const typed = new InputEvent('beforeinput', { inputType: 'insertText', cancelable: true });
    title.dispatchEvent(typed);
    expect(typed.defaultPrevented).toBe(false);
    const linebreak = new InputEvent('beforeinput', {
      inputType: 'insertLineBreak',
      cancelable: true,
    });
    title.dispatchEvent(linebreak);
    expect(linebreak.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).toMatchObject({ summary: 'Swim lesson' });
  });

  it('grows the title to its words where the browser cannot size a field so itself', async () => {
    const { root, type } = await open({});
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    let scrollHeight = 96;
    Object.defineProperty(title, 'scrollHeight', { configurable: true, get: () => scrollHeight });
    vi.stubGlobal('CSS', { supports: () => false });
    await type('textarea.title', 'Swim lesson at the pool with Anna and Ben, then lunch');
    expect(title.style.height).toBe('96px');
    // A narrower screen rewraps it, with nothing typed and nothing drawn anew: a sheet as wide as
    // the screen, turned or resized.
    scrollHeight = 166;
    window.dispatchEvent(new Event('resize'));
    expect(title.style.height).toBe('166px');
    // Where it can, the stylesheet sizes it, and no height is written.
    title.style.height = '';
    vi.stubGlobal('CSS', { supports: (property: string) => property === 'field-sizing' });
    await type('textarea.title', 'Swim');
    window.dispatchEvent(new Event('resize'));
    expect(title.style.height).toBe('');
  });

  it('asks on Return in the title of a repeating event, and the same key answers nothing', async () => {
    // A browser hands the key's keypress to whatever has the focus once the keydown is done,
    // and asking moves the focus to the first answer: unless the keydown is consumed, that
    // keypress could act on an answer before anyone read it.
    const { el, root, type, writes } = await open({ entry: WEEKLY });
    await type('textarea.title', 'Swim lesson');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    root.querySelector('textarea.title')!.dispatchEvent(enter);
    await el.updateComplete;
    expect(enter.defaultPrevented).toBe(true);
    expect(root.querySelector('.ask')).not.toBeNull();
    expect(writes()).toEqual([]);
  });

  it("words both in Home Assistant's language", async () => {
    const { root, type } = await open(
      {},
      { strings: { 'ui.common.save': 'Speichern', 'ui.common.cancel': 'Abbrechen' } },
    );
    await type('textarea.title', 'Schwimmen');
    expect(
      Array.from(root.querySelectorAll('.foot button')).map((b) => b.textContent?.trim()),
    ).toEqual(['Delete', 'Abbrechen', 'Speichern']);
  });
});

/**
 * A mouse's or a trackpad's press moves the focus as it goes down, and its release is aimed only
 * as it comes up. A field's cell that changed height on the way, a description shrinking to its
 * text or a location's map coming back, moved the button pressed out from under it, and the first
 * press on Add or Save did nothing.
 */
describe('a press that leaves a field', () => {
  interface Pointer {
    pointerType?: string;
    pointerId?: number;
    button?: number;
    isPrimary?: boolean;
  }
  const pointer = (target: Element, type: string, extra: Pointer = {}) =>
    target.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true, composed: true }), {
        pointerType: 'mouse',
        pointerId: 1,
        button: 0,
        isPrimary: true,
        ...extra,
      }),
    );
  const click = (target: Element) =>
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));

  /** A new event, its title typed, its description being typed into. */
  async function describing() {
    const shown = await open({
      mode: 'new',
      entry: undefined,
      display: undefined,
      times: {
        allDay: false,
        start: new Date('2026-11-04T09:00:00Z'),
        end: new Date('2026-11-04T10:00:00Z'),
      },
      canDelete: false,
    });
    await shown.type('textarea.title', 'Piano');
    await shown.press(shown.root.querySelector('.notes')!);
    const notes = shown.root.querySelector<HTMLTextAreaElement>('textarea.notes')!;
    notes.value = 'Bring the book';
    notes.dispatchEvent(new Event('input'));
    await shown.el.updateComplete;
    return { ...shown, notes };
  }

  it('keeps the description open until the press on Add ends, and Add hears it', async () => {
    const { el, root, notes, button, press, writes, closed } = await describing();
    const add = button('Add');
    pointer(add, 'pointerdown');
    notes.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBe(notes);
    // Let go, the press is not over until its click: a browser may look again for what was
    // pressed as it comes up.
    pointer(add, 'pointerup');
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBe(notes);

    await press(add);
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
    expect(root.querySelector('.notes')?.textContent).toContain('Bring the book');
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()[0].event).toMatchObject({ summary: 'Piano', description: 'Bring the book' });
  });

  it.each(['touch', 'pen'])(
    'keeps it open for a %s, whose press moves the focus only once it has lifted',
    async (pointerType) => {
      const { el, root, notes, button, writes } = await describing();
      const add = button('Add');
      pointer(add, 'pointerdown', { pointerType });
      pointer(add, 'pointerup', { pointerType });
      // The mouse-down a browser derives from the tap moves the focus, just before the click.
      add.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true, detail: 1 }));
      notes.dispatchEvent(new Event('blur'));
      await el.updateComplete;
      expect(root.querySelector('textarea.notes:not(.under)')).toBe(notes);
      click(add);
      await el.updateComplete;
      expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
      await vi.waitFor(() => expect(writes()).toHaveLength(1));
    },
  );

  it('closes it as a press on an empty part of the popover ends, which runs nothing else', async () => {
    const { el, root, notes } = await describing();
    const panel = root.querySelector('.panel')!;
    pointer(panel, 'pointerdown');
    notes.dispatchEvent(new Event('blur'));
    pointer(panel, 'pointerup');
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBe(notes);
    click(panel);
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
  });

  it("holds through another pointer's press, which this one's release still ends", async () => {
    const { el, root, notes, button } = await describing();
    const add = button('Add');
    const panel = root.querySelector('.panel')!;
    pointer(add, 'pointerdown');
    notes.dispatchEvent(new Event('blur'));
    // A finger beside the held mouse, taken back by the browser, then one that taps.
    const finger = { pointerType: 'touch', pointerId: 7 };
    pointer(panel, 'pointerdown', finger);
    pointer(panel, 'pointercancel', finger);
    pointer(panel, 'pointerdown', finger);
    pointer(panel, 'pointerup', finger);
    click(panel);
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBe(notes);

    pointer(add, 'pointerup');
    click(add);
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
  });

  it('holds nothing for the middle or the right button, which end in no click', async () => {
    const { el, root, notes, button, press } = await describing();
    pointer(button('Add'), 'pointerdown', { button: 1 });
    notes.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();

    // Nothing waits on it either: a press into the description again keeps it.
    await press(root.querySelector('.notes')!);
    const again = root.querySelector<HTMLTextAreaElement>('textarea.notes')!;
    pointer(again, 'pointerdown');
    pointer(again, 'pointerup');
    click(again);
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBe(again);
  });

  it('follows a press to its end outside the popover, over a dialog opened above it', async () => {
    const { el, root, notes, button } = await describing();
    pointer(button('Add'), 'pointerdown');
    notes.dispatchEvent(new Event('blur'));
    const above = document.body.appendChild(document.createElement('div'));
    pointer(above, 'pointerup');
    click(above);
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
  });

  it('keeps a field open that the focus came back to before the press ended', async () => {
    const { el, root, notes } = await describing();
    const panel = root.querySelector('.panel')!;
    pointer(panel, 'pointerdown');
    notes.dispatchEvent(new Event('blur'));
    notes.dispatchEvent(new Event('focus'));
    pointer(panel, 'pointerup');
    click(panel);
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBe(notes);
  });

  it('gives a location its map back only once the press that left it ends', async () => {
    const { el, root } = await open({}, { states: POOL_ZONE });
    await vi.waitFor(() => expect(root.querySelector('a.map-link')).not.toBeNull());
    const location = root.querySelector<HTMLInputElement>('.cell.with-pin input')!;
    location.dispatchEvent(new Event('focus'));
    await el.updateComplete;
    expect(root.querySelector('.map')).toBeNull();

    const panel = root.querySelector('.panel')!;
    pointer(panel, 'pointerdown');
    location.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(root.querySelector('.map')).toBeNull();
    // A press the browser takes back ends as surely as one let go.
    pointer(panel, 'pointercancel');
    await el.updateComplete;
    expect(root.querySelector('.map')).not.toBeNull();
  });

  it('leaves a field at once where no press moved the focus, as the keyboard does', async () => {
    const { el, root, notes } = await describing();
    notes.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
  });

  it('takes a key for the end of a press no click followed, such as a finger held long', async () => {
    const { el, root, notes } = await describing();
    pointer(notes, 'pointerdown', { pointerType: 'touch' });
    pointer(notes, 'pointerup', { pointerType: 'touch' });
    notes.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true }),
    );
    notes.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(root.querySelector('textarea.notes:not(.under)')).toBeNull();
  });
});

describe('a button the keyboard revealed', () => {
  // Close and Edit Description take their room only while the keyboard has them, and a mouse's
  // press moves the focus as it goes down. In Chromium and WebKit everything under Close moved up
  // 37px before the press came up, and a press on the calendar, the description or Delete went
  // to the panel instead. The press keeps the button in place until it ends.
  // Delete asks, and drops the rest of the press that asked for half a second, wherever it lands.
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }));
  afterEach(() => {
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
  });
  const pointer = (target: Element, type: string, extra: Record<string, unknown> = {}) =>
    target.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true, composed: true }), {
        pointerType: 'mouse',
        pointerId: 1,
        button: 0,
        isPrimary: true,
        ...extra,
      }),
    );
  const click = (target: Element) =>
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  /**
   * Gives the keyboard a revealed button. happy-dom moves the focus but matches neither :focus nor
   * :focus-visible in a shadow root, so the button says what a browser says of it once the
   * keyboard reached it, and nothing else of itself changes.
   */
  const revealed = async (root: ShadowRoot, selector: string) => {
    const reveal = root.querySelector<HTMLElement>(selector)!;
    const matches = reveal.matches.bind(reveal);
    vi.spyOn(reveal, 'matches').mockImplementation(
      (query: string) =>
        (query === ':focus-visible' && root.activeElement === reveal) || matches(query),
    );
    reveal.focus();
    expect(root.activeElement).toBe(reveal);
    return reveal;
  };

  it('keeps Edit Description in place until a press begun while it shows has ended', async () => {
    const { root } = await open({});
    const reveal = await revealed(root, '.notes .reveal');
    const target = root.querySelector('.foot .btn')!;

    pointer(target, 'pointerdown');
    reveal.blur();
    expect(reveal.hasAttribute('data-held'), 'held through the press').toBe(true);
    pointer(target, 'pointerup');
    expect(reveal.hasAttribute('data-held'), 'until its click').toBe(true);
    click(target);
    expect(reveal.hasAttribute('data-held')).toBe(false);
  });

  it('lets go of it when the browser takes the press back', async () => {
    const { root } = await open({});
    const reveal = await revealed(root, '.notes .reveal');
    const notes = root.querySelector('.notes')!;
    pointer(notes, 'pointerdown');
    reveal.blur();
    expect(reveal.hasAttribute('data-held'), 'held through the press').toBe(true);
    pointer(notes, 'pointercancel');
    expect(reveal.hasAttribute('data-held')).toBe(false);
  });

  it('keeps a hold a press left without a click through the next press, until that one ends', async () => {
    // A finger or a pen held long, or a Control-click on a Mac, lifts with no click, its focus
    // gone from the button. The next press released that hold as it went down, before the browser
    // looked again for what was pressed: the same 37px moved under it a press later.
    const { root } = await open({});
    const reveal = await revealed(root, '.notes .reveal');
    const notes = root.querySelector('.notes')!;
    pointer(notes, 'pointerdown');
    reveal.blur();
    pointer(notes, 'pointerup');
    expect(reveal.hasAttribute('data-held'), 'no click followed').toBe(true);

    const del = root.querySelector('.foot .btn')!;
    pointer(del, 'pointerdown');
    expect(reveal.hasAttribute('data-held'), 'held through the next press').toBe(true);
    pointer(del, 'pointerup');
    expect(reveal.hasAttribute('data-held'), 'until its click').toBe(true);
    click(del);
    expect(reveal.hasAttribute('data-held')).toBe(false);
  });

  it('keeps it through a context menu, which WebKit follows with a click', async () => {
    // A Control-click on a Mac opens a context menu as it goes down. Chromium sends no click after
    // it and WebKit does; released at the menu, the button gave its room back before that click,
    // which went to the panel instead of the description.
    const { root } = await open({});
    const reveal = await revealed(root, '.notes .reveal');
    const notes = root.querySelector('.notes')!;
    pointer(notes, 'pointerdown');
    reveal.blur();
    notes.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true }));
    expect(reveal.hasAttribute('data-held'), 'held through the menu').toBe(true);
    pointer(notes, 'pointerup');
    click(notes);
    expect(reveal.hasAttribute('data-held')).toBe(false);
  });

  it('holds only what the keyboard revealed, and only for the main button', async () => {
    const { root } = await open({});
    const edit = root.querySelector<HTMLElement>('.notes .reveal')!;
    const notes = root.querySelector('.notes')!;
    // Focused, but not by the keyboard: hidden, so a press must not show it.
    edit.focus();
    expect(root.activeElement).toBe(edit);
    pointer(notes, 'pointerdown');
    expect(edit.hasAttribute('data-held'), 'not focus-visible').toBe(false);
    pointer(notes, 'pointercancel');

    await revealed(root, '.notes .reveal');
    pointer(notes, 'pointerdown', { button: 1 });
    expect(edit.hasAttribute('data-held'), 'no click follows the middle button').toBe(false);
    // The same button, by the main one: the two answers above are the guards', not the setup's.
    pointer(notes, 'pointerdown');
    expect(edit.hasAttribute('data-held')).toBe(true);
  });

  it('leaves nothing held for the next event it opens on', async () => {
    const { el, root } = await open({});
    const reveal = await revealed(root, '.notes .reveal');
    pointer(root.querySelector('.notes')!, 'pointerdown');
    expect(reveal.hasAttribute('data-held')).toBe(true);

    el.showDialog({
      mode: 'event',
      calendarId: BEN.id,
      entry: SWIM,
      canEdit: true,
      canDelete: true,
      color: BEN.color,
      calendars: [BEN],
      language: 'en',
      hour24: true,
      dark: false,
    } as PopoverParams);
    expect(reveal.hasAttribute('data-held')).toBe(false);
  });

  it('leaves nothing held for the to-do Add form it opens on next', async () => {
    // The to-do Add form draws the same keyboard-only Close (todos/popover.ts › addSession), and a
    // to-do's showing takes a branch of showDialog of its own. Lit keeps the button from one Add
    // to the next, so a hold a press with no click left there drew Close, unfocused, on the next.
    const addForm = () =>
      html`<button class="btn reveal">Close</button>
        <div class="cell title">Water the plants</div>`;
    const showing = (): PopoverParams => ({
      mode: 'event',
      todo: {
        render: () => addForm(),
        dispose: () => {},
        carry: { read: () => ({ title: '', notes: '' }), write: () => {} },
      },
      calendarId: '',
      calendars: [],
      canEdit: false,
      canDelete: false,
      updated: () => undefined,
      language: 'en',
      hour24: true,
      dark: false,
    });
    const el = document.createElement(EVENT_POPOVER_TAG) as Popover;
    el.hass = { states: {}, callWS: vi.fn(), localize: () => '' } as unknown as Types.Hass;
    el.showDialog(showing());
    document.body.appendChild(el);
    await el.updateComplete;
    await el.updateComplete;
    const root = el.shadowRoot!;
    const reveal = await revealed(root, '.reveal');
    const title = root.querySelector('.cell.title')!;
    pointer(title, 'pointerdown');
    reveal.blur();
    pointer(title, 'pointerup');
    expect(reveal.hasAttribute('data-held'), 'no click followed').toBe(true);

    el.showDialog(showing());
    await el.updateComplete;
    expect(root.querySelector('.reveal'), 'the same button, kept by Lit').toBe(reveal);
    expect(reveal.hasAttribute('data-held')).toBe(false);
  });

  it('is laid out while held, as while the keyboard has it', () => {
    const css = shellStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
    const hidden = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) =>
      selectors.includes('.visually-hidden'),
    );
    expect(hidden?.[1].trim()).toBe(
      '.reveal:not(:focus-visible):not([data-held]), .visually-hidden',
    );
  });
});

describe('below a toolbar button', () => {
  const BUTTON = { left: 60, top: 100, right: 96, bottom: 136 };
  const heightIs = (px: number) => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(px);
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
  };

  it('hangs below the button, its arrow on top pointing at the button', async () => {
    heightIs(400);
    const { root } = await open({ anchor: { x: 78, y: 118, rect: BUTTON, below: true } });
    const dialog = root.querySelector('dialog')!;
    // The arrow sits a little in from the left, under the button's middle.
    expect(dialog.style.left).toBe(`${78 - 32}px`);
    expect(dialog.style.top).toBe(`${136 + 10}px`);
    const arrow = root.querySelector<HTMLElement>('.arrow.top')!;
    expect(arrow.style.left).toBe('32px');
    expect(root.querySelector<HTMLElement>('.panel')!.style.transformOrigin).toBe('32px top');
  });

  it('keeps on screen at the left edge, the beak off its corner and still at the button', async () => {
    heightIs(400);
    const { root } = await open({
      anchor: { x: 20, y: 118, rect: { left: 4, top: 100, right: 36, bottom: 136 }, below: true },
    });
    expect(root.querySelector('dialog')!.style.left).toBe('12px');
    // 24 pixels in: the 16-pixel corner and half the beak's 15. Its near side, at 12 + 24 - 7.5,
    // still lies under the button, which ends at 36.
    expect(root.querySelector<HTMLElement>('.arrow.top')!.style.left).toBe('24px');
  });

  it('opens above the button where there is no room below', async () => {
    heightIs(400);
    const low = {
      left: 60,
      top: window.innerHeight - 60,
      right: 96,
      bottom: window.innerHeight - 24,
    };
    const { root } = await open({ anchor: { x: 78, y: low.top + 18, rect: low, below: true } });
    expect(root.querySelector('dialog')!.style.top).toBe(`${low.top - 10 - 400}px`);
    expect(root.querySelector('.arrow.bottom')).not.toBeNull();
  });
});

describe('the part of the screen in sight', () => {
  it('is the whole viewport, less what an on-screen keyboard covers', () => {
    expect(roomOf(800)).toEqual({ top: 0, bottom: 800 });
    expect(roomOf(800, { offsetTop: 0, height: 800 })).toEqual({ top: 0, bottom: 800 });
    expect(roomOf(800, { offsetTop: 0, height: 500 })).toEqual({ top: 0, bottom: 500 });
    // A browser that scrolls the field into view above the keyboard shifts what is in sight.
    expect(roomOf(800, { offsetTop: 100, height: 400 })).toEqual({ top: 100, bottom: 500 });
  });

  it('stays within the viewport, and counts a part of a pixel as nothing', () => {
    // An offset the browser kept after the keyboard went away.
    expect(roomOf(800, { offsetTop: 120, height: 800 })).toEqual({ top: 120, bottom: 800 });
    // A zoomed page measures its viewport in parts of a pixel.
    expect(roomOf(800, { offsetTop: 0.4, height: 799.5 })).toEqual({ top: 0, bottom: 800 });
  });
});

describe('keeping in sight', () => {
  const ROOM = { top: 0, bottom: 1000 };

  it('stays where it opened while it fits, and moves only as far as it must', () => {
    const opened = { left: 64, top: 678, arrow: { side: 'left' as const, at: 155 } };
    // Opened low, at the foot of the screen less the margin; Cancel and Add add 40 pixels.
    expect(keepInView(opened, 310, 310, ROOM, 833).top).toBe(678);
    expect(keepInView(opened, 310, 350, ROOM, 833)).toEqual({
      left: 64,
      top: 638,
      arrow: { side: 'left', at: 195 },
    });
    // Opened mid-screen, it grows down without moving.
    const mid = { left: 64, top: 345, arrow: { side: 'left' as const, at: 155 } };
    expect(keepInView(mid, 310, 350, ROOM, 500)).toEqual(mid);
  });

  it('goes back toward where it opened as it shrinks, and no further', () => {
    const opened = { left: 64, top: 678, arrow: { side: 'left' as const, at: 155 } };
    expect(keepInView(opened, 310, 535, ROOM, 833).top).toBe(453);
    expect(keepInView(opened, 310, 350, ROOM, 833).top).toBe(638);
    expect(keepInView(opened, 310, 280, ROOM, 833).top).toBe(678);
  });

  it('grows up from a button it opened above, its foot held at the button', () => {
    const opened = { left: 46, top: 500, arrow: { side: 'bottom' as const, at: 32 } };
    expect(keepInView(opened, 400, 440, ROOM)).toEqual({
      left: 46,
      top: 460,
      arrow: { side: 'bottom', at: 32 },
    });
  });

  it('keeps out of what an on-screen keyboard covers, and off the top', () => {
    const opened = { left: 64, top: 678, arrow: { side: 'left' as const, at: 155 } };
    expect(keepInView(opened, 310, 310, { top: 0, bottom: 640 }, 833).top).toBe(318);
    expect(keepInView(opened, 310, 990, ROOM, 833).top).toBe(12);
    // Its arrow keeps off the corners, even where the press is out of sight below it.
    expect(keepInView(opened, 310, 310, { top: 0, bottom: 640 }, 833).arrow).toEqual({
      side: 'left',
      at: 310 - 24,
    });
  });
});

describe('keeping in sight on the screen', () => {
  // happy-dom lays nothing out and reports no resize, so the panel is given the height a browser
  // would measure, and the report a browser sends once that height changes is sent by hand.
  class FakeResizeObserver {
    static live = new Set<FakeResizeObserver>();
    constructor(private readonly report: () => void) {}
    observe(): void {
      FakeResizeObserver.live.add(this);
    }
    unobserve(): void {}
    disconnect(): void {
      FakeResizeObserver.live.delete(this);
    }
    static fire(): void {
      FakeResizeObserver.live.forEach((watch) => watch.report());
    }
  }

  let height = 310;
  const grow = async (el: Popover, px: number) => {
    height = px;
    FakeResizeObserver.fire();
    await el.updateComplete;
  };

  beforeEach(() => {
    height = 310;
    FakeResizeObserver.live.clear();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const FRESH: Partial<PopoverParams> = {
    mode: 'new',
    entry: undefined,
    display: undefined,
    times: {
      allDay: false,
      start: new Date('2026-11-04T09:00:00Z'),
      end: new Date('2026-11-04T10:00:00Z'),
    },
    canDelete: false,
    calendars: [BEN, ANNA],
  };
  const dialogOf = (root: ShadowRoot) => root.querySelector('dialog')!;
  const panelOf = (root: ShadowRoot) => root.querySelector<HTMLElement>('.panel')!;
  const top = (root: ShadowRoot) => Number.parseFloat(dialogOf(root).style.top);
  const arrowTop = (root: ShadowRoot) =>
    Number.parseFloat(root.querySelector<HTMLElement>('.arrow')!.style.top);

  it('moves a new event opened low up as far as Cancel and Add need, the arrow on the press', async () => {
    const y = window.innerHeight - 40;
    const { el, root, type } = await open({ ...FRESH, anchor: { x: 150, y } });
    expect(top(root)).toBe(window.innerHeight - 12 - 310);

    await type('textarea.title', 'Piano');
    expect(root.querySelector('.foot .btn.primary')?.textContent?.trim()).toBe('Add');
    await grow(el, 350);
    // Up by the row's 40 pixels, and no further: its foot at the screen's margin.
    expect(top(root)).toBe(window.innerHeight - 12 - 350);
    expect(top(root) + arrowTop(root)).toBe(y);
  });

  it('grows down without moving where there is room below', async () => {
    const { el, root, type } = await open({ ...FRESH, anchor: { x: 150, y: 300 } });
    const opened = dialogOf(root).getAttribute('style');
    await type('textarea.title', 'Piano');
    await grow(el, 350);
    expect(dialogOf(root).getAttribute('style')).toBe(opened);
    expect(top(root) + arrowTop(root)).toBe(300);
  });

  it('goes back to where it opened as it shrinks again', async () => {
    const { el, root } = await open({ ...FRESH, anchor: { x: 150, y: window.innerHeight - 40 } });
    const opened = top(root);
    await grow(el, 535);
    expect(top(root)).toBe(window.innerHeight - 12 - 535);
    await grow(el, 310);
    expect(top(root)).toBe(opened);
    await grow(el, 280);
    expect(top(root)).toBe(opened);
  });

  it('grows up from the button it opened above, its arrow still at the button', async () => {
    height = 400;
    const low = {
      left: 60,
      top: window.innerHeight - 60,
      right: 96,
      bottom: window.innerHeight - 24,
    };
    const { el, root } = await open({
      ...FRESH,
      anchor: { x: 78, y: low.top + 18, rect: low, below: true },
    });
    expect(top(root)).toBe(low.top - 10 - 400);
    await grow(el, 440);
    expect(top(root)).toBe(low.top - 10 - 440);
    expect(root.querySelector('.arrow.bottom')).not.toBeNull();
  });

  it('leaves a popover on an event where it opened while it fits', async () => {
    const { el, root, type } = await open({
      anchor: { x: 150, y: 300, rect: { left: 80, right: 140, top: 285, bottom: 315 } },
    });
    const dialogStyle = dialogOf(root).getAttribute('style');
    const panelStyle = panelOf(root).getAttribute('style');
    await type('textarea.title', 'Swim at noon');
    await grow(el, 310);
    expect(dialogOf(root).getAttribute('style')).toBe(dialogStyle);
    expect(panelOf(root).getAttribute('style')).toBe(panelStyle);
  });

  it('moves above an on-screen keyboard, no taller than the room it leaves, and back', async () => {
    const viewport = fakeViewport();
    const { el, root } = await open({ ...FRESH, anchor: { x: 150, y: window.innerHeight - 40 } });
    const opened = top(root);

    root.querySelector<HTMLTextAreaElement>('textarea.title')!.focus();
    viewport.keyboard(300);
    await el.updateComplete;
    expect(top(root)).toBe(window.innerHeight - 300 - 12 - 310);
    expect(panelOf(root).style.maxHeight).toBe(`${window.innerHeight - 300 - 24}px`);

    viewport.keyboard(0);
    await el.updateComplete;
    expect(top(root)).toBe(opened);
    expect(panelOf(root).style.maxHeight).toBe(`${window.innerHeight - 24}px`);
  });

  it('stands a sheet on an on-screen keyboard, and lowers it again', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    const viewport = fakeViewport();
    const { el, root } = await open({ ...FRESH, anchor: { x: 100, y: 700 } });
    const dialog = dialogOf(root);
    expect(dialog.classList.contains('sheet')).toBe(true);
    expect(dialog.style.bottom).toBe('');

    root.querySelector<HTMLTextAreaElement>('textarea.title')!.focus();
    viewport.keyboard(300);
    await el.updateComplete;
    expect(dialog.style.bottom).toBe('300px');
    // Over the keyboard the strip a phone keeps clear at its foot is covered, so it goes.
    expect(dialog.classList.contains('lifted')).toBe(true);
    const room = window.innerHeight - 300 - 12;
    expect(panelOf(root).style.maxHeight).toBe(`${Math.min(window.innerHeight * 0.85, room)}px`);

    viewport.keyboard(0);
    await el.updateComplete;
    expect(dialog.style.bottom).toBe('');
    expect(dialog.classList.contains('lifted')).toBe(false);
    expect(panelOf(root).style.maxHeight).toBe('');
  });

  it('keeps its row in sight while the panel scrolls', async () => {
    let scrolled = false;
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() =>
      scrolled ? 535 : 310,
    );
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 310);
    const { el, root, type } = await open({ ...FRESH, anchor: { x: 150, y: 300 } });
    await type('textarea.title', 'Piano');
    expect(panelOf(root).classList.contains('scrolls')).toBe(false);
    scrolled = true;
    await grow(el, 310);
    expect(panelOf(root).classList.contains('scrolls')).toBe(true);

    // The row reaches across the panel's sides and the space under it and gives it back, so it
    // sits where it did, and stays at the panel's foot while the content scrolls under it.
    const css = (
      customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }
    ).styles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (selector: string) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const body = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
      return (body ?? '').replace(/\s+/g, ' ');
    };
    const foot = rule('.foot');
    expect(foot).toContain('position: sticky;');
    expect(foot).toContain('bottom: calc(-1 * var(--panel-end));');
    expect(foot).toContain('margin: -3px -14px calc(-1 * var(--panel-end));');
    expect(foot).toContain('padding: 6px 14px var(--panel-end);');
    // On a solid band: the content fades out above it, and none shows through it.
    expect(rule('.scrolls .foot')).toContain('background: var(--pop-solid);');
  });

  it('places it afresh when the screen turns, measured as it is drawn the new way', async () => {
    const width = window.innerWidth;
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    // A sheet spans the screen, so it is drawn shorter than beside a press.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.parentElement?.classList.contains('sheet') ? 250 : height;
    });
    const turn = async (el: Popover, to: number) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: to });
      window.dispatchEvent(new Event('resize'));
      await el.updateComplete;
      await el.updateComplete;
    };
    const { el, root } = await open({ ...FRESH, anchor: { x: 150, y: 300 } });
    expect(top(root)).toBe(300 - 155);

    await turn(el, 390);
    expect(dialogOf(root).classList.contains('sheet')).toBe(true);
    expect(root.querySelector('.arrow')).toBeNull();

    await turn(el, width);
    expect(dialogOf(root).classList.contains('popover')).toBe(true);
    // As it opens beside the press at 310 pixels, not at the sheet's 250.
    expect(top(root)).toBe(300 - 155);
    expect(top(root) + arrowTop(root)).toBe(300);
  });

  it('reads an on-screen keyboard only while a field has the focus', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    const viewport = fakeViewport();
    const { el, root } = await open({ ...FRESH, anchor: { x: 100, y: 700 } });
    const dialog = dialogOf(root);
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.focus();
    viewport.keyboard(300);
    await el.updateComplete;
    expect(dialog.style.bottom).toBe('300px');

    // The keyboard goes with the focus, while the browser still reports its room, as some do.
    title.blur();
    await vi.waitFor(() => expect(dialog.style.bottom).toBe(''));
    expect(dialog.classList.contains('lifted')).toBe(false);
    expect(panelOf(root).style.maxHeight).toBe('');
  });

  it('does not count a list or a date as typing, which open pickers of their own', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    const viewport = fakeViewport();
    const { el, root } = await open({ ...FRESH, anchor: { x: 100, y: 700 } });
    const dialog = dialogOf(root);
    root.querySelector<HTMLTextAreaElement>('textarea.title')!.focus();
    viewport.keyboard(300);
    await el.updateComplete;
    expect(dialog.style.bottom).toBe('300px');

    // From the title to the calendar list, while the browser still reports the keyboard's room.
    const list = choiceAt(root, '.cell.calendar')!.trigger;
    list.focus();
    try {
      await vi.waitFor(() => expect(dialog.style.bottom).toBe(''));
    } finally {
      // happy-dom goes on pointing at a focused list once it is removed, and trips on it later.
      list.blur();
    }
  });

  it('keeps a sheet within what is in sight where nothing covers its foot', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    const viewport = fakeViewport();
    const { el, root } = await open({ ...FRESH, anchor: { x: 100, y: 700 } });
    root.querySelector<HTMLTextAreaElement>('textarea.title')!.focus();
    // Scrolled down to the foot of the page with the keyboard up: the top is out of sight.
    viewport.keyboard(0, 300);
    await el.updateComplete;
    expect(dialogOf(root).style.bottom).toBe('');
    const room = window.innerHeight - 300 - 12;
    expect(panelOf(root).style.maxHeight).toBe(`${Math.min(window.innerHeight * 0.85, room)}px`);
  });

  it('places what it is handed while still open afresh, for its own press', async () => {
    // A new event, opened by mouse, starts in its title.
    const { el, root } = await open({ ...FRESH, anchor: { x: 150, y: window.innerHeight - 40 } });
    expect(top(root)).toBe(window.innerHeight - 12 - 310);
    expect(root.activeElement).toBe(root.querySelector('textarea.title'));
    // Home Assistant reuses the element for the next event, as while a save is under way.
    el.showDialog({
      mode: 'event',
      calendarId: ANNA.id,
      entry: { ...SWIM, summary: 'Piano', uid: 'u-piano' },
      display: { title: 'Piano', location: '', description: '' },
      canEdit: true,
      canDelete: true,
      calendars: [ANNA],
      language: 'en',
      hour24: true,
      dark: false,
      anchor: { x: 150, y: 300 },
      updated: () => undefined,
    });
    await el.updateComplete;
    await el.updateComplete;
    expect(dialogOf(root).style.visibility).toBe('');
    expect(top(root)).toBe(300 - 155);
    expect(top(root) + arrowTop(root)).toBe(300);
    // With focus where an event's popover starts, as it does on opening.
    await el.updateComplete;
    expect(root.activeElement).toBe(root.querySelector('h2#popover-title'));
  });

  it('moves an event it shows up too, once it grows past the foot of the screen', async () => {
    const y = window.innerHeight - 40;
    const { el, root } = await open({ anchor: { x: 150, y } });
    expect(top(root)).toBe(window.innerHeight - 12 - 310);
    // Its map has loaded under it.
    await grow(el, 440);
    expect(top(root)).toBe(window.innerHeight - 12 - 440);
    expect(top(root) + arrowTop(root)).toBe(y);
  });

  it('places nothing once it is gone, though the screen turned just before', async () => {
    const width = window.innerWidth;
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    });
    const { el } = await open({ ...FRESH, anchor: { x: 150, y: 300 } });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    window.dispatchEvent(new Event('resize'));
    el.remove();
    await el.updateComplete;
    await el.updateComplete;
    expect(FakeResizeObserver.live.size).toBe(0);
  });

  it('stops watching once it has closed', async () => {
    const viewport = fakeViewport();
    const { el } = await open({ ...FRESH, anchor: { x: 150, y: 300 } });
    // The panel's place, and what may scroll in it: its body and its calendar menu (`edge-fade.ts`).
    expect(FakeResizeObserver.live.size).toBe(3);
    expect(viewport.listening()).toBe(2);
    expect(el.closeDialog()).toBe(true);
    // Once it has played its way out.
    await vi.waitFor(() => expect(FakeResizeObserver.live.size).toBe(0));
    expect(viewport.listening()).toBe(0);
  });
});

describe('the page behind', () => {
  // The shell holds the page still for every panel on it: the search panel's tests try each
  // gesture, and these only that the popover has it too.
  function wheel(target: EventTarget): boolean {
    const event = new WheelEvent('wheel', {
      bubbles: true,
      composed: true,
      cancelable: true,
      deltaY: 120,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('does not scroll while the popover is open, and scrolls again once it has closed', async () => {
    const { el, root, closed } = await open({});
    const dialog = root.querySelector('dialog')!;

    expect(wheel(dialog)).toBe(true);
    expect(wheel(document.body)).toBe(true);
    expect(key(root.querySelector('h2#popover-title')!, 'PageDown')).toBe(true);
    expect(key(root.querySelector('h2#popover-title')!, ' ')).toBe(true);

    // Home Assistant hears it has closed at once, while it is still playing its way out: the
    // modal is open until then, and the page stays still with it.
    el.closeDialog();
    expect(closed).toHaveBeenCalled();
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    expect(wheel(document.body)).toBe(false);
    expect(key(document.body, 'PageDown')).toBe(false);
  });

  /** A key pressed on an element, and whether the popover stopped it scrolling the page. */
  function key(target: EventTarget, name: string): boolean {
    const event = new KeyboardEvent('keydown', {
      key: name,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('leaves each of its controls the keys it takes, and stops the page under the rest', async () => {
    const { root, press } = await open({});
    await press(root.querySelector('button.time')!);
    const toggle = root.querySelector<HTMLInputElement>('input.switch')!;
    const date = root.querySelector<HTMLButtonElement>('.date-field')!;
    const time = root.querySelector<HTMLInputElement>('input[type="time"]')!;
    const choice = choiceAt(root, '[aria-controls="event-repeat-menu-list"]')!.trigger;

    // A switch, a date and a choice's button take Space, and nothing that pages.
    for (const control of [toggle, date, choice]) {
      expect(key(control, ' ')).toBe(false);
      expect(key(control, 'PageDown')).toBe(true);
      expect(key(control, 'End')).toBe(true);
    }
    expect(key(toggle, 'ArrowDown')).toBe(true);
    // The browser's time input still takes them all, to change its value.
    for (const name of [' ', 'ArrowDown', 'PageDown', 'End']) {
      expect(key(time, name)).toBe(false);
    }
  });

  it('leaves the arrows that move the choice to a repeating event’s answers', async () => {
    const { button, press, answers } = await open({ entry: WEEKLY });
    await press(button('Delete'));
    const { input } = answers()[0];
    for (const name of ['ArrowDown', 'ArrowUp', ' ']) expect(key(input, name)).toBe(false);
    for (const name of ['PageDown', 'End']) expect(key(input, name)).toBe(true);
  });

  it('stops the page under the keys its title cannot use, as under a one-line field', async () => {
    // Backlog item 472: the title is a field of several lines that grows rather than scrolls, so
    // it has nothing of its own to page through; Chromium and WebKit scrolled the page under it
    // on Page Down, and on End with the caret already at the end, as under a one-line field.
    const { root } = await open({});
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    const end = title.value.length;
    expect(end).toBeGreaterThan(0);
    title.setSelectionRange(end, end);
    expect(key(title, 'PageDown')).toBe(true);
    expect(key(title, 'PageUp')).toBe(true);
    expect(key(title, 'End')).toBe(true);
    // Keys that still move its caret, or type, are its own.
    for (const name of ['Home', 'ArrowDown', 'ArrowUp', ' ']) expect(key(title, name)).toBe(false);
    title.setSelectionRange(0, 0);
    expect(key(title, 'Home')).toBe(true);
    expect(key(title, 'End')).toBe(false);
    // Text that scrolls takes them all, to scroll it.
    Object.defineProperty(title, 'scrollHeight', { configurable: true, get: () => 400 });
    Object.defineProperty(title, 'clientHeight', { configurable: true, get: () => 200 });
    for (const name of ['PageDown', 'PageUp', 'Home', 'End']) expect(key(title, name)).toBe(false);
  });
});

describe('lists of choices', () => {
  // Every choice opens the card's own menu (backlog item 843), never the browser's select list,
  // which drew as the system's beside the card's menus. Over the panel its surface is the
  // palette's own, opaque, whichever scheme the panel sets.
  const css = () =>
    (
      customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }
    ).styles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = () =>
    [...css().matchAll(/(?<=^|[{}])\s*([^{}]+?)\s*\{([^{}]*)\}/g)].map(([, selector, body]) => ({
      selector,
      body: body.replace(/\s+/g, ' ').trim(),
    }));

  it('paints the menu on an opaque surface of the scheme the panel sets', () => {
    const surface = (selector: string) =>
      rules()
        .find((rule) => rule.selector === selector)
        ?.body.match(/--choice-menu-surface: ([^;]+);/)?.[1];
    expect([surface('.light .choice-menu'), surface('.dark .choice-menu')]).toEqual([
      '#fff',
      '#2c2c2e',
    ]);
    expect(rules().some((rule) => /(^|[\s,>])(option|select)\b/.test(rule.selector))).toBe(false);
  });

  it('opens the menu for the calendar and every repeat choice, and draws no select', async () => {
    const { root, press } = await open({ calendars: [BEN, ANNA] });
    await press(root.querySelector('button.time')!);
    choose(root, '[aria-controls="event-repeat-menu-list"]', 'weekly');
    await press(root.querySelector('button.time') ?? root.querySelector('.cell.time')!);
    expect(root.querySelector('select')).toBeNull();
    const menus = [...root.querySelectorAll('dialog.choice-menu')].map((menu) => menu.id);
    expect(menus).toEqual(
      expect.arrayContaining(['event-calendar-menu', 'event-repeat-menu', 'event-repeat-end-menu']),
    );
    expect(choiceAt(root, '.cell.calendar')!.keys).toEqual(['calendar.ben', 'calendar.anna']);
  });
});

describe('field tiles', () => {
  // Every field tile is one height (backlog item 843): a value, a choice or a switch. Read from the
  // stylesheets' text, since happy-dom lays nothing out; the browser measures 44px for each.
  const flat = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

  it('holds a field row to 44px with the cell’s padding, and its words to one line', () => {
    const popover = flat(
      (customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }).styles
        .cssText,
    );
    expect(popover).toContain('.cell.field { min-block-size: 44px; }');
    expect(popover).toMatch(/\.cell \{[^}]*padding: 10px 14px;/);
    // A long name is cut short rather than growing the tile.
    expect(popover).toMatch(
      /\.cell\.field:not\(\.merged, \.time\) > \.field-value > span:last-child:not\(\.dot\) \{[^}]*text-overflow: ellipsis;/,
    );
  });
});

describe('the words that step back', () => {
  // A field's label ("Due date", "Start"), a prompt in an empty field ("Notes", "Add to-do") and a
  // tag read in the shell's --dim-text, never in --dim, which a word read 2.5:1 in on a light
  // panel's field. Read from the stylesheet's text: happy-dom computes no translucent ink.
  const sheet = () =>
    declarations(
      (customElements.get(EVENT_POPOVER_TAG) as unknown as { styles: { cssText: string } }).styles
        .cssText,
    );
  const last = (selector: string, property: string) =>
    sheet()
      .filter((d) => d.at.length === 0 && d.selectors.includes(selector) && d.property === property)
      .sort((x, y) => y.index - x.index)[0]?.value;
  type Rgba = [number, number, number, number];
  const rgba = (ink: string): Rgba =>
    /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(ink)!.slice(1).map(Number) as Rgba;
  const over = ([r, g, b, a]: Rgba, under: number[]) =>
    [r, g, b].map((part, i) => part * a + under[i] * (1 - a));
  const luminance = (rgb: number[]) =>
    rgb
      .map((value) => value / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: number[], b: number[]) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };

  it('writes every prompt and tag in --dim-text, a label in the text’s ink, and keeps --dim for marks', () => {
    const words = sheet().filter((d) => d.property === 'color' && /var\(--dim/.test(d.value));
    expect(words.map((d) => `${d.selectors.join(', ')} | ${d.value}`)).toEqual([
      // A menu's option that cannot be picked (choice-menu.ts).
      ".choice-option[aria-disabled='true'] | var(--dim-text, var(--secondary-text-color))",
      '.title::placeholder, input::placeholder, textarea::placeholder, .dim | var(--dim-text)',
      '.badge | var(--dim-text)',
      'button.done | var(--dim-text)',
      '.btn.words.cancel | var(--dim-text)',
      '.returning | var(--dim-text)',
    ]);
    expect(last('.grabber::after', 'background')).toBe('var(--dim)');
  });

  it('reads at 4.5:1 on a field and on the glass, blurred or not, over the default themes', () => {
    // What lies behind the glass: any gray under a light panel; under a dark one the default dark
    // dashboard's page and card, and up to a mid-gray, which a blur averages a bright picture to.
    const behind = { '.light': [0, 64, 128, 192, 250, 255], '.dark': [17, 28, 64, 96, 128] };
    for (const [scheme, pages] of Object.entries(behind)) {
      const glass = rgba(last(scheme, '--pop-bg')!);
      const cell = rgba(last(scheme, '--cell')!);
      const ink = rgba(last(scheme, '--dim-text')!);
      const text = rgba(last(scheme, '--text')!);
      const hover = rgba(last(scheme, '--cell-hover')!);
      const button = rgba(last(scheme, '--button')!);
      for (const page of pages) {
        const pane = over(glass, [page, page, page]);
        // A blank due date or time: a prompt in a field of its own fill, in a cell under the
        // pointer, over the default dashboards' page and card.
        const blank = [17, 28, 250, 255].includes(page)
          ? [over(button, over(hover, pane)), over(button, over(cell, pane))]
          : [];
        for (const ground of [over(cell, pane), pane, ...blank]) {
          expect(ratio(over(ink, ground), ground)).toBeGreaterThanOrEqual(4.5);
          // A step below the panel's own text, so a label still reads as one.
          expect(ratio(over(ink, ground), ground)).toBeLessThan(ratio(over(text, ground), ground));
        }
      }
    }
  });
  // A destructive answer is a solid red pill with white text (backlog item 758), the same in light
  // and dark, and the pointer and a press lay black over it. The error line keeps its words as text
  // in a red read here on its own tint. Worked out from the stylesheet's own numbers.
  const hex = (value: string | undefined) =>
    [1, 3, 5].map((i) => parseInt(value!.slice(i, i + 2), 16));
  const alphaOf = (value: string) => Number(/rgba\(0, 0, 0, ([\d.]+)\)/.exec(value)![1]);
  const dangerButton = (property: string) =>
    sheet()
      .filter(
        (d) =>
          d.at.length === 0 && d.selectors.join(', ') === '.btn.danger' && d.property === property,
      )
      .map((d) => flatten(d.value));
  const flatten = (value: string) => value.replace(/\s+/g, ' ').trim();

  it('draws a destructive answer as white words on a solid red that reads at 4.5:1 at rest, under the pointer and pressed', () => {
    expect(dangerButton('background-color')).toEqual(['#c62828']);
    expect(dangerButton('color')).toEqual(['#fff']);
    const fill = hex('#c62828');
    const white = [255, 255, 255];
    expect(ratio(white, fill)).toBeGreaterThanOrEqual(4.5);
    for (const property of ['--danger-hover', '--danger-press']) {
      const [value] = dangerButton(property);
      const black = alphaOf(value);
      expect(black).toBeGreaterThan(0);
      // Black laid over the fill only deepens it, so the white words gain contrast.
      const stepped = fill.map((c) => c * (1 - black));
      expect(ratio(white, stepped)).toBeGreaterThan(ratio(white, fill));
    }
  });

  it('keeps the error line’s red readable on its own tint, in both schemes', () => {
    const reds = { '.light': '#b00000', '.dark': '#ff7e6e' } as const;
    for (const scheme of ['.light', '.dark'] as const) {
      const [value] = sheet()
        .filter((d) => d.at.length === 0 && d.selectors.join(', ') === scheme)
        .filter((d) => d.property === '--danger')
        .map((d) => d.value)
        .slice(-1);
      expect(value).toBe(reds[scheme]);
      const red = hex(value);
      const tint = Number(/var\(--danger\) (\d+)%/.exec(last('.error', 'background')!)![1]) / 100;
      const glass = rgba(last(scheme, '--pop-bg')!);
      // The pages the default dashboards draw behind the glass: a fixed red cannot also read
      // over every mid-gray, which the destructive answers no longer need, being solid pills.
      const pages = scheme === '.light' ? [250, 255] : [17, 28];
      for (const page of pages) {
        const pane = over(glass, [page, page, page]);
        const tinted = pane.map((c, i) => red[i] * tint + c * (1 - tint));
        expect(ratio(red, tinted)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('on a pinch-zoomed page (backlog item 859)', () => {
  // A 1280 × 800 window magnified 2.5 times: 512 × 320 of it in sight, from (355, 274).
  const ZOOM = { width: 1280, height: 800, scale: 2.5, left: 355, top: 274 };
  const placed = (root: ShadowRoot) => ({
    dialog: root.querySelector('dialog')!.getAttribute('style'),
    className: root.querySelector('dialog')!.className,
    maxHeight: root.querySelector<HTMLElement>('.panel')!.style.maxHeight,
    arrow: root.querySelector('.arrow')?.className ?? null,
  });

  beforeEach(() => {
    // happy-dom lays nothing out; the panel is given the height a browser would measure.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A press at a point of the page, in client coordinates as each browser measures them. */
  const press = (webkit: boolean, x: number, y: number, at = ZOOM) =>
    webkit ? { x: x - at.left, y: y - at.top } : { x, y };

  for (const webkit of [false, true]) {
    it(`opens beside the press inside the part in sight, as ${webkit ? 'Safari' : 'Chrome'} reports it`, async () => {
      fakePinch({ ...ZOOM, webkit });
      const { root } = await open({ anchor: press(webkit, 400, 300) });
      // Not a sheet, however small Safari says the window is, and no taller than what is in sight.
      expect(placed(root)).toEqual({
        dialog: 'left:410px;top:286px;',
        className: 'light popover',
        maxHeight: '296px',
        arrow: 'arrow left',
      });
    });
  }

  it('follows the part in sight as a pinch moves it, and comes back beside the press', async () => {
    const viewport = fakePinch({ ...ZOOM, webkit: true });
    const { el, root } = await open({ anchor: press(true, 400, 300) });

    // Client coordinates move with the pan in Safari; where the panel opened beside does not.
    viewport.pan(555, 274);
    await el.updateComplete;
    expect(placed(root)).toMatchObject({ dialog: 'left:567px;top:286px;', arrow: null });

    viewport.pan(355, 274);
    await el.updateComplete;
    expect(placed(root)).toMatchObject({ dialog: 'left:410px;top:286px;', arrow: 'arrow left' });
  });

  it('stays a panel on a tablet, where Safari would report a phone', async () => {
    const tablet = { width: 820, height: 1180, scale: 2, left: 200, top: 300 };
    fakePinch({ ...tablet, webkit: true });
    const { root } = await open({ anchor: press(true, 300, 500, tablet) });
    // Neither side of the press has room in the 410 pixels in sight: in the middle of them.
    expect(placed(root)).toEqual({
      dialog: 'left:235px;top:312px;',
      className: 'light popover',
      maxHeight: '566px',
      arrow: null,
    });
  });

  it('stands a sheet at the foot of the part in sight, and lowers it as the pinch lets go', async () => {
    const viewport = fakePinch({
      width: 390,
      height: 844,
      scale: 2,
      left: 100,
      top: 200,
      webkit: true,
    });
    const { el, root } = await open({ anchor: { x: 150, y: 300 } });
    // 422 pixels in sight from 200 down: its foot stands 844 - 622 above the screen's. Drawn at
    // the screen's foot all the same, it keeps the strip a phone keeps clear there.
    expect(placed(root)).toEqual({
      dialog: 'bottom:222px;',
      className: 'light sheet',
      maxHeight: '410px',
      arrow: null,
    });

    viewport.zoom(1, 0, 0);
    await el.updateComplete;
    expect(placed(root)).toEqual({
      dialog: '',
      className: 'light sheet',
      maxHeight: '',
      arrow: null,
    });
  });

  it('stays a panel where a scrollbar leaves the page just under a sheet’s width', async () => {
    // Safari with a scrollbar that takes room: 610 wide with it, 595 without.
    const narrow = { width: 610, height: 800, scale: 2, left: 100, top: 100, scrollbar: 15 };
    fakePinch({ ...narrow, webkit: true });
    const { root } = await open({ anchor: press(true, 150, 200, narrow) });
    expect(placed(root).className).toBe('light popover');
  });

  it('keeps its form through a pinch where Safari’s media queries leave its scrollbar out', async () => {
    // 610 wide with a scrollbar that takes 15; WebKit's media queries measure 595.
    const viewport = fakePinch({
      width: 610,
      height: 800,
      scale: 1,
      left: 0,
      top: 0,
      scrollbar: 15,
      media: 595,
      webkit: true,
    });
    const { el, root } = await open({ anchor: { x: 150, y: 200 } });
    expect(placed(root).className).toBe('light popover');

    // Step by step, as a pinch goes: Safari's window narrows with every step.
    for (const scale of [1.005, 1.5, 2]) {
      viewport.zoom(scale, 100, 100);
      await el.updateComplete;
      await el.updateComplete;
      expect(placed(root).className).toBe('light popover');
    }

    viewport.zoom(1, 0, 0);
    await el.updateComplete;
    await el.updateComplete;
    expect(placed(root).className).toBe('light popover');
  });

  it('opens where its press is now once the page has scrolled under a pinch', async () => {
    const viewport = fakePinch({ ...ZOOM, webkit: true });
    const { el, root } = await open({ anchor: press(true, 400, 300) });
    const popover = el as unknown as { _anchorNow(): { x: number; y: number } };

    // A pan moves Safari's client coordinates; a press handed on is where it is now.
    viewport.pan(455, 274);
    expect(popover._anchorNow()).toMatchObject({ x: 400 - 455, y: 300 - 274 });

    // The page scrolls 100 down under the pinch, which then lets go: the press is 100 higher.
    viewport.pan(355, 274);
    viewport.scrollPage(0, 100);
    await el.updateComplete;
    viewport.zoom(1, 0, 0);
    await el.updateComplete;
    await el.updateComplete;
    expect(placed(root)).toMatchObject({ dialog: 'left:410px;top:12px;', arrow: 'arrow left' });
  });

  it('follows its press once it has been through a pinch, though it opened at rest', async () => {
    const viewport = fakePinch({ ...ZOOM, scale: 1, left: 0, top: 0 });
    const { el, root } = await open({ anchor: { x: 400, y: 300 } });
    viewport.zoom(2.5, 355, 274);
    await el.updateComplete;
    viewport.scrollPage(0, 100);
    await el.updateComplete;
    viewport.zoom(1, 0, 0);
    await el.updateComplete;
    await el.updateComplete;
    expect(placed(root)).toMatchObject({ dialog: 'left:410px;top:12px;' });
  });

  it('places itself afresh as a pinch starts and as it ends', async () => {
    const viewport = fakePinch({ ...ZOOM, scale: 1, left: 0, top: 0, webkit: true });
    const { el, root } = await open({ anchor: { x: 400, y: 300 } });
    const atRest = placed(root);
    expect(atRest).toMatchObject({ dialog: 'left:410px;top:100px;', arrow: 'arrow left' });

    viewport.zoom(2.5, 355, 274);
    await el.updateComplete;
    await el.updateComplete;
    expect(placed(root)).toMatchObject({ dialog: 'left:410px;top:286px;', maxHeight: '296px' });

    viewport.zoom(1, 0, 0);
    await el.updateComplete;
    await el.updateComplete;
    expect(placed(root)).toEqual(atRest);
  });

  it('is placed at rest exactly as without a visual viewport', async () => {
    const sizes = { width: window.innerWidth, height: window.innerHeight };
    onTestFinished(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: sizes.width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: sizes.height });
    });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    // Its right side fits a 1280 window and not the 1265 its root leaves beside a scrollbar.
    const anchor = { x: 400, y: 700, rect: { left: 380, right: 912, top: 690, bottom: 710 } };
    const before = placed((await open({ anchor })).root);
    document.body.innerHTML = '';

    // A scale of 1, a root narrower by a scrollbar, and offsets no page at rest has: none is read.
    const viewport = fakePinch({ ...ZOOM, scale: 1, scrollbar: 15, webkit: true });
    viewport.offsetLeft = 355;
    viewport.offsetTop = 274;
    expect(placed((await open({ anchor })).root)).toEqual(before);
    expect(before.dialog).toBe('left:922px;top:388px;');
  });
});

describe('a change of the time zone (backlog item 900)', () => {
  // The fields hold wall times read in the zone the popover opened in; saved in another they
  // would move the event.
  afterEach(() => {
    Zone.use(undefined);
  });

  it('closes without writing while it asks which occurrences to change', async () => {
    const { el, root, type, writes, closed } = await open({ entry: WEEKLY });
    await type('textarea.title', 'Swim lesson');
    expect(save(el)).toBe(false);
    await el.updateComplete;
    expect(root.querySelector('.ask')).not.toBeNull();

    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toEqual([]);
  });

  it('lets a write under way finish, then closes rather than offer its fields again', async () => {
    let fail!: (reason: unknown) => void;
    const { el, type, writes, closed } = await open(
      {},
      { write: () => new Promise((_resolve, reject) => (fail = reject)) },
    );
    await type('textarea.title', 'Swim lesson');
    save(el);
    await asked();
    expect(writes()).toHaveLength(1);

    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    await el.updateComplete;
    expect(closed).not.toHaveBeenCalled();

    fail({ message: 'Not found' });
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect(writes()).toHaveLength(1);
  });

  it('opens again undisturbed after the zone moved while it was closed', async () => {
    const { el, closed } = await open({});
    el.closeDialog();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    el.showDialog({
      mode: 'event',
      calendarId: BEN.id,
      entry: SWIM,
      display: { title: 'Swim', location: SWIM.location, description: SWIM.description },
      canEdit: true,
      canDelete: true,
      color: BEN.color,
      calendars: [BEN],
      language: 'en',
      hour24: true,
      dark: false,
      updated: () => undefined,
    });
    await el.updateComplete;
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(closed).toHaveBeenCalledTimes(1);
    expect((el as unknown as { _params?: unknown })._params).toBeDefined();
  });
});

describe('a panel in another language than its page', () => {
  afterEach(() => document.documentElement.removeAttribute('lang'));

  it.each([
    ['the page’s, being the event’s title', {}, 'en'],
    ['its own, being no title', { mode: 'new', entry: undefined, display: undefined }, 'de'],
  ] as const)('is named in %s', async (_name, params, named) => {
    document.documentElement.lang = 'en';
    const { root } = await open({ language: 'de', ...params });
    expect(
      ['dialog', '#popover-title'].map((each) => root.querySelector(each)!.getAttribute('lang')),
    ).toEqual(['de', named]);
  });
});

describe('the line breaks a field turns into its own (`keepLineBreaks`)', () => {
  it.each([
    // stored, before the change, in the field after it
    ['a\r\nb\r\nc', 'a\r\nb\r\nc', 'a\nbZ\nc', 'a\r\nbZ\r\nc'],
    // Taken out and back, it is as stored again, alone or beside another change.
    ['a\r\nb\r\nc', 'ab\r\nc', 'a\nb\nc', 'a\r\nb\r\nc'],
    ['a\r\nb\r\nc', 'ab\r\ncZ', 'a\nb\ncZ', 'a\r\nb\r\ncZ'],
    ['a\r\nb\rc\nd', 'ab\rc\nd', 'a\nb\nc\nd', 'a\r\nb\rc\nd'],
    ['a\r\nb\rc\nd', 'a\r\nb\rc\nd', 'Za\nb\nc\nd', 'Za\r\nb\rc\nd'],
    ['a\r\nb', 'a\r\nb', 'ab', 'ab'],
    ['a\r\nb', 'a\r\nb', '', ''],
    ['a\nb', 'a\nb', 'a\nbZ', 'a\nbZ'],
    ['', 'a', 'a\nb', 'a\nb'],
  ])('stores %j, %j and then %j as %j', (stored, was, typed, kept) => {
    expect(keepLineBreaks(stored, was, typed)).toBe(kept);
  });
});

describe('the place in a field a place in its text means (`placeInField`)', () => {
  const AT = '|';
  it.each([
    ['one |two', 'one two', 'one |two'],
    ['one\r\n|two', 'one\ntwo', 'one\n|two'],
    ['one\r\ntw|o', 'one\ntwo', 'one\ntw|o'],
    // Read without its blanks around and its run of empty lines.
    ['|one', '\n\n  one', '\n\n  |one'],
    ['one\n\n|two', 'one\n\n\n\ntwo', 'one\n\n\n\n|two'],
    ['one\n|\ntwo', 'one\n\n\n\ntwo', 'one\n|\n\n\ntwo'],
    ['one|', 'one\n', 'one|\n'],
    ['one |', 'one ', 'one |'],
    // The field goes on, as with a year.
    ['Loves cake|', 'Loves cake\nYEAR=1986', 'Loves cake|\nYEAR=1986'],
    ['|', '', '|'],
  ])('%j in %j is %j', (shown, field, place) => {
    const at = placeInField(shown.replace(AT, ''), shown.indexOf(AT), field)!;
    expect(`${field.slice(0, at)}|${field.slice(at)}`).toBe(place);
  });

  it('is none where the letters differ', () => {
    expect(placeInField('Bring the ladder', 3, 'Bring the <b>ladder</b>')).toBeUndefined();
  });
});

describe('editing a text in its field (`editAt`)', () => {
  it('leaves the lines where they were, unless the one pressed would be out of sight', () => {
    const field = document.createElement('textarea');
    field.value = 'Line\n'.repeat(20);
    document.body.append(field);
    Object.defineProperty(field, 'clientHeight', { value: 60 });
    // As a browser does, which brings the caret into sight.
    const focus = () => (field.scrollTop = 50);
    const scrolled = (top: number, pressed: number) => {
      editAt(field, 7, focus, { top, pressed });
      return [field.selectionStart, field.scrollTop];
    };
    expect(scrolled(30, 40)).toEqual([7, 30]);
    // The text was taller than its field.
    expect(scrolled(0, 100)).toEqual([7, 50]);
  });
});
