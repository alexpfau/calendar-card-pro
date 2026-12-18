/**
 * The landing's Profiles block and a profile's own list of calendars and lists (DESIGN A34): the
 * block's title, line and foot, with Move & Copy one level down; and on a profile's page, a drag
 * handle per calendar and list that reorders among that profile's alone, by keyboard grab,
 * Alt+Arrow and pointer, and a ⋮ per row in place of the pages' own.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { fakeHass, lastConfig, mountEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';
import editorStyles from '../src/rendering/editor/styles';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const SCHOOL = 'calendar.school';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';
const GARDEN = 'todo.garden';

const NAMES: Record<string, string> = {
  [ANNA]: 'Anna',
  [BEN]: 'Ben',
  [SCHOOL]: 'School',
  [CHORES]: 'Chores',
  [SHOPPING]: 'Shopping',
  [GARDEN]: 'Garden',
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/**
 * Mounts the editor over profiles of calendars and lists Home Assistant knows by name, counting
 * what it writes.
 *
 * @param profiles - Profiles as stored
 * @returns The editor and its write count
 */
async function mount(
  profiles: ReadonlyArray<unknown>,
): Promise<{ editor: Editor; writes: () => number }> {
  const editor = await mountEditor(
    { config_version: Config.CURRENT_CONFIG_VERSION, profiles },
    {
      hass: fakeHass({
        states: Object.fromEntries(
          Object.entries(NAMES).map(([id, name]) => [
            id,
            { entity_id: id, state: 'off', attributes: { friendly_name: name } },
          ]),
        ),
      }),
    },
  );
  let count = 0;
  editor.addEventListener('config-changed', () => count++);
  return { editor, writes: () => count };
}

/**
 * One of the editor's own controls, by its `data-focus` key.
 *
 * @param editor - The editor
 * @param focus - The key
 * @returns The control
 */
function control(editor: Editor, focus: string): HTMLButtonElement {
  const found = editor.shadowRoot!.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`);
  if (found === null) throw new Error(`no control ${focus}`);
  return found;
}

/**
 * Presses one of the editor's own controls and waits for the render after.
 *
 * @param editor - The editor
 * @param focus - Its `data-focus` key
 */
async function press(editor: Editor, focus: string): Promise<void> {
  control(editor, focus).click();
  await editor.updateComplete;
  await editor.updateComplete;
}

/**
 * Presses a key on an element, as the browser dispatches it, and waits for the render.
 *
 * @param editor - The editor
 * @param target - Where the key lands
 * @param key - `KeyboardEvent.key`
 * @param init - Modifiers
 */
async function key(
  editor: Editor,
  target: Element,
  key: string,
  init: KeyboardEventInit = {},
): Promise<void> {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init }),
  );
  await editor.updateComplete;
  await editor.updateComplete;
}

/** The profiles the editor last wrote. */
const written = (editor: Editor) => lastConfig(editor)?.profiles;

/** What the live region says now. */
const said = (editor: Editor) =>
  editor.shadowRoot!.querySelector('.live-region')?.textContent?.trim() ?? '';

/** The `data-focus` key of what has focus inside the editor. */
const focused = (editor: Editor) =>
  (editor.shadowRoot!.activeElement as HTMLElement | null)?.dataset.focus;

/** Whose page is open, and its calendars and lists, from the profile's row on the landing. */
async function goProfile(editor: Editor, id: string): Promise<void> {
  while (editor.shadowRoot!.querySelector('[data-focus="back-top"]')) {
    await press(editor, 'back-top');
  }
  await press(editor, `profile-row:${id}`);
}

/**
 * The labels of the strip open.
 *
 * @param editor - The editor
 * @returns Its actions' labels, disabled ones marked
 */
function stripLabels(editor: Editor): string[] {
  return [...editor.shadowRoot!.querySelectorAll<HTMLButtonElement>('.strip .strip-button')].map(
    (button) =>
      `${button.querySelector('.strip-label')?.textContent}${button.disabled ? ' (off)' : ''}`,
  );
}

describe('the landing’s Profiles block', () => {
  it('is titled Profiles with its line, Add alone in its header, and All Calendars & Lists at its foot', async () => {
    const { editor } = await mount([{ id: 'anna', calendars: [ANNA] }]);
    const block = editor.shadowRoot!.querySelector('.profiles-block')!;

    expect(block.querySelector('h3')?.textContent?.trim()).toBe('Profiles');
    expect(block.querySelector('.profiles-hint')?.textContent?.trim()).toBe(
      'Each person or topic, with its calendars and lists.',
    );
    expect(
      [...block.querySelectorAll('.profiles-head button')].map((button) =>
        button.getAttribute('data-focus'),
      ),
    ).toEqual(['add']);
    // Move & Copy lives on All Calendars & Lists alone.
    expect(editor.shadowRoot!.querySelector('[data-focus="move-copy"]')).toBeNull();

    // The foot is a row shaped like the overview's others, its summary saying what is there.
    const foot = block.querySelector<HTMLButtonElement>('.profiles-all > .nav-row')!;
    expect(foot.getAttribute('data-focus')).toBe('all-sources');
    expect(foot.querySelector('.nav-title')?.textContent).toBe('All Calendars & Lists');
    expect(foot.querySelector('.nav-summary')?.textContent).toBe(
      'Search, reorder, move and copy every calendar and list',
    );
    await press(editor, 'all-sources');
    expect(editor.shadowRoot!.querySelector('[data-sources-page]')).not.toBeNull();
    expect(control(editor, 'sources-move-copy').textContent?.trim()).toBe('Move & Copy');
  });

  it('draws no foot on a card with nothing on it', async () => {
    const { editor } = await mount([]);
    expect(editor.shadowRoot!.querySelector('.profiles-block h3')?.textContent?.trim()).toBe(
      'Profiles',
    );
    expect(editor.shadowRoot!.querySelector('.profiles-all')).toBeNull();
  });

  it('draws the profiles’ names bold, in the stylesheet', () => {
    expect(editorStyles.cssText).toMatch(/\.profile-list \.cal-title\s*\{\s*font-weight:\s*500;/);
  });

  it('offers Copy Settings To… on a row of All Calendars & Lists, opening Move & Copy', async () => {
    const { editor } = await mount([
      { id: 'anna', calendars: [{ entity: ANNA, label: 'A' }] },
      { id: 'ben', calendars: [BEN] },
    ]);
    await press(editor, 'all-sources');
    const more = editor.shadowRoot!.querySelector<HTMLButtonElement>('[data-focus^="more:src:"]')!;
    more.click();
    await editor.updateComplete;
    expect(stripLabels(editor)).toEqual([
      'Move Up (off)',
      'Move Down (off)',
      'Move To…',
      'Show Twice',
      'Copy Settings To…',
    ]);
  });
});

describe('a profile’s calendars and lists on its page', () => {
  it('draws a handle on each calendar, on its first entry, and on each list', async () => {
    const { editor } = await mount([
      {
        id: 'anna',
        calendars: [
          ANNA,
          { entity: SCHOOL, event_type: 'all_day' },
          { entity: SCHOOL, event_type: 'timed' },
        ],
        todo_lists: [CHORES, SHOPPING],
      },
    ]);
    await goProfile(editor, 'anna');

    const groups = [
      ...editor.shadowRoot!.querySelectorAll<HTMLElement>('.profile-child-list .cal-group'),
    ];
    expect(
      groups.map((group) => [
        group.dataset.reorder,
        [...group.querySelectorAll('.cal-row')].map((row) =>
          row.querySelector('.drag-handle') ? 'handle' : 'spacer',
        ),
      ]),
    ).toEqual([
      [ANNA, ['handle']],
      [SCHOOL, ['handle', 'spacer']],
      [CHORES, ['handle']],
      [SHOPPING, ['handle']],
    ]);
    // Calendars and lists are two lists, so a drag never mixes them.
    expect(editor.shadowRoot!.querySelectorAll('.profile-child-list')).toHaveLength(2);
    expect(control(editor, `handle:${SCHOOL}`).getAttribute('aria-label')).toBe('Move School');
  });

  it('moves a calendar among this profile’s by keyboard grab, though another profile lists it first', async () => {
    const { editor, writes } = await mount([
      { id: 'ben', calendars: [ANNA] },
      { id: 'anna', calendars: [BEN, ANNA] },
    ]);
    await goProfile(editor, 'anna');
    const handle = control(editor, `handle:${ANNA}`);
    handle.focus();

    await key(editor, handle, ' ');
    expect(said(editor)).toBe(
      'Anna, position 2 of 2. ↑ ↓ move it, Space drops it, Esc puts it back.',
    );
    await key(editor, handle, 'ArrowUp');
    expect(writes()).toBe(0);
    // The held calendar is marked, and the stylesheet rings it.
    expect(handle.closest('.cal-group')!.classList.contains('grabbed')).toBe(true);
    expect(editorStyles.cssText).toMatch(
      /\.profile-child-list > \.cal-group\.grabbed\s*\{[^}]*outline:\s*2px solid/,
    );
    await key(editor, handle, ' ');

    expect(writes()).toBe(1);
    // Within Anna's: Ben's own list of one is left as it was.
    expect(written(editor)).toEqual([
      { id: 'ben', calendars: [ANNA] },
      { id: 'anna', calendars: [ANNA, BEN] },
    ]);
    expect(said(editor)).toBe('Moved Anna to position 1 of 2.');
    expect(focused(editor)).toBe(`handle:${ANNA}`);
  });

  it('moves a calendar with all its entries, in their order', async () => {
    const { editor } = await mount([
      {
        id: 'anna',
        calendars: [
          ANNA,
          { entity: SCHOOL, event_type: 'all_day' },
          { entity: SCHOOL, event_type: 'timed' },
        ],
      },
    ]);
    await goProfile(editor, 'anna');
    const handle = control(editor, `handle:${SCHOOL}`);
    handle.focus();
    await key(editor, handle, ' ');
    await key(editor, handle, 'ArrowUp');
    await key(editor, handle, ' ');

    expect(written(editor)).toEqual([
      {
        id: 'anna',
        calendars: [
          { entity: SCHOOL, event_type: 'all_day' },
          { entity: SCHOOL, event_type: 'timed' },
          ANNA,
        ],
      },
    ]);
  });

  it('moves a calendar at once with Alt+Arrow from its row, focus then on its handle', async () => {
    const { editor, writes } = await mount([
      { id: 'ben', calendars: [ANNA] },
      { id: 'anna', calendars: [ANNA, BEN] },
    ]);
    await goProfile(editor, 'anna');
    const row = editor.shadowRoot!.querySelector<HTMLButtonElement>(
      `.cal-group[data-reorder="${ANNA}"] .cal-body`,
    )!;
    row.focus();

    await key(editor, row, 'ArrowDown', { altKey: true });

    expect(writes()).toBe(1);
    expect(written(editor)).toEqual([
      { id: 'ben', calendars: [ANNA] },
      { id: 'anna', calendars: [BEN, ANNA] },
    ]);
    expect(focused(editor)).toBe(`handle:${ANNA}`);
  });

  it('moves a list among this profile’s lists alone', async () => {
    const { editor } = await mount([
      { id: 'ben', todo_lists: [GARDEN] },
      { id: 'anna', todo_lists: [CHORES, SHOPPING] },
    ]);
    await goProfile(editor, 'anna');
    const handle = control(editor, `handle:todo:${SHOPPING}`);
    handle.focus();
    await key(editor, handle, ' ');
    expect(said(editor)).toBe(
      'Shopping, position 2 of 2. ↑ ↓ move it, Space drops it, Esc puts it back.',
    );
    await key(editor, handle, 'ArrowUp');
    await key(editor, handle, ' ');

    expect(written(editor)).toEqual([
      { id: 'ben', todo_lists: [GARDEN] },
      { id: 'anna', todo_lists: [SHOPPING, CHORES] },
    ]);
    expect(focused(editor)).toBe(`handle:todo:${SHOPPING}`);
  });

  it('drops a dragged calendar where its middle passed another’s, as one write', async () => {
    const ROW = 60;
    const TOP = 200;
    // happy-dom lays out nothing: each calendar group 60 px tall, one under another.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const siblings = [...(this.parentElement?.children ?? [])].filter(
        (each) => each instanceof HTMLElement && each.dataset.reorder !== undefined,
      );
      const index = this.dataset.reorder === undefined ? -1 : siblings.indexOf(this);
      const top = index < 0 ? 0 : TOP + index * ROW;
      const height = index < 0 ? 0 : ROW;
      return {
        top,
        bottom: top + height,
        height,
        left: 0,
        right: 300,
        width: 300,
        x: 0,
        y: top,
        toJSON: () => ({}),
      } as DOMRect;
    });
    const { editor, writes } = await mount([{ id: 'anna', calendars: [ANNA, BEN, SCHOOL] }]);
    await goProfile(editor, 'anna');
    const handle = control(editor, `handle:${ANNA}`);
    const pointer = (type: string, clientY: number) =>
      handle.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 7,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          clientY,
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      );
    const start = TOP + ROW / 2;
    pointer('pointerdown', start);
    pointer('pointermove', start + ROW + 10);
    pointer('pointerup', start + ROW + 10);
    handle.click();
    await editor.updateComplete;
    await editor.updateComplete;

    expect(writes()).toBe(1);
    expect(written(editor)).toEqual([{ id: 'anna', calendars: [BEN, ANNA, SCHOOL] }]);
  });

  it('opens Move & Copy from a list’s row at its Where step, and Cancel returns to the row’s ⋮', async () => {
    const { editor } = await mount([
      { id: 'anna', todo_lists: [CHORES, { entity: SHOPPING, text_scale: 1.2 }] },
      { id: 'ben', calendars: [BEN] },
    ]);
    await goProfile(editor, 'anna');

    await press(editor, `more:child:list:${CHORES}`);
    // A list without settings of its own has none to copy.
    expect(stripLabels(editor)).toEqual(['Move To…', 'Copy Settings To… (off)']);
    await press(editor, `strip:child:list:${CHORES}:move`);
    expect(editor.shadowRoot!.querySelector('.move-step')?.textContent).toContain('Step 3 of 4');
    expect(editor.shadowRoot!.querySelector('[data-focus="move-target:ben"]')).not.toBeNull();
    await press(editor, 'move-cancel');
    expect(editor.shadowRoot!.querySelector('[data-move-dialog]')).toBeNull();
    expect(focused(editor)).toBe(`more:child:list:${CHORES}`);

    await press(editor, `more:child:list:${SHOPPING}`);
    expect(stripLabels(editor)).toEqual(['Move To…', 'Copy Settings To…']);
    await press(editor, `strip:child:list:${SHOPPING}:copy`);
    expect(editor.shadowRoot!.querySelector('.move-step')?.textContent).toContain('Step 3 of 4');
  });

  it('moves a calendar to another profile from its row’s Move To…', async () => {
    const { editor } = await mount([
      { id: 'anna', calendars: [ANNA, BEN] },
      { id: 'ben', calendars: [SCHOOL] },
    ]);
    await goProfile(editor, 'anna');
    const key = editor.shadowRoot!.querySelector<HTMLElement>(
      `.cal-group[data-reorder="${BEN}"] .cal-row`,
    )!.dataset.child!;
    await press(editor, `more:child:${key}`);
    await press(editor, `strip:child:${key}:move`);
    await press(editor, 'move-target:ben');
    await press(editor, 'move-next');
    await press(editor, 'move-next');

    expect(written(editor)).toEqual([
      { id: 'anna', calendars: [ANNA] },
      { id: 'ben', calendars: [SCHOOL, BEN] },
    ]);
  });
});
