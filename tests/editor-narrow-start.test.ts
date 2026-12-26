/**
 * Narrow Start, the page of what a narrow card opens in (backlog item 788): what it writes, what it
 * offers beside a layout, what it adds to the lists of what viewers can pick, and its way back.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type EditorElement,
  changeField,
  formOf,
  goPage,
  lastConfig,
  lineOf,
  mountEditor,
  pressReset,
  stateWordOf,
  valueOf,
} from './helpers/editor-host';
import { searchIndex } from './helpers/search-index';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import { auditGroups } from '../src/rendering/editor/audit';
import type { FieldId } from '../src/rendering/editor/field-index';
import { toWorking } from '../src/rendering/editor/profiles';

const VIEW = 'card:narrow.view' as FieldId;
const MODE = 'card:narrow.mode' as FieldId;
const BELOW = 'card:narrow.below' as FieldId;

const card = (rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  view: 'agenda',
  agenda: { mode: 'day_cards' },
  ...rest,
});

async function page(config: unknown): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await goPage(editor, 'start');
  return editor;
}

const text = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

/** The choices a dropdown offers, by value. */
function choices(editor: EditorElement, id: FieldId): string[] {
  const form = formOf(editor, id) as unknown as { schema: unknown } | undefined;
  const found = /"options":(\[.*?\])/.exec(JSON.stringify(form?.schema));
  return (JSON.parse(found![1]) as Array<{ value: string }>).map(({ value }) => value);
}

async function undo(editor: EditorElement): Promise<void> {
  editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="undo"]')!.click();
  await editor.updateComplete;
}

afterEach(() => document.body.replaceChildren());

describe('Narrow Start', () => {
  it('asks for the layout alone until one is picked, and says when the rest appears', async () => {
    const editor = await page(card());
    expect([valueOf(editor, VIEW), stateWordOf(editor, VIEW)]).toEqual(['same', 'Default']);
    expect(choices(editor, VIEW)).toEqual(['same', 'agenda', 'grid', 'month', 'year']);
    expect(formOf(editor, MODE)).toBeUndefined();
    expect(formOf(editor, BELOW)).toBeUndefined();
    expect(text(editor, '.page')).toContain('Appears once narrow cards open in');
  });

  it('writes the layout and mode picked, each pick one Undo', async () => {
    const editor = await page(card());
    await changeField(editor, VIEW, 'agenda');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'agenda' });
    expect(choices(editor, MODE)).toEqual(['same', 'list', 'summary', 'day_cards']);
    await changeField(editor, MODE, 'summary');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'agenda', mode: 'summary' });

    await changeField(editor, VIEW, 'month');
    expect(choices(editor, MODE)).toEqual(['same', 'full_month', 'weeks', 'day_list']);
    await changeField(editor, MODE, 'weeks');
    await changeField(editor, BELOW, 700);
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'month', mode: 'weeks', below: 700 });

    // Another layout has other modes; the width stays.
    await changeField(editor, VIEW, 'grid');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'time_grid', below: 700 });
    expect(choices(editor, MODE)).toEqual(['same', 'day', 'days']);
    await undo(editor);
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'month', mode: 'weeks', below: 700 });
  });

  it.each([
    [{ view: 'time_grid', mode: 'day' }, 'grid', 'day'],
    [{ view: 'month', mode: 'day_list' }, 'month', 'day_list'],
    [{ view: 'agenda', mode: 'day_cards' }, 'agenda', 'day_cards'],
    [{ view: 'agenda' }, 'agenda', 'same'],
    [{ view: 'year' }, 'year', 'same'],
    [{ view: 'year', mode: 'month_columns' }, 'year', 'month_columns'],
  ])('reads %j as its page names it', async (narrow, view, mode) => {
    const editor = await page(card({ narrow }));
    expect(valueOf(editor, VIEW)).toBe(view);
    expect(formOf(editor, MODE) && valueOf(editor, MODE)).toBe(mode);
  });

  it('keeps the mode while something else of the start changes', async () => {
    const editor = await page(card({ narrow: { view: 'agenda', mode: 'summary' } }));
    await changeField(editor, BELOW, 700);
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'agenda', mode: 'summary', below: 700 });
    await changeField(editor, MODE, 'day_cards');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'agenda', mode: 'day_cards', below: 700 });
  });

  it('offers Year in a mode a narrow card has room for', async () => {
    const editor = await page(card());
    await changeField(editor, VIEW, 'year');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'year' });
    // Below the usual width Planner would draw Dates, so it is a choice only where the card is
    // called narrow from a wider one on, or where it is written.
    expect(choices(editor, MODE)).toEqual(['same', 'month_columns', 'dates']);
    await changeField(editor, MODE, 'month_columns');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'year', mode: 'month_columns' });
    await changeField(editor, BELOW, 900);
    expect(choices(editor, MODE)).toEqual(['same', 'planner', 'month_columns', 'dates']);
    await changeField(editor, MODE, 'same');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'year', below: 900 });
    const written = await page(card({ narrow: { view: 'year', mode: 'planner' } }));
    expect(choices(written, MODE)).toContain('planner');
    expect(valueOf(written, MODE)).toBe('planner');
  });

  it.each([undefined, 480, 800])(
    'moves through Year’s modes by arrow, Planner written, narrower than %s',
    async (below) => {
      const editor = await page(card({ narrow: { view: 'year', mode: 'planner', below } }));
      const radios = () => [
        ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(`[data-field="${MODE}"] input`),
      ];
      const focused = () => editor.shadowRoot!.activeElement as HTMLInputElement;
      /** The browser's part of an arrow key: the next radio takes focus and the check. */
      const down = async (): Promise<void> => {
        const all = radios();
        const next = all[all.indexOf(focused()) + 1];
        next.focus();
        next.click();
        await editor.updateComplete;
      };
      radios()
        .find(({ value }) => value === 'planner')!
        .focus();
      for (const mode of ['month_columns', 'dates']) {
        await down();
        expect([focused().value, radios().find(({ checked }) => checked)?.value]).toEqual([
          mode,
          mode,
        ]);
        expect(lastConfig(editor)!.narrow).toMatchObject({ view: 'year', mode });
        expect(radios().map(({ value }) => value)).toEqual([
          'same',
          'planner',
          'month_columns',
          'dates',
        ]);
      }
      // Another layout has its own modes, and a page opened anew offers what the card draws.
      await changeField(editor, VIEW, 'month');
      expect(radios().map(({ value }) => value)).not.toContain('planner');
      await changeField(editor, VIEW, 'year');
      await goPage(editor, 'card_header');
      await goPage(editor, 'start');
      expect(radios().some(({ value }) => value === 'planner')).toBe(below === 800);
    },
  );

  describe('a written Planner the card is too narrow for, once another mode is picked', () => {
    const radios = (editor: EditorElement) => [
      ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(`[data-field="${MODE}"] input`),
    ];
    const offered = (editor: EditorElement) => radios(editor).map(({ value }) => value);
    const without = ['same', 'month_columns', 'dates'];
    const pick = async (editor: EditorElement, mode: string): Promise<void> => {
      const radio = radios(editor).find(({ value }) => value === mode)!;
      radio.focus();
      radio.click();
      await editor.updateComplete;
    };
    const planner = (below: number) =>
      page(card({ narrow: { view: 'year', mode: 'planner', below } }));

    it('goes as focus leaves the list, once a press that took it has ended', async () => {
      const editor = await planner(480);
      await pick(editor, 'dates');
      expect(offered(editor)).toContain('planner');
      const matches = vi.spyOn(editor, 'matches').mockReturnValue(true);
      radios(editor)
        .find(({ value }) => value === 'dates')!
        .dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await editor.updateComplete;
      expect(offered(editor)).toContain('planner');
      matches.mockRestore();
      window.dispatchEvent(new MouseEvent('mouseup'));
      await editor.updateComplete;
      expect(offered(editor)).toEqual(without);
    });

    it('goes with the width it was written for', async () => {
      const editor = await planner(480);
      await pick(editor, 'dates');
      await changeField(editor, BELOW, 470);
      expect(offered(editor)).toEqual(without);
      // From a width with the room it was never kept: it goes with the room.
      const wide = await planner(800);
      await pick(wide, 'dates');
      expect(offered(wide)).toContain('planner');
      await changeField(wide, BELOW, 480);
      expect(offered(wide)).toEqual(without);
    });

    it('is named in the language the editor is drawn in', async () => {
      const editor = await planner(480);
      await pick(editor, 'dates');
      const names = () => radios(editor).map((radio) => radio.getAttribute('aria-label'));
      expect(names()).toEqual(['Same as the Layout', 'Planner', 'Month Columns', 'Dates']);
      const { hass } = editor as unknown as { hass: Record<string, unknown> };
      Object.assign(editor, { hass: { ...hass, locale: { language: 'de' }, language: 'de' } });
      await editor.updateComplete;
      await editor.updateComplete;
      expect(names()).toEqual(['Wie im Layout', 'Planer', 'Monatsspalten', 'Termine']);
    });
  });

  it('is gone with Reset, the mode and the width with it', async () => {
    const editor = await page(card({ narrow: { view: 'month', mode: 'weeks', below: 700 } }));
    expect(lineOf(editor, VIEW)?.textContent).toContain('Reset');
    await pressReset(editor, VIEW);
    expect(lastConfig(editor)).toEqual(card());
    expect(valueOf(editor, VIEW)).toBe('same');
  });

  it('writes itself alone, however few layouts and modes the lists name', async () => {
    const lists = {
      view: 'month',
      views: ['agenda', 'month'],
      month: { modes: ['weeks'], weeks: { count: 2 } },
      agenda: { mode: 'day_cards', modes: ['day_cards'] },
      time_grid: { modes: ['day'] },
      toolbar: { show: true },
      overlay: { view: 'month', views: ['agenda', 'month', 'time_grid', 'year'] },
    };
    const editor = await page(card(lists));
    for (const [view, mode] of [
      ['agenda', 'list'],
      ['month', 'full_month'],
      ['grid', 'days'],
      ['year', 'dates'],
    ] as const) {
      await changeField(editor, VIEW, view);
      await changeField(editor, MODE, mode);
      const { narrow, ...rest } = lastConfig(editor)!;
      expect([view, narrow]).not.toEqual([view, undefined]);
      expect([view, rest]).toEqual([view, card(lists)]);
    }
  });

  it.each([
    [{ view: 'month', mode: 'full_month', below: 500 }],
    // Agenda opens as its own mode says, which nothing here writes down.
    [{ view: 'agenda', below: 500 }],
    [{ below: 500, mode: 'day', view: 'time_grid', note: 'hall' }],
    [{ view: 'year', mode: 'dates', below: 500 }],
    [{ view: 'month', mode: 'future', below: 500 }],
  ])('changes the width alone in %j', async (narrow) => {
    const lists = { views: ['agenda'], month: { modes: ['weeks'] } };
    const editor = await page(card({ ...lists, narrow }));
    await changeField(editor, BELOW, 720);
    expect(lastConfig(editor)).toEqual(card({ ...lists, narrow: { ...narrow, below: 720 } }));
    expect(Object.keys(lastConfig(editor)!.narrow as object)).toEqual(Object.keys(narrow));
  });

  it.each(['grid', 'column', 'future', '', 0, null])(
    'shows a layout the card does not read, %j, as none, and keeps it until one is picked',
    async (view) => {
      const narrow = { view, below: 510 };
      const editor = await page(card({ narrow }));
      expect(valueOf(editor, VIEW)).toBe('same');
      await changeField(editor, 'card:title' as FieldId, 'Hall');
      expect(lastConfig(editor)!.narrow).toEqual(narrow);
      await goPage(editor, 'start');
      await changeField(editor, VIEW, 'grid');
      expect(lastConfig(editor)!.narrow).toEqual({ view: 'time_grid', below: 510 });
    },
  );

  it.each(['700', '700px', 0, -1, null])('says what a width of %j does', async (below) => {
    const narrow = { view: 'month', below };
    const editor = await page(card({ narrow }));
    expect(valueOf(editor, BELOW)).toBe(600);
    expect(text(editor, '.page')).toContain(
      `Narrower Than is written as ${JSON.stringify(below)}, which isn’t a number above 0, so the card uses 600 px.`,
    );
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="narrow-reset"]')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'month' });
    expect(text(editor, '.page')).not.toContain('is written as');
  });

  it('lists what it has no choice for under Stored Settings, not as unused', async () => {
    const raw = toWorking(card({ narrow: { view: 'year', mode: 'future', below: '900' } }));
    const config = { ...DEFAULT_CONFIG, ...raw } as unknown as Types.Config;
    const lines = auditGroups({ raw, config, entryKeys: [0] })
      .flatMap((group) => group.lines)
      .filter((line) => line.text.startsWith('narrow'));
    expect(lines.map(({ text: at, value, inactive }) => [at, value, inactive])).toEqual([
      ['narrow.view', 'year', undefined],
      ['narrow.mode', 'future', undefined],
      ['narrow.below', '900', undefined],
    ]);
    const editor = await page(card({ narrow: { view: 'year', mode: 'future' } }));
    expect(text(editor, '.page')).not.toContain('not in use');
  });

  it('offers no Several Days where the card shows one', async () => {
    const one = { time_grid: { days: { days_to_show: 1 } } };
    let editor = await page(card({ ...one, narrow: { view: 'time_grid' } }));
    expect(choices(editor, MODE)).toEqual(['same', 'day']);
    editor = await page(card({ days_to_show: 1, narrow: { view: 'time_grid' } }));
    expect(choices(editor, MODE)).toEqual(['same', 'day']);
    // One written stays to be seen.
    editor = await page(card({ ...one, narrow: { view: 'time_grid', mode: 'days' } }));
    expect(choices(editor, MODE)).toEqual(['same', 'day', 'days']);
  });

  it('is found where it is, in the words of its page', async () => {
    const words = (config: Record<string, unknown>, language: string) => {
      const merged = { ...DEFAULT_CONFIG, ...toWorking(config) } as unknown as Types.Config;
      return searchIndex(merged, { workspace: 'shared', language }).flatMap((entry) =>
        'page' in entry.target && entry.target.page === 'start' ? [entry.value ?? entry.label] : [],
      );
    };
    const grid = card({ narrow: { view: 'time_grid', mode: 'days' } });
    expect(words(grid, 'de')).toContain('Mehrere Tage');
    expect(words(grid, 'en')).toContain('Several Days');
  });

  it('offers To-dos on a card with a list, and nothing to choose without a calendar', async () => {
    const lists = { profiles: [{ id: 'anna', todo_lists: ['todo.chores'] }] };
    const mixed = {
      profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }],
    };
    const editor = await page(card(mixed));
    expect(choices(editor, VIEW)).toContain('todos');
    await changeField(editor, VIEW, 'todos');
    expect(lastConfig(editor)!.narrow).toEqual({ view: 'todos' });

    // A card of lists alone opens in its lists: the page says what every part of it waits for.
    const alone = await mountEditor(card({ ...lists, view: undefined, agenda: undefined }));
    const row = alone.shadowRoot!.querySelector<HTMLElement>('[data-focus="nav:start"]')!;
    expect(row.textContent).toContain('Applies once the card has a calendar');
    row.click();
    await alone.updateComplete;
    expect(
      [...alone.shadowRoot!.querySelectorAll('.page-group')].map((group) =>
        group.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Appears once the card has a calendar: Wide Cards, Narrow Cards, Layout Switcher.']);
  });
});
