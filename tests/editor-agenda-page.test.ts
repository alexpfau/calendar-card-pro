/**
 * Agenda as one layout in the editor (backlog item 764): one row on the overview, one page with five
 * topics, and List, Summary and Day Cards as modes the bar turns a topic to. The bar itself, its words
 * and its links are `editor-mode-bar.test.ts`'s; what each mode's page reads and writes is held to the
 * card in `editor-one-mode.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type EditorElement,
  besidePreview,
  changeField,
  editLayout,
  entry,
  factsOf,
  formOf,
  goOverview,
  lastConfig,
  mountEditor,
  openPageOf,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';
import type { Route } from '../src/rendering/editor/navigation';
import { PICK_PARTS } from '../src/rendering/editor/pick';
import { CARD_TAG, type PickedPart } from '../src/rendering/editor/views/pick';

const GAP = 'layout:event_gap' as FieldId;
const STARTS = 'layout:list.start' as FieldId;
const PICKS = 'layout:list.modes' as FieldId;
const LOCATION = 'events:show_location' as FieldId;

const card = (agenda: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  ...(Object.keys(agenda).length > 0 && { agenda }),
  ...rest,
});

const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const $$ = (editor: EditorElement, selector: string) => [
  ...editor.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const focus = (key: string) => `[data-focus="${CSS.escape(key)}"]`;
const setting = (id: FieldId) => $(editorOf, `[data-setting="${CSS.escape(id)}"]`);
let editorOf: EditorElement;

async function press(editor: EditorElement, key: string): Promise<void> {
  const target = $(editor, focus(key));
  expect(target, key).not.toBeNull();
  target!.click();
  await editor.updateComplete;
}

/** The bar's choices, the chosen one marked. */
const bar = (editor: EditorElement) =>
  $$(editor, '.mode-choice').map(
    (each) => `${text(each)}${each.getAttribute('aria-pressed') === 'true' ? ' *' : ''}`,
  );

/** A topic of Agenda's, opened as a user does, from its page. */
async function topic(
  config: unknown,
  page = 'size_spacing',
  layout = 'agenda',
): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await press(editor, `layout:${layout}`);
  await press(editor, `nav:${page}`);
  return (editorOf = editor);
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('the mode a topic opens on', () => {
  const lines = { event_gap: '9px', day_spacing: '12px' };

  it.each<[string, Record<string, unknown>, Record<string, unknown>, number]>([
    ['all of Agenda on a card that says nothing', {}, {}, 0],
    [
      'all of Agenda where its modes share what is said',
      { ...lines, list: { lanes: true } },
      {},
      0,
    ],
    ['List, for which an earlier version wrote everything', { list: lines }, {}, 1],
    ['Day Cards where the card opens in them', { mode: 'day_cards', day_cards: lines }, {}, 3],
    [
      'all of Agenda where another mode than it opens in has the lines',
      { day_cards: lines },
      {},
      0,
    ],
    [
      'all of Agenda over what only Column List has at all',
      { mode: 'column_list', column_list: { column_width: '300px' } },
      {},
      0,
    ],
    // Which takes what List has.
    ['Column List over List’s lines', { mode: 'column_list', list: lines }, {}, 2],
    ['List on a card that opens in Grid', { list: lines }, { view: 'time_grid' }, 1],
  ])('is %s', async (_, agenda, rest, at) => {
    const editor = await topic(card(agenda, rest));
    expect(bar(editor).findIndex((each) => each.endsWith('*'))).toBe(at);
    // A page that opens on one mode says why.
    const why =
      /this card sets more for (List|Column List|Day Cards), which it opens in, than for all of Agenda\./;
    expect(why.test(text($(editor, '.mode-line')))).toBe(at !== 0);
    // The next topic and another layout's way back open alike.
    await press(editor, 'also:grid');
    await press(editor, 'also:agenda');
    expect(bar(editor).findIndex((each) => each.endsWith('*'))).toBe(at);
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('is List’s for the card an earlier version of the editor saved, whose values show', async () => {
    const editor = await topic({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      list: { event_gap: '9px', day_spacing: '12px' },
    });
    expect(text($(editor, '.page-title'))).toBe('Size & Spacing · List');
    expect(valueOf(editor, GAP)).toBe('9px');
    await changeField(editor, GAP, '11px');
    expect(lastConfig(editor)!.agenda).toEqual({
      list: { event_gap: '11px', day_spacing: '12px' },
    });
  });
});

describe('the page of all of Agenda', () => {
  it('has the few settings one mode alone reads, which are written under it', async () => {
    const editor = await topic(card());
    await openPageOf(editor, 'layout:column.min_day_width');
    await changeField(editor, 'layout:column.min_day_width', 150);
    expect(lastConfig(editor)!.agenda).toEqual({ day_cards: { min_day_width: 150 } });
    await openPageOf(editor, 'layout:list.column_width');
    await changeField(editor, 'layout:list.column_width', '300px');
    expect(lastConfig(editor)!.agenda).toEqual({
      column_list: { column_width: '300px' },
      day_cards: { min_day_width: 150 },
    });
  });

  it('names the modes that read a setting where not every one does', async () => {
    const editor = await topic(card(), 'events');
    await openPageOf(editor, 'events:location_font_size');
    expect(factsOf(editor, 'events:location_font_size')).toContain(
      'List · Column List · Day Cards',
    );
    expect(factsOf(editor, 'events:event_font_size').join()).not.toContain('Day Cards');
  });

  it('says a mode’s built-in value where it is another, until a line for all of them beats it', async () => {
    const EMPTY = 'content:show_empty_days' as FieldId;
    const editor = await topic(card(), 'which_events');
    expect(valueOf(editor, EMPTY)).toBe(false);
    expect(factsOf(editor, EMPTY)).toContain('Day Cards Default: On');
    await changeField(editor, EMPTY, true);
    expect(lastConfig(editor)!.agenda).toEqual({ show_empty_days: true });
    expect(factsOf(editor, EMPTY).join()).not.toContain('Day Cards');
  });

  it('writes a change for every mode, over none that has a line of its own', async () => {
    const editor = await topic(card({ event_gap: '4px', day_cards: { event_gap: '9px' } }));
    expect(bar(editor)).toEqual([
      'All of Agenda *',
      'List',
      'Column List',
      'Day Cards (1)',
      'Summary',
    ]);
    expect(text(setting(GAP))).toContain('Day Cards: 9px');
    await changeField(editor, GAP, '7px');
    expect(lastConfig(editor)!.agenda).toEqual({
      event_gap: '7px',
      day_cards: { event_gap: '9px' },
    });
  });
});

describe('what Agenda opens in', () => {
  it('is picked on its page, whatever the card opens in', async () => {
    const editor = await topic(card({}, { view: 'time_grid' }), 'opening');
    await changeField(editor, STARTS, 'day_cards');
    expect(lastConfig(editor)).toMatchObject({ view: 'time_grid', agenda: { mode: 'day_cards' } });
    await changeField(editor, STARTS, 'list');
    expect(lastConfig(editor)).not.toHaveProperty('agenda');
  });

  it('is always among those viewers can pick, and every one offered needs no list', async () => {
    const editor = await topic(card({ modes: ['list', 'day_cards'] }), 'opening');
    expect(valueOf(editor, PICKS)).toEqual(['list', 'day_cards']);
    await changeField(editor, STARTS, 'summary');
    expect(lastConfig(editor)!.agenda).toEqual({
      mode: 'summary',
      modes: ['list', 'day_cards', 'summary'],
    });
    await changeField(editor, PICKS, ['list', 'summary']);
    expect(lastConfig(editor)!.agenda).toEqual({ mode: 'summary', modes: ['list', 'summary'] });
    await changeField(editor, PICKS, ['list', 'column_list', 'summary', 'day_cards']);
    expect(lastConfig(editor)!.agenda).toEqual({ mode: 'summary' });
  });

  it('leaves a narrow card’s start as it is written, whichever mode is edited or opens', async () => {
    const narrow = { view: 'agenda', below: 700 };
    const editor = await topic(card({ mode: 'day_cards' }, { narrow }), 'opening');
    await changeField(editor, STARTS, 'summary');
    expect(lastConfig(editor)?.narrow).toEqual(narrow);
    expect(lastConfig(editor)?.agenda).toEqual({ mode: 'summary' });
    await press(editor, 'mode:day_cards');
    await changeField(editor, 'content:days_to_show', 4);
    expect(lastConfig(editor)?.narrow).toEqual(narrow);
    const { shadowRoot } = await topic(
      card({}, { narrow: { ...narrow, mode: 'summary' } }),
      'opening',
    );
    shadowRoot!.querySelector<HTMLElement>(focus('fold:layout:list.modes'))!.click();
    await editorOf.updateComplete;
    expect(text(shadowRoot!.querySelector('[data-field="layout:list.modes"]'))).toMatch(
      /Summary ?Narrow Start/,
    );
  });

  it('keeps its mode as Starting Layout picks Agenda again', async () => {
    const editor = await mountEditor(card({ mode: 'day_cards' }, { view: 'time_grid' }));
    await changeField(editor, 'card:starting_layout', 'agenda');
    expect(lastConfig(editor)).toEqual(card({ mode: 'day_cards' }, { view: 'agenda' }));
  });
});

describe('Summary’s page', () => {
  it('draws what a Summary reads, and writes it there', async () => {
    const editor = await topic(card(), 'events');
    await press(editor, 'mode:summary');
    expect(text($(editor, '.page-title'))).toBe('Event Appearance · Summary');
    expect($(editor, `[data-field="${LOCATION}"]`)).toBeNull();
    const size = 'events:event_font_size' as FieldId;
    await editLayout(editor, 'summary');
    await changeField(editor, size, '13px');
    expect(lastConfig(editor)!.agenda).toEqual({ summary: { event_font_size: '13px' } });
  });
});

describe('how a Summary names its months', () => {
  const MONTH = 'day_header:show_month' as FieldId;
  const WIDTH = 'separators:month_separator_width' as FieldId;
  const LABEL = 'separators:month_separator_label' as FieldId;
  const row = (editor: EditorElement, id: FieldId) =>
    text($(editor, `[data-setting="${CSS.escape(id)}"]`));

  it('shows on Summary’s page, and beside what the other modes have', async () => {
    const editor = await mountEditor(card());
    await editLayout(editor, 'summary');
    await openPageOf(editor, MONTH);
    expect(valueOf(editor, MONTH)).toBe(false);
    await openPageOf(editor, WIDTH);
    expect([valueOf(editor, WIDTH), valueOf(editor, LABEL)]).toEqual(['1px', true]);
    // Folded, the row says what applies.
    expect(row(editor, WIDTH)).toBe('Month Rule Width1px Default');
    await editLayout(editor, 'agenda');
    await openPageOf(editor, MONTH);
    expect(factsOf(editor, MONTH)).toEqual(['Summary Default: Off']);
  });

  it('is written where it is another, and leaves with its default', async () => {
    const editor = await mountEditor(card());
    await editLayout(editor, 'summary');
    await changeField(editor, MONTH, true);
    expect(lastConfig(editor)!.agenda).toEqual({ summary: { show_month: true } });
    await changeField(editor, WIDTH, '0px');
    expect(lastConfig(editor)!.agenda).toEqual({
      summary: { show_month: true, month_separator_width: '0px' },
    });
    await changeField(editor, WIDTH, '1px');
    await changeField(editor, MONTH, false);
    expect(lastConfig(editor)!.agenda).toBeUndefined();
  });
});

describe('the week’s dates and the weekend’s background', () => {
  const DATES = 'separators:week_separator_label' as FieldId;
  const WEEK = 'separators:week_separator_width' as FieldId;
  const NAME = 'separators:month_separator_label' as FieldId;
  const SHADE = 'layout:weekend_background_color' as FieldId;

  const values = async (editor: EditorElement, ids: FieldId[]) => {
    const read: unknown[] = [];
    for (const id of ids) {
      await openPageOf(editor, id);
      read.push(valueOf(editor, id));
    }
    return read;
  };

  it('are one switch, which brings the line along and leaves out the month’s name', async () => {
    const editor = await mountEditor(card());
    await editLayout(editor, 'agenda');
    expect(await values(editor, [DATES, WEEK, NAME])).toEqual([false, '0px', true]);
    await changeField(editor, DATES, true);
    expect(lastConfig(editor)!.agenda).toEqual({ week_separator_label: true });
    expect(await values(editor, [DATES, WEEK, NAME])).toEqual([true, '1px', false]);
    // Each can still be said otherwise, and goes again with what the switch brings.
    await changeField(editor, WEEK, '0px');
    await changeField(editor, NAME, true);
    expect(lastConfig(editor)!.agenda).toEqual({
      week_separator_label: true,
      week_separator_width: '0px',
      month_separator_label: true,
    });
    await changeField(editor, WEEK, '1px');
    await changeField(editor, NAME, false);
    await changeField(editor, DATES, false);
    expect(lastConfig(editor)!.agenda).toBeUndefined();
  });

  it.each([
    ['list', 'list'],
    ['column_list', 'column_list'],
    ['summary', 'summary'],
    ['column', 'day_cards'],
  ])('are written for one mode on its own page: %s', async (scope, mode) => {
    const editor = await mountEditor(card({ week_separator_label: true }));
    await editLayout(editor, scope);
    expect(await values(editor, [DATES, WEEK])).toEqual([true, '1px']);
    await changeField(editor, DATES, false);
    await changeField(editor, SHADE, 'gray');
    expect(lastConfig(editor)!.agenda).toEqual({
      week_separator_label: true,
      [mode]: { week_separator_label: false, weekend_background_color: 'gray' },
    });
    await changeField(editor, DATES, true);
    expect(lastConfig(editor)!.agenda).toEqual({
      week_separator_label: true,
      [mode]: { weekend_background_color: 'gray' },
    });
  });

  it('say on a mode’s page where they come from', async () => {
    const editor = await mountEditor(
      card({ week_separator_label: true, weekend_background_color: 'gray' }),
    );
    await editLayout(editor, 'summary');
    for (const id of [DATES, SHADE]) {
      await openPageOf(editor, id);
      expect(factsOf(editor, id), id).toEqual(['From Agenda']);
    }
  });

  it('are no setting of the other layouts’, whose shading is their own', async () => {
    const editor = await mountEditor(card());
    for (const layout of ['grid', 'month']) {
      await editLayout(editor, layout);
      await openPageOf(editor, 'layout:day_spacing' as FieldId).catch(() => undefined);
      await unfoldAll(editor);
      expect($(editor, `[data-setting="${CSS.escape(DATES)}"]`), layout).toBeNull();
      expect($(editor, `[data-setting="${CSS.escape(SHADE)}"]`), layout).toBeNull();
    }
  });
});

describe('a value a mode shares with all of Agenda', () => {
  const SAME = 'same as Agenda';
  /** What one of a mode's settings says and shows on its page, and what all of Agenda's shows. */
  async function said(agenda: Record<string, unknown>, mode: string, id: FieldId) {
    const editor = await mountEditor(card(agenda));
    await editLayout(editor, mode);
    await openPageOf(editor, id);
    const [facts, own] = [factsOf(editor, id).join(), valueOf(editor, id)];
    await editLayout(editor, 'agenda');
    await openPageOf(editor, id);
    return { facts, own, all: valueOf(editor, id) };
  }

  it.each<[string, string, unknown, FieldId, Record<string, unknown>?]>([
    ['summary', 'show_month', false, 'day_header:show_month'],
    ['summary', 'day_font_size', '20px', 'day_header:day_font_size'],
    ['column', 'show_empty_days', true, 'content:show_empty_days'],
    ['column', 'split_multiday_events', true, 'content:split_multiday_events'],
  ])('is not the default %s has of its own for %s', async (layout, key, value, id, shared = {}) => {
    const mode = layout === 'column' ? 'day_cards' : layout;
    const its = await said({ ...shared, [mode]: { [key]: value } }, layout, id);
    expect(its.own).toEqual(value);
    expect(its.all).not.toEqual(value);
    expect(its.facts).toMatch(/^Set for /);
    expect(its.facts).not.toContain(SAME);
    // Written for all of Agenda, it is.
    const both = await said({ ...shared, [key]: value, [mode]: { [key]: value } }, layout, id);
    expect(both.all).toEqual(value);
    expect(both.facts).toContain(SAME);
  });

  it('is one both take from the card, or by default', async () => {
    const id = 'events:event_font_size' as FieldId;
    const its = await said({ summary: { event_font_size: '14px' } }, 'summary', id);
    expect(its.all).toBe('14px');
    expect(its.facts).toContain(SAME);
  });
});

describe('Lines per Day', () => {
  const LINES = 'layout:list.lines' as FieldId;

  it('is Summary’s alone, a number under it, and one line where it says nothing', async () => {
    const editor = await topic(card({ event_gap: '9px' }), 'opening');
    // Folded, its row says what applies.
    expect(text($(editor, '[data-setting="layout:list.lines"]'))).toMatch(
      /^Lines per Day ?One line Only in Summary\. Agenda opens in List\./,
    );
    await press(editor, 'mode:list');
    expect($(editor, '[data-setting="layout:list.lines"]')).toBeNull();
    await press(editor, 'mode:summary');
    await changeField(editor, LINES, '3');
    const wrote = (lines: number) => ({ event_gap: '9px', summary: { lines } });
    expect(lastConfig(editor)?.agenda).toEqual(wrote(3));
    expect(valueOf(editor, LINES)).toBe('3');
    await changeField(editor, LINES, 'all');
    expect(lastConfig(editor)?.agenda).toEqual(wrote(0));
    expect(valueOf(editor, LINES)).toBe('all');
    await changeField(editor, LINES, '1');
    expect(lastConfig(editor)?.agenda).toEqual({ event_gap: '9px' });
  });

  it('writes the same line from all of Agenda, and keeps one it cannot read', async () => {
    const editor = await topic(card({ event_gap: '9px' }), 'opening');
    await changeField(editor, LINES, '2');
    expect(lastConfig(editor)?.agenda).toEqual({ event_gap: '9px', summary: { lines: 2 } });
    const odd = await topic(card({ event_gap: '9px', summary: { lines: 7 } }), 'opening');
    await changeField(odd, 'content:days_to_show', 5);
    expect(lastConfig(odd)?.agenda).toEqual({
      event_gap: '9px',
      days_to_show: 5,
      summary: { lines: 7 },
    });
  });
});

describe('whether the days scroll on', () => {
  const SCROLL = 'layout:scroll' as FieldId;
  const ROW = '[data-setting="layout:scroll"]';

  it('is one setting, for all of Agenda or a mode of it, and asks no height of Day Cards', async () => {
    const editor = await topic(card({}), 'opening');
    expect(text($(editor, ROW))).toMatch(
      /^After These Days ?Scroll on, where the card has a height/,
    );
    await changeField(editor, SCROLL, 'off');
    expect(lastConfig(editor)?.agenda).toEqual({ scroll: 'off' });
    for (const mode of ['list', 'column_list', 'summary']) {
      await press(editor, `mode:${mode}`);
      expect([mode, text($(editor, ROW))]).toEqual([mode, expect.stringContaining('Stop there')]);
    }
    await changeField(editor, SCROLL, 'auto');
    expect(lastConfig(editor)?.agenda).toEqual({ scroll: 'off', summary: { scroll: 'auto' } });
    await press(editor, 'mode:day_cards');
    expect(text($(editor, ROW))).toContain('Stop there');
    await changeField(editor, SCROLL, 'auto');
    const { schema } = formOf(editor, SCROLL) as unknown as {
      schema: Array<{ selector: { select: { options: Array<{ label: string }> } } }>;
    };
    expect(schema[0].selector.select.options.map(({ label }) => label)).toEqual([
      'Scroll on',
      'Stop there',
    ]);
    expect(lastConfig(editor)?.agenda).toMatchObject({ day_cards: { scroll: 'auto' } });
  });

  it('is Column List’s from List, where it has none of its own', async () => {
    const editor = await topic(card({ list: { scroll: 'off' } }), 'opening');
    await press(editor, 'mode:column_list');
    expect(text($(editor, ROW))).toContain('Stop there From List');
    await press(editor, 'mode:summary');
    expect(text($(editor, ROW))).toContain('Scroll on');
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>, string, boolean]>([
    ['List', {}, { card_height: 'auto' }, 'all', true],
    ['Summary', { mode: 'summary' }, { card_height: 'auto' }, 'all', true],
    ['List by its own line', { list: { card_height: 'auto' } }, {}, 'all', true],
    ['rows that fit the content', {}, { grid_options: { rows: 'auto' } }, 'all', true],
    ['a maximum', {}, { card_max_height: '600px' }, 'all', true],
    ['the height a card has by itself', {}, {}, 'all', false],
    ['the same in Summary', { mode: 'summary' }, {}, 'summary', false],
    ['Month’s own, which its List has too', {}, { view: 'month' }, 'list', false],
    [
      'Column List, which has a height of its own',
      { mode: 'column_list' },
      { card_height: 'auto' },
      'all',
      false,
    ],
    ['Day Cards', { mode: 'day_cards' }, { card_height: 'auto' }, 'all', false],
    ['List on its own page', { mode: 'column_list' }, { card_height: 'auto' }, 'list', true],
    [
      'a Year that ends with its dates',
      {},
      { view: 'year', year: { mode: 'planner', planner: { scroll: 'off' } } },
      'list',
      true,
    ],
    ['a Year that goes on', {}, { view: 'year' }, 'list', false],
    [
      'List beside a Summary sized by itself',
      { mode: 'summary', summary: { card_height: '500px' } },
      {},
      'list',
      true,
    ],
    ['a card height', {}, { card_height: '600px' }, 'all', false],
    ['List’s own', { list: { card_height: '600px' } }, { card_height: 'auto' }, 'all', false],
    ['a height for the events', {}, { card_height: 'auto', height: '400px' }, 'all', false],
    [
      'rows on a Sections dashboard',
      {},
      { card_height: 'auto', grid_options: { rows: 8 } },
      'all',
      false,
    ],
    ['Stop there', { scroll: 'off' }, { card_height: 'auto' }, 'all', false],
  ])('says that days end without a height: %s', async (_name, agenda, rest, mode, said) => {
    const editor = await topic(card(agenda, rest), 'opening');
    if (mode !== 'all') await press(editor, `mode:${mode}`);
    expect(text(editor.shadowRoot as unknown as Element).includes('With a height, it fills')).toBe(
      said,
    );
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['Summary’s', { mode: 'summary', summary: { scroll: null } }, 'summary'],
    ['Agenda’s', { scroll: null }, 'all'],
    ['Column List’s', { list: { scroll: 'off' }, column_list: { scroll: null } }, 'column_list'],
  ])('shows what %s empty line comes to, and leaves it there', async (_name, agenda, mode) => {
    const editor = await topic(card(agenda, { scroll: 'off' }), 'opening');
    if (mode !== 'all') await press(editor, `mode:${mode}`);
    expect(valueOf(editor, SCROLL)).toBe('auto');
    await changeField(editor, 'content:days_to_show' as FieldId, 5);
    expect(lastConfig(editor)?.agenda).toMatchObject(agenda);
  });

  it('reads a bare off, and stands right under Days To Show', async () => {
    const editor = await topic(card({ summary: { scroll: false } }), 'opening');
    await press(editor, 'mode:summary');
    expect(valueOf(editor, SCROLL)).toBe('off');
    const rows = [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')];
    const at = rows.findIndex((row) => row.dataset.setting === SCROLL);
    expect(rows[at - 1].dataset.setting).toBe('content:days_to_show');
  });
});

describe('Card Height on a mode’s page', () => {
  const HEIGHT = 'layout:height_mode' as FieldId;
  const offers = async (config: object, layout: string, mode: string) => {
    const editor = await topic(config, 'size_spacing', layout);
    if (mode !== 'all') await press(editor, `mode:${mode}`);
    await unfoldAll(editor);
    const { schema } = formOf(editor, HEIGHT) as unknown as {
      schema: Array<{ selector: { select: { options: Array<{ value: string }> } } }>;
    };
    return schema[0].selector.select.options.map(({ value }) => value).includes('default');
  };

  it.each<[string, object, string, string, boolean]>([
    ['Agenda’s height', card({ card_height: '500px' }), 'agenda', 'list', false],
    [
      'one over it',
      card({ card_height: '500px', list: { card_height: '700px' } }),
      'agenda',
      'list',
      false,
    ],
    ['Agenda’s maximum', card({ card_max_height: '500px' }), 'agenda', 'summary', false],
    ['Agenda’s Fit content', card({ card_height: 'auto' }), 'agenda', 'day_cards', false],
    [
      'List’s under Column List',
      card({ list: { card_height: '500px' } }),
      'agenda',
      'column_list',
      false,
    ],
    ['List’s beside Summary', card({ list: { card_height: '500px' } }), 'agenda', 'summary', true],
    ['its own alone', card({ list: { card_height: '700px' } }), 'agenda', 'list', true],
    ['Agenda’s on its own page', card({ card_height: '500px' }), 'agenda', 'all', true],
    ['Grid’s', card({}, { time_grid: { card_height: '500px' } }), 'grid', 'days', false],
    ['Month’s', card({}, { month: { card_height: '500px' } }), 'month', 'weeks', false],
    ['the whole card’s', card({}, { card_height: '500px' }), 'grid', 'all', false],
  ])(
    'offers Automatic only where it comes to that: %s',
    async (_name, config, layout, mode, is) => {
      expect(await offers(config, layout, mode)).toBe(is);
    },
  );

  it.each<[string, object, string, number | undefined, string | null]>([
    ['a height', card({}, { time_grid: { card_height: '400px' } }), 'grid', 10, '10'],
    ['a maximum', card({}, { time_grid: { card_max_height: '400px' } }), 'grid', 10, '10'],
    ['Fit content', card({}, { time_grid: { card_height: 'auto' } }), 'grid', 10, '10'],
    ['no height', card(), 'grid', 10, null],
    [
      'a card that holds none',
      card({}, { time_grid: { card_height: '400px' } }),
      'grid',
      undefined,
      null,
    ],
  ])(
    'says that the card keeps its section’s rows: %s',
    async (_name, config, layout, rows, said) => {
      const editor = await topic(config, 'size_spacing', layout);
      await besidePreview(editor);
      // Which rows it holds is the preview's card's to say (`default-height.test.ts`).
      const preview = (editor.getRootNode() as ShadowRoot).querySelector(CARD_TAG)!;
      Object.defineProperty(preview, 'offsetWidth', { value: 400 });
      Object.assign(preview, { rowsHeld: rows });
      await vi.waitFor(() =>
        expect((editor as unknown as { _previewReading?: object })._previewReading).toBeDefined(),
      );
      await editor.updateComplete;
      const line = /this card is (\d+) rows tall/.exec(
        text(editor.shadowRoot as unknown as Element),
      );
      expect(line?.[1] ?? null).toBe(said);
    },
  );
});

describe('a calendar’s page', () => {
  const offersIcon = (editor: EditorElement) =>
    $(editor, '[data-setting="calendar:location_icon"]') !== null;

  it('reads what the card draws, whichever mode’s line says it', async () => {
    const without = await mountEditor(card({ list: { show_location: false } }));
    await openPageOf(without, 'calendar:show_location' as FieldId, entry(0));
    expect(offersIcon(without)).toBe(false);
    // Said for Day Cards alone, which this card doesn't open in, it takes nothing away.
    const beside = await mountEditor(card({ day_cards: { show_location: false } }));
    await openPageOf(beside, 'calendar:show_location' as FieldId, entry(0));
    expect(offersIcon(beside)).toBe(true);
  });
});

describe('a part picked in the preview', () => {
  /** Picks an event's title in a card that draws a layout. */
  async function pick(config: unknown, effectiveView: string): Promise<[Route, string]> {
    const editor = await mountEditor(config);
    const host = Object.assign(document.createElement('div'), { effectiveView });
    host.attachShadow({ mode: 'open' }).innerHTML = '<div class="event-title">Dentist</div>';
    document.body.append(host);
    const element = host.shadowRoot!.firstElementChild!;
    const target = PICK_PARTS.find(([parts]) =>
      parts.split(', ').includes('.event-title:not(.todo-title-text)'),
    )![1];
    (editor as unknown as { _pickPart(part: PickedPart): void })._pickPart({
      element,
      target,
    } as unknown as PickedPart);
    await editor.updateComplete;
    const { route } = (editor as unknown as { _nav: { route: Route } })._nav;
    return [route, text($(editor, '.page-title'))];
  }

  it('opens under the layout a narrow card opens in instead', async () => {
    const config = card({}, { view: 'month', narrow: { view: 'agenda' } });
    expect((await pick(config, 'list'))[0]).toMatchObject({ page: 'events', scope: 'agenda' });
    expect((await pick(config, 'month'))[0]).toMatchObject({ page: 'events', scope: 'month' });
  });

  it('opens in the mode whose lines draw it, else on all of Agenda', async () => {
    const cards = card({ day_cards: { event_font_size: '20px' } });
    expect((await pick(cards, 'column'))[1]).toBe('Event Appearance · Day Cards');
    expect((await pick(cards, 'list'))[1]).toBe('Event Appearance');
  });
});

describe('the overview', () => {
  it('has one row for Agenda, whichever of its modes the card opens in', async () => {
    for (const mode of ['list', 'summary', 'day_cards']) {
      const editor = await mountEditor(card({ mode }));
      await goOverview(editor);
      const rows = $$(editor, '[data-focus^="layout:"]').map((row) => row.dataset.focus);
      expect(rows).toEqual(['layout:agenda', 'layout:grid', 'layout:month', 'layout:shared']);
    }
  });
});
