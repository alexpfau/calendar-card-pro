/**
 * Every write knows what it belongs to: the card, one calendar entry, or one toolbar button
 * (backlog item 307).
 *
 * The editor used to name a calendar's or a button's form by its place in the list, captured when
 * the form was drawn, and drew the calendars' panels by place. A removal above an entry then handed
 * its panel, and the listener on it, to the entry after it, so an edit could land on the wrong
 * calendar; and a form wrote back everything it held, so one drawn before another write could undo
 * it. Now each entry and button carries a key the editor keeps beside the list, an entry's page and
 * a button's panel are drawn by that key, and a change writes only what moved in the form that sent
 * it, over the owner as it stands when the change arrives (`write-frames.ts`). A profile row's
 * Remove takes its row, and the strip it was pressed on, with it, so Remove puts focus back itself.
 * Since the card holds its calendars under profiles (backlog item 821), an entry's own actions are
 * on its page's ⋮ and a whole profile's on its row's, and every write is the profile shape.
 * A configuration from outside the editor used to hand the keys out by place again, so a page left
 * open across it could show, and a late edit from it write to, another calendar, and a button's row
 * another button. One that changes the calendars at all now gives every entry a new key, and one
 * that changes the toolbar's buttons every button, so every key retires with its page or its row.
 *
 * Each test fails with a defect it exists for planted, against an unmutated control: the pages and
 * panels drawn by place, an owner resolved by the index it had when drawn (for a change sent before
 * the next render, too), one baseline shared by every change, a baseline frozen when first drawn or
 * never reset by a render, an action compared as the same object rather than an equal one, a
 * changed action merged into the one it replaces, a change written alone through `writeEntity`,
 * a moved calendar taking a new key, a key leaking into the configuration, focus left nowhere
 * after Remove, or moved where it was not, and on a change from outside to the calendars or the
 * buttons, a key kept by place, by calendar, by content or by content read loosely, or retired
 * where nothing changed. They read what reached Home Assistant whole, keys and all.
 */

import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  type FormElement,
  type MountedEditor,
  button,
  changeField,
  editLayout,
  emitChange,
  entry,
  formOf,
  goEntry,
  goOverview,
  keysOf,
  lastPages as lastConfig,
  mountEditor,
  openPageOf,
  openPanels,
  storedEntries,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as Buttons from '../src/rendering/editor/buttons';
import type { HaFormSchema } from '../src/rendering/editor/ha-form';
import { toWorking } from '../src/rendering/editor/profiles';
import { buildToolbarButtonSchema } from '../src/rendering/editor/schemas/card';
import * as WriteFrames from '../src/rendering/editor/write-frames';

const VERSION = Config.CURRENT_CONFIG_VERSION;
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const LEO = 'calendar.leo';
const HOME = { icon: 'mdi:home', name: 'Home', tap_action: { action: 'navigate' } };
const LIGHTS = {
  icon: 'mdi:lightbulb',
  name: 'Lights',
  entity: 'light.hall',
  tap_action: { action: 'toggle' },
};
const FAN = { icon: 'mdi:fan', name: 'Fan', entity: 'fan.attic', tap_action: { action: 'toggle' } };

/**
 * A card whose calendars sit under one profile, Family, in the profile shape the editor writes.
 *
 * @param calendars - The profile's calendars, as written
 * @returns The card's `profiles`
 */
function family(calendars: unknown[]): { profiles: unknown[] } {
  return { profiles: [{ id: 'family', calendars }] };
}

/** A card with one calendar, Anna's, under the one profile. */
const ONE = family([ANNA]);

/** The editor's way of writing a field as a control it draws itself does. */
interface FieldWriter {
  _writeFieldValue(owner: WriteFrames.WriteOwner, fieldId: string, value: unknown): void;
  _writeFieldValues(owner: WriteFrames.WriteOwner, values: Readonly<Record<string, unknown>>): void;
}

/**
 * Mounts the editor, and hands every configuration it reports back to it, as Home Assistant does.
 *
 * @param config - Options beside the configuration version
 * @returns The editor, and every configuration it reported since
 */
async function mount(config: Record<string, unknown>) {
  // Every setting a page can draw, so a page holds the forms these follow.
  const editor = await mountEditor({ config_version: VERSION, ...config }, { every: true });
  const reports: Array<Record<string, unknown>> = [];
  editor.addEventListener('config-changed', (event) => {
    const reported = (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config;
    reports.push(structuredClone(reported));
    editor.setConfig(structuredClone(reported));
  });
  return { editor, reports, writer: editor as unknown as FieldWriter };
}

/**
 * One of a toolbar button’s action buttons, by the key its row names and the words on it.
 *
 * @param editor - Editor element
 * @param kind - A button’s row
 * @param key - The owner's key
 * @param label - The words on the button
 * @returns The button
 */
function action(
  editor: EditorElement,
  kind: 'button',
  key: number,
  label: string,
): HTMLButtonElement {
  const panel = editor.shadowRoot?.querySelector(`.button-row[data-button-key="${key}"]`);
  const found = [...(panel?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (found === undefined) throw new Error(`No ${label} on the ${kind} keyed ${key}`);
  return found;
}

/**
 * Presses a button and waits for the editor to draw what it did.
 *
 * @param editor - Editor element
 * @param control - The button
 */
async function press(editor: EditorElement, control: HTMLButtonElement): Promise<void> {
  control.click();
  await editor.updateComplete;
}

/**
 * One button of an action strip, the strip opened from its ⋮ first where it is closed:
 * `profile:<id>` names a profile's row on the overview.
 *
 * @param editor - Editor element
 * @param row - The strip's row
 * @param id - The button: `up`, `down`, `duplicate` or `remove`
 * @returns The button
 */
async function stripAction(
  editor: EditorElement,
  row: string,
  id: string,
): Promise<HTMLButtonElement> {
  const root = editor.shadowRoot!;
  const find = () => root.querySelector<HTMLButtonElement>(`[data-focus="strip:${row}:${id}"]`);
  if (find() === null) {
    const more = root.querySelector<HTMLButtonElement>(`[data-focus="more:${row}"]`);
    if (more === null) throw new Error(`No ⋮ on the row ${row}`);
    await press(editor, more);
  }
  const found = find();
  if (found === null) throw new Error(`No ${id} on the strip of the row ${row}`);
  return found;
}

/**
 * The Remove at the foot of the open entry's page.
 *
 * @param editor - Editor element
 * @returns The button
 */
function footRemove(editor: EditorElement): HTMLButtonElement {
  const found = editor.shadowRoot!.querySelector<HTMLButtonElement>('[data-focus="entry-remove"]');
  if (found === null) throw new Error('No Remove at the foot of the page');
  return found;
}

/**
 * Sends a change as `ha-form` itself does: it keeps the data it sends as its own, then sends it.
 * A second change before a render therefore carries the first, and every value the form was
 * drawn with, as the very objects it was drawn with.
 *
 * @param form - The form, as `formOf` found it
 * @param values - New values, by data key at the form's top level
 */
function sendAsHaForm(form: FormElement, values: Readonly<Record<string, unknown>>): void {
  form.data = { ...form.data, ...values };
  form.dispatchEvent(
    new CustomEvent('value-changed', {
      detail: { value: form.data },
      bubbles: true,
      composed: true,
    }),
  );
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("a card form's change", () => {
  it('lands in the workspace the form was drawn for, however late it arrives', async () => {
    const { editor, reports } = await mount({ ...ONE, view: 'grid' });
    await editLayout(editor, 'shared');
    await openPageOf(editor, 'events:event_font_size');
    const shared = formOf(editor, 'events:event_font_size')!;

    await editLayout(editor, 'grid');
    expect(formOf(editor, 'events:event_font_size')).not.toBe(shared);
    emitChange(shared, { 'events:event_font_size': '31px' });
    await editor.updateComplete;

    expect(reports).toEqual([
      { config_version: VERSION, ...ONE, view: 'time_grid', event_font_size: '31px' },
    ]);

    // The control: the form drawn for Grid writes the same field into Grid's own block.
    await changeField(editor, 'events:event_font_size', '33px');
    expect(lastConfig(editor)).toEqual({
      config_version: VERSION,
      ...ONE,
      view: 'grid',
      event_font_size: '31px',
      time_grid: { event_font_size: '33px' },
    });
  });
});

describe('the entry in the middle', () => {
  it('keeps its own form when the entry above it leaves, and writes to its own calendar', async () => {
    const { editor, reports } = await mount(
      family([
        { entity: ANNA, label: 'A' },
        { entity: BEN, label: 'B' },
        { entity: LEO, label: 'L' },
      ]),
    );
    await openPanels(editor);
    const [anna, ben, leo] = keysOf(editor, 'entry');
    const benForm = formOf(editor, 'calendar:label', entry(1))!;
    const leoForm = formOf(editor, 'calendar:label', entry(2))!;

    await goEntry(editor, anna);
    await press(editor, footRemove(editor));

    // Each page is drawn by its entry's key, and the harness holds the forms on it to that entry's
    // data: the first place's page is Ben's.
    expect(keysOf(editor, 'entry')).toEqual([ben, leo]);
    expect(formOf(editor, 'calendar:label', entry(0))).toBe(
      formOf(editor, 'calendar:label', entry({ key: ben })),
    );
    expect(valueOf(editor, 'calendar:label', entry({ key: ben }))).toBe('B');
    expect(valueOf(editor, 'calendar:label', entry({ key: leo }))).toBe('L');

    // The forms drawn before the removal still write to their own calendars.

    emitChange(benForm, { 'calendar:label': 'Ben' });
    emitChange(leoForm, { 'calendar:label': 'Leo' });
    await editor.updateComplete;

    expect(reports.slice(-2)).toEqual([
      {
        config_version: VERSION,
        ...family([
          { entity: BEN, label: 'Ben' },
          { entity: LEO, label: 'L' },
        ]),
      },
      {
        config_version: VERSION,
        ...family([
          { entity: BEN, label: 'Ben' },
          { entity: LEO, label: 'Leo' },
        ]),
      },
    ]);
  });

  it('finds the entries after it by key for changes sent before the removal is drawn', async () => {
    const { editor, reports } = await mount(
      family([
        { entity: ANNA, name: 'A' },
        { entity: BEN, name: 'B' },
        { entity: LEO, name: 'L' },
      ]),
    );
    await openPanels(editor);
    const [anna, ben, leo] = keysOf(editor, 'entry');
    const benForm = formOf(editor, 'calendar:name', entry(1))!;
    const leoForm = formOf(editor, 'calendar:name', entry(2))!;
    await goEntry(editor, anna);

    // Both changes arrive before the render the removal asks for, so nothing drawn since hands
    // either form a fresh listener: each finds its entry as the change arrives.
    footRemove(editor).click();
    emitChange(benForm, { 'calendar:name': 'Ben' });
    emitChange(leoForm, { 'calendar:name': 'Leo' });
    await editor.updateComplete;

    expect(reports).toEqual([
      {
        config_version: VERSION,
        ...family([
          { entity: BEN, name: 'B' },
          { entity: LEO, name: 'L' },
        ]),
      },
      {
        config_version: VERSION,
        ...family([
          { entity: BEN, name: 'Ben' },
          { entity: LEO, name: 'L' },
        ]),
      },
      {
        config_version: VERSION,
        ...family([
          { entity: BEN, name: 'Ben' },
          { entity: LEO, name: 'Leo' },
        ]),
      },
    ]);
    expect(keysOf(editor, 'entry')).toEqual([ben, leo]);
    expect(valueOf(editor, 'calendar:name', entry({ key: ben }))).toBe('Ben');
    expect(valueOf(editor, 'calendar:name', entry({ key: leo }))).toBe('Leo');
  });
});

describe('the button in the middle', () => {
  it('finds the buttons after it by key for changes sent before the removal is drawn', async () => {
    const { editor, reports } = await mount({
      ...ONE,
      toolbar: { show: true, buttons: [HOME, LIGHTS, FAN] },
    });
    // Card & Header, each button's panel open on it.
    for (const at of [0, 1, 2]) await openPageOf(editor, 'button:name', button(at));
    const [home, lights, fan] = keysOf(editor, 'button');
    const lightsForm = formOf(editor, 'button:name', button(1))!;
    const fanForm = formOf(editor, 'button:name', button(2))!;

    action(editor, 'button', home, 'Remove').click();
    emitChange(lightsForm, { 'button:name': 'Hall lights' });
    emitChange(fanForm, { 'button:name': 'Attic fan' });
    await editor.updateComplete;

    const toolbar = (buttons: unknown[]) => ({
      config_version: VERSION,
      ...ONE,
      toolbar: { show: true, buttons },
    });
    expect(reports).toEqual([
      toolbar([LIGHTS, FAN]),
      toolbar([{ ...LIGHTS, name: 'Hall lights' }, FAN]),
      toolbar([
        { ...LIGHTS, name: 'Hall lights' },
        { ...FAN, name: 'Attic fan' },
      ]),
    ]);
    expect(keysOf(editor, 'button')).toEqual([lights, fan]);
    expect(formOf(editor, 'button:name', button({ key: lights }))).toBe(lightsForm);
    expect(formOf(editor, 'button:name', button({ key: fan }))).toBe(fanForm);
  });
});

describe('the calendar list', () => {
  /**
   * Add Here on a profile's page, as its picker sends a pick: the calendar joins the profile as an
   * entry of its own.
   *
   * @param editor - Editor element
   * @param id - The profile's id
   * @param entity - The calendar picked
   */
  async function addHere(editor: EditorElement, id: string, entity: string): Promise<void> {
    await goOverview(editor);
    const root = editor.shadowRoot!;
    await press(editor, root.querySelector<HTMLButtonElement>(`[data-focus="profile-row:${id}"]`)!);
    const picker = root.querySelector('[data-focus="profile-picker"] ha-form');
    if (picker === null) throw new Error(`No Add Here on the page of ${id}`);
    picker.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { pick: entity } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
  }

  it.each([
    {
      path: 'Add Here on a profile’s page adds a calendar, which takes a new key',
      profiles: [{ id: 'family', calendars: [ANNA, BEN] }],
      act: async (editor: EditorElement) => addHere(editor, 'family', LEO),
      // Each place after by the place its entry had before, or -1 for a new one.
      from: [0, 1, -1],
    },
    {
      path: 'Remove on an entry’s page removes it, its key going with it',
      profiles: [{ id: 'family', calendars: [ANNA, BEN, LEO] }],
      act: async (editor: EditorElement, keys: number[]) => {
        await goEntry(editor, keys[1]);
        await press(editor, footRemove(editor));
      },
      from: [0, 2],
    },
    {
      path: 'Remove on a profile’s row removes it, its entries’ keys going with them',
      profiles: [
        { id: 'anna', calendars: [ANNA] },
        { id: 'ben', calendars: [BEN, { entity: LEO, label: 'L' }] },
        { id: 'leo', calendars: [LEO] },
      ],
      act: async (editor: EditorElement) =>
        press(editor, await stripAction(editor, 'profile:ben', 'remove')),
      from: [0, 3],
    },
    {
      path: 'Move Up on a profile’s row reorders profiles, each entry keeping its own key',
      profiles: [
        { id: 'anna', calendars: [ANNA] },
        { id: 'ben', calendars: [BEN] },
        { id: 'leo', calendars: [LEO] },
      ],
      act: async (editor: EditorElement) =>
        press(editor, await stripAction(editor, 'profile:leo', 'up')),
      from: [0, 2, 1],
    },
    {
      path: 'Move Down on a profile with two entries moves both, each keeping its own key',
      profiles: [
        { id: 'anna', calendars: [ANNA, { entity: ANNA, event_type: 'all_day' }] },
        { id: 'ben', calendars: [BEN] },
      ],
      act: async (editor: EditorElement) =>
        press(editor, await stripAction(editor, 'profile:anna', 'down')),
      from: [2, 0, 1],
    },
  ])('$path, and every entry left writes to its own calendar', async (row) => {
    const { editor, reports } = await mount({ profiles: row.profiles });
    const entities = row.profiles.flatMap((profile) => profile.calendars);
    await openPanels(editor);
    const keys = keysOf(editor, 'entry');
    // Blocklist, a text field in a form of its own: a color is the editor's own control now.
    const forms = keys.map((key) => formOf(editor, 'calendar:blocklist', entry({ key }))!);

    await row.act(editor, keys);
    await openPanels(editor);
    const after = keysOf(editor, 'entry');
    const moved = lastConfig(editor)!;
    const listed = storedEntries(moved);

    expect(after).toHaveLength(row.from.length);
    row.from.forEach((before, at) => {
      if (before < 0) expect(keys).not.toContain(after[at]);
      else {
        expect(after[at], `entry ${at}`).toBe(keys[before]);
        expect(listed[at], `entry ${at}`).toEqual(entities[before]);
        // The page drawn for the key is that entry's: the harness holds its forms to the entry
        // the key names, and fails where they hold another's.
        expect(formOf(editor, 'calendar:blocklist', entry({ key: after[at] }))).toBeDefined();
      }
    });

    // An edit in every entry's form, each from the form as it was drawn before the list moved,
    // where the entry had one.
    for (const [at, key] of after.entries()) {
      const form =
        forms[keys.indexOf(key)] ?? formOf(editor, 'calendar:blocklist', entry({ key }))!;
      emitChange(form, { 'calendar:blocklist': `Dentist ${at}` });
      await editor.updateComplete;
    }
    let at = 0;
    expect(reports[reports.length - 1]).toEqual({
      ...moved,
      profiles: (moved.profiles as Array<{ calendars: unknown[] }>).map((profile) => ({
        ...profile,
        calendars: profile.calendars.map((stored) => ({
          ...(typeof stored === 'string' ? { entity: stored } : (stored as object)),
          blocklist: `Dentist ${at++}`,
        })),
      })),
    });
  });

  it('keeps an entry’s page, its very forms, through a move of its calendar, and its edits its own', async () => {
    const { editor, reports } = await mount(family([ANNA, BEN, LEO]));
    const [anna, ben, leo] = keysOf(editor, 'entry');
    await openPageOf(editor, 'calendar:color', entry({ key: leo }));
    // Every setting open, so the page draws a form for each.
    await unfoldAll(editor);
    const page = () => editor.shadowRoot!.querySelectorAll('.entry-page ha-form');
    const forms = [...page()];
    const color = formOf(editor, 'calendar:color', entry({ key: leo }))!;
    expect(forms.length).toBeGreaterThan(5);

    // A move its page no longer offers (A34) but its profile's page, another tab or an undo can
    // make while it is open.
    (editor as unknown as { _moveCalendar(entity: string, to: number): void })._moveCalendar(
      LEO,
      0,
    );
    await editor.updateComplete;

    expect(keysOf(editor, 'entry')).toEqual([leo, anna, ben]);
    expect(lastConfig(editor)).toEqual({ config_version: VERSION, ...family([LEO, ANNA, BEN]) });
    expect([...page()]).toEqual(forms);
    expect(formOf(editor, 'calendar:color', entry(0))).toBe(color);

    emitChange(color, { 'calendar:color': '#000001' });
    await editor.updateComplete;
    // An entry's `color` is its events' title color, `event_color` under its profile.
    expect(reports[reports.length - 1]).toEqual({
      config_version: VERSION,
      ...family([{ entity: LEO, event_color: '#000001' }, ANNA, BEN]),
    });
  });
});

describe('a form drawn before another write', () => {
  it('writes only what it changed, keeping what the other write moved since', async () => {
    const { editor, reports } = await mount(
      family([
        { entity: ANNA, name: 'Old', blocklist: 'Dentist' },
        { entity: ANNA, label: 'Second' },
      ]),
    );
    await openPanels(editor);
    // Blocklist, a text field in a form of its own: a color is the editor's own control now.
    const first = formOf(editor, 'calendar:blocklist', entry(0))!;
    const second = formOf(editor, 'calendar:name', entry(1))!;
    expect(valueOf(editor, 'calendar:name', entry(0))).toBe('Old');

    // The calendar's name is the calendar's, so the second entry's form renames the first entry
    // too. Both changes arrive before a render hands the first form the new name.
    emitChange(second, { 'calendar:name': 'New' });
    emitChange(first, { 'calendar:blocklist': 'Gym' });
    await editor.updateComplete;

    expect(reports[reports.length - 1]).toEqual({
      config_version: VERSION,
      ...family([
        { entity: ANNA, name: 'New', blocklist: 'Gym' },
        { entity: ANNA, name: 'New', label: 'Second' },
      ]),
    });
  });

  it.each([
    { when: 'before a render hands it what it sent', render: false },
    { when: 'once a render has handed it what it sent', render: true },
  ])('writes a field returned to the value it was drawn with, $when', async ({ render }) => {
    const { editor, reports } = await mount(family([{ entity: ANNA, name: 'Old' }]));
    await openPageOf(editor, 'calendar:name', entry(0));
    const form: FormElement = formOf(editor, 'calendar:name', entry(0))!;

    emitChange(form, { 'calendar:name': 'New' });
    if (render) await editor.updateComplete;
    emitChange(form, { 'calendar:name': 'Old' });
    await editor.updateComplete;

    expect(reports).toEqual([
      { config_version: VERSION, ...family([{ entity: ANNA, name: 'New' }]) },
      { config_version: VERSION, ...family([{ entity: ANNA, name: 'Old' }]) },
    ]);
  });

  it('writes the value it was drawn with once a render has handed it what another wrote', async () => {
    const { editor, reports, writer } = await mount(
      family([
        { entity: ANNA, name: 'Old' },
        { entity: ANNA, label: 'Second' },
      ]),
    );
    // The first entry's page open, so a render reaches its form: the second entry renames the
    // calendar from outside it, as a control the editor draws itself writes.
    await openPageOf(editor, 'calendar:name', entry(0));
    const [, second] = keysOf(editor, 'entry');
    const first = formOf(editor, 'calendar:name', entry(0))!;

    writer._writeFieldValue({ kind: 'entry', key: second }, 'calendar:name', 'New');
    await editor.updateComplete;
    expect(formOf(editor, 'calendar:name', entry(0))).toBe(first);
    expect(first.data.name).toBe('New');
    expect(valueOf(editor, 'calendar:name', entry(0))).toBe('New');
    emitChange(first, { 'calendar:name': 'Old' });
    await editor.updateComplete;

    expect(reports[reports.length - 1]).toEqual({
      config_version: VERSION,
      ...family([
        { entity: ANNA, name: 'Old' },
        { entity: ANNA, name: 'Old', label: 'Second' },
      ]),
    });
  });

  it('keeps an action another write changed when the form sends its next change', async () => {
    const OLD = { action: 'navigate', navigation_path: '/old' };
    const NEW = { action: 'navigate', navigation_path: '/new' };
    const { editor, reports, writer } = await mount({
      ...ONE,
      toolbar: { show: true, buttons: [{ ...HOME, tap_action: OLD }] },
    });
    await openPageOf(editor, 'button:name', button(0));
    const [home] = keysOf(editor, 'button');
    const form = formOf(editor, 'button:name', button(0))!;

    // The form's second change carries the action it was drawn with, the same object, while what
    // the editor compares it with is its copy of the first change: equal, and not the same.
    sendAsHaForm(form, { name: 'Hall' });
    writer._writeFieldValue({ kind: 'button', key: home }, 'button:tap_action', NEW);
    sendAsHaForm(form, { name: 'Hallway' });
    await editor.updateComplete;

    const toolbar = (name: string, tapAction: object) => ({
      config_version: VERSION,
      ...ONE,
      toolbar: { show: true, buttons: [{ ...HOME, name, tap_action: tapAction }] },
    });
    expect(reports).toEqual([toolbar('Hall', OLD), toolbar('Hall', NEW), toolbar('Hallway', NEW)]);
  });
});

describe('a control the editor draws itself', () => {
  const ANNA_SET = {
    entity: ANNA,
    name: 'Anna',
    event_type: 'timed',
    blocklist: 'Private',
    allowlist: 'School',
    visibility: [{ condition: 'user', users: ['8a1c'] }],
    unknown_option: 'kept',
  };

  it("writes one calendar's field, keeping everything else the entry holds", async () => {
    const { editor, reports, writer } = await mount(family([BEN, ANNA_SET]));
    const [, anna] = keysOf(editor, 'entry');

    writer._writeFieldValue({ kind: 'entry', key: anna }, 'calendar:color', '#f00');
    await editor.updateComplete;

    expect(reports).toEqual([
      { config_version: VERSION, ...family([BEN, { ...ANNA_SET, event_color: '#f00' }]) },
    ]);
  });

  it("writes one button's field, keeping everything else the button holds", async () => {
    const { editor, reports, writer } = await mount({
      ...ONE,
      toolbar: { show: true, buttons: [HOME, { ...LIGHTS, unknown_option: 'kept' }] },
    });
    // The buttons' keys are made as the Card & Header panel first draws them.
    await openPageOf(editor, 'card:title');
    const [, lights] = keysOf(editor, 'button');

    writer._writeFieldValue({ kind: 'button', key: lights }, 'button:name', 'Hall lights');
    await editor.updateComplete;

    expect(reports).toEqual([
      {
        config_version: VERSION,
        ...ONE,
        toolbar: {
          show: true,
          buttons: [HOME, { ...LIGHTS, name: 'Hall lights', unknown_option: 'kept' }],
        },
      },
    ]);
  });

  it("writes a card field through its workspace, where that workspace's form would", async () => {
    const { editor, reports, writer } = await mount({ ...ONE, view: 'grid' });

    writer._writeFieldValue(WriteFrames.CARD_OWNER, 'events:event_font_size', '18px');
    writer._writeFieldValue(WriteFrames.CARD_OWNER, 'layout:time_grid.start_time', '06:30');
    await editor.updateComplete;

    expect(reports[reports.length - 1]).toEqual({
      config_version: VERSION,
      ...ONE,
      view: 'time_grid',
      time_grid: { event_font_size: '18px', start_time: '06:30' },
    });
  });

  it('writes several fields of one owner as one change, one drawn only once another is set', async () => {
    const { editor, reports, writer } = await mount(family([ANNA_SET]));
    const [anna] = keysOf(editor, 'entry');
    await openPageOf(editor, 'calendar:accent_color_mode', entry(0));
    expect(formOf(editor, 'calendar:accent_color', entry(0))).toBeUndefined();

    writer._writeFieldValues(
      { kind: 'entry', key: anna },
      { 'calendar:accent_color_mode': 'custom', 'calendar:accent_color': '#e91e63' },
    );
    await editor.updateComplete;

    expect(reports).toEqual([
      // An entry's own color, `accent_color`, is `color` under its profile.
      { config_version: VERSION, ...family([{ ...ANNA_SET, color: '#e91e63' }]) },
    ]);
  });

  it('writes nothing for a field its owner has none of, or an owner that has left', async () => {
    const { editor, reports, writer } = await mount(family([ANNA, BEN]));
    const [anna] = keysOf(editor, 'entry');

    writer._writeFieldValue({ kind: 'entry', key: anna }, 'button:name', 'Hall');
    writer._writeFieldValue({ kind: 'entry', key: anna }, 'calendar:no_such_option', 'x');
    writer._writeFieldValue(
      { kind: 'entry', key: Math.max(...keysOf(editor, 'entry')) + 1 },
      'calendar:color',
      '#f00',
    );
    await editor.updateComplete;

    expect(reports).toEqual([]);
  });
});

describe('a late change from an owner that has left', () => {
  it('writes nothing for a removed entry', async () => {
    const { editor, reports } = await mount(
      family([
        { entity: ANNA, label: 'A' },
        { entity: BEN, label: 'B' },
      ]),
    );
    await openPanels(editor);
    const [anna] = keysOf(editor, 'entry');
    const annaForm = formOf(editor, 'calendar:label', entry(0))!;

    await goEntry(editor, anna);
    await press(editor, footRemove(editor));
    emitChange(annaForm, { 'calendar:label': 'Late' });
    await editor.updateComplete;

    expect(reports).toEqual([
      { config_version: VERSION, ...family([{ entity: BEN, label: 'B' }]) },
    ]);
  });

  it('writes nothing for a removed button', async () => {
    const { editor, reports } = await mount({
      ...ONE,
      toolbar: { show: true, buttons: [HOME, LIGHTS] },
    });
    for (const at of [0, 1]) await openPageOf(editor, 'button:name', button(at));
    const [home] = keysOf(editor, 'button');
    const homeForm = formOf(editor, 'button:name', button(0))!;

    await press(editor, action(editor, 'button', home, 'Remove'));
    emitChange(homeForm, { 'button:name': 'Late' });
    await editor.updateComplete;

    expect(reports).toEqual([
      { config_version: VERSION, ...ONE, toolbar: { show: true, buttons: [LIGHTS] } },
    ]);
  });
});

describe("focus after a profile's Remove", () => {
  const PROFILES = [
    { id: 'anna', calendars: [{ entity: ANNA, label: 'A' }] },
    { id: 'ben', calendars: [{ entity: BEN, label: 'B' }] },
    { id: 'leo', calendars: [{ entity: LEO, label: 'L' }] },
  ];

  /**
   * A profile's row on the overview, by its id: the control that opens its page.
   *
   * @param editor - Editor element
   * @param id - The profile's id
   * @returns The row's control
   */
  function rowOf(editor: EditorElement, id: string): HTMLElement | null {
    return editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="profile-row:${id}"]`);
  }

  /**
   * Presses a profile's Remove, as a keyboard does: its row's ⋮ focused and pressed, then the
   * strip's Remove focused and pressed. Waits until focus has moved.
   *
   * @param editor - Editor element
   * @param id - The profile's id
   */
  async function removeWithKeyboard(editor: EditorElement, id: string): Promise<void> {
    const more = editor.shadowRoot!.querySelector<HTMLButtonElement>(
      `[data-focus="more:profile:${id}"]`,
    )!;
    more.focus();
    await press(editor, more);
    const remove = await stripAction(editor, `profile:${id}`, 'remove');
    remove.focus();
    expect(editor.shadowRoot!.activeElement).toBe(remove);
    await press(editor, remove);
    await new Promise((resolve) => setTimeout(resolve));
  }

  /** The Undo of the line a removal leaves, "Removed Anna · Undo". */
  const lineUndo = (editor: EditorElement) =>
    editor.shadowRoot!.querySelector<HTMLButtonElement>(
      '[data-status-bar] [data-focus="status-undo"]',
    );

  /**
   * A change made while the overview is open that moves no focus. It draws no setting of its own,
   * so the change is written as a page's control writes one.
   *
   * @param editor - Editor element
   */
  function changeOnOverview(editor: EditorElement): void {
    const writer = editor as unknown as {
      _commit(label: string, keep: undefined, write: () => void): void;
      _writeFieldValue(owner: { kind: 'card' }, id: string, value: unknown): void;
    };
    writer._commit('Changed Title', undefined, () =>
      writer._writeFieldValue({ kind: 'card' }, 'card:title', 'Home'),
    );
  }

  /**
   * Closes the line a removal left while focus is still on its Undo, as the next change does,
   * and waits until focus has moved.
   *
   * @param editor - Editor element
   */
  async function closeLine(editor: EditorElement): Promise<void> {
    expect(editor.shadowRoot!.activeElement).toBe(lineUndo(editor));
    lineUndo(editor)!.focus();
    changeOnOverview(editor);
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
    expect(lineUndo(editor)).toBeNull();
  }

  it('puts focus on the Undo of the line the removal leaves', async () => {
    const { editor } = await mount({ profiles: PROFILES });
    await openPanels(editor);
    await goOverview(editor);

    await removeWithKeyboard(editor, 'anna');

    expect(editor.shadowRoot!.activeElement).toBe(lineUndo(editor));
    expect(
      editor.shadowRoot!.querySelector('[data-status-bar] .status-text')?.textContent?.trim(),
    ).toMatch(/^Removed /);
  });

  it('goes to the row of the profile now in its place once the line closes', async () => {
    const { editor } = await mount({ profiles: PROFILES });

    await removeWithKeyboard(editor, 'anna');
    await closeLine(editor);

    expect(editor.shadowRoot!.activeElement).toBe(rowOf(editor, 'ben'));
  });

  it('goes to the row of the profile before it, where it was the last', async () => {
    const { editor } = await mount({ profiles: PROFILES });
    await openPanels(editor);
    await goOverview(editor);

    await removeWithKeyboard(editor, 'leo');
    await closeLine(editor);

    expect(editor.shadowRoot!.activeElement).toBe(rowOf(editor, 'ben'));
  });

  it('goes to Add where no profile is left', async () => {
    const { editor } = await mount(ONE);
    await openPanels(editor);
    await goOverview(editor);

    await removeWithKeyboard(editor, 'family');
    await closeLine(editor);

    const focused = editor.shadowRoot!.activeElement as HTMLElement;
    expect(editor.shadowRoot!.querySelector('[data-profile]')).toBeNull();
    expect([focused.getAttribute('data-focus'), focused.textContent?.trim()]).toEqual([
      'add',
      'Add',
    ]);
  });

  it('leaves focus where it is when the line closes with focus elsewhere', async () => {
    const { editor } = await mount({ profiles: PROFILES });

    await press(editor, await stripAction(editor, 'profile:anna', 'remove'));
    await new Promise((resolve) => setTimeout(resolve));
    const add = editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="add"]')!;
    add.focus();
    changeOnOverview(editor);
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));

    expect(lineUndo(editor)).toBeNull();
    expect(editor.shadowRoot!.activeElement).toBe(add);
    expect(editor.shadowRoot!.activeElement).not.toBe(rowOf(editor, 'ben'));
  });
});

describe("the entries' keys", () => {
  it('follow each calendar through Quick Setup’s Apply, and back through Undo', async () => {
    // One profile, so the calendars' order is the order Quick Setup picks.
    const { editor } = await mount(
      family([ANNA, { entity: BEN, label: 'B' }, { entity: ANNA, event_type: 'all_day' }]),
    );
    const [anna, ben, annaAllDay] = keysOf(editor, 'entry');
    const click = async (selector: string) => {
      editor.shadowRoot!.querySelector<HTMLButtonElement>(selector)!.click();
      await editor.updateComplete;
    };

    await click('[data-quick-setup-open]');
    await click('[data-story="now_and_next"]');
    await click('[data-quick-setup-next]');
    await changeField(editor, 'quick_setup:card_calendars', [BEN, ANNA]);
    // Until Apply the editor holds the card as it was; only the card beside it shows the answers.
    expect(keysOf(editor, 'entry')).toEqual([anna, ben, annaAllDay]);

    while (editor.shadowRoot!.querySelector('[data-quick-setup-next]') !== null) {
      await click('[data-quick-setup-next]');
    }
    await click('[data-quick-setup-apply]');
    expect(keysOf(editor, 'entry')).toEqual([ben, anna, annaAllDay]);

    await click('[data-focus="undo"]');
    expect(keysOf(editor, 'entry')).toEqual([anna, ben, annaAllDay]);
  });
});

describe('a configuration from outside the editor', () => {
  /** The page open, by its `data-page`. */
  const openPage = (editor: EditorElement) =>
    editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page') ?? 'overview';

  /**
   * Hands the editor a configuration it did not send, as YAML edited elsewhere or another tab
   * does, and waits for it to draw it.
   */
  const fromOutside = async (
    editor: MountedEditor,
    calendars: unknown[],
    rest: Record<string, unknown> = {},
  ) => {
    editor.setConfig({
      config_version: VERSION,
      ...rest,
      ...family(calendars),
    } as unknown as Types.Config);
    await editor.updateComplete;
  };

  /** Sends a change from a form held since before a render, as a slow `ha-form` does. */
  const late = async (
    editor: EditorElement,
    form: FormElement,
    values: Readonly<Record<string, unknown>>,
  ) => {
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, ...values } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
  };

  it.each([
    {
      when: 'it reorders the list',
      before: [
        { entity: ANNA, label: 'A' },
        { entity: BEN, label: 'B' },
      ],
      open: 1,
      after: [{ entity: BEN, label: 'B' }, { entity: ANNA, label: 'A' }, LEO],
    },
    {
      when: 'it removes the entry',
      before: [
        { entity: ANNA, label: 'A' },
        { entity: BEN, label: 'B' },
      ],
      open: 1,
      after: [{ entity: ANNA, label: 'A' }, LEO],
    },
    {
      when: 'it edits the entry',
      before: [ANNA, { entity: BEN, label: 'B' }],
      open: 1,
      after: [ANNA, { entity: BEN, label: 'B2' }],
    },
    {
      when: 'it inserts an identical copy before the entry',
      before: [{ entity: BEN, label: 'same' }],
      open: 0,
      after: [
        { entity: BEN, label: 'same' },
        { entity: BEN, label: 'same' },
      ],
    },
    {
      when: 'it removes the entry and points another at its calendar',
      before: [
        { entity: ANNA, label: 'A' },
        { entity: BEN, label: 'B' },
      ],
      open: 1,
      after: [{ entity: BEN, label: 'A' }],
    },
    {
      when: 'it swaps what two entries of one calendar hold',
      before: [
        { entity: ANNA, label: 'one' },
        { entity: ANNA, label: 'two' },
      ],
      open: 0,
      after: [
        { entity: ANNA, label: 'two' },
        { entity: ANNA, label: 'one' },
      ],
    },
  ])(
    'gives every entry a new key when $when: the page closes, and a late edit writes nothing',
    async ({ before, open, after }) => {
      const { editor, reports } = await mount(family(before));
      const keys = keysOf(editor, 'entry');
      await openPageOf(editor, 'calendar:label', entry({ key: keys[open] }));
      // Every setting open, so an entry with no label still draws its form.
      await unfoldAll(editor);
      const form = formOf(editor, 'calendar:label', entry({ key: keys[open] }))!;
      expect(form.localName).toBe('ha-form');

      await fromOutside(editor, after);

      const now = keysOf(editor, 'entry');
      expect(now).toHaveLength(after.length);
      for (const key of now) expect(keys).not.toContain(key);
      expect(openPage(editor)).toBe('overview');
      await late(editor, form, { label: 'Late' });
      expect(reports).toEqual([]);
    },
  );

  it('keeps every key, the page and a setting opened on it, when it changes anything else', async () => {
    const { editor, reports } = await mount(family([ANNA, { entity: BEN, label: 'B' }]));
    const keys = keysOf(editor, 'entry');
    await openPageOf(editor, 'calendar:show_description', entry({ key: keys[1] }));
    const opened = () =>
      editor.shadowRoot!.querySelector('[data-setting="calendar:show_description"] ha-form');
    expect(opened()).not.toBeNull();
    await openPageOf(editor, 'calendar:label', entry({ key: keys[1] }));
    const form = formOf(editor, 'calendar:label', entry({ key: keys[1] }))!;

    await fromOutside(editor, [ANNA, { entity: BEN, label: 'B' }], { title: 'Elsewhere' });

    expect(keysOf(editor, 'entry')).toEqual(keys);
    expect(openPage(editor)).toBe(`entry:${keys[1]}`);
    expect(opened()).not.toBeNull();
    await late(editor, form, { label: 'Ben' });
    expect(reports[reports.length - 1]).toEqual({
      config_version: VERSION,
      title: 'Elsewhere',
      ...family([ANNA, { entity: BEN, label: 'Ben' }]),
    });
  });

  it('takes nothing for the entry a page was opened for when it puts back what two entries held', async () => {
    const one = { entity: ANNA, label: 'one' };
    const two = { entity: ANNA, label: 'two' };
    const { editor, reports } = await mount(family([one, two]));
    const keys = keysOf(editor, 'entry');
    // The editor swaps what the two hold, each where it stands.
    await changeField(editor, 'calendar:label', 'two', entry({ key: keys[0] }));
    await changeField(editor, 'calendar:label', 'one', entry({ key: keys[1] }));
    expect(lastConfig(editor)).toEqual({ config_version: VERSION, ...family([two, one]) });
    expect(keysOf(editor, 'entry')).toEqual(keys);
    await openPageOf(editor, 'calendar:label', entry({ key: keys[0] }));
    const first = formOf(editor, 'calendar:label', entry({ key: keys[0] }))!;
    const written = reports.length;

    // As Home Assistant's own Undo puts the card back as it was.
    await fromOutside(editor, [one, two]);

    for (const key of keysOf(editor, 'entry')) expect(keys).not.toContain(key);
    expect(openPage(editor)).toBe('overview');
    await late(editor, first, { label: 'Late' });
    expect(reports).toHaveLength(written);
  });

  describe("to the toolbar's buttons", () => {
    /** Whether a button's row is open, its forms drawn. */
    const rowOpen = (editor: EditorElement, key: number) =>
      editor.shadowRoot!.querySelector(
        `.button-row[data-button-key="${key}"] ha-form.button-form`,
      ) !== null;

    /** The toolbar, showing these buttons. */
    const toolbar = (buttons: unknown[], rest: Record<string, unknown> = {}) => ({
      toolbar: { show: true, ...rest, buttons },
    });

    it.each([
      { when: 'it swaps two buttons', before: [HOME, LIGHTS], after: [LIGHTS, HOME] },
      { when: 'it replaces the button', before: [HOME, LIGHTS], after: [HOME, FAN] },
      {
        when: 'it edits the button',
        before: [HOME, LIGHTS],
        after: [HOME, { ...LIGHTS, name: 'Hall' }],
      },
      {
        when: 'it removes a button above and adds one after',
        before: [HOME, LIGHTS],
        after: [LIGHTS, FAN],
      },
    ])(
      'gives every button a new key when $when: its row closes, and a late edit writes nothing',
      async ({ before, after }) => {
        const { editor, reports } = await mount({ ...ONE, ...toolbar(before) });
        await openPageOf(editor, 'button:name', button(1));
        const keys = keysOf(editor, 'button');
        const form = formOf(editor, 'button:name', button({ key: keys[1] }))!;
        expect(rowOpen(editor, keys[1])).toBe(true);

        await fromOutside(editor, [ANNA], toolbar(after));

        const now = keysOf(editor, 'button');
        expect(now).toHaveLength(after.length);
        for (const key of now) {
          expect(keys).not.toContain(key);
          expect(rowOpen(editor, key)).toBe(false);
        }
        await late(editor, form, { name: 'Late' });
        expect(reports).toEqual([]);
      },
    );

    it('keeps every key and an open row when it changes the toolbar but not its buttons', async () => {
      const { editor, reports } = await mount({ ...ONE, ...toolbar([HOME, LIGHTS]) });
      await openPageOf(editor, 'button:name', button(1));
      const keys = keysOf(editor, 'button');
      const form = formOf(editor, 'button:name', button({ key: keys[1] }))!;

      await fromOutside(editor, [ANNA], toolbar([HOME, LIGHTS], { refresh: false }));

      expect(keysOf(editor, 'button')).toEqual(keys);
      expect(rowOpen(editor, keys[1])).toBe(true);
      await late(editor, form, { name: 'Hall lights' });
      expect(reports[reports.length - 1]).toEqual({
        config_version: VERSION,
        ...ONE,
        ...toolbar([HOME, { ...LIGHTS, name: 'Hall lights' }], { refresh: false }),
      });
    });

    it('takes nothing for the button a row was opened for when it puts back what two buttons held', async () => {
      const one = { ...HOME, name: 'one' };
      const two = { ...HOME, name: 'two' };
      const { editor, reports } = await mount({ ...ONE, ...toolbar([one, two]) });
      for (const at of [0, 1]) await openPageOf(editor, 'button:name', button(at));
      const keys = keysOf(editor, 'button');
      // The editor swaps what the two hold, each where it stands.
      await changeField(editor, 'button:name', 'two', button({ key: keys[0] }));
      await changeField(editor, 'button:name', 'one', button({ key: keys[1] }));
      expect(lastConfig(editor)).toMatchObject(toolbar([two, one]));
      expect(keysOf(editor, 'button')).toEqual(keys);
      const first = formOf(editor, 'button:name', button({ key: keys[0] }))!;
      const written = reports.length;

      // As Home Assistant's own Undo puts the card back as it was.
      await fromOutside(editor, [ANNA], toolbar([one, two]));

      for (const key of keysOf(editor, 'button')) expect(keys).not.toContain(key);
      await late(editor, first, { name: 'Late' });
      expect(reports).toHaveLength(written);
    });

    it('reads a late echo of an earlier write as a change from outside, so the row writes nothing', async () => {
      const editor = await mountEditor(
        { config_version: VERSION, ...ONE, ...toolbar([HOME, LIGHTS]) },
        { every: true },
      );
      const sent: Array<Record<string, unknown>> = [];
      editor.addEventListener('config-changed', (event) => {
        const config = (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config;
        sent.push(structuredClone(config));
      });
      await openPageOf(editor, 'button:name', button(1));
      const keys = keysOf(editor, 'button');
      const form = formOf(editor, 'button:name', button({ key: keys[1] }))!;
      for (const name of ['Hall', 'Attic']) {
        emitChange(form, { 'button:name': name });
        await editor.updateComplete;
      }
      expect(sent).toHaveLength(2);

      await fromOutside(editor, [ANNA], sent[0]);

      for (const key of keysOf(editor, 'button')) expect(keys).not.toContain(key);
      await late(editor, form, { name: 'Late' });
      expect(sent).toHaveLength(2);
    });
  });
});

describe('a configuration that matches a write the editor sent', () => {
  /** The YAML the editor holds now, in the profile shape it writes. */
  const held = (editor: MountedEditor) =>
    (editor as unknown as { _rawConfig: Record<string, unknown> })._rawConfig;
  /** A configuration sent, as the editor holds it once read (`profiles.ts` › `toWorking`). */
  const asHeld = (config: Record<string, unknown>) => toWorking(config);

  /** The page open, by its `data-page`. */
  const openPage = (editor: EditorElement) =>
    editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page') ?? 'overview';

  /**
   * Mounts the editor with two entries of one calendar and the second's page open, and writes its
   * label `count` times, keeping what it sent, as a host that answers late or never does.
   */
  async function writes(count: number) {
    const editor = await mountEditor(
      {
        config_version: VERSION,
        ...family([
          { entity: ANNA, label: 'A' },
          { entity: ANNA, label: 'B' },
        ]),
      },
      { every: true },
    );
    const sent: Array<Record<string, unknown>> = [];
    editor.addEventListener('config-changed', (event) => {
      const config = (event as CustomEvent<{ config: Record<string, unknown> }>).detail.config;
      sent.push(structuredClone(config));
    });
    const keys = keysOf(editor, 'entry');
    await openPageOf(editor, 'calendar:label', entry({ key: keys[1] }));
    const form = formOf(editor, 'calendar:label', entry({ key: keys[1] }))!;
    for (let at = 1; at <= count; at += 1) {
      emitChange(form, { 'calendar:label': String(at) });
      await editor.updateComplete;
    }
    expect(sent).toHaveLength(count);
    expect(keysOf(editor, 'entry')).toEqual(keys);
    return { editor, sent, keys, form };
  }

  const deliver = async (editor: MountedEditor, config: Record<string, unknown>) => {
    editor.setConfig(structuredClone(config) as unknown as Types.Config);
    await editor.updateComplete;
  };

  /**
   * What a delivery left: every key new and no page open, and a late change from the form held
   * since the writes writing nothing.
   */
  async function expectOwnersRetired(
    editor: MountedEditor,
    sent: ReadonlyArray<unknown>,
    keys: ReadonlyArray<number>,
    form: FormElement,
  ): Promise<void> {
    for (const key of keysOf(editor, 'entry')) expect(keys).not.toContain(key);
    expect(openPage(editor)).toBe('overview');
    const before = sent.length;
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, label: 'Late' } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    expect(sent).toHaveLength(before);
  }

  it('reads each late echo but the last as a change from outside, and ends on the last write', async () => {
    const { editor, sent, keys, form } = await writes(2);
    const [first, last] = [...sent];

    await deliver(editor, first);
    expect(held(editor)).toEqual(asHeld(first));
    await expectOwnersRetired(editor, sent, keys, form);

    await deliver(editor, last);
    expect(held(editor)).toEqual(asHeld(last));
    await expectOwnersRetired(editor, sent, keys, form);
  });

  it('takes an earlier write back, as a host that never echoes puts it back', async () => {
    const { editor, sent, keys, form } = await writes(2);

    await deliver(editor, sent[0]);

    expect(held(editor)).toEqual(asHeld(sent[0]));
    await expectOwnersRetired(editor, sent, keys, form);
  });

  it('takes a write back after a change from outside', async () => {
    const { editor, sent, keys, form } = await writes(2);
    const last = sent[1];
    await deliver(editor, { config_version: VERSION, ...family([{ entity: ANNA, label: 'A' }]) });
    await expectOwnersRetired(editor, sent, keys, form);

    // As Home Assistant's own Undo puts the last write back.
    await deliver(editor, last);

    expect(held(editor)).toEqual(asHeld(last));
    await expectOwnersRetired(editor, sent, keys, form);
  });

  it('ends on the last of many writes whose echoes all come back late, in order', async () => {
    const { editor, sent, keys, form } = await writes(33);

    for (const config of sent.slice(0, 33)) await deliver(editor, config);

    expect(held(editor)).toEqual(asHeld(sent[32]));
    await expectOwnersRetired(editor, sent, keys, form);
  });

  it('keeps the page and every key through the echo of its last write', async () => {
    const { editor, sent, keys } = await writes(2);

    await deliver(editor, sent[1]);

    expect(keysOf(editor, 'entry')).toEqual(keys);
    expect(openPage(editor)).toBe(`entry:${keys[1]}`);
  });
});

describe('write-frames.ts › keysFromOutside', () => {
  let next = 100;
  const mint = () => next++;

  it.each([
    {
      when: 'keeps every key for a list left as it was, entries alike included',
      before: [ANNA, ANNA, { entity: BEN, label: 'B' }],
      after: [ANNA, ANNA, { entity: BEN, label: 'B' }],
      keys: [0, 1, 2],
    },
    {
      when: 'gives new keys for an entry written another way',
      before: [ANNA, BEN],
      after: [{ entity: ANNA }, BEN],
      keys: [100, 101],
    },
    {
      when: 'gives new keys for a reordered list',
      before: [ANNA, BEN],
      after: [BEN, ANNA],
      keys: [100, 101],
    },
    {
      when: 'gives new keys for a list an entry left',
      before: [ANNA, BEN, LEO],
      after: [ANNA, LEO],
      keys: [100, 101],
    },
    {
      when: 'gives new keys for a list with one entry edited',
      before: [ANNA, { entity: BEN, label: 'B' }],
      after: [ANNA, { entity: BEN, label: 'B2' }],
      keys: [100, 101],
    },
  ])('$when', ({ before, after, keys }) => {
    next = 100;
    expect(
      WriteFrames.keysFromOutside(
        before as Array<string | Types.EntityConfig>,
        [0, 1, 2].slice(0, before.length),
        after as Array<string | Types.EntityConfig>,
        mint,
      ),
    ).toEqual(keys);
  });

  it('gives new keys where the keys it was handed do not cover the list', () => {
    next = 100;
    expect(WriteFrames.keysFromOutside([ANNA, BEN], [0], [ANNA, BEN], mint)).toEqual([100, 101]);
  });

  it('carries an entry naming no calendar through an echo, which hands back a copy', () => {
    const before = [
      { entity: { bad: ANNA }, label: 'same' },
      BEN,
    ] as unknown as Types.EntityConfig[];
    expect(WriteFrames.carryEntryKeys(before, [0, 1], structuredClone(before), mint)).toEqual([
      0, 1,
    ]);
  });
});

describe('write-frames.ts', () => {
  it('writes only the fields the sending form draws', () => {
    const schema: HaFormSchema[] = [
      { name: 'label', selector: { text: {} } },
      { name: 'grid', type: 'grid', schema: [{ name: 'size', selector: { text: {} } }] },
    ] as HaFormSchema[];
    const frame: WriteFrames.OwnedFrame = {
      owner: { kind: 'entry', key: 0 },
      workspace: 'list',
      schema,
      data: { label: 'A', grid: { size: '1px' }, name: 'Anna', tap_action: { action: 'none' } },
    };

    expect(
      WriteFrames.writeSet(frame, {
        label: 'A',
        grid: { size: '2px' },
        name: 'Somebody else',
        tap_action: { action: 'toggle' },
      }),
    ).toEqual([['grid', 'size']]);
    expect(WriteFrames.writeSet(frame, { ...frame.data, label: undefined })).toEqual([['label']]);
  });

  it('compares an action whole: equal in another object is no change, any change is the action', () => {
    const frame: WriteFrames.OwnedFrame = {
      owner: { kind: 'button', key: 0 },
      workspace: 'list',
      schema: [{ name: 'tap_action', selector: { ui_action: {} } }] as HaFormSchema[],
      data: { tap_action: { action: 'navigate', navigation_path: '/old' } },
    };
    const sent = (tapAction: object) => WriteFrames.writeSet(frame, { tap_action: tapAction });

    expect(sent({ action: 'navigate', navigation_path: '/old' })).toEqual([]);
    expect(sent({ action: 'navigate', navigation_path: '/new' })).toEqual([['tap_action']]);
    expect(sent({ action: 'url', url_path: 'https://example.com' })).toEqual([['tap_action']]);
  });

  it('writes a changed action whole, keeping nothing of the one it replaces', () => {
    const stored = { ...HOME, tap_action: { action: 'navigate', navigation_path: '/old' } };
    const state: WriteFrames.WriteState = {
      config: {
        ...Config.DEFAULT_CONFIG,
        ...ONE,
        toolbar: { show: true, buttons: [stored] },
      } as Types.Config,
      pending: {},
      authoredRootKeys: new Set(),
      entryKeys: [0],
      buttonKeys: [7],
    };
    const frame: WriteFrames.OwnedFrame = {
      owner: { kind: 'button', key: 7 },
      workspace: 'list',
      schema: buildToolbarButtonSchema(),
      data: Buttons.toButtonFormData(stored),
    };
    const url = { action: 'url', url_path: 'https://example.com' };

    const written = WriteFrames.applyOwnedChange(state, frame, { ...frame.data, tap_action: url });

    expect(written?.config.toolbar).toEqual({
      show: true,
      buttons: [{ ...HOME, tap_action: url }],
    });
  });

  it("carries each calendar's keys to the list rebuilt a calendar at a time, in their order", () => {
    let next = 10;
    const mint = () => next++;
    const before = [ANNA, BEN, { entity: ANNA, event_type: 'all_day' as const }, LEO];

    expect(
      WriteFrames.carryEntryKeys(
        before,
        [0, 1, 2, 3],
        [BEN, { entity: ANNA, label: 'A' }, ANNA, 'calendar.family'],
        mint,
      ),
    ).toEqual([1, 0, 2, 10]);
    expect(WriteFrames.keysByPosition([0, 1, 2], 2, mint)).toEqual([0, 1]);
    expect(WriteFrames.keysByPosition([0, 1], 3, mint)).toEqual([0, 1, 11]);
  });
});
