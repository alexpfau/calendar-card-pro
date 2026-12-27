/**
 * List in Columns under Opens In, for the card, for full size and in Quick Setup: a choice beside
 * Agenda's modes that the YAML says with `agenda.list.columns`. It has to say what the card opens in,
 * whoever wrote it, and to take back only what it writes itself.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { problems } from './helpers/card-problems';
import {
  type EditorElement,
  changeField,
  editLayout,
  factsOf,
  goOverview,
  goPage,
  lastConfig,
  mountEditor,
  openPageOf,
  pressReset,
  reportsOf,
  valueOf,
} from './helpers/editor-host';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes, nearest } from '../src/config/v8/resolve';
import type { FieldId } from '../src/rendering/editor/field-index';
import * as Profiles from '../src/rendering/editor/profiles';
import {
  type QuickSetupAnswers,
  buildQuickSetupConfig,
  initialAnswers,
  withLayout,
} from '../src/rendering/editor/quick-setup';
import type { StoryId } from '../src/rendering/editor/stories';

type Raw = Record<string, unknown>;
const START = 'layout:list.start' as FieldId;
const COLUMNS = 'layout:list.columns' as FieldId;
const FULL = 'actions:overlay.mode' as FieldId;
const IN_COLUMNS = 'list_columns';

const card = (rest: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  card_id: 'anna',
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
  ...rest,
});
const agenda = (block?: Raw) => card(block && { agenda: block });

const radios = (editor: EditorElement, id: FieldId) => [
  ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(`[data-field="${id}"] input`),
];
const checked = (editor: EditorElement, id: FieldId) =>
  radios(editor, id).find((radio) => radio.checked)?.value;
const lineUnder = (editor: EditorElement, id: FieldId, value: string) =>
  radios(editor, id)
    .find((radio) => radio.value === value)
    ?.closest('label')
    ?.querySelector('.display-description')
    ?.textContent?.trim();
const page = (editor: EditorElement) =>
  editor.shadowRoot!.querySelector('.page')!.textContent!.replace(/\s+/g, ' ');

async function pick(editor: EditorElement, id: FieldId, value: string): Promise<void> {
  radios(editor, id)
    .find((radio) => radio.value === value)!
    .click();
  await editor.updateComplete;
  await editor.updateComplete;
}

async function opening(config: Raw): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await editLayout(editor, 'agenda');
  await openPageOf(editor, START);
  return editor;
}
async function fullSize(config: Raw): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await goPage(editor, 'full_size');
  return editor;
}
/** What the YAML is now, whether or not the last pick changed it. */
const yamlOf = (editor: EditorElement, before: Raw) => lastConfig(editor) ?? before;

afterEach(() => document.body.replaceChildren());

describe('what the card opens in', () => {
  it.each<[string, Raw | undefined, string]>([
    ['nothing written', undefined, 'list'],
    ['`auto`', { list: { columns: 'auto' } }, IN_COLUMNS],
    ['a number', { list: { columns: 3 } }, IN_COLUMNS],
    ['one column for good', { list: { columns: 1 } }, 'list'],
    ['lanes before the columns', { lanes: true, list: { columns: 'auto' } }, 'list'],
    ['lanes off in List', { lanes: true, list: { columns: 2, lanes: false } }, IN_COLUMNS],
    ['another mode', { mode: 'summary', list: { columns: 'auto' } }, 'summary'],
  ])('is said with %s', async (_, block, shown) => {
    const editor = await opening(agenda(block));
    expect(checked(editor, START)).toBe(shown);
    expect(radios(editor, START).map(({ value }) => value)).toEqual([
      'list',
      IN_COLUMNS,
      'day_cards',
      'summary',
    ]);
  });

  it('is not offered where viewers can’t pick List', async () => {
    const editor = await opening(agenda({ modes: ['day_cards', 'summary'] }));
    expect(radios(editor, START).map(({ value }) => value)).not.toContain(IN_COLUMNS);
  });

  it('can’t be List in Columns while List has lanes, and says why', async () => {
    const editor = await opening(agenda({ lanes: true }));
    expect(lineUnder(editor, START, IN_COLUMNS)).toBe('Needs Calendar Lanes off for List');
    expect(radios(editor, START).find(({ value }) => value === IN_COLUMNS)!.disabled).toBe(true);
  });
});

describe('a pick', () => {
  it.each<[from: Raw | undefined, picked: string, to: Raw | undefined]>([
    [undefined, IN_COLUMNS, { list: { columns: 'auto' } }],
    [{ mode: 'summary' }, IN_COLUMNS, { mode: 'list', list: { columns: 'auto' } }],
    // What the author wrote already says it.
    [{ mode: 'summary', list: { columns: 3 } }, IN_COLUMNS, { mode: 'list', list: { columns: 3 } }],
    [{ list: { columns: 1 } }, IN_COLUMNS, { list: { columns: 'auto' } }],
    [{ list: { columns: 'auto' } }, 'list', undefined],
    // Neither reads the line, whoever wrote it, so both leave it.
    [{ list: { columns: 'auto' } }, 'day_cards', { mode: 'day_cards', list: { columns: 'auto' } }],
    [{ list: { columns: 1 } }, 'summary', { mode: 'summary', list: { columns: 1 } }],
    [{ list: { columns: 2 } }, 'day_cards', { mode: 'day_cards', list: { columns: 2 } }],
    [{ list: { columns: 2 } }, 'list', undefined],
    [
      { mode: 'day_cards', list: { columns: 'auto' } },
      'summary',
      { mode: 'summary', list: { columns: 'auto' } },
    ],
    [{ mode: 'day_cards', list: { columns: 'auto' } }, 'list', { mode: 'list' }],
    // Lanes stand before the columns, so List opens in lanes and the line stays.
    [
      { mode: 'summary', lanes: true, list: { columns: 'auto' } },
      'list',
      { mode: 'list', lanes: true, list: { columns: 'auto' } },
    ],
  ])('from %j to %s', async (from, picked, to) => {
    const before = agenda(from);
    const editor = await opening(before);
    await pick(editor, START, picked);
    const saved = yamlOf(editor, before);
    // List is what Agenda opens in anyway, so its mode may stand or not.
    const said = structuredClone(saved.agenda) as Raw | undefined;
    if (said?.mode === 'list') delete said.mode;
    const wanted = structuredClone(to);
    if (wanted?.mode === 'list') delete wanted.mode;
    expect(said ?? {}).toEqual(wanted ?? {});
    expect(layoutModes(saved, 'agenda').opens).toBe(picked === IN_COLUMNS ? 'list' : picked);
    expect(checked(editor, START)).toBe(picked);
  });

  it('is one step to undo, which brings a number back', async () => {
    const before = agenda({ list: { columns: 2 } });
    const editor = await opening(before);
    await pick(editor, START, 'list');
    expect(checked(editor, START)).toBe('list');
    editor.shadowRoot!.querySelector<HTMLButtonElement>('[data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).toEqual(before);
    expect(checked(editor, START)).toBe(IN_COLUMNS);
  });

  it('says so under the choices when a number goes, with Undo', async () => {
    const before = agenda({ list: { columns: 3 } });
    const editor = await opening(before);
    const bar = () =>
      editor.shadowRoot!.querySelector(`[data-field="${START}"] [data-status-bar] .status-text`)
        ?.textContent;
    const undo = () =>
      editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="status-undo"]')!.click();
    await pick(editor, START, 'list');
    expect(bar()).toBe('Removed Columns Side by Side (Up to 3)');
    undo();
    await editor.updateComplete;
    expect(lastConfig(editor)).toEqual(before);
    expect(bar()).toBeUndefined();

    // Until the next change; and a pick that takes no number says nothing.
    await pick(editor, START, 'list');
    await pick(editor, START, 'summary');
    expect(bar()).toBeUndefined();
    const auto = await opening(agenda({ list: { columns: 'auto' } }));
    await pick(auto, START, 'list');
    expect(auto.shadowRoot!.querySelector('[data-status-bar]')).toBeNull();

    const own = { mode: 'list', list: { columns: 2 } };
    const full = await fullSize(card({ overlay: { view: 'agenda', agenda: own } }));
    await pick(full, FULL, 'list');
    expect(full.shadowRoot!.querySelector(`[data-field="${FULL}"] .status-text`)!.textContent).toBe(
      'Removed Columns Side by Side (Up to 2)',
    );
  });

  it('brings the number back that a pick of List took away', async () => {
    const before = agenda({ list: { columns: 3 } });
    const editor = await opening(before);
    await pick(editor, START, 'list');
    expect(lastConfig(editor)!.agenda).toBeUndefined();
    await pick(editor, START, IN_COLUMNS);
    expect(lastConfig(editor)).toEqual(before);
  });

  it('brings back a `1` it replaced, which keeps List in Columns from viewers', async () => {
    const before = agenda({ list: { columns: 1 } });
    const editor = await opening(before);
    await pick(editor, START, IN_COLUMNS);
    expect(lastConfig(editor)!.agenda).toEqual({ list: { columns: 'auto' } });
    await pick(editor, START, 'list');
    expect(lastConfig(editor)).toEqual(before);
  });

  it('forgets what it replaced once undone, or once Columns is changed', async () => {
    const editor = await opening(agenda({ list: { columns: 3 } }));
    const columns = async (value: string) => {
      await editLayout(editor, 'list');
      await openPageOf(editor, COLUMNS);
      await changeField(editor, COLUMNS, value);
      await editLayout(editor, 'agenda');
      await openPageOf(editor, START);
    };
    await pick(editor, START, 'list');
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="status-undo"]')!.click();
    await editor.updateComplete;
    await columns('one');
    await pick(editor, START, IN_COLUMNS);
    expect(lastConfig(editor)!.agenda).toEqual({ list: { columns: 'auto' } });

    await columns('4');
    await pick(editor, START, 'list');
    await columns('2');
    await columns('one');
    await pick(editor, START, IN_COLUMNS);
    expect(lastConfig(editor)!.agenda).toEqual({ list: { columns: 'auto' } });
  });

  it('sends one configuration a pick, and one a reset', async () => {
    const editor = await opening(agenda({ mode: 'summary', modes: ['list', 'summary'] }));
    const sent = () => reportsOf(editor).length;
    let before = sent();
    for (const value of [IN_COLUMNS, 'list', IN_COLUMNS, 'day_cards', 'list']) {
      await pick(editor, START, value);
      expect([value, sent() - before]).toEqual([value, 1]);
      before = sent();
    }
    await pick(editor, START, IN_COLUMNS);
    before = sent();
    await pressReset(editor, START);
    expect(sent() - before).toBe(1);

    const full = await fullSize(
      card({ agenda: { list: { columns: 3 } }, overlay: { view: 'agenda' } }),
    );
    await pick(full, FULL, 'list');
    expect(reportsOf(full)).toHaveLength(1);
  });

  it('goes with Reset This Page, as one setting', async () => {
    const editor = await opening(agenda({ list: { columns: 3 } }));
    const button = () =>
      [...editor.shadowRoot!.querySelectorAll('button')].find((each) =>
        each.textContent!.includes('Reset This Page'),
      );
    expect(button()!.textContent!.trim()).toBe('Reset This Page (1 Setting)');
    button()!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.agenda).toBeUndefined();
    expect(checked(editor, START)).toBe('list');
    expect(button()).toBeUndefined();
  });

  it.each(['its own Reset', 'Reset This Page'])('starts afresh after %s', async (which) => {
    // With the number still written, and once a pick has taken it.
    for (const picks of [[], ['list', 'summary']]) {
      const editor = await opening(agenda({ list: { columns: 3 } }));
      for (const value of picks) await pick(editor, START, value);
      if (which === 'its own Reset') await pressReset(editor, START);
      else {
        [...editor.shadowRoot!.querySelectorAll('button')]
          .find((each) => each.textContent!.includes('Reset This Page'))!
          .click();
        await editor.updateComplete;
      }
      await pick(editor, START, IN_COLUMNS);
      expect(lastConfig(editor)!.agenda).toEqual({ list: { columns: 'auto' } });
    }
  });

  it('says the same as Columns on List’s page, whichever is changed', async () => {
    const editor = await opening(card());
    await pick(editor, START, IN_COLUMNS);
    await editLayout(editor, 'list');
    await openPageOf(editor, COLUMNS);
    expect(valueOf(editor, COLUMNS)).toBe('auto');
    await changeField(editor, COLUMNS, '2');
    await editLayout(editor, 'agenda');
    await openPageOf(editor, START);
    expect(checked(editor, START)).toBe(IN_COLUMNS);
  });

  it('is said as set, and Reset names and leaves what the card opens in then', async () => {
    const editor = await opening(agenda({ list: { columns: 'auto' } }));
    expect(factsOf(editor, START)).toContain('Set');
    const reset = () =>
      editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="reset:${START}"]`)!;
    expect(reset().textContent!.trim()).toBe('Reset (List)');
    await pressReset(editor, START);
    expect(lastConfig(editor)!.agenda).toBeUndefined();
    expect(checked(editor, START)).toBe('list');
    expect(reset()).toBeNull();

    const other = await opening(agenda({ mode: 'summary', list: { columns: 2 } }));
    expect(
      other.shadowRoot!.querySelector(`[data-focus="reset:${START}"]`)!.textContent!.trim(),
    ).toBe('Reset (List in Columns)');
    await pressReset(other, START);
    expect(lastConfig(other)!.agenda).toEqual({ list: { columns: 2 } });
    expect(checked(other, START)).toBe(IN_COLUMNS);
  });

  it('is named where the editor says what the card opens in', async () => {
    const editor = await mountEditor(agenda({ list: { columns: 'auto' } }));
    await goPage(editor, 'start');
    expect(page(editor)).toContain('Agenda opens in List in Columns');
    // Also where a setting only another mode reads says what Agenda opens in.
    const own = await opening(agenda({ list: { columns: 'auto' } }));
    expect(page(own)).toContain('Only in Summary. Agenda opens in List in Columns.');
    await goOverview(editor);
    // A narrow card has no room for columns.
    const narrow = await mountEditor(
      card({ agenda: { list: { columns: 'auto' } }, narrow: { view: 'agenda', mode: 'summary' } }),
    );
    await goPage(narrow, 'start');
    expect(page(narrow)).toContain('From 600 px: Agenda (List in Columns).');
    // What a narrow start follows is the wide card's.
    expect(lineUnder(narrow, 'card:narrow.view' as FieldId, 'same')).toBe(
      'Now Agenda (List in Columns)',
    );
    expect(radios(narrow, 'card:narrow.mode' as FieldId).map(({ value }) => value)).not.toContain(
      IN_COLUMNS,
    );
  });
});

describe('at full size', () => {
  const columnsThere = (config: Raw) =>
    nearest(composeFullSize(config), { layout: 'agenda', mode: 'list' }, 'columns')?.value;
  const full = (own: Raw | undefined, rest: Raw = {}) =>
    card({ ...rest, overlay: { view: 'agenda', ...(own && { agenda: own }) } });

  it('follows the card without a line of its own, and says what that comes to', async () => {
    const editor = await fullSize(full(undefined, { agenda: { list: { columns: 'auto' } } }));
    expect(checked(editor, FULL)).toBe('same');
    expect(lineUnder(editor, FULL, 'same')).toBe('Now List in Columns, as set for Agenda');
  });

  it('is picked there alone, and stays for viewers when it follows the card again', async () => {
    const before = full(undefined);
    const editor = await fullSize(before);
    await pick(editor, FULL, IN_COLUMNS);
    expect(lastConfig(editor)).toEqual(full({ mode: 'list', list: { columns: 'auto' } }));
    // What the first choice comes to, full size's own columns kept.
    expect(lineUnder(editor, FULL, 'same')).toBe('Now List in Columns');
    expect(checked(editor, FULL)).toBe(IN_COLUMNS);
    await pick(editor, FULL, 'same');
    expect(lastConfig(editor)).toEqual(full({ list: { columns: 'auto' } }));
  });

  it('brings back its own line over the card’s, not the card’s', async () => {
    const before = full(
      { mode: 'list', list: { columns: 'auto', event_gap: '9px' } },
      { agenda: { list: { columns: 2 } } },
    );
    const editor = await fullSize(before);
    for (const value of ['summary', IN_COLUMNS, 'list', IN_COLUMNS])
      await pick(editor, FULL, value);
    expect(lastConfig(editor)).toEqual(before);
  });

  it('opens as one list where the card has columns, and leaves the card as it is', async () => {
    const own = { agenda: { list: { columns: 3 } } };
    const editor = await fullSize(full(undefined, own));
    await pick(editor, FULL, 'list');
    const saved = lastConfig(editor)!;
    expect(saved.agenda).toEqual(own.agenda);
    expect(checked(editor, FULL)).toBe('list');
    expect(columnsThere(saved)).toBeNull();
    // An empty line reads as what it does, and is no mistake to the card.
    expect(page(editor)).toContain('Columns Side by Side in ListOne column');
    expect(problems(saved).filter((each) => !each.endsWith('card_id'))).toEqual([]);
    // Viewers can still pick them there, as `columns: 1` would not let them.
    await pick(editor, FULL, IN_COLUMNS);
    expect(checked(editor, FULL)).toBe(IN_COLUMNS);
    expect(columnsThere(lastConfig(editor)!)).toBe(3);
    // An empty line there already stays while Summary is picked.
    await pick(editor, FULL, 'list');
    await pick(editor, FULL, 'summary');
    expect(columnsThere(lastConfig(editor)!)).toBeNull();
  });

  it('leaves the columns of a layout it doesn’t open', async () => {
    const before = card({ agenda: { list: { columns: 'auto' } }, overlay: { view: 'month' } });
    const editor = await fullSize(before);
    await pick(editor, FULL, 'week');
    expect(lastConfig(editor)).toEqual({
      ...before,
      overlay: { view: 'month', month: { mode: 'weeks' } },
    });
    expect(reportsOf(editor)).toHaveLength(1);
  });
});

describe('in Quick Setup', () => {
  const CARD = card();
  const built = (story: StoryId, change: Partial<QuickSetupAnswers>, layout?: 'agenda') => {
    const working = Profiles.open(CARD).working;
    const start = initialAnswers(working, story, {});
    const answers = { ...(layout ? withLayout(working, start, layout) : start), ...change };
    return Profiles.toNested(buildQuickSetupConfig(working, answers)).agenda as Raw | undefined;
  };

  it('writes the columns picked, and none for List', () => {
    expect(built('simple_agenda', { mode: 'list', columns: true })).toMatchObject({
      list: { columns: 'auto' },
    });
    const list = built('house_log', { mode: 'list', columns: false })!.list as Raw;
    expect(list).toEqual({ event_order: 'latest_first' });
  });

  it('keeps what a story says of List, until one of the two is picked', () => {
    const list = (change: Partial<QuickSetupAnswers>) =>
      built('family_hub', change, 'agenda')!.list as Raw;
    expect(list({ mode: 'list' })).toEqual({ columns: 'auto', lanes: false });
    expect(list({ mode: 'list', columns: true })).toEqual({ columns: 'auto', lanes: false });
    // Its own List, three days in lanes.
    expect(list({ mode: 'list', columns: false })).toEqual({ days_to_show: 3 });
  });

  it('turns lanes off in List where columns are picked over them', () => {
    const agendaBlock = built('team_and_todos', { mode: 'list', columns: true })!;
    expect(agendaBlock.list).toMatchObject({ columns: 'auto' });
    expect((agendaBlock.day_cards as Raw).lanes).toBe(true);
  });
});
