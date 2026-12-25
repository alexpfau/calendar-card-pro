/**
 * Layouts in Switcher: which layouts the toolbar's View Switcher offers, its qualifier line on
 * Card & Header › Toolbar, under the Controls while View Switcher is pressed.
 *
 * Two options, never one value: the View Switcher chip turns the switcher on and off
 * (`toolbar.view_switcher`), and this line writes `toolbar.view_switcher_layouts`, the list of
 * layouts, and nothing else. It is a checkbox per layout under the legend "View Switcher offers".
 * The starting layout's stays checked, as the card always offers it, and so does the one other
 * layout's beside it alone, since a switcher of one layout is not drawn: each says why after its
 * name and in it, focusable and `aria-disabled`. Read off the mounted editor, as a user meets it.
 */

import { afterEach, describe, expect, it } from 'vitest';

import {
  changeField,
  editLayout,
  fakeHass,
  goPage,
  lastPages as lastConfig,
  lastConfig as lastYaml,
  mountEditor,
  pageReportsOf as reportsOf,
  valueOf,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import {
  SWITCHER_LAYOUTS_FIELD,
  type SwitcherLayout,
  layoutChips,
  pressLayout,
} from '../src/rendering/editor/chips';
import { buildFieldIndex, schemaCtx } from '../src/rendering/editor/field-index';
import * as Routing from '../src/rendering/editor/routing';
import { wordValue } from '../src/rendering/editor/summary';
import { AGENDA_VIEWS, WORKSPACES } from '../src/rendering/editor/workspace';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

const ID = SWITCHER_LAYOUTS_FIELD;

afterEach(() => document.body.replaceChildren());

/**
 * Mounts the editor over a card with one calendar and the toolbar shown, on Card & Header.
 *
 * @param toolbar - The toolbar block, beside `show: true`
 * @param extra - Further options
 * @param language - The editor's language
 * @returns The editor
 */
async function mount(
  toolbar: Record<string, unknown> = {},
  extra: Record<string, unknown> = {},
  language = 'en',
): Promise<Editor> {
  const editor = await mountEditor(
    {
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      toolbar: { show: true, ...toolbar },
      ...extra,
    },
    { hass: fakeHass({ language }) },
  );
  await goPage(editor, 'card_header');
  return editor;
}

/** View Switcher's qualifier line on the open page. */
function setting(editor: Editor): HTMLElement | null {
  return editor.shadowRoot!.querySelector<HTMLElement>(
    '.qualifier[data-qualifies="card:toolbar.view_switcher"]',
  );
}

/** The checkboxes, one per layout. */
function chips(editor: Editor): HTMLInputElement[] {
  return [
    ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(
      `[data-composed="layouts"][data-field="${ID}"] input[type="checkbox"]`,
    ),
  ];
}

/** Each checkbox as read: its layout, checked or not, and kept (why) or free, and its name. */
function read(editor: Editor): string[] {
  return chips(editor).map((box) => {
    const state = box.checked ? 'on' : 'off';
    const kept = box.getAttribute('aria-disabled') === 'true' ? ' kept' : '';
    const name =
      box.getAttribute('aria-label') ?? box.closest('label')!.querySelector('span')!.textContent;
    return `${box.dataset.value} ${state}${kept}: ${name}`;
  });
}

/** Checks or unchecks one layout, as a click does. */
async function press(editor: Editor, layout: SwitcherLayout): Promise<void> {
  chips(editor)
    .find((box) => box.dataset.value === layout)!
    .click();
  await editor.updateComplete;
}

/** The same over a card in v8's shape, with the options given. */
async function mountV8(extra: Record<string, unknown>): Promise<Editor> {
  const editor = await mountEditor(
    {
      config_version: 8,
      toolbar: { show: true },
      profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
      ...extra,
    },
    { hass: fakeHass({}) },
  );
  await goPage(editor, 'card_header');
  return editor;
}

/** The toolbar block the editor last wrote. */
function writtenToolbar(editor: Editor): unknown {
  return lastConfig(editor)?.toolbar;
}

describe('the chips’ model', () => {
  it('presses the layouts offered, the starting one kept, and the other one alone kept too', () => {
    expect(layoutChips(['list', 'column', 'grid', 'month', 'year'], 'list')).toEqual([
      { layout: 'agenda', pressed: true, kept: 'starting' },
      { layout: 'grid', pressed: true },
      { layout: 'month', pressed: true },
      { layout: 'year', pressed: true },
    ]);
    // A list that leaves out the starting layout still offers it.
    expect(layoutChips(['month'], 'grid')).toEqual([
      { layout: 'agenda', pressed: false },
      { layout: 'grid', pressed: true, kept: 'starting' },
      { layout: 'month', pressed: true, kept: 'second' },
      { layout: 'year', pressed: false },
    ]);
    // Agenda is one layout, whichever of its modes it offers.
    expect(layoutChips(['column', 'month'], 'month')).toEqual([
      { layout: 'agenda', pressed: true, kept: 'second' },
      { layout: 'grid', pressed: false },
      { layout: 'month', pressed: true, kept: 'starting' },
      { layout: 'year', pressed: false },
    ]);
    // Offering the starting layout alone, as an empty list does: the others can be pressed on.
    expect(layoutChips([], 'month').map(({ pressed, kept }) => [pressed, kept])).toEqual([
      [false, undefined],
      [false, undefined],
      [true, 'starting'],
      [false, undefined],
    ]);
  });

  it('writes the whole list a press leaves, in the layouts’ order, the starting one among them', () => {
    const every = ['list', 'column', 'grid', 'month', 'year'];
    expect(pressLayout(every, 'grid', 'agenda', AGENDA_VIEWS)).toEqual(['grid', 'month', 'year']);
    expect(pressLayout(['month'], 'grid', 'year', AGENDA_VIEWS)).toEqual(['grid', 'month', 'year']);
    // Agenda comes back with the modes it offers, one or both.
    expect(pressLayout(['month'], 'grid', 'agenda', AGENDA_VIEWS)).toEqual([
      'list',
      'column',
      'grid',
      'month',
    ]);
    expect(pressLayout([], 'month', 'agenda', ['column'])).toEqual(['column', 'month']);
    // A kept chip writes nothing: never a list of one layout, never the switcher off.
    expect(pressLayout(['list', 'month'], 'list', 'agenda', AGENDA_VIEWS)).toBeUndefined();
    expect(pressLayout(['list', 'month'], 'list', 'month', AGENDA_VIEWS)).toBeUndefined();
  });
});

describe('Layouts in Switcher on Card & Header', () => {
  it('draws a checkbox per layout under the Controls and their hint', async () => {
    const editor = await mount();
    const root = editor.shadowRoot!;
    const line = setting(editor)!;
    expect(line.querySelector('legend')?.textContent?.trim()).toBe('View Switcher offers');
    // No head row of its own any more: the line is the setting.
    expect(root.querySelector(`[data-setting="${ID}"]`)).toBeNull();

    // Under the chips and their hint, drawn unlike them: native checkboxes, never a chip.
    const controls = root.querySelector('.chip-group[aria-label="Controls"]')!;
    const hint = [...root.querySelectorAll('p.hint')].find((each) =>
      each.textContent?.includes('Pressed controls show in the toolbar.'),
    )!;
    const follows = (a: Node, b: Node) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(controls, hint)).toBe(true);
    expect(follows(hint, line)).toBe(true);
    expect(line.querySelector('button.chip')).toBeNull();

    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid on: Grid',
      'month on: Month',
      'year on: Year',
    ]);
    // A kept checkbox is still a stop for the keyboard, its reason drawn after its name.
    const list = chips(editor)[0];
    expect(list.disabled).toBe(false);
    expect(list.closest('label')!.querySelector('.qualifier-kept')?.textContent).toBe(
      'Starting Layout',
    );
    expect(reportsOf(editor)).toEqual([]);
  });

  it('writes the list each press leaves, and keeps the last other layout pressed', async () => {
    const editor = await mount();

    await press(editor, 'month');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'column', 'grid', 'year'],
    });
    await press(editor, 'year');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'column', 'grid'],
    });
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid on kept: Grid, Switcher Needs Two',
      'month off: Month',
      'year off: Year',
    ]);
    expect(
      chips(editor)
        .find((box) => box.dataset.value === 'grid')!
        .closest('label')!
        .querySelector('.qualifier-kept')?.textContent,
    ).toBe('Switcher Needs Two');

    // The kept checkbox does nothing: the switcher never offers one layout, nor is turned off.
    const writes = reportsOf(editor).length;
    await press(editor, 'grid');
    expect(reportsOf(editor)).toHaveLength(writes);
    expect(chips(editor).find((box) => box.dataset.value === 'grid')!.checked).toBe(true);
    expect(valueOf(editor, 'card:toolbar.view_switcher')).toBe(true);

    // Every layout again is the default, so the key goes.
    await press(editor, 'month');
    await press(editor, 'year');
    expect(writtenToolbar(editor)).toEqual({ show: true });
  });

  it('leaves Agenda’s modes to Agenda: unchecking and checking it, and Reset, keep them', async () => {
    const modes = { modes: ['summary', 'list'] };
    const editor = await mountV8({ view: 'month', agenda: modes });
    const { shadowRoot } = editor;
    expect(read(editor)[0]).toBe('agenda on: Agenda');
    await press(editor, 'agenda');
    expect(lastYaml(editor)).toMatchObject({
      agenda: modes,
      views: ['time_grid', 'month', 'year'],
    });
    await press(editor, 'agenda');
    expect(lastYaml(editor)?.agenda).toEqual(modes);
    expect(lastYaml(editor)).not.toHaveProperty('views');
    await press(editor, 'year');
    expect(lastYaml(editor)?.agenda).toEqual(modes);
    shadowRoot!.querySelector<HTMLElement>('[data-focus="reset-chips:toolbar"]')!.click();
    await editor.updateComplete;
    expect(lastYaml(editor)?.agenda).toEqual(modes);
    expect(lastYaml(editor)).not.toHaveProperty('views');
    // Nothing of the switcher's is set, though Agenda offers fewer modes than it has.
    expect(shadowRoot!.querySelector('[data-focus="reset-chips:toolbar"]')).toBeNull();
  });

  it.each([['summary'], ['day_cards']])(
    'offers no other mode of Agenda for a press beside %s alone',
    async (mode) => {
      const agenda = { mode, modes: [mode] };
      const editor = await mountV8({ agenda });
      await press(editor, 'grid');
      expect(lastYaml(editor)?.agenda).toEqual(agenda);
      expect(lastYaml(editor)?.views).toEqual(['agenda', 'month', 'year']);
      await changeField(editor, 'display:view', 'month');
      expect(lastYaml(editor)?.agenda).toEqual(agenda);
    },
  );

  it('takes Year out of the switcher, and leaves every other layout and mode as it was', async () => {
    const editor = await mount();
    await press(editor, 'year');
    expect(lastYaml(editor)?.views).toEqual(['agenda', 'time_grid', 'month']);
    expect(lastYaml(editor)).not.toHaveProperty('agenda');
    expect(lastYaml(editor)).not.toHaveProperty('overlay');
    await press(editor, 'year');
    expect(lastYaml(editor)).not.toHaveProperty('views');
  });

  it('reads the card’s own starting layout whatever layout was edited last', async () => {
    // A layout's page projects that layout as the view; Card & Header, opened after it, must still
    // draw the switcher's chips as the card opens.
    const editor = await mount({ view_switcher_layouts: ['list', 'grid'] }, { view: 'list' });
    await editLayout(editor, 'month');
    await goPage(editor, 'card_header');

    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid on kept: Grid, Switcher Needs Two',
      'month off: Month',
      'year off: Year',
    ]);
    await press(editor, 'year');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'grid', 'year'],
    });
  });

  it('is one undo step per press', async () => {
    const editor = await mount();
    await press(editor, 'month');
    await press(editor, 'grid');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'column', 'year'],
    });

    editor.shadowRoot!.querySelector<HTMLElement>('.history-controls [data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'column', 'grid', 'year'],
    });
  });

  it('resets to every layout with the Controls’ one Reset, by removing the key', async () => {
    const editor = await mount({ view_switcher_layouts: ['list', 'month'] });
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid off: Grid',
      'month on kept: Month, Switcher Needs Two',
      'year off: Year',
    ]);
    // Its facts and Reset are the Controls' own, under the chips: one option of the toolbar's.
    const reset = editor.shadowRoot!.querySelector<HTMLButtonElement>(
      '[data-focus="reset-chips:toolbar"]',
    )!;
    expect(reset.getAttribute('aria-label')).toBe('Reset Controls: Layouts in Switcher');
    expect(reset.dataset.resetKeys).toBe('view_switcher_layouts');
    expect(
      editor
        .shadowRoot!.querySelector('[data-heading="heading_toolbar"] .chip-source')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toContain('Chosen Here: Layouts in Switcher');
    reset.click();
    await editor.updateComplete;
    // Agenda goes on offering List alone, which is its own setting.
    expect(lastYaml(editor)).not.toHaveProperty('views');
    expect(lastYaml(editor)?.agenda).toEqual({ modes: ['list', 'summary'] });
    expect(read(editor).map((line) => line.split(':')[0])).toEqual([
      'agenda on kept',
      'grid on',
      'month on',
      'year on',
    ]);
  });

  it('offers the starting layout when the list leaves it out, and writes it in', async () => {
    const editor = await mount({ view_switcher_layouts: ['list', 'month'] }, { view: 'grid' });
    expect(read(editor)).toEqual([
      'agenda on: Agenda',
      'grid on kept: Grid, Starting Layout',
      'month on: Month',
      'year off: Year',
    ]);
    await press(editor, 'agenda');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['grid', 'month'],
    });
  });
});

describe('Starting Layout keeps the switcher it offered', () => {
  /** Takes the last step back. */
  async function undo(editor: Editor): Promise<void> {
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="undo"]')!.click();
    await editor.updateComplete;
  }

  it('adds the layout it leaves to a list that would offer one layout, in the same step', async () => {
    // Naming Month alone offers List and Month while the card starts in List, as the starting
    // layout is always offered. Starting in Month, the same list offers Month alone, and the card
    // draws no switcher, so the layout it leaves joins the list.
    const editor = await mount({ view_switcher_layouts: ['month'] }, { view: 'list' });
    await changeField(editor, 'display:view', 'month');

    expect(lastConfig(editor)).toMatchObject({
      view: 'month',
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    });
    expect(Config.switcherOffers(lastConfig(editor) as unknown as Types.Config)).toEqual([
      'list',
      'month',
    ]);
    await goPage(editor, 'card_header');
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Switcher Needs Two',
      'grid off: Grid',
      'month on kept: Month, Starting Layout',
      'year off: Year',
    ]);

    // One step: Undo takes back the layout and the list together.
    expect(
      editor.shadowRoot!.querySelector('[data-focus="undo"]')?.getAttribute('aria-label'),
    ).toBe('Undo: Change Starting Layout');
    await undo(editor);
    expect(lastConfig(editor)).toMatchObject({
      view: 'list',
      toolbar: { show: true, view_switcher_layouts: ['month'] },
    });
  });

  it.each([
    ['no list is stored, which offers every layout', {}],
    ['the list stored still offers two', { view_switcher_layouts: ['list', 'grid'] }],
    [
      'View Switcher is off, so nothing was offered',
      { view_switcher: false, view_switcher_layouts: ['month', 'list'] },
    ],
  ])('writes the list as it was where %s', async (_case, toolbar) => {
    const editor = await mount(toolbar, { view: 'list' });
    await changeField(editor, 'display:view', 'month');
    expect(lastConfig(editor)).toMatchObject({ view: 'month' });
    expect(writtenToolbar(editor)).toEqual({ show: true, ...toolbar });
  });
});

describe('Layouts in Switcher says when no switcher is drawn', () => {
  /** The words the setting's group is described by, each element read where it is drawn. */
  function described(editor: Editor): string[] {
    const root = editor.shadowRoot!;
    const group = root.querySelector<HTMLElement>(`[data-composed="layouts"][data-field="${ID}"]`)!;
    return (group.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => root.getElementById(id))
      .filter((element): element is HTMLElement => element !== null && group.contains(element))
      .map((element) => element.textContent!.trim());
  }

  const ALONE = 'No switcher is drawn until a second layout is checked.';

  it('says so under the checkboxes of a list that offers the starting layout alone', async () => {
    // Written by hand: the chips never leave one layout, but YAML can.
    const editor = await mount({ view_switcher_layouts: ['list'] }, { view: 'list' });
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid off: Grid',
      'month off: Month',
      'year off: Year',
    ]);
    expect(described(editor)).toEqual([ALONE]);

    // A second layout pressed, the switcher is drawn and the line goes.
    await press(editor, 'month');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month'],
    });
    expect(described(editor)).toEqual([]);
    expect(setting(editor)!.textContent).not.toContain(ALONE);
  });

  it.each([
    ['an empty list', { view_switcher_layouts: [] }, [ALONE]],
    ['every layout, the default', {}, []],
    ['a list offering two', { view_switcher_layouts: ['month'] }, []],
  ])('%s', async (_case, toolbar, words) => {
    const editor = await mount(toolbar, { view: 'list' });
    expect(described(editor)).toEqual(words);
  });
});

describe('Layouts in Switcher reads the starting layout as the card does', () => {
  it('takes a view that is no layout as List, in every scope', () => {
    // The card reads an unknown `view` as List (`validateView`), and so do the chips; the list the
    // form holds, which words the setting where it is folded and found, must agree with both.
    const config = {
      ...Config.DEFAULT_CONFIG,
      view: 'agenda',
      toolbar: { show: true, view_switcher_layouts: ['grid'] },
    } as unknown as Types.Config;
    for (const workspace of WORKSPACES) {
      const toolbar = Routing.workspaceFormData(config, workspace).toolbar as Record<
        string,
        unknown
      >;
      expect(toolbar.view_switcher_layouts, workspace).toEqual(['list', 'grid']);
    }
  });
});

describe('Layouts in Switcher waits on View Switcher', () => {
  it('is drawn only while View Switcher is pressed, with no line in its place', async () => {
    const editor = await mount({ view_switcher: false });
    expect(setting(editor)).toBeNull();
    expect(editor.shadowRoot!.querySelector(`[data-field="${ID}"]`)).toBeNull();
    expect(editor.shadowRoot!.querySelector('.page')!.textContent).not.toContain(
      'Layouts in Switcher',
    );
  });

  it('is not named in the toolbar’s line while the toolbar is off', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
    });
    await goPage(editor, 'card_header');
    expect(setting(editor)).toBeNull();
    expect(editor.shadowRoot!.querySelector('.page')!.textContent).not.toContain(
      'Layouts in Switcher',
    );
  });

  it('keeps its list while View Switcher is off, and the chip alone turns it off', async () => {
    const editor = await mount({ view_switcher_layouts: ['list', 'month'] });
    const chip = editor.shadowRoot!.querySelector<HTMLButtonElement>(
      'button.chip[data-field="card:toolbar.view_switcher"]',
    )!;
    chip.click();
    await editor.updateComplete;
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher: false,
      view_switcher_layouts: ['list', 'month'],
    });
    // Not in use, its value named where the setting would be, with its Reset.
    const page = editor.shadowRoot!.querySelector('.page')!.textContent!.replace(/\s+/g, ' ');
    expect(page).toContain('Layouts in Switcher (Agenda · Month)');
  });
});

describe('Layouts in Switcher in words', () => {
  const field = buildFieldIndex(
    schemaCtx({ ...Config.DEFAULT_CONFIG, toolbar: { show: true } } as Types.Config, 'list', 'en'),
  ).fields.get(ID)!;

  it.each([
    ['en', ['list', 'column', 'grid', 'month', 'year'], 'All Layouts'],
    ['en', ['list', 'month'], 'Agenda · Month'],
    ['en', ['column', 'grid', 'month', 'year'], 'All Layouts'],
    ['de', ['list', 'column', 'grid', 'month', 'year'], 'Alle Layouts'],
    ['de', ['column', 'grid'], 'Agenda · Zeitraster'],
  ])('reads in %s as the layouts it offers', (language, value, words) => {
    // Labeled in the language asked for, as the editor builds the field in it.
    const built = buildFieldIndex(
      schemaCtx(
        { ...Config.DEFAULT_CONFIG, toolbar: { show: true } } as Types.Config,
        'list',
        language,
      ),
    ).fields.get(ID)!;
    expect(wordValue(built, value, language)).toBe(words);
  });

  it('reads in the words of the editor’s language', async () => {
    const editor = await mount({}, {}, 'de');
    expect(setting(editor)!.querySelector('legend')?.textContent?.trim()).toBe(
      'Der Layout-Umschalter bietet',
    );
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Startlayout',
      'grid on: Zeitraster',
      'month on: Monat',
      'year on: Jahr',
    ]);
  });

  it('control: the field is labeled through the layouts’ own names', () => {
    expect(field.node).toMatchObject({
      name: 'view_switcher_layouts',
      selector: { select: { multiple: true } },
    });
  });
});

/**
 * On a card with to-do lists and a calendar the line offers To-dos too, last, after a rule, and
 * reads and writes the list as the YAML writes it (spec §18.4, §18.5). A card without lists is
 * every test above, unchanged.
 */
describe('Layouts in Switcher on a card with to-do lists', () => {
  /** A mixed card's Card & Header, the toolbar shown, beside the toolbar and options given. */
  const mixed = (
    toolbar: Record<string, unknown> = {},
    extra: Record<string, unknown> = {},
  ): Promise<Editor> => mount(toolbar, { todo_lists: ['todo.chores'], ...extra });

  /** Checks or unchecks one entry, as a click does. */
  async function pressEntry(editor: Editor, entry: Types.SwitcherEntry): Promise<void> {
    chips(editor)
      .find((box) => box.dataset.value === entry)!
      .click();
    await editor.updateComplete;
  }

  it('adds To-dos last, after a rule, checked while the YAML writes no list', async () => {
    const editor = await mixed();
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid on: Grid',
      'month on: Month',
      'year on: Year',
      'todos on: To-do',
    ]);
    const labels = chips(editor).map((box) => box.closest('label')!);
    expect(labels.map((label) => label.getAttribute('style'))).toEqual([
      null,
      null,
      null,
      null,
      expect.stringContaining('border-inline-start'),
    ]);
  });

  it('writes the layouts the line checks where unchecking To-dos leaves no list written', async () => {
    const editor = await mixed();
    await pressEntry(editor, 'todos');
    expect(lastYaml(editor)?.views).toEqual(['agenda', 'time_grid', 'month', 'year']);
    expect(read(editor)).toEqual([
      'agenda on kept: Agenda, Starting Layout',
      'grid on: Grid',
      'month on: Month',
      'year on: Year',
      'todos off: To-do',
    ]);
    // Checking it again checks the last entry: the line goes, and To-dos is offered as before.
    await pressEntry(editor, 'todos');
    expect(lastYaml(editor)).not.toHaveProperty('views');
    expect(read(editor)[4]).toBe('todos on: To-do');
  });

  it('edits a written list in place, keeping its order', async () => {
    const editor = await mixed({ view_switcher_layouts: ['month', 'list', 'todos'] });
    await pressEntry(editor, 'month');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'todos'],
    });
    await pressEntry(editor, 'grid');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'todos', 'grid'],
    });
  });

  it('keeps To-dos checked as the starting entry under view: todos, and only then', async () => {
    const editor = await mixed({ view_switcher_layouts: ['month', 'list'] }, { view: 'todos' });
    expect(read(editor)).toEqual([
      'agenda on: Agenda',
      'grid off: Grid',
      'month on: Month',
      'year off: Year',
      'todos on kept: To-do, Starting Layout',
    ]);
    const writes = reportsOf(editor).length;
    await pressEntry(editor, 'todos');
    expect(reportsOf(editor)).toHaveLength(writes);
  });

  it('is one undo step per press', async () => {
    const editor = await mixed({ view_switcher_layouts: ['list', 'month', 'todos'] });
    await pressEntry(editor, 'todos');
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month'],
    });
    editor.shadowRoot!.querySelector<HTMLElement>('.history-controls [data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(writtenToolbar(editor)).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month', 'todos'],
    });
  });

  it('offers To-dos on Full-Size Settings too, written under overlay.toolbar', async () => {
    const editor = await mixed();
    await goPage(editor, 'full_size');
    const boxes = (): HTMLInputElement[] => [
      ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(
        '[data-composed="layouts"][data-field="actions:overlay.toolbar.view_switcher_layouts"] input',
      ),
    ];
    expect(boxes().map((box) => `${box.dataset.value} ${box.checked}`)).toEqual([
      'agenda true',
      'grid true',
      'month true',
      'year true',
      'todos true',
    ]);
    boxes()
      .find((box) => box.dataset.value === 'todos')!
      .click();
    await editor.updateComplete;
    expect(lastConfig(editor)?.overlay).toEqual({
      toolbar: { view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'] },
    });
  });

  it('is not drawn on a card with lists and no calendar, nor is View Switcher', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: [],
      todo_lists: ['todo.chores'],
      toolbar: { show: true },
    });
    await goPage(editor, 'card_header');
    expect(setting(editor)).toBeNull();
    expect(
      editor.shadowRoot!.querySelector('.chip[data-field="card:toolbar.view_switcher"]'),
    ).toBeNull();
    // Named instead in the line saying what they wait on.
    expect(
      editor
        .shadowRoot!.querySelector('.setting-gated[data-field="card:toolbar.view_switcher"]')
        ?.textContent?.trim(),
    ).toBe('Appears once the card has a calendar: View Switcher, Mode Button, Date Navigation.');
  });
});
