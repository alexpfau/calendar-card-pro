/**
 * What full size opens in, on its page (backlog item 764): the layout, Agenda once for all of its modes,
 * then the mode it opens there and those viewers can pick. Each is one line of `overlay`, and a layout's
 * own lines stay as they are while another is picked.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  goPage,
  lastConfig,
  mountEditor,
  resultRows,
  searchFor,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes } from '../src/config/v8/resolve';
import type { Layout } from '../src/config/v8/types';
import type { FieldId } from '../src/rendering/editor/field-index';
import { isOneDayGrid, toViews } from '../src/rendering/editor/layout-lines';

type Raw = Record<string, unknown>;
const VIEW = 'actions:overlay.view' as FieldId;
const MODE = 'actions:overlay.mode' as FieldId;
const MODES = 'actions:overlay.modes' as FieldId;

const card = (rest: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  card_id: 'anna',
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  ...rest,
});
const $$ = (editor: EditorElement, selector: string) => [
  ...editor.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function page(config: Raw, unfold = true): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await goPage(editor, 'full_size');
  if (unfold) await unfoldAll(editor);
  return editor;
}
async function press(editor: EditorElement, selector: string): Promise<void> {
  const [target] = $$(editor, selector);
  expect(target, selector).toBeDefined();
  target.click();
  await editor.updateComplete;
}
const boxes = (editor: EditorElement) =>
  $$(editor, `[data-field="${MODES}"] input`).map((box) => [
    (box as HTMLInputElement).value,
    (box as HTMLInputElement).checked,
  ]);

afterEach(() => document.body.replaceChildren());

describe('Layout', () => {
  it.each([
    ['agenda', 'agenda'],
    ['month', 'month'],
    ['year', 'year'],
  ])('writes %s alone, whatever the modes say', async (pick, view) => {
    const agenda = { mode: 'summary', modes: ['summary', 'day_cards'] };
    for (const overlay of [undefined, { agenda: { mode: 'day_cards' } }, { size: 'screen' }]) {
      const before = card({ agenda, ...(overlay && { overlay }) });
      const editor = await page(before);
      await changeField(editor, VIEW, pick);
      expect(lastConfig(editor)).toEqual(card({ agenda, overlay: { ...overlay, view } }));
      expect(valueOf(editor, VIEW)).toBe(pick);
      await press(editor, `[data-focus="reset:${VIEW}"]`);
      expect(lastConfig(editor)).toEqual(before);
    }
  });

  it('takes Grid, which nothing written opens, as no line', async () => {
    const editor = await page(card({ overlay: { view: 'agenda', agenda: { mode: 'summary' } } }));
    await changeField(editor, VIEW, 'grid');
    expect(lastConfig(editor)).toEqual(card({ overlay: { agenda: { mode: 'summary' } } }));
  });
});

describe('Opens In', () => {
  it.each<[Layout | undefined, string, string]>([
    ['agenda', 'summary', 'summary'],
    ['agenda', 'day_cards', 'day_cards'],
    ['agenda', 'list', 'list'],
    ['month', 'week', 'weeks'],
    ['year', 'dates', 'dates'],
    [undefined, 'day', 'day'],
  ])('for %s, picked as %s, is that layout’s one line', async (view, pick, mode) => {
    const layout = view ?? 'time_grid';
    const other = layout === 'agenda' ? 'month' : 'agenda';
    const rest = { ...(view && { view }), [other]: { mode: other === 'month' ? 'weeks' : 'list' } };
    // The card opens the layout in another mode, so the one picked is always said.
    const first = { agenda: 'day_cards', month: 'day_list', year: 'planner', time_grid: 'days' };
    const own = { [layout]: { mode: pick === 'day_cards' ? 'summary' : first[layout] } };
    const editor = await page(card({ ...own, overlay: rest }));
    expect(valueOf(editor, MODE)).toBe('same');
    await changeField(editor, MODE, pick);
    const saved = lastConfig(editor)!;
    expect(saved).toEqual(card({ ...own, overlay: { ...rest, [layout]: { mode } } }));
    expect(layoutModes(composeFullSize(saved), layout).opens).toBe(mode);
    expect(valueOf(editor, MODE)).toBe(pick);
    await changeField(editor, MODE, 'same');
    expect(lastConfig(editor)).toEqual(card({ ...own, overlay: rest }));
  });

  it('is offered with those viewers can pick, where the list leaves it out', async () => {
    const overlay = { view: 'agenda', agenda: { modes: ['list', 'summary'] } };
    const editor = await page(card({ overlay }));
    await changeField(editor, MODE, 'day_cards');
    expect(lastConfig(editor)!.overlay).toEqual({
      view: 'agenda',
      agenda: { mode: 'day_cards', modes: ['list', 'summary', 'day_cards'] },
    });
  });

  it('says what it opens in where Same as on the Card is not what the card opens in', async () => {
    const facts = async (config: Raw) =>
      text($$(await page(card(config)), `[data-setting="${MODE}"] .setting-facts`)[0]);
    expect(await facts({ overlay: { view: 'agenda', agenda: { modes: ['summary'] } } })).toBe(
      'Opens in Summary at full size',
    );
    expect(await facts({ overlay: { view: 'year', year: { modes: ['dates'] } } })).toBe(
      'Opens in Dates at full size',
    );
    expect(await facts({ overlay: { days_to_show: 1 } })).toBe(
      'From the Card Days To Show is 1, so Grid is always one day',
    );
    expect(await facts({ overlay: { view: 'agenda' } })).not.toContain('Opens in');
  });

  it('folds Days To Show where it is only for what viewers switch to, and leaves it out where nothing counts days', async () => {
    const DAYS = 'actions:overlay.days_to_show';
    const row = (editor: EditorElement) =>
      editor.shadowRoot!.querySelector(`[data-setting="${DAYS}"]`);
    const facts = '.setting-facts';
    for (const view of ['month', 'year']) {
      const editor = await page(card({ overlay: { view } }), false);
      expect(text(row(editor)!.querySelector(facts)!)).toContain('Only in Agenda and Grid');
      expect(editor.shadowRoot!.querySelector(`button[data-field="${DAYS}"]`)).not.toBeNull();
      // With no way to a layout that counts days, only a stored count is left, and its Reset.
      const alone = { view, toolbar: { show: true, view_switcher: false } };
      expect(row(await page(card({ overlay: alone })))).toBeNull();
      const stored = await page(card({ overlay: { ...alone, days_to_show: 3 } }));
      expect(row(stored)).toBeNull();
      expect(text(stored.shadowRoot!.querySelector('.page')!)).toContain(
        'Stored but not in use: Days To Show (3)',
      );
    }
    const grid = row(await page(card(), false))!;
    expect(text(grid.querySelector(facts)!)).not.toContain('Only in');
    expect(grid.querySelector('ha-form')).not.toBeNull();
  });

  it('has no Several Days in a Grid of one day', async () => {
    const editor = await page(card({ overlay: { days_to_show: 1 } }));
    expect(boxes(editor)).toEqual([['day', true]]);
    expect(boxes(await page(card()))).toHaveLength(2);
  });

  it('keeps full size as it was while the card’s own mode moves', async () => {
    const editor = await mountEditor(
      card({ agenda: { mode: 'summary' }, overlay: { view: 'agenda' } }),
    );
    await changeField(editor, 'layout:list.start' as FieldId, 'day_cards');
    expect(lastConfig(editor)).toEqual(
      card({
        agenda: { mode: 'day_cards' },
        overlay: { view: 'agenda', agenda: { mode: 'summary' } },
      }),
    );
  });
});

describe('Viewers Can Pick', () => {
  it('shows the card’s until full size has its own, the mode it opens in always checked', async () => {
    const config = card({ agenda: { modes: ['list', 'summary'] }, overlay: { view: 'agenda' } });
    const editor = await page(config);
    expect(boxes(editor)).toEqual([
      ['list', true],
      ['column_list', false],
      ['day_cards', false],
      ['summary', true],
    ]);
    const start = $$(editor, `[data-field="${MODES}"] input[value="list"]`)[0];
    expect(start.getAttribute('aria-disabled')).toBe('true');
    await press(editor, `[data-field="${MODES}"] input[value="day_cards"]`);
    expect(lastConfig(editor)).toEqual(
      card({
        ...config,
        overlay: { view: 'agenda', agenda: { modes: ['list', 'summary', 'day_cards'] } },
      }),
    );
    await press(editor, `[data-field="${MODES}"] input[value="day_cards"]`);
    expect(lastConfig(editor)).toEqual(config);
  });

  it('keeps the start as another mode is checked, where only its list said it', async () => {
    const year = { mode: 'dates', modes: ['month_columns', 'dates'] };
    const editor = await page(
      card({ year, overlay: { view: 'year', year: { modes: ['month_columns'] } } }),
    );
    await press(editor, `[data-field="${MODES}"] input[value="dates"]`);
    expect(lastConfig(editor)!.overlay).toEqual({ view: 'year', year: { mode: 'month_columns' } });
    const start = $$(editor, `[data-field="${MODES}"] input[value="month_columns"]`)[0];
    expect(start.getAttribute('aria-disabled')).toBe('true');
  });

  it.each([
    [{ modes: ['days'] }, { days_to_show: 1 }],
    [undefined, { days_to_show: 1 }],
    [undefined, { time_grid: { days_to_show: 1 } }],
    [undefined, { time_grid: { days: { days_to_show: 1 } } }],
  ])('has Day alone, and locked, in a Grid of one day: %j %j', async (time_grid, overlay) => {
    const editor = await page(card({ ...(time_grid && { time_grid }), overlay }));
    expect(boxes(editor)).toEqual([['day', true]]);
    const [box] = $$(editor, `[data-field="${MODES}"] input`);
    expect(box.getAttribute('aria-disabled')).toBe('true');
  });

  it('names the modes of the layout it opens in', async () => {
    const said = async (view: string) =>
      $$(await page(card({ overlay: { view } })), `[data-field="${MODES}"] label`).map(text);
    expect((await said('month')).map((each) => each.split(',')[0])).toEqual(
      expect.arrayContaining([expect.stringContaining('Weeks')]),
    );
    expect((await said('year')).join()).toContain('Month Columns');
    expect((await said('time_grid')).join()).toContain('Several Days');
  });
});

describe('what the page lists besides', () => {
  it('has the modes of the layouts it doesn’t open in, by name, and not those it says itself', async () => {
    const editor = await page(
      card({
        overlay: {
          view: 'month',
          month: { mode: 'weeks', modes: ['weeks'] },
          agenda: { mode: 'summary' },
          year: { mode: 'dates' },
        },
      }),
    );
    const rows = $$(editor, '[data-focus^="full-size:remove:"]').map((row) => row.dataset.focus);
    expect(rows.sort()).toEqual([
      'full-size:remove:overlay.agenda.mode',
      'full-size:remove:overlay.year.mode',
    ]);
    const heading = '.page-group[data-heading="heading.full_size_more"]';
    expect(text($$(editor, heading)[0])).toMatch(/Opens In in Agenda ?Summary/);
    expect(text($$(editor, heading)[0])).toMatch(/Opens In in Year ?Dates/);
  });

  it('names every mode in its layout’s words, there and on Stored Settings', async () => {
    const overlay = {
      view: 'agenda',
      agenda: { mode: 'summary' },
      month: { mode: 'weeks', modes: ['weeks', 'day_list', 'later'] },
      time_grid: { mode: 'day', modes: ['day'] },
    };
    const said = [
      'Opens In in Month Weeks',
      'Viewers Can Pick in Month Weeks, Day List, later (From YAML)',
      'Opens In in Grid Day',
      'Viewers Can Pick in Grid Day',
    ];
    const editor = await page(card({ overlay }));
    const heading = $$(editor, '.page-group[data-heading="heading.full_size_more"]')[0];
    const spaced = (node: Element) =>
      [...node.querySelectorAll('span')]
        .filter((each) => each.children.length === 0)
        .map(text)
        .join(' ');
    for (const each of said) expect(spaced(heading)).toContain(each);
    const other = await mountEditor(card({ overlay }));
    await press(other, '[data-focus="more:audit"]');
    const rows = $$(other, '[data-audit^="overlay."]').map(spaced).join(' · ');
    for (const each of [...said, 'Layout Agenda', 'Opens In Summary']) expect(rows).toContain(each);
  });

  it('is found by its path, and leads to another layout’s line rather than its own setting', async () => {
    const overlay = { view: 'agenda', agenda: { mode: 'list' }, month: { mode: 'weeks' } };
    const editor = await mountEditor(card({ overlay }));
    await searchFor(editor, 'overlay.agenda.mode');
    expect(JSON.stringify(resultRows(editor))).toContain('List');
    await searchFor(editor, 'overlay.month.mode');
    const found = resultRows(editor);
    expect(found).toHaveLength(1);
    expect(JSON.stringify(found)).toContain('Opens In in Month');
    expect(JSON.stringify(found)).toContain('Weeks');
    // Nothing there edits the layout full size opens in.
    expect($$(editor, `.result [data-field="${MODE}"]`)).toEqual([]);
    await press(editor, '.result button.nav-row');
    await new Promise((done) => setTimeout(done, 0));
    await editor.updateComplete;
    const focused = editor.shadowRoot!.activeElement as HTMLElement;
    expect(focused.dataset.focus).toBe('full-size:remove:overlay.month.mode');
    focused.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.overlay).toEqual({ view: 'agenda', agenda: { mode: 'list' } });
  });

  it('keeps a mode it doesn’t know as every other is checked', async () => {
    const overlay = { view: 'month', month: { modes: ['weeks', 'future_mode'] } };
    const editor = await page(card({ overlay }));
    for (const [mode, checked] of boxes(editor)) {
      if (!checked) await press(editor, `[data-field="${MODES}"] input[value="${String(mode)}"]`);
    }
    const { modes } = (lastConfig(editor)!.overlay as { month: { modes: string[] } }).month;
    expect(modes).toContain('future_mode');
    expect(modes).toHaveLength(4);
  });

  it('knows a Grid of one day by its count, on the card and full size', () => {
    const one = (config: Raw) => [
      isOneDayGrid(toViews(card(config)), false),
      isOneDayGrid(toViews(card(config)), true),
    ];
    expect(one({})).toEqual([false, false]);
    expect(one({ time_grid: { mode: 'day', modes: ['day'] } })).toEqual([false, false]);
    // Full size shows seven days whatever the card shows.
    expect(one({ time_grid: { days_to_show: 1 } })).toEqual([true, false]);
    expect(one({ overlay: { days_to_show: 1 } })).toEqual([false, true]);
    expect(one({ days_to_show: 1 })).toEqual([true, false]);
  });

  it('blames the count, not the list, where one day leaves Grid a single mode', async () => {
    const overlay = {
      view: 'time_grid',
      time_grid: { mode: 'days', modes: ['days', 'day'], days_to_show: 1 },
    };
    const editor = await mountEditor(card({ overlay }));
    await press(editor, '[data-focus="more:audit"]');
    const row = text($$(editor, '[data-audit="overlay.time_grid.mode"]')[0]);
    expect(row).toContain('Several Days');
    expect(row).toContain('With one day to show, Grid opens in Day');
    expect(row).not.toContain('leaves it out');
    const list = text($$(editor, '[data-audit="overlay.time_grid.modes"]')[0]);
    expect(list).toContain('All Modes');
    expect(list).not.toContain('Default');
  });

  it('is in Stored Settings by its line in the YAML, with a warning where the list leaves it out', async () => {
    const overlay = { view: 'year', year: { mode: 'planner', modes: ['dates'] } };
    const editor = await mountEditor(card({ overlay }));
    await press(editor, '[data-focus="more:audit"]');
    const row = text($$(editor, '[data-audit="overlay.year.mode"]')[0]);
    expect(row).toContain('Planner');
    expect(row).toContain('Viewers Can Pick leaves it out, so Year opens in Dates');
  });
});
