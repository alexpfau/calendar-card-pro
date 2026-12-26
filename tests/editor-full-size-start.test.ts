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
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes } from '../src/config/v8/resolve';
import type { Layout } from '../src/config/v8/types';
import type { FieldId } from '../src/rendering/editor/field-index';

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
async function page(config: Raw): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await goPage(editor, 'full_size');
  await unfoldAll(editor);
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

  it('says where Days To Show does nothing', async () => {
    const facts = (editor: EditorElement) =>
      editor.shadowRoot!.querySelector('[data-setting="actions:overlay.days_to_show"]')!
        .textContent;
    for (const [view, name] of [
      ['month', 'Month'],
      ['year', 'Year'],
    ]) {
      expect(facts(await page(card({ overlay: { view } })))).toContain(`Not in ${name}`);
    }
    expect(facts(await page(card()))).not.toContain('Not in');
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
      ['summary', true],
      ['day_cards', false],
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

  it('is in Stored Settings by its line in the YAML, with a warning where the list leaves it out', async () => {
    const overlay = { view: 'year', year: { mode: 'planner', modes: ['dates'] } };
    const editor = await mountEditor(card({ overlay }));
    await press(editor, '[data-focus="more:audit"]');
    const row = text($$(editor, '[data-audit="overlay.year.mode"]')[0]);
    expect(row).toContain('Planner');
    expect(row).toContain('Viewers Can Pick leaves it out, so Year opens in Dates');
  });
});
