/**
 * What the editor says of the card's two starts, a wide card's and a narrow one's, and of what the
 * switcher offers beside each: on Start & Layout Switcher, on the layouts' own pages, on Full-Size
 * Settings, and in search. Each has to say what a card of that width then does. The overview's rows say
 * none of it (`editor-landing-rows.test.ts`).
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  goOverview,
  goPage,
  lastConfig,
  mountEditor,
  openPageOf,
} from './helpers/editor-host';
import { searchIndex } from './helpers/search-index';
import type * as Types from '../src/config/types';
import { PICKABLE, modeRow } from '../src/config/v8/modes';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes } from '../src/config/v8/resolve';
import type { FieldId } from '../src/rendering/editor/field-index';
import { toWorking } from '../src/rendering/editor/profiles';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import de from '../src/rendering/editor/translations/de.json';
import deCard from '../src/translations/languages/de.json';
import en from '../src/translations/languages/en.json';

const card = (rest: Record<string, unknown>, lists = false) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  toolbar: { show: true, view_switcher: true, overlay: true },
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'], ...(lists && { todo_lists: ['todo.home'] }) },
  ],
  ...rest,
});

const clean = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const notes = (editor: EditorElement) => clean(editor.shadowRoot!.querySelector('.page'));

afterEach(() => document.body.replaceChildren());

describe('the two starts, in words', () => {
  it('names the mode a narrow Grid of one day opens in, whatever `narrow` asks for', async () => {
    const editor = await mountEditor(
      card({
        view: 'month',
        narrow: { view: 'time_grid', mode: 'days' },
        time_grid: { days_to_show: 1 },
      }),
    );
    await goPage(editor, 'start');
    expect(notes(editor)).toContain('Under 600 px: Grid (Day).');
  });

  it('names a mode of Year’s written by hand', async () => {
    const editor = await mountEditor(
      card({ view: 'year', year: { mode: 'planner' }, narrow: { view: 'year', mode: 'dates' } }),
    );
    await goPage(editor, 'start');
    expect(notes(editor)).toContain('Under 600 px: Year (Dates). From 600 px: Year (Planner).');
  });

  it('says nothing of a narrow start that is the wide one', async () => {
    const editor = await mountEditor(card({ view: 'month', narrow: { view: 'month' } }));
    await goPage(editor, 'start');
    expect(editor.shadowRoot!.querySelector('.start-widths')).toBeNull();
  });

  it('says on which cards the switcher offers a layout, where the two differ', async () => {
    const wide = await mountEditor(
      card({ view: 'month', views: ['agenda', 'year'], narrow: { view: 'agenda' } }),
    );
    await goPage(wide, 'start');
    expect(notes(wide)).toContain('Only a wide card offers Month, since it opens there.');

    const alone = await mountEditor(
      card({ view: 'month', views: ['month'], narrow: { view: 'time_grid' } }),
    );
    await goPage(alone, 'start');
    expect(notes(alone)).toContain('A wide card draws no switcher until a second layout');
    expect(notes(alone)).toContain('A narrow card offers Grid too');
  });

  describe('the line of Same as the Layout at full size', () => {
    const SAME = '[data-field="actions:overlay.mode"] input[value="same"]';
    const said = async (rest: Record<string, unknown>): Promise<string> => {
      const editor = await mountEditor(card(rest));
      await goPage(editor, 'full_size');
      const same = editor.shadowRoot!.querySelector<HTMLInputElement>(SAME)!;
      return clean(same.closest('label')!.querySelector('.display-description'));
    };

    it.each<[string, Record<string, unknown>, string]>([
      [
        'the layout’s mode',
        { month: { mode: 'weeks' }, overlay: { view: 'month' } },
        'Now Weeks, as set for Month',
      ],
      [
        'the only mode full size offers',
        { year: { mode: 'planner' }, overlay: { view: 'year', year: { modes: ['dates'] } } },
        'Now Dates',
      ],
      ['one day at full size', { overlay: { view: 'time_grid', days_to_show: 1 } }, 'Now Day'],
      [
        'several there, where one day is the card’s',
        { days_to_show: 1, overlay: { view: 'time_grid' } },
        'Now Several Days',
      ],
    ])('names %s', async (_, rest, line) => {
      expect(await said(rest)).toBe(line);
      // With a mode chosen it says what taking that away would come to, not the mode chosen.
      const layout = (rest.overlay as { view: string }).view;
      const other = { month: 'day_list', year: 'month_columns', time_grid: 'days' }[layout];
      const overlay = rest.overlay as Record<string, unknown>;
      const block = { ...(overlay[layout] as object), mode: other };
      expect(await said({ ...rest, overlay: { ...overlay, [layout]: block } })).toBe(line);
    });

    it('names what choosing it then opens', async () => {
      const editor = await mountEditor(
        card({
          year: { mode: 'planner' },
          overlay: { view: 'year', year: { mode: 'month_columns', modes: ['dates'] } },
        }),
      );
      await goPage(editor, 'full_size');
      editor.shadowRoot!.querySelector<HTMLInputElement>(SAME)!.click();
      await editor.updateComplete;
      const full = composeFullSize(lastConfig(editor)!);
      expect(layoutModes(full, 'year').opens).toBe('dates');
    });
  });

  it('says a card with lists alone opens full size on To-do', async () => {
    const editor = await mountEditor({
      ...card({ tap_action: { action: 'overlay' } }),
      profiles: [{ id: 'anna', todo_lists: ['todo.home'] }],
    });
    await goPage(editor, 'taps_refresh');
    expect(notes(editor)).toContain('Opens full size in To-do:');
    expect(notes(editor)).not.toContain('Grid');
  });

  it('says the switcher leaves a layout out only where the card draws one', async () => {
    const leftOut = async (rest: Record<string, unknown>) => {
      const editor = await mountEditor(card(rest));
      await goPage(editor, 'year');
      return notes(editor).includes('leaves Year out');
    };
    // One layout, with modes to switch between or none, draws no switcher; nor does one turned off.
    expect(await leftOut({ views: ['agenda'] })).toBe(false);
    expect(await leftOut({ views: ['agenda'], agenda: { modes: ['list'] } })).toBe(false);
    const off = { show: true, view_switcher: false, mode_button: true };
    expect(await leftOut({ toolbar: off })).toBe(false);
    // Two layouts draw one.
    expect(await leftOut({ views: ['agenda', 'month'] })).toBe(true);
    expect(await leftOut({ views: ['agenda', 'year'] })).toBe(false);
  });

  it('says a narrow card draws Dates where its Planner has no room', async () => {
    const at = async (below?: number) => {
      const editor = await mountEditor(
        card({
          year: { mode: 'dates' },
          narrow: { view: 'year', mode: 'planner', ...(below && { below }) },
        }),
      );
      await goPage(editor, 'year');
      const link = editor.shadowRoot!.querySelector('[data-focus="xlink:other-start:start"]');
      const line = clean(link?.closest('.page-line'));
      await goPage(editor, 'start');
      return [line, notes(editor)];
    };
    const both = 'Planner, or Dates where it doesn’t fit';
    const [link, page] = await at();
    expect(link).toContain(`Narrow cards open Year in ${both}:`);
    expect(page).toContain(`Under 600 px: Year (${both}).`);
    // Called narrow from a width that has the room, it is Planner.
    const wide = await at(800);
    expect(wide.join()).toContain('Narrow cards open Year in Planner:');
    expect(wide.join()).not.toContain('where it doesn’t fit');
    // So it is for the mode Year has.
    const same = await mountEditor(card({ year: { mode: 'planner' }, narrow: { view: 'year' } }));
    await goPage(same, 'start');
    expect(notes(same)).toContain(`Now ${both}, as set for Year`);
  });

  it('says under a layout’s Modes who opens it in another, and leads there', async () => {
    const lines = (editor: EditorElement) =>
      [...editor.shadowRoot!.querySelectorAll('[data-focus^="xlink:other-start:"]')].map((link) =>
        clean(link.closest('.page-line')),
      );
    const open = async (rest: Record<string, unknown>, scope: string) => {
      const editor = await mountEditor(card(rest));
      await (scope === 'year'
        ? goPage(editor, 'year')
        : openPageOf(editor, `layout:${scope}.start` as FieldId));
      return editor;
    };
    const both = {
      view: 'agenda',
      agenda: { mode: 'day_cards' },
      narrow: { view: 'agenda', mode: 'list' },
      overlay: { agenda: { mode: 'summary' } },
    };
    const editor = await open(both, 'list');
    expect(lines(editor)).toEqual([
      'Narrow cards open Agenda in List: Start & Layout Switcher',
      'Full size opens Agenda in Summary: Full-Size Settings',
    ]);
    editor
      .shadowRoot!.querySelector<HTMLElement>('[data-focus="xlink:other-start:start"]')!
      .click();
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.page')!.getAttribute('data-page')).toBe('start');

    const year = { view: 'year', narrow: { view: 'year', mode: 'dates' } };
    expect(lines(await open(year, 'year'))).toEqual([
      'Narrow cards open Year in Dates: Start & Layout Switcher',
    ]);
    // The same mode, another layout, a full size nothing opens or one that never shows it: no line.
    for (const same of [
      { view: 'agenda', narrow: { view: 'agenda' } },
      { view: 'agenda', narrow: { view: 'month', mode: 'weeks' } },
      { ...both, narrow: undefined, toolbar: { show: true } },
      { ...both, narrow: undefined, overlay: { ...both.overlay, views: ['time_grid', 'month'] } },
    ]) {
      expect([same, lines(await open(same, 'list'))]).toEqual([same, []]);
    }
  });

  it('leads a layout’s page with the way to offer it, where nobody can switch to it', async () => {
    const line = (editor: EditorElement) =>
      clean(editor.shadowRoot!.querySelector('[data-focus="xlink:offer"]')?.closest('.page-line'));
    const open = async (editor: EditorElement, focus: string) => {
      await goOverview(editor);
      editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${focus}"]`)!.click();
      await editor.updateComplete;
      return line(editor);
    };
    const said = (layout: string) =>
      `The card’s layout switcher leaves ${layout} out, so nobody can switch to it there: Offer ${layout}`;
    const editor = await mountEditor(card({ view: 'month', views: ['agenda', 'month'] }));
    expect(await open(editor, 'nav:year')).toBe(said('Year'));
    expect(await open(editor, 'layout:grid')).toBe(said('Grid'));
    // Not on a layout it offers, nor on Layout Defaults.
    expect(await open(editor, 'layout:agenda')).toBe('');
    expect(await open(editor, 'layout:month')).toBe('');
    expect(await open(editor, 'layout:shared')).toBe('');

    // It leads to the switcher's layouts, which hold the answer.
    await open(editor, 'nav:year');
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="xlink:offer"]')!.click();
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.page')!.getAttribute('data-page')).toBe('start');
    const offered = 'card:toolbar.view_switcher_layouts' as FieldId;
    await changeField(editor, offered, ['agenda', 'month', 'year']);
    expect(await open(editor, 'nav:year')).toBe('');
  });

  it('says nothing on a layout’s page where one card offers it, or no switcher is there', async () => {
    const line = async (rest: Record<string, unknown>) => {
      const editor = await mountEditor(card(rest));
      await goPage(editor, 'year');
      return editor.shadowRoot!.querySelector('[data-focus="xlink:offer"]');
    };
    expect(await line({ views: ['agenda', 'month'], narrow: { view: 'year' } })).toBeNull();
    expect(await line({ view: 'year', views: ['agenda', 'month'] })).toBeNull();
    expect(await line({})).toBeNull();
    expect(await line({ views: ['agenda', 'month'], toolbar: { show: false } })).toBeNull();
  });

  it('keeps a narrow To-do start while Offered On keeps To-dos for full size', async () => {
    const editor = await mountEditor(
      card({ view: 'month', views: ['agenda', 'month', 'todos'] }, true),
    );
    await goPage(editor, 'start');
    await changeField(editor, 'card:narrow.view' as FieldId, 'todos');
    await changeField(
      editor,
      'card:toolbar.view_switcher_layouts' as FieldId,
      ['agenda', 'month'] as never,
    );
    const radio = (field: string) =>
      editor.shadowRoot!.querySelector<HTMLInputElement>(
        `[data-field="${field}"] input[value="todos"]`,
      )!;
    expect([radio('card:narrow.view').checked, radio('card:narrow.view').disabled]).toEqual([
      true,
      false,
    ]);
    await goPage(editor, 'full_size');
    expect(notes(editor)).toContain('From a narrow card, full size opens in To-do');
  });

  it('says on Full-Size Settings that it opens in To-do, where the card starts there', async () => {
    const LINK = '[data-focus="xlink:start:full_size"]';
    const mount = async (rest: Record<string, unknown>) => {
      const editor = await mountEditor(card({ overlay: { view: 'year' }, ...rest }, true));
      await goPage(editor, 'full_size');
      return editor;
    };
    const line = async (rest: Record<string, unknown>) =>
      clean((await mount(rest)).shadowRoot!.querySelector(LINK)?.closest('.page-line'));
    const [todos, month] = [{ view: 'todos' }, { view: 'month' }];
    expect(await line(todos)).toBe(
      'Full size opens in To-do, since the card starts there: Start & Layout Switcher',
    );
    expect(await line({ ...month, narrow: todos })).toBe(
      'From a narrow card, full size opens in To-do, since it starts there: Start & Layout Switcher',
    );
    expect(await line({ ...todos, narrow: month })).toBe(
      'From a wide card, full size opens in To-do, since it starts there: Start & Layout Switcher',
    );
    // Not where full size opens in the layout chosen for it: the card starts elsewhere, or full size
    // offers no To-do. A card with lists alone has nothing else to open in.
    const without = { view: 'year', views: ['month', 'year'] };
    expect(await line(month)).toBe('');
    expect(await line({ ...todos, overlay: without })).toBe('');
    expect(await line({ ...month, narrow: todos, overlay: without })).toBe('');
    expect(await line({ profiles: [{ id: 'anna', todo_lists: ['todo.home'] }] })).toBe('');

    const editor = await mount({ ...month, narrow: todos });
    editor.shadowRoot!.querySelector<HTMLElement>(LINK)!.click();
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.page')!.getAttribute('data-page')).toBe('start');
  });

  it('names both in the line that leads to Full-Size Settings', async () => {
    const editor = await mountEditor(
      card(
        {
          view: 'month',
          narrow: { view: 'todos' },
          overlay: { view: 'year' },
          tap_action: { action: 'overlay' },
        },
        true,
      ),
    );
    await goPage(editor, 'taps_refresh');
    expect(notes(editor)).toContain(
      'Opens full size in Year from a wide card, in To-do from a narrow one:',
    );
  });

  it.each([
    ['year', false, 'Year', 'Month · Year'],
    ['month', false, 'Month', 'Month · Year'],
    ['todos', true, 'To-do', undefined],
  ])(
    'finds a start of %s as the card has it, wherever the search began',
    (view, lists, start, offers) => {
      const raw = toWorking(
        card({ view, views: ['year', 'month', ...(lists ? ['todos'] : [])] }, lists),
      );
      for (const workspace of ['shared', 'grid', 'list'] as const) {
        const index = searchIndex(raw as unknown as Types.Config, { workspace });
        const valueOf = (id: string) =>
          index.find(({ target }) => target.kind === 'field' && target.id === id)?.value;
        expect(valueOf('card:starting_layout')).toBe(start);
        if (offers) expect(valueOf('card:toolbar.view_switcher_layouts')).toBe(offers);
      }
    },
  );
});

describe('where something opens, as a list of radios', () => {
  const OPENS: ReadonlyArray<readonly [string, FieldId, ReadonlyArray<string>]> = [
    ['Agenda', 'layout:list.start', ['list', 'summary', 'day_cards']],
    ['Grid', 'layout:time_grid.start', ['day', 'days']],
    ['Month', 'layout:month.start', ['month', 'week', 'day_list']],
    ['Year', 'card:year.start', ['planner', 'month_columns', 'dates']],
    ['a narrow card', 'card:narrow.mode', ['same', 'full_month', 'weeks', 'day_list']],
    ['full size', 'actions:overlay.view', ['agenda', 'grid', 'month', 'year']],
    ['full size, in a mode', 'actions:overlay.mode', ['same', 'planner', 'month_columns', 'dates']],
  ];
  const START = card({
    view: 'agenda',
    narrow: { view: 'month' },
    overlay: { view: 'year' },
    year: { modes: ['planner', 'month_columns', 'dates'] },
  });
  /** The page a field is on: a layout's from its row, any other by its own. */
  const opened = async (editor: EditorElement, id: string) => {
    const layout = /^layout:(\w+)\./.exec(id)?.[1];
    if (layout === undefined) {
      await goPage(
        editor,
        id.startsWith('card:year') ? 'year' : id.startsWith('card:') ? 'start' : 'full_size',
      );
      return;
    }
    const scope = { list: 'agenda', time_grid: 'grid', month: 'month' }[layout];
    for (const focus of [`layout:${scope}`, 'nav:opening']) {
      editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${focus}"]`)!.click();
      await editor.updateComplete;
    }
  };
  const rows = (editor: EditorElement, id: FieldId) => [
    ...editor.shadowRoot!.querySelectorAll(`fieldset[data-field="${id}"] .display-choice`),
  ];

  it.each(OPENS)('draws %s with a picture and a line for each choice', async (_, id, values) => {
    const editor = await mountEditor(START);
    await opened(editor, id);
    const drawn = rows(editor, id);
    expect(drawn.map((row) => row.querySelector('input')!.value)).toEqual(values);
    const pictures = drawn.map((row) => row.querySelector('.display-image'));
    // The first choice of a start that follows another has no picture of its own.
    expect(pictures.map((picture) => picture !== null)).toEqual(
      values.map((value) => value !== 'same'),
    );
    for (const row of drawn) {
      const [label, line] = ['.display-label', '.display-description'].map((at) =>
        clean(row.querySelector(at)),
      );
      expect([label, line === '' || line === label]).toEqual([label, false]);
    }
  });

  it('writes the one picked as one step, in every layout, and takes it back', async () => {
    for (const [id, value, written] of [
      ['layout:list.start', 'summary', { agenda: { mode: 'summary' } }],
      ['layout:time_grid.start', 'day', { time_grid: { mode: 'day' } }],
      ['layout:month.start', 'week', { month: { mode: 'weeks' } }],
      ['card:year.start', 'dates', { year: {} }],
      ['actions:overlay.mode', 'dates', { overlay: { view: 'year', year: { mode: 'dates' } } }],
      ['actions:overlay.view', 'month', { overlay: { view: 'month' } }],
    ] as const) {
      const editor = await mountEditor(START);
      await opened(editor, id);
      await changeField(editor, id as FieldId, value);
      const [key] = Object.keys(written);
      const after = lastConfig(editor)![key];
      expect([id, after]).toEqual([
        id,
        key === 'year' ? expect.objectContaining({ mode: 'dates' }) : Object.values(written)[0],
      ]);
      editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="undo"]')!.click();
      await editor.updateComplete;
      expect([id, lastConfig(editor)]).toEqual([id, START]);
    }
  });

  it('says of each mode what the card’s own mode menu says', () => {
    for (const mode of PICKABLE) {
      if (mode === 'full_month') continue;
      const { line } = modeRow(mode);
      expect([mode, EDITOR_STRINGS[`modes.line.${mode}`]]).toEqual([
        mode,
        en[line as keyof typeof en],
      ]);
      expect([mode, de[`modes.line.${mode}` as keyof typeof de]]).toEqual([
        mode,
        deCard[line as keyof typeof deCard],
      ]);
    }
  });
});
