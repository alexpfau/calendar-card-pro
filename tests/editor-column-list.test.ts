/**
 * Column List in the visual editor: its two settings under How It Opens, what it takes from List and
 * where a reset leads back to, the starts it is one of, and the new cards that begin with it.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  editLayout,
  factsOf,
  goPage,
  lastConfig,
  mountEditor,
  openPageOf,
  pressReset,
  resetButtons,
  searchFor,
  valueOf,
} from './helpers/editor-host';
import { getEntitySuggestion, pickerStarter } from '../src/config/config';
import type { FieldId } from '../src/rendering/editor/field-index';
import {
  buildQuickSetupConfig,
  initialAnswers,
  isFreshCard,
  startedWith,
} from '../src/rendering/editor/quick-setup';
import { universeIndex } from '../src/rendering/editor/universe';

type Raw = Record<string, unknown>;
const WIDTH = 'layout:list.column_width' as FieldId;
const SCROLL = 'layout:list.scroll' as FieldId;
const START = 'layout:list.start' as FieldId;
const PICKS = 'layout:list.modes' as FieldId;
const GAP = 'layout:event_gap' as FieldId;
const DAYS = 'content:days_to_show' as FieldId;

const card = (agenda?: Raw, more: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  ...(agenda && { agenda }),
  ...more,
});
const text = (root: Element | ShadowRoot) => (root.textContent ?? '').replace(/\s+/g, ' ');
const agendaOf = (editor: EditorElement) => lastConfig(editor)?.agenda;

/** A topic of Agenda's, in all of its modes or turned to one by the bar. */
async function topic(config: Raw, page: string, mode?: string): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await editLayout(editor, { day_cards: 'column' }[mode ?? ''] ?? mode ?? 'agenda');
  await goPage(editor, page);
  return editor;
}
const headings = (editor: EditorElement) =>
  [...editor.shadowRoot!.querySelectorAll('.page [data-heading]')].map((each) =>
    each.getAttribute('data-heading'),
  );

afterEach(() => document.body.replaceChildren());

describe('its place', () => {
  it.each([undefined, 'column_list'])('is a section of How It Opens, in %s', async (mode) => {
    const editor = await topic(card(), 'opening', mode);
    expect(headings(editor)).toContain('heading_column_list');
    await changeField(editor, WIDTH, '320px');
    expect((await resetButtons(editor)).map((each) => each.textContent!.trim())).toContain(
      'Reset (260px)',
    );
    await changeField(editor, SCROLL, 'off');
    expect(agendaOf(editor)).toEqual({ column_list: { column_width: '320px', scroll: 'off' } });
    await changeField(editor, SCROLL, 'auto');
    expect(agendaOf(editor)).toEqual({ column_list: { column_width: '320px' } });
  });

  it.each(['list', 'day_cards', 'summary'])('is on no page of %s', async (mode) => {
    const editor = await topic(card(), 'opening', mode);
    expect(headings(editor)).not.toContain('heading_column_list');
  });

  it('is on no other layout’s pages', () => {
    for (const workspace of ['shared', 'column', 'grid', 'month'] as const) {
      const { fields } = universeIndex('en', workspace);
      expect([WIDTH, SCROLL].filter((id) => fields.has(id))).toEqual([]);
    }
  });

  it.each(['column list', 'columns', 'list in columns'])('is found by “%s”', async (query) => {
    const editor = await mountEditor(card());
    await searchFor(editor, query);
    const found = editor.shadowRoot!.querySelector('.results')!.textContent;
    expect(found).toContain('Column Width');
    expect(found).toContain('Scroll Through Dates');
  });
});

describe('what it takes from List', () => {
  const agenda = { event_gap: '2px', list: { event_gap: '9px' } };

  it('says so, and goes back to it', async () => {
    const editor = await topic(card(agenda), 'size_spacing', 'column_list');
    expect(factsOf(editor, GAP)).toEqual(['From List']);
    await openPageOf(editor, GAP);
    expect(valueOf(editor, GAP)).toBe('9px');
    await changeField(editor, GAP, '14px');
    expect(agendaOf(editor)).toEqual({ ...agenda, column_list: { event_gap: '14px' } });
    expect(factsOf(editor, GAP)).toEqual(['Set for Column List']);
    expect((await resetButtons(editor)).map((each) => each.textContent!.trim())).toContain(
      'Reset to 9px, as in List',
    );
    await pressReset(editor, GAP);
    expect(agendaOf(editor)).toEqual(agenda);
    expect(valueOf(editor, GAP)).toBe('9px');
  });

  it('is Agenda’s where List has none', async () => {
    const editor = await topic(card({ event_gap: '2px' }), 'size_spacing', 'column_list');
    expect(factsOf(editor, GAP)).toEqual(['From Agenda']);
  });

  it('writes a value that is List’s own back over Agenda’s', async () => {
    const editor = await topic(card(agenda), 'size_spacing', 'column_list');
    await changeField(editor, GAP, '2px');
    expect(agendaOf(editor)).toEqual({ ...agenda, column_list: { event_gap: '2px' } });
  });

  it('counts as the card’s own as its topics open on it', async () => {
    const list = { event_gap: '9px', title_max_lines: 1 };
    const opened = async (agenda: Raw) => {
      const editor = await mountEditor(card({ mode: 'column_list', ...agenda }));
      await openPageOf(editor, GAP);
      return editor
        .shadowRoot!.querySelector('[data-focus^="mode:"][aria-pressed="true"]')!
        .textContent!.trim();
    };
    expect(await opened({ list })).toBe('Column List');
    expect(await opened({ day_cards: list })).toBe('All of Agenda');
  });

  it('is what a value of its own is the same as, where it is', async () => {
    const both = { ...agenda, column_list: { event_gap: '9px' } };
    const editor = await topic(card(both), 'size_spacing', 'column_list');
    expect(factsOf(editor, GAP)).toEqual(['Set for Column List · same as List']);
  });

  describe('is said on List’s pages, wherever the card can be drawn in it', () => {
    const both = 'applies in List, and in Column List where that has no value of its own.';
    const alone = 'applies in List alone.';
    const helpOf = async (more: Raw, root: Raw = {}, mode = 'list') =>
      text((await topic(card({ ...agenda, ...more }, root), 'size_spacing', mode)).shadowRoot!);
    const without = { modes: ['list', 'summary'] };
    const bar = { show: true, view_switcher: true, overlay: true };

    it('as the card itself', async () => {
      const toolbar = { show: true, view_switcher: true };
      expect(await helpOf({}, { toolbar })).toContain(both);
      expect(await helpOf({}, { toolbar }, 'column_list')).toContain(
        'applies in Column List alone.',
      );
      expect(await helpOf({ mode: 'column_list' })).toContain(both);
      expect(await helpOf(without, { toolbar })).toContain(alone);
      // Nothing leads there: no mode button, and no way to full size.
      expect(await helpOf({}, { toolbar: { ...toolbar, mode_button: false } })).toContain(alone);
      expect(await helpOf({})).toContain(alone);
    });

    it('as a narrow card', async () => {
      const narrow = { view: 'agenda', mode: 'column_list', below: 900 };
      expect(await helpOf(without, { narrow })).toContain(both);
      expect(await helpOf(without, { narrow: { ...narrow, mode: 'summary' } })).toContain(alone);
    });

    it('at full size', async () => {
      const at = (overlay: Raw, toolbar: Raw = bar) => helpOf(without, { toolbar, overlay });
      const listed = { mode: 'list', modes: ['list', 'column_list'] };
      const opened = { mode: 'column_list', modes: ['column_list'] };
      expect(await at({ view: 'agenda', agenda: listed })).toContain(both);
      expect(await at({ view: 'agenda', agenda: opened })).toContain(both);
      expect(await at({ view: 'agenda', agenda: { mode: 'list', modes: ['list'] } })).toContain(
        alone,
      );
      // Listed, and still out of reach there: no mode button, or no Agenda.
      const bare = { toolbar: { mode_button: false } };
      expect(await at({ view: 'agenda', ...bare, agenda: listed })).toContain(alone);
      expect(await at({ view: 'agenda', ...bare, agenda: opened })).toContain(both);
      expect(await at({ view: 'month', views: ['month'], agenda: opened })).toContain(alone);
      // Nothing on the card opens it.
      expect(await at({ view: 'agenda', agenda: opened }, { show: false })).toContain(alone);
    });
  });

  it('is none of its lanes', async () => {
    const editor = await topic(card({ list: { lanes: true } }), 'opening', 'column_list');
    expect(headings(editor)).not.toContain('heading_lanes');
  });
});

describe('what does nothing there', () => {
  it('is Vertical Alignment, as its dates stand at the top', async () => {
    const align = '[data-field="day_header:date_vertical_alignment"]';
    const on = async (mode: string) =>
      (await topic(card(), 'day_header', mode)).shadowRoot!.querySelector(align) !== null;
    expect([await on('list'), await on('column_list')]).toEqual([true, false]);
  });

  it('is its days to show, while it scrolls on', async () => {
    const said = async (agenda: Raw, mode?: string) =>
      text((await topic(card(agenda, { toolbar: { show: true } }), 'opening', mode)).shadowRoot!);
    const own = 'Column List uses this only where it turns page by page.';
    const all = 'List still goes by it';
    expect(await said({ mode: 'column_list' })).toContain(all);
    expect(await said({}, 'column_list')).toContain(own);
    expect(await said({ column_list: { scroll: 'off' } }, 'column_list')).not.toContain(own);
  });
});

describe('full size', () => {
  it('names its lines by their mode, there and in Stored Settings', async () => {
    const column_list = { column_width: '350px', scroll: 'off', event_font_size: '23px' };
    const config = card(undefined, { overlay: { view: 'agenda', agenda: { column_list } } });
    const names = [
      'Column Width in Column List',
      'Scroll Through Dates in Column List',
      'Event Font Size in Column List',
    ];
    const editor = await mountEditor(config);
    await goPage(editor, 'full_size');
    for (const name of names) expect(text(editor.shadowRoot!)).toContain(name);
    const other = await mountEditor(config);
    other.shadowRoot!.querySelector<HTMLElement>('[data-focus="more:audit"]')!.click();
    await other.updateComplete;
    for (const name of names) expect(text(other.shadowRoot!)).toContain(name);
  });
});

describe('what opens in it', () => {
  it('is the card, as a mode like the others', async () => {
    const editor = await topic(card(), 'opening');
    await changeField(editor, START, 'column_list');
    expect(agendaOf(editor)).toEqual({ mode: 'column_list' });
    await changeField(editor, PICKS, ['column_list', 'summary']);
    expect(agendaOf(editor)).toEqual({ mode: 'column_list', modes: ['column_list', 'summary'] });
    await changeField(editor, START, 'summary');
    expect(agendaOf(editor)).toEqual({ mode: 'summary', modes: ['column_list', 'summary'] });
  });

  it('is full size and a narrow card, each for itself', async () => {
    const editor = await mountEditor(
      card(undefined, { narrow: { view: 'agenda' }, overlay: { view: 'agenda' } }),
    );
    await goPage(editor, 'start');
    await changeField(editor, 'card:narrow.mode' as FieldId, 'column_list');
    await goPage(editor, 'full_size');
    await changeField(editor, 'actions:overlay.mode' as FieldId, 'column_list');
    expect(lastConfig(editor)).toMatchObject({
      narrow: { view: 'agenda', mode: 'column_list' },
      overlay: { view: 'agenda', agenda: { mode: 'column_list' } },
    });
  });

  it('is a card a test build wrote, whose next change is in the new words', async () => {
    const editor = await topic(card({ list: { columns: 3, scroll: 'off' } }), 'opening');
    expect(valueOf(editor, START)).toBe('column_list');
    expect(valueOf(editor, SCROLL)).toBe('off');
    expect(lastConfig(editor)).toBeUndefined();
    await changeField(editor, START, 'list');
    expect(agendaOf(editor)).toEqual({ column_list: { scroll: 'off' } });
  });
});

describe('Days To Show', () => {
  const NOTE = 'Not used by Column List';
  const shown = { toolbar: { show: true } };
  const opens = { mode: 'column_list' };

  it.each<[string, Raw, Raw, boolean]>([
    ['Column List', opens, shown, true],
    ['List', {}, shown, false],
    ['pages', { ...opens, column_list: { scroll: false } }, shown, false],
    ['no arrows', opens, { toolbar: { show: true, navigation: false } }, false],
    ['a limit', { ...opens, list: { compact_events_to_show: 5 } }, shown, false],
  ])('says what doesn’t go by it with %s', async (_name, agenda, more, said) => {
    const editor = await topic(card(agenda, more), 'opening');
    await openPageOf(editor, DAYS);
    expect(editor.shadowRoot!.textContent!.includes(NOTE)).toBe(said);
  });
});

describe('a new card', () => {
  const states = {
    'calendar.anna': {
      state: 'off',
      attributes: { start_time: '2099-01-01 08:00:00', end_time: '2099-01-01 09:00:00' },
    },
  };

  it('opens in it, from the card picker', () => {
    const starter = pickerStarter(['calendar.anna']);
    expect(starter.agenda).toEqual({ mode: 'column_list' });
    const [agenda, hours] = getEntitySuggestion(
      { states } as never,
      'calendar.anna',
      (key) => key,
    )!;
    expect(agenda.config.agenda).toEqual({ mode: 'column_list' });
    expect(hours.config.agenda).toBeUndefined();
  });

  it('is still one the picker made, as earlier versions wrote it too', () => {
    const starter = pickerStarter(['calendar.anna']);
    const before = { ...starter };
    delete before.agenda;
    for (const written of [starter, { ...before, config_version: 7 }]) {
      expect(startedWith(written)).toEqual(['calendar.anna']);
      expect(isFreshCard(written)).toBe(true);
    }
    // One whose mode somebody chose is theirs.
    expect(startedWith({ ...starter, agenda: { mode: 'day_cards' } })).toEqual([]);
  });

  it('opens in it from Quick Setup where its story does', () => {
    const list = (story: Parameters<typeof initialAnswers>[1]) =>
      buildQuickSetupConfig({}, initialAnswers({}, story, {})).list as Raw | undefined;
    expect(list('simple_agenda')).toMatchObject({ start: 'column_list' });
    expect(list('birthdays_and_holidays')).toMatchObject({ start: 'column_list' });
    expect(list('family_hub')?.start).toBeUndefined();
  });
});
