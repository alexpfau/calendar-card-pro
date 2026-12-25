/**
 * The rows that lead to a calendar entry and the entry's page, as a user meets them: what a
 * profile's page says of each entry it holds, which actions a profile's row and an entry page's ⋮
 * offer, where focus goes and what is announced after each one, and what the entry page warns
 * about. What each action writes is pinned in `editor-calendar-strip.test.ts`; the list operations
 * themselves in `editor-calendar-list.test.ts`. Since the card holds its calendars under profiles
 * (backlog item 821), the landing lists profiles, and a calendar's entries are listed on its
 * profile's page.
 */

import { LitElement } from 'lit';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  CHASSIS,
  changeField,
  chooseResult,
  entry,
  fakeHass,
  goEntry,
  keysOf,
  lastPages as lastConfig,
  mountEditor,
  resultRows,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Entities from '../src/rendering/editor/entities';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const LEO = 'calendar.leo';
const FAMILY = 'calendar.family';

/**
 * States for calendars Home Assistant has, each under a name of its own.
 *
 * @param names - Entity id to friendly name
 * @returns The states, by entity id
 */
function states(names: Record<string, string>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(names).map(([id, name]) => [
      id,
      { entity_id: id, state: 'off', attributes: { friendly_name: name } },
    ]),
  );
}

const NAMED = states({ [ANNA]: 'Anna', [BEN]: 'Ben', [LEO]: 'Leo', [FAMILY]: 'Family' });

/**
 * Mounts the editor over profiles, Home Assistant knowing the four named calendars.
 *
 * @param profiles - Profiles as stored
 * @param hass - States, if not the four named ones
 * @param card - Other options
 * @returns The editor
 */
function mountProfiles(
  profiles: ReadonlyArray<unknown>,
  hass = NAMED,
  card: Record<string, unknown> = {},
): Promise<Editor> {
  return mountEditor(
    { config_version: Config.CURRENT_CONFIG_VERSION, ...card, profiles },
    { hass: fakeHass({ states: hass }) },
  );
}

/**
 * Mounts the editor over calendars under one profile, Home, Home Assistant knowing the four named
 * ones.
 *
 * @param calendars - The profile's calendars, as stored
 * @param hass - States, if not the four named ones
 * @returns The editor
 */
function mount(calendars: ReadonlyArray<unknown>, hass = NAMED): Promise<Editor> {
  return mountProfiles([{ id: 'home', calendars }], hass);
}

/** Each calendar under one profile, Home, as the editor writes them. */
const home = (calendars: ReadonlyArray<unknown>) => [{ id: 'home', calendars }];

/** A profile per calendar, its id the calendar's object id. */
const apart = (...calendars: string[]) =>
  calendars.map((calendar) => ({ id: calendar.slice('calendar.'.length), calendars: [calendar] }));

/**
 * One of the editor's own controls, by its `data-focus` key.
 *
 * @param editor - The editor
 * @param focus - The key
 * @returns The control, or null
 */
function control(editor: Editor, focus: string): HTMLButtonElement | null {
  return editor.shadowRoot!.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`);
}

/**
 * Presses one of the editor's own controls.
 *
 * @param editor - The editor
 * @param focus - Its `data-focus` key
 */
async function press(editor: Editor, focus: string): Promise<void> {
  const found = control(editor, focus);
  if (!found) throw new Error(`no control ${focus}`);
  found.click();
  await editor.updateComplete;
  // Focus moves once the render that follows has settled.
  await editor.updateComplete;
}

/**
 * The `data-focus` key of what has focus inside the editor, else its class.
 *
 * @param editor - The editor
 * @returns The key
 */
function focused(editor: Editor): string | undefined {
  const active = editor.shadowRoot!.activeElement as HTMLElement | null;
  return active?.dataset.focus ?? active?.className;
}

/**
 * What the live region says now.
 *
 * @param editor - The editor
 * @returns Its text
 */
function said(editor: Editor): string {
  return editor.shadowRoot!.querySelector('.live-region')?.textContent?.trim() ?? '';
}

/**
 * Opens a profile's page from its row on the overview.
 *
 * @param editor - The editor
 * @param id - The profile's id
 */
async function goProfile(editor: Editor, id: string): Promise<void> {
  while (control(editor, 'back-top')) await press(editor, 'back-top');
  await press(editor, `profile-row:${id}`);
}

/**
 * Each calendar entry's row on the open profile page: its name, and the line under it.
 *
 * @param editor - The editor
 * @returns Name and summary per row
 */
function rows(editor: Editor): Array<[string | undefined, string | undefined]> {
  return [...editor.shadowRoot!.querySelectorAll('[data-child^="entry:"]')].map((row) => [
    row.querySelector('.cal-title')?.textContent?.trim(),
    row.querySelector('.cal-summary')?.textContent?.trim(),
  ]);
}

/**
 * The stored calendars of the configuration last reported, profile by profile.
 *
 * @param editor - The editor
 * @returns The profiles' ids and calendars
 */
function stored(editor: Editor): unknown {
  return lastConfig(editor)?.profiles;
}

/**
 * Each action of the strip open, as "label: name", disabled ones marked.
 *
 * @param editor - The editor
 * @returns The actions
 */
function actions(editor: Editor): string[] {
  return [...editor.shadowRoot!.querySelectorAll<HTMLButtonElement>('.strip .strip-button')].map(
    (button) =>
      `${button.querySelector('.strip-label')?.textContent}${button.disabled ? ' (off)' : ''}`,
  );
}

/** Home Assistant's Visibility editor, as a stand-in declaring the two properties it is fed. */
class ConditionsEditorStub extends LitElement {
  static override properties = {
    hass: { attribute: false },
    conditions: { attribute: false },
  };

  declare conditions: ReadonlyArray<unknown>;
}

beforeAll(() => {
  if (!customElements.get('ha-card-conditions-editor')) {
    customElements.define('ha-card-conditions-editor', ConditionsEditorStub);
  }
});
beforeEach(() => Entities.clearCopiedSettings());
afterEach(() => {
  document.body.replaceChildren();
});

describe('a row', () => {
  it('says what the entry does in at most two parts, and never how many settings it holds', async () => {
    const editor = await mount([
      { entity: ANNA, blocklist: 'Homework|Chores', label: '🎒', name: 'Anna' },
      { entity: BEN, event_type: 'timed', allowlist: 'School|PTA', days_of_week: 'weekdays' },
      { entity: LEO, days_of_week: 'weekends', allday_expires_at: '18:00' },
    ]);
    await goProfile(editor, 'home');

    expect(rows(editor)).toEqual([
      ['Anna', `${ANNA} · Without: Homework, Chores`],
      ['Ben', `${BEN} · Events with a time · Only: School, PTA`],
      ['Leo', `${LEO} · Weekend days · Expires at 18:00`],
    ]);
  });

  it('says "All events" for a bare calendar', async () => {
    const editor = await mount([ANNA]);
    await goProfile(editor, 'home');

    expect(rows(editor)).toEqual([['Anna', `${ANNA} · All events`]]);
  });

  it('names an entry of a calendar listed twice with its parts and its position', async () => {
    const editor = await mount([
      { entity: FAMILY, event_type: 'all_day' },
      { entity: FAMILY, event_type: 'timed', blocklist: 'Private' },
      ANNA,
    ]);
    const [first, second] = keysOf(editor, 'entry');
    await goProfile(editor, 'home');

    expect(rows(editor).map(([name]) => name)).toEqual([
      'Family, entry 1, All-day events',
      'Family, entry 2, Events with a time',
      'Anna',
    ]);
    expect(control(editor, `more:child:entry:${first}`)?.getAttribute('aria-label')).toBe(
      'Actions for Family, entry 1, All-day events',
    );
    expect(control(editor, `more:child:entry:${second}`)?.getAttribute('aria-label')).toBe(
      'Actions for Family, entry 2, Events with a time',
    );
  });
});

describe('the strip', () => {
  it('disables the moves that go nowhere, at the top and at the bottom', async () => {
    const editor = await mountProfiles(apart(ANNA, BEN, LEO));

    await press(editor, 'more:profile:anna');
    expect(actions(editor).slice(0, 2)).toEqual(['Move Up (off)', 'Move Down']);
    await press(editor, 'more:profile:ben');
    expect(actions(editor).slice(0, 2)).toEqual(['Move Up', 'Move Down']);
    await press(editor, 'more:profile:leo');
    expect(actions(editor).slice(0, 2)).toEqual(['Move Up', 'Move Down (off)']);
    // One strip at a time.
    expect(editor.shadowRoot!.querySelectorAll('.strip')).toHaveLength(1);
  });

  it('offers Copy only where there is something to copy, and Paste once something is', async () => {
    const editor = await mount([
      { entity: ANNA, name: 'Anna' },
      { entity: BEN, label: 'B' },
    ]);
    const [anna, ben] = keysOf(editor, 'entry');
    const copyPaste = () =>
      actions(editor).filter((action) => /^(Copy|Paste) Settings/.test(action));

    await goProfile(editor, 'home');
    await press(editor, `more:child:entry:${anna}`);
    // A name belongs to the calendar, so it is not copied.
    expect(copyPaste()).toEqual(['Copy Settings (off)', 'Paste Settings (off)']);
    expect(control(editor, `strip:child:entry:${anna}:paste`)?.textContent).toContain(
      'Copy settings first',
    );

    await press(editor, `more:child:entry:${ben}`);
    await press(editor, `strip:child:entry:${ben}:copy`);
    if (control(editor, `strip:child:entry:${anna}:paste`) === null) {
      await press(editor, `more:child:entry:${anna}`);
    }
    expect(copyPaste()).toEqual(['Copy Settings (off)', 'Paste Settings']);
    expect(control(editor, `strip:child:entry:${anna}:paste`)?.textContent).toContain('From Ben');
  });

  it('pastes in a second editor what was copied in the first', async () => {
    const first = await mount([{ entity: BEN, label: 'B', event_type: 'timed' }]);
    const [ben] = keysOf(first, 'entry');
    await goProfile(first, 'home');
    await press(first, `more:child:entry:${ben}`);
    await press(first, `strip:child:entry:${ben}:copy`);
    first.remove();

    const second = await mount([{ entity: ANNA, name: 'Anna' }]);
    const [anna] = keysOf(second, 'entry');
    await goProfile(second, 'home');
    await press(second, `more:child:entry:${anna}`);
    expect(control(second, `strip:child:entry:${anna}:paste`)?.textContent).toContain('From Ben');
    await press(second, `strip:child:entry:${anna}:paste`);

    expect(stored(second)).toEqual(
      home([{ entity: ANNA, name: 'Anna', label: 'B', event_type: 'timed' }]),
    );
    expect(said(second)).toBe('Pasted settings into Anna.');
  });
});

describe('focus and announcements', () => {
  it('puts focus on the moved profile’s handle, says where it went, and the strip travels with it', async () => {
    const editor = await mountProfiles(apart(ANNA, BEN, LEO));
    await press(editor, 'more:profile:leo');

    await press(editor, 'strip:profile:leo:up');

    expect(stored(editor)).toEqual(apart(ANNA, LEO, BEN));
    expect(said(editor)).toBe('Moved Leo to position 2 of 3.');
    // The moved row's handle (ia-final §9), never Anna's or Ben's.
    expect(focused(editor)).toBe('handle:profile:leo');
    // The strip stays open under its row, which now stands second.
    const strip = editor.shadowRoot!.querySelector('.strip')!;
    expect(strip.closest('[data-profile]')?.getAttribute('data-profile')).toBe('leo');
    expect(
      [...editor.shadowRoot!.querySelectorAll('[data-profile]')].map((row) =>
        row.getAttribute('data-profile'),
      ),
    ).toEqual(['anna', 'leo', 'ben']);

    await press(editor, 'strip:profile:leo:up');
    expect(said(editor)).toBe('Moved Leo to position 1 of 3.');
    expect(control(editor, 'strip:profile:leo:up')?.disabled).toBe(true);
    expect(focused(editor)).toBe('handle:profile:leo');

    await press(editor, 'strip:profile:leo:down');
    expect(stored(editor)).toEqual(apart(ANNA, LEO, BEN));
    await press(editor, 'strip:profile:leo:up');
    expect(stored(editor)).toEqual(apart(LEO, ANNA, BEN));
    expect(said(editor)).toBe('Moved Leo to position 1 of 3.');
    expect(focused(editor)).toBe('handle:profile:leo');
  });

  it('moves a focused profile row with Alt+Arrow keys, focus then on its handle', async () => {
    const editor = await mountProfiles(apart(ANNA, BEN));
    const row = control(editor, 'profile-row:anna')!;
    row.focus();

    row.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        altKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    await editor.updateComplete;

    expect(stored(editor)).toEqual(apart(BEN, ANNA));
    expect(said(editor)).toBe('Moved Anna to position 2 of 2.');
    expect(focused(editor)).toBe('handle:profile:anna');

    // Without Alt, the key is the browser's.
    control(editor, 'profile-row:anna')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    expect(stored(editor)).toEqual(apart(BEN, ANNA));
  });

  it('says each event still shows once on Show Twice Here where duplicates are filtered', async () => {
    const notice = async (card: Record<string, unknown>) => {
      const editor = await mountProfiles(home([{ entity: ANNA, label: 'A' }, BEN]), NAMED, card);
      const [anna] = keysOf(editor, 'entry');
      await goProfile(editor, 'home');
      await press(editor, `more:child:entry:${anna}`);
      await press(editor, `strip:child:entry:${anna}:twice`);
      const line = editor.shadowRoot!.querySelector('.entry-page .entry-notice');
      const read = {
        text: line?.textContent?.replace(/\s+/g, ' ').trim(),
        warning: line?.classList.contains('warning'),
      };
      editor.remove();
      return read;
    };
    expect(await notice({ filter_duplicates: true })).toEqual({
      text:
        'Duplicate filtering is on, so each event still shows once while both entries show the ' +
        'same events.',
      warning: false,
    });
    // Columns, which the switcher offers too, does not filter them.
    expect(
      await notice({
        filter_duplicates: true,
        column: { filter_duplicates: false },
        toolbar: { show: true, view_switcher_layouts: ['list', 'column'] },
      }),
    ).toEqual({
      text:
        'Both entries show the same events until one sets Event Type or a word list, so in ' +
        'Day Cards each event shows twice for now.',
      warning: true,
    });
  });

  it('opens the copy’s page on Show Twice Here, warns that both show the same events, and Back lands on the copy’s row', async () => {
    const editor = await mount([{ entity: ANNA, label: 'A' }, BEN]);
    const [anna] = keysOf(editor, 'entry');
    await goProfile(editor, 'home');
    await press(editor, `more:child:entry:${anna}`);

    await press(editor, `strip:child:entry:${anna}:twice`);

    const copy = keysOf(editor, 'entry')[1];
    expect(stored(editor)).toEqual(
      home([{ entity: ANNA, label: 'A' }, { entity: ANNA, label: 'A' }, BEN]),
    );
    const page = editor.shadowRoot!.querySelector('.entry-page')!;
    expect(page.getAttribute('data-entry-key')).toBe(String(copy));
    expect(focused(editor)).toBe('page-title');
    expect(said(editor)).toBe('Duplicated Anna.');
    expect(page.querySelector('.entry-notice.warning')?.textContent?.trim()).toBe(
      'Both entries show the same events until one sets Event Type or a word list, so each event ' +
        'shows twice for now.',
    );
    // The heading names the calendar alone, so it keeps to one line on a phone; the line under
    // it says which entry this is, then the calendar's id.
    expect(page.querySelector('.page-title')?.textContent).toBe('Anna');
    expect(page.querySelector('.page-sub')?.textContent).toBe(`Entry 2 of 2 · ${ANNA}`);

    // Back goes up to the profile's page, onto the row of the page it leaves: the copy's.
    await press(editor, 'back-top');
    expect(editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page')).toBe(
      'profile:home',
    );
    expect(focused(editor)).toBe(`child:entry:${copy}`);
  });

  it('opens the overview on Remove at a page’s foot, the line where the row was and its Undo focused', async () => {
    const editor = await mountProfiles(apart(ANNA, BEN, LEO));
    const [, ben] = keysOf(editor, 'entry');
    await goEntry(editor, ben);
    expect(control(editor, 'entry-remove')?.textContent?.trim()).toBe('Remove Ben');

    await press(editor, 'entry-remove');

    expect(editor.shadowRoot!.querySelector('.entry-page')).toBeNull();
    expect(stored(editor)).toEqual([...apart(ANNA), { id: 'ben' }, ...apart(LEO)]);
    expect(focused(editor)).toBe('status-undo');
    expect(said(editor)).toBe('Removed Ben.');
    const list = editor.shadowRoot!.querySelector('.cal-list')!;
    expect([...list.children].map((child) => child.className)).toEqual([
      'cal-group',
      'status-bar',
      'cal-group',
      'cal-group',
    ]);
    expect(list.querySelector('.status-text')?.textContent).toBe('Removed Ben');
    // The overview is where the editor is, not a page drawn as one: Escape goes through to Home
    // Assistant, which closes the dialog, rather than going Back from a page that is gone.
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    control(editor, 'status-undo')!.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);

    await press(editor, 'status-undo');
    expect(stored(editor)).toEqual(apart(ANNA, BEN, LEO));
  });

  it('says how many calendars and lists a profile’s removal took', async () => {
    const editor = await mountProfiles([
      {
        id: 'home',
        name: 'Home',
        // Two entries of one calendar count once: it names calendars, never entries.
        calendars: [
          { entity: FAMILY, event_type: 'all_day' },
          { entity: FAMILY, event_type: 'timed' },
          ANNA,
        ],
        todo_lists: ['todo.chores'],
      },
    ]);
    await press(editor, 'more:profile:home');
    const remove = control(editor, 'strip:profile:home:remove')!;
    expect(remove.getAttribute('aria-label')).toBe('Remove Home');

    await press(editor, 'strip:profile:home:remove');

    expect(editor.shadowRoot!.querySelector('.status-text')?.textContent).toBe(
      'Removed Home, with 2 calendars and 1 list, from this card.',
    );
    expect(focused(editor)).toBe('status-undo');
  });

  it('steps through every entry with Previous and Next Calendar, in list order', async () => {
    const editor = await mount([
      { entity: FAMILY, event_type: 'all_day' },
      { entity: FAMILY, event_type: 'timed' },
      ANNA,
    ]);
    const [allDay, timed, anna] = keysOf(editor, 'entry');
    await goEntry(editor, allDay);

    expect(control(editor, 'entry-previous')?.disabled).toBe(true);
    expect(control(editor, 'entry-next')?.getAttribute('aria-label')).toBe(
      'Next calendar: Family, entry 2, Events with a time',
    );
    await press(editor, 'entry-next');
    expect(editor.shadowRoot!.querySelector('.entry-page')?.getAttribute('data-entry-key')).toBe(
      String(timed),
    );
    expect(said(editor)).toBe('Showing Family, entry 2, Events with a time.');
    await press(editor, 'entry-next');
    expect(control(editor, 'entry-next')?.disabled).toBe(true);
    expect(editor.shadowRoot!.querySelector('.entry-page')?.getAttribute('data-entry-key')).toBe(
      String(anna),
    );

    // They take the page's place: Back still returns to the page that opened the first.
    await press(editor, 'back-top');
    expect(editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page')).toBe(
      'profile:home',
    );
  });
});

describe('a calendar Home Assistant no longer has', () => {
  it('warns on its row and its page, and the warning clears with a new hass alone', async () => {
    const editor = await mount([ANNA], {});
    await goProfile(editor, 'home');
    expect(rows(editor)[0][1]).toBe(`${ANNA} · Not found in Home Assistant · All events`);
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    const warning = () =>
      editor.shadowRoot!.querySelector('.entry-page .entry-notice.warning')?.textContent?.trim();
    expect(warning()).toBe('Not found in Home Assistant');

    // Home Assistant gains the calendar: nothing but `hass` changes.
    editor.hass = fakeHass({ states: NAMED });
    await editor.updateComplete;

    expect(warning()).toBeUndefined();
    await goProfile(editor, 'home');
    expect(rows(editor)[0][1]).toBe(`${ANNA} · All events`);
  });
});

describe('re-pointing an entry', () => {
  it('moves it to its new calendar, says it took that calendar’s name, and Undo gives its own back', async () => {
    const editor = await mount([
      { entity: ANNA, name: 'Anna', label: 'A' },
      { entity: FAMILY, name: 'Family' },
    ]);
    const [anna] = keysOf(editor, 'entry');
    await goEntry(editor, anna);

    await changeField(editor, 'entry_calendar:calendar', FAMILY, CHASSIS);

    expect(stored(editor)).toEqual(
      home([
        { entity: FAMILY, name: 'Family' },
        { entity: FAMILY, name: 'Family', label: 'A' },
      ]),
    );
    const notice =
      'Anna now reads Family, so it uses the name that calendar already has under this profile.';
    expect(said(editor)).toBe(notice);
    // Its page stays open, by its key, wherever the entry went.
    const page = editor.shadowRoot!.querySelector('.entry-page')!;
    expect(page.getAttribute('data-entry-key')).toBe(String(anna));
    expect(page.querySelector('.entry-notice')?.textContent?.trim()).toBe(notice);

    await press(editor, 'undo');
    expect(stored(editor)).toEqual(
      home([
        { entity: ANNA, name: 'Anna', label: 'A' },
        { entity: FAMILY, name: 'Family' },
      ]),
    );
    expect(editor.shadowRoot!.querySelector('.entry-notice')).toBeNull();
  });

  it('names the calendar as its own profile does, not as another profile names it', async () => {
    const editor = await mountProfiles([
      { id: 'work', calendars: [{ entity: FAMILY, name: 'Our Family' }] },
      { id: 'home', calendars: [{ entity: ANNA, name: 'Anna' }, FAMILY] },
    ]);
    const anna = keysOf(editor, 'entry')[1];
    await goEntry(editor, anna);

    await changeField(editor, 'entry_calendar:calendar', FAMILY, CHASSIS);

    expect(said(editor)).toBe(
      'Anna now reads Family, so it uses the name that calendar already has under this profile.',
    );
  });

  it('says only where it went when its new calendar has no entries yet', async () => {
    const editor = await mount([{ entity: ANNA, name: 'Anna' }]);
    await goEntry(editor, keysOf(editor, 'entry')[0]);

    await changeField(editor, 'entry_calendar:calendar', LEO, CHASSIS);

    expect(stored(editor)).toEqual(home([{ entity: LEO, name: 'Anna' }]));
    expect(said(editor)).toBe('Anna now reads Leo.');
  });
});

describe('Add', () => {
  async function typeName(editor: Editor, name: string): Promise<void> {
    editor.shadowRoot!.querySelector('[data-focus="add-name"] ha-form')!.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { name } },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
  }

  it.each([
    ['en', 'Add calendar: Anna', 'Add to-do list: Anna', 'Add calendar: Anna Work'],
    [
      'de',
      'Kalender „Anna“ hinzufügen',
      'To-do-Liste „Anna“ hinzufügen',
      'Kalender „Anna Work“ hinzufügen',
    ],
  ])(
    'distinguishes matching sources in %s without changing what a press picks',
    async (language, calendar, list, work) => {
      const shared = 'calendar.anna_shared';
      const workId = 'calendar.anna_work';
      const listId = 'todo.anna';
      const editor = await mountProfiles(
        home([BEN]),
        states({ [ANNA]: 'Anna', [shared]: 'Anna', [workId]: 'Anna Work', [listId]: 'Anna' }),
        { language },
      );
      await press(editor, 'add');
      await typeName(editor, 'Anna');

      const offers = () =>
        [
          ...editor.shadowRoot!.querySelectorAll<HTMLButtonElement>('[data-focus^="add-offer:"]'),
        ].map((button) => [button.dataset.focus, button.textContent?.trim()]);
      expect(offers()).toEqual([
        [`add-offer:${ANNA}`, `${calendar} (${ANNA})`],
        [`add-offer:${shared}`, `${calendar} (${shared})`],
        [`add-offer:${workId}`, work],
        [`add-offer:${listId}`, list],
      ]);

      await press(editor, `add-offer:${shared}`);
      expect(offers()).toEqual([
        [`add-offer:${ANNA}`, calendar],
        [`add-offer:${workId}`, work],
        [`add-offer:${listId}`, list],
      ]);
      expect(lastConfig(editor)).toBeUndefined();
      await press(editor, 'add-confirm');
      expect(stored(editor)).toEqual([
        ...home([BEN]),
        expect.objectContaining({ id: 'anna', calendars: [shared] }),
      ]);
    },
  );

  it('identifies a matching calendar even when its twin falls below the offer limit', async () => {
    const shared = 'calendar.anna_shared';
    const editor = await mountProfiles(
      home([BEN]),
      states({
        'person.anna': 'Anna',
        'calendar.anna_work': 'Anna Work',
        'calendar.anna_school': 'Anna School',
        [ANNA]: 'Anna',
        [shared]: 'Anna',
      }),
    );
    await press(editor, 'add');
    await typeName(editor, 'Anna');

    expect(control(editor, `add-offer:${shared}`)).toBeNull();
    expect(control(editor, `add-offer:${ANNA}`)?.textContent?.trim()).toBe(
      `Add calendar: Anna (${ANNA})`,
    );
  });

  it.each(['anna Work', 'Anna  Work'])(
    'identifies calendars named Anna Work and %j without changing their text',
    async (otherName) => {
      const shared = 'calendar.anna_shared';
      const editor = await mountProfiles(
        home([BEN]),
        states({ [ANNA]: 'Anna Work', [shared]: otherName }),
      );
      await press(editor, 'add');
      await typeName(editor, 'Anna');

      expect(control(editor, `add-offer:${ANNA}`)?.textContent?.trim()).toBe(
        `Add calendar: Anna Work (${ANNA})`,
      );
      expect(control(editor, `add-offer:${shared}`)?.textContent?.trim()).toBe(
        `Add calendar: ${otherName} (${shared})`,
      );
    },
  );

  /**
   * Picks a calendar or list in the open Add dialog, as its picker sends it.
   *
   * @param editor - The editor
   * @param entity - The calendar or list
   */
  async function pick(editor: Editor, entity: string): Promise<void> {
    editor
      .shadowRoot!.querySelector('[data-add-dialog] [data-focus="add-picker"] ha-form')!
      .dispatchEvent(
        new CustomEvent('value-changed', {
          detail: { value: { pick: entity } },
          bubbles: true,
          composed: true,
        }),
      );
    await editor.updateComplete;
  }

  it('gives each picked Remove button one name and never repeats an ID', async () => {
    const shared = 'calendar.anna_shared';
    const unnamed = 'calendar.unnamed';
    const editor = await mountProfiles(
      home([BEN]),
      states({ [ANNA]: 'Anna', [shared]: 'Anna', [unnamed]: '' }),
    );
    await press(editor, 'add');
    await pick(editor, ANNA);
    await pick(editor, shared);
    await pick(editor, unnamed);

    for (const [entity, label] of [
      [ANNA, `Remove Anna from this (${ANNA})`],
      [shared, `Remove Anna from this (${shared})`],
      [unnamed, `Remove ${unnamed} from this`],
    ]) {
      const button = control(editor, `picked-remove:${entity}`);
      expect(button?.getAttribute('aria-label')).toBe(label);
      expect(button?.title).toBe(label);
    }
  });

  it('offers every calendar and list, those on the card included, and adds nothing until Add', async () => {
    const editor = await mount([ANNA, { entity: BEN, label: 'B' }, BEN]);
    await press(editor, 'add');
    const picker = editor.shadowRoot!.querySelector<
      HTMLElement & {
        schema: ReadonlyArray<{ selector: { entity: { exclude_entities?: string[] } } }>;
      }
    >('[data-add-dialog] [data-focus="add-picker"] ha-form')!;

    // A calendar already on the card stays offered: another profile can show it too.
    expect(picker.schema[0].selector.entity.exclude_entities ?? []).toEqual([]);
    expect(control(editor, 'add-confirm')?.disabled).toBe(true);

    await pick(editor, LEO);
    expect(lastConfig(editor)).toBeUndefined();
    expect(control(editor, 'add-confirm')?.disabled).toBe(false);

    await press(editor, 'add-confirm');
    expect(stored(editor)).toEqual([
      ...home([ANNA, { entity: BEN, label: 'B' }, BEN]),
      // A blank name takes the pick's: written unset, so it follows the calendar's own. Automatic
      // writes what the card gives it (DESIGN A22): the home profile draws the card's accent, so
      // the swatch farthest from it outside the lists' palette.
      { id: 'leo', color: 'var(--red-color)', calendars: [LEO] },
    ]);
    expect(editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page')).toBe(
      'profile:leo',
    );
  });

  it('offers to open a profile already named so rather than adding a second', async () => {
    const editor = await mountProfiles([{ id: 'anna', name: 'Anna', calendars: [ANNA] }]);
    await press(editor, 'add');

    await pick(editor, ANNA);

    expect(control(editor, 'add-confirm')?.disabled).toBe(true);
    expect(
      editor.shadowRoot!.querySelector('[data-add-holder]')?.textContent?.replace(/\s+/g, ' '),
    ).toContain('Open Anna');
    await press(editor, 'add-open');
    expect(editor.shadowRoot!.querySelector('[data-add-dialog]')).toBeNull();
    expect(editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page')).toBe(
      'profile:anna',
    );
  });

  it('stays offered, withheld only while a query is typed', async () => {
    const editor = await mount([ANNA]);
    expect(control(editor, 'add')).not.toBeNull();
    await changeField(editor, 'filter:search', 'anna', CHASSIS);
    expect(control(editor, 'add')).toBeNull();
  });

  it('shows the empty state on a card with nothing on it', async () => {
    const editor = await mountProfiles([]);

    expect(
      editor.shadowRoot!.querySelector('.cal-empty')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toBe('Nothing on This Card Yet Add a calendar or to-do list to start.');
    expect(control(editor, 'add')).not.toBeNull();
  });
});

describe('Who Sees It', () => {
  const CONDITION = { condition: 'user', users: ['anna'] };

  it('hands the Visibility editor the very list it sent, by profile, through a write and a move', async () => {
    const editor = await mountProfiles([
      ...apart(BEN),
      { id: 'anna', visibility: [CONDITION], calendars: [ANNA] },
    ]);
    await goProfile(editor, 'anna');
    const conditions = () =>
      editor.shadowRoot!.querySelector<ConditionsEditorStub>('ha-card-conditions-editor')!
        .conditions;

    const sent = [{ ...CONDITION, users: ['anna', 'ben'] }];
    editor.shadowRoot!.querySelector('ha-card-conditions-editor')!.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: sent },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    // Home Assistant's echo stores a copy; the editor keeps the condition it sent open.
    editor.setConfig(lastConfig(editor)!);
    await editor.updateComplete;
    expect(conditions()).toBe(sent);

    // Moved above Ben, the profile keeps the list it sent: it is kept by profile, not by place.
    await press(editor, 'back-top');
    await press(editor, 'more:profile:anna');
    await press(editor, 'strip:profile:anna:up');
    editor.setConfig(lastConfig(editor)!);
    await goProfile(editor, 'anna');
    expect(conditions()).toBe(sent);
    expect((stored(editor) as Array<{ id: string }>).map((profile) => profile.id)).toEqual([
      'anna',
      'ben',
    ]);
  });
});

describe('across entries and places', () => {
  it('keeps typing in two entries’ fields as two undo steps', async () => {
    const editor = await mount([ANNA, BEN]);
    const [anna] = keysOf(editor, 'entry');
    await goEntry(editor, anna);
    await changeField(editor, 'calendar:name', 'Anna at home', entry(0));
    await press(editor, 'entry-next');
    // Within the time that joins typing in one field into one step.
    await changeField(editor, 'calendar:name', 'Ben at school', entry(1));

    await press(editor, 'undo');

    expect(stored(editor)).toEqual(home([{ entity: ANNA, name: 'Anna at home' }, BEN]));
  });

  it('leaves the search when an entry a result opened is removed, the line in the list', async () => {
    const editor = await mount([{ entity: ANNA, label: 'Kids' }, BEN]);
    await changeField(editor, 'filter:search', 'kids', CHASSIS);
    const result = resultRows(editor).find((each) => each.id === 'calendar:label')!;
    await chooseResult(editor, result.key);

    await press(editor, 'entry-remove');

    // The results would stand where the list is: the search is left, as Back to the overview
    // leaves it, so the line and its Undo are drawn.
    expect(resultRows(editor)).toEqual([]);
    expect(editor.shadowRoot!.querySelector('.cal-list .status-text')?.textContent).toBe(
      'Removed Anna',
    );
    expect(focused(editor)).toBe('status-undo');
  });

  it('closes a row’s strip when its page opens, so Escape goes Back', async () => {
    const editor = await mountProfiles(apart(ANNA));
    await press(editor, 'more:profile:anna');
    await press(editor, 'profile-row:anna');

    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    control(editor, 'back-top')!.dispatchEvent(escape);
    await editor.updateComplete;

    expect(escape.defaultPrevented).toBe(true);
    expect(editor.shadowRoot!.querySelector('.page')).toBeNull();
    expect(editor.shadowRoot!.querySelector('.strip')).toBeNull();
  });
});
