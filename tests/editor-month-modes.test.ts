/**
 * Month's modes in the editor (backlog item 775): its pages show and edit the line all of them
 * share, a line written for one mode is said beside its setting, a link to it there, and in Stored
 * Settings with a Remove of its own, and Viewers Can Pick writes `month → modes`. Editing one mode by
 * itself is `editor-mode-bar.test.ts`'s.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  editLayout,
  goPage,
  lastConfig,
  lineOf,
  mountEditor,
  openPageOf,
  stateWordOf,
  valueOf,
} from './helpers/editor-host';
import type * as Types from '../src/config/types';
import { toRuntime } from '../src/config/v8/runtime';
import { monthNarrowScroll, monthScroll, smallMonthConfig } from '../src/config/view';
import type { FieldId } from '../src/rendering/editor/field-index';

const SCROLL = 'layout:month.scroll' as FieldId;
const MODES = 'layout:month.modes' as FieldId;
const START = 'layout:month.start' as FieldId;
const GAP = 'layout:event_gap' as FieldId;

const card = (month: Record<string, unknown>, rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  view: 'month',
  month,
  ...rest,
});

/** Month's page for a setting. */
async function on(config: unknown, id: FieldId): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await editLayout(editor, 'month');
  await openPageOf(editor, id);
  return editor;
}

const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const setting = (editor: EditorElement, id: FieldId) =>
  $(editor, `[data-setting="${CSS.escape(id)}"]`)!;
/** What the modes have for themselves of a setting, as said under it. */
const notes = (editor: EditorElement, id: FieldId) =>
  [...setting(editor, id).querySelectorAll('.field-note')].map(text);

async function press(editor: EditorElement, selector: string): Promise<void> {
  $(editor, selector)!.click();
  await editor.updateComplete;
}

/** Each checkbox of Viewers Can Pick: its mode, whether it is checked, and whether it is kept. */
const boxes = (editor: EditorElement) =>
  [...setting(editor, MODES).querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map(
    (box) => [box.dataset.value, box.checked, box.getAttribute('aria-label')],
  );

afterEach(() => document.body.replaceChildren());

describe('a setting of Month’s', () => {
  it.each(['full_month', 'weeks', 'day_list'])(
    'shows and edits the line its modes share, opening in %s',
    async (mode) => {
      const month = {
        mode,
        scroll: 'on',
        weeks: { event_gap: '3px' },
        day_list: { scroll: 'off', event_gap: '10px' },
      };
      const editor = await on(card(month), SCROLL);
      expect(valueOf(editor, SCROLL)).toBe('on');
      expect(notes(editor, SCROLL)).toEqual(['Day List: Off']);
      await changeField(editor, SCROLL, 'auto');
      expect(valueOf(editor, SCROLL)).toBe('auto');
      const rest = { mode, weeks: month.weeks, day_list: month.day_list };
      expect(lastConfig(editor)!.month).toEqual(rest);

      await openPageOf(editor, GAP);
      expect([valueOf(editor, GAP), stateWordOf(editor, GAP)]).toEqual(['6px', 'Default']);
      await changeField(editor, GAP, '11px');
      expect(lastConfig(editor)!.month).toEqual({ ...rest, event_gap: '11px' });
      expect(valueOf(editor, GAP)).toBe('11px');
    },
  );

  it('writes whether the list under the month goes on where the card reads it', async () => {
    const under = 'layout:month.narrow_scroll' as FieldId;
    for (const mode of ['full_month', 'day_list']) {
      const editor = await on(card({ mode }), under);
      await changeField(editor, under, 'on');
      expect(valueOf(editor, under)).toBe('on');
      const saved = lastConfig(editor)!;
      expect(saved.month).toEqual({ mode, day_list: { narrow_scroll: 'on' } });
      const drawn = smallMonthConfig(toRuntime(saved) as unknown as Types.Config);
      expect(monthNarrowScroll(drawn, false)).toBe(true);
      expect(text(lineOf(editor, under))).not.toContain('Same as the Default');
      expect(text(lineOf(editor, under))).toContain('Reset (Full Size Only)');
      await press(editor, `[data-focus="reset:${under}"]`);
      expect(lastConfig(editor)!.month).toEqual({ mode });
    }
  });

  it.each(['full_month', 'weeks', 'day_list'])(
    'calls it the default in Stored Settings only where it is, in %s',
    async (mode) => {
      for (const [value, isDefault] of [
        ['on', false],
        ['off', false],
        ['auto', true],
      ] as const) {
        const editor = await mountEditor(card({ mode, day_list: { narrow_scroll: value } }));
        await press(editor, '[data-focus="more:audit"]');
        const row = text($(editor, '[data-audit="month.day_list.narrow_scroll"]'));
        expect([value, row.includes('Same as the Default')]).toEqual([value, isDefault]);
        document.body.replaceChildren();
      }
    },
  );

  it('writes it there where the YAML holds a line for all of Month, which nothing reads', async () => {
    const under = 'layout:month.narrow_scroll' as FieldId;
    const editor = await on(card({ narrow_scroll: 'off' }), under);
    expect([valueOf(editor, under), stateWordOf(editor, under)]).toEqual(['auto', 'Default']);
    await changeField(editor, under, 'on');
    const saved = lastConfig(editor)!;
    expect(saved.month).toEqual({ narrow_scroll: 'off', day_list: { narrow_scroll: 'on' } });
    const drawn = smallMonthConfig(toRuntime(saved) as unknown as Types.Config);
    expect(monthNarrowScroll(drawn, false)).toBe(true);
  });

  it('says for Weeks alone whether they scroll, as the card then reads it', async () => {
    const editor = await on(card({ mode: 'weeks', scroll: 'on' }), SCROLL);
    await press(editor, '[data-focus="mode:weeks"]');
    expect(text(setting(editor, SCROLL))).toContain('Also on shorter cards');
    await press(editor, `button[data-field="${SCROLL}"]`);
    await changeField(editor, SCROLL, 'off');
    const saved = lastConfig(editor)!;
    expect(saved.month).toEqual({ mode: 'weeks', scroll: 'on', weeks: { scroll: 'off' } });
    expect(monthScroll(toRuntime(saved) as unknown as Types.Config)).toBe('off');
    await press(editor, '[data-focus="mode:full_month"]');
    expect(setting(editor, SCROLL)).toBeNull();
  });

  it('says on Reset where it goes, and takes its own line alone', async () => {
    const editor = await on(card({ scroll: 'off', day_list: { scroll: 'on' } }), SCROLL);
    expect(text(lineOf(editor, SCROLL))).toContain('Reset (Automatic)');
    await press(editor, `[data-focus="reset:${SCROLL}"]`);
    expect(valueOf(editor, SCROLL)).toBe('auto');
    expect(lastConfig(editor)!.month).toEqual({ day_list: { scroll: 'on' } });
  });

  it('says a mode’s own line while its setting is folded', async () => {
    const month = { day_list: { event_gap: '10px' } };
    const editor = await mountEditor(card(month));
    await editLayout(editor, 'month');
    await goPage(editor, 'size_spacing');
    const toggle = () => $(editor, `button[data-field="${GAP}"]`);
    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
    expect(notes(editor, GAP)).toEqual(['Day List: 10px']);
    // Folding and opening draw it once.
    toggle()!.click();
    await editor.updateComplete;
    expect(toggle()).toBeNull();
    expect(notes(editor, GAP)).toEqual(['Day List: 10px']);
    await press(editor, `[data-focus^="fold:"][aria-expanded="true"]`);
    expect(notes(editor, GAP)).toEqual(['Day List: 10px']);
    expect(toggle()).not.toBeNull();
  });

  it('names a mode’s own part of an event under the chips', async () => {
    const editor = await on(
      card({ weeks: { show_location: false } }),
      'events:show_location' as FieldId,
    );
    expect(text($(editor, '[data-focus="mode-own:month.weeks.show_location"]'))).toBe(
      'Show Location in Weeks: Off',
    );
  });

  it('leaves the lines full size has for a mode when Month opens in another', async () => {
    const overlay = { view: 'month', month: { day_list: { show_location: false } } };
    const editor = await on(card({}, { month: undefined, overlay }), START);
    await changeField(editor, START, 'day_list');
    expect([lastConfig(editor)!.month, lastConfig(editor)!.overlay]).toEqual([
      { mode: 'day_list' },
      overlay,
    ]);
  });
});

describe('Stored Settings', () => {
  it('lists a mode’s own line under Month, by its mode, with a way to it and Reset', async () => {
    const editor = await mountEditor(
      card({ scroll: 'on', day_list: { scroll: 'off', weather: { position: 'event' } } }),
    );
    await press(editor, '[data-focus="more:audit"]');
    const row = (path: string) => $(editor, `[data-audit="${path}"]`);
    expect(
      row('month.day_list.scroll')!.closest<HTMLElement>('.audit-group')!.dataset.heading,
    ).toBe('audit:month');
    expect(text(row('month.day_list.scroll'))).toContain('Scroll Through Dates in Day List');
    expect(row('month.day_list.weather.position')).not.toBeNull();
    await press(editor, '[data-audit="month.day_list.scroll"] button');
    const strip = [...row('month.day_list.scroll')!.querySelectorAll('[data-focus^="strip:"]')];
    expect(strip.map(text)).toEqual(['Change Here', 'Open in Which Events', 'Reset']);
    (strip[2] as HTMLElement).click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.month).toEqual({
      scroll: 'on',
      day_list: { weather: { position: 'event' } },
    });
  });

  it('shows the mode as written, and what Month opens in where its list leaves that out', async () => {
    const lists = { mode: 'weeks', modes: ['day_list', 'full_month'] };
    const editor = await mountEditor(
      card(lists, { overlay: { view: 'month', month: { ...lists, modes: ['full_month'] } } }),
    );
    await press(editor, '[data-focus="more:audit"]');
    const said = (path: string) => text($(editor, `[data-audit="${path}"]`));
    expect(said('month.mode')).toContain('Weeks');
    expect(said('month.mode')).toContain(
      'Viewers Can Pick leaves it out, so Month opens in Day List',
    );
    expect(said('overlay.month.mode')).toContain('Weeks');
    expect(said('overlay.month.mode')).toContain('so Month opens in Full Month');
  });

  it('reads a bare on or off as the word it is', async () => {
    const editor = await on(card({ scroll: true, day_list: { scroll: false } }), SCROLL);
    expect(notes(editor, SCROLL)).toEqual(['Day List: Off']);
    await press(editor, '[data-focus="back"]').catch(() => undefined);
    const audit = await mountEditor(card({ scroll: true, day_list: { scroll: false } }));
    await press(audit, '[data-focus="more:audit"]');
    const said = (path: string) => text($(audit, `[data-audit="${path}"]`));
    expect(said('month.scroll')).toContain('Also on shorter cards');
    expect(said('month.day_list.scroll')).toContain('Off');
    await changeField(audit, 'card:title' as FieldId, 'Home');
    expect(lastConfig(audit)!.month).toEqual({ scroll: true, day_list: { scroll: false } });
  });

  it('lists a line that does nothing in its mode here alone, and claims nothing beside its setting', async () => {
    const month = {
      full_month: { scroll: 'on' },
      day_list: { min_day_width: 200, cell_event_font_size: '20px', multiday_banners: false },
    };
    const editor = await mountEditor(card(month));
    await press(editor, '[data-focus="more:audit"]');
    for (const [mode, lines] of Object.entries(month)) {
      for (const key of Object.keys(lines)) {
        expect($(editor, `[data-audit="month.${mode}.${key}"]`), key).not.toBeNull();
      }
    }
    for (const id of [SCROLL, 'layout:month.min_day_width' as FieldId]) {
      await editLayout(editor, 'month');
      await openPageOf(editor, id);
      expect(notes(editor, id)).toEqual([]);
      expect($(editor, '[data-focus^="mode-own:"]')).toBeNull();
    }
  });

  it('says nothing of a mode nobody wrote where a list alone says what Month opens in', async () => {
    const editor = await mountEditor(card({ modes: ['day_list'] }));
    await press(editor, '[data-focus="more:audit"]');
    expect($(editor, '[data-audit="month.mode"]')).toBeNull();
    expect(text($(editor, '[data-audit="month.modes"]'))).toContain('Day List');
    await openPageOf(editor, START);
    expect(valueOf(editor, START)).toBe('day_list');
    expect(lineOf(editor, START)).toBeNull();
  });
});

describe('Viewers Can Pick', () => {
  it('checks what the menu offers, and keeps the mode Month opens in', async () => {
    const editor = await on(card({ modes: ['full_month', 'day_list'] }), MODES);
    expect(boxes(editor)).toEqual([
      ['month', true, 'Full Month, Opens In'],
      ['week', false, null],
      ['day_list', true, null],
    ]);
    await press(editor, `[data-setting="${MODES}"] input[data-value="month"]`);
    expect(boxes(editor)[0][1]).toBe(true);
    await changeField(editor, MODES, ['month']);
    expect(lastConfig(editor)!.month).toEqual({ modes: ['full_month'] });
    expect(text(lineOf(editor, MODES))).toContain('Reset (All Modes)');
    // Every mode again is what nothing written says.
    await changeField(editor, MODES, ['month', 'week', 'day_list']);
    expect(lastConfig(editor)!.month).toBeUndefined();
  });

  it('offers the mode Month is set to open in, and Reset offers every one', async () => {
    const editor = await on(card({ modes: ['full_month'] }), START);
    await changeField(editor, START, 'week');
    expect(lastConfig(editor)!.month).toEqual({ mode: 'weeks', modes: ['full_month', 'weeks'] });
    expect(boxes(editor).map(([, checked]) => checked)).toEqual([true, true, false]);
    await press(editor, `[data-focus="reset:${MODES}"]`);
    expect(lastConfig(editor)!.month).toEqual({ mode: 'weeks' });
  });

  const box = (mode: string) => `[data-setting="${MODES}"] input[data-value="${mode}"]`;

  it.each([
    [{ modes: ['weeks', 'day_list'] }, { mode: 'weeks' }, 'week'],
    [{ modes: ['day_list', 'weeks'] }, { mode: 'day_list' }, 'day_list'],
    [
      { modes: ['weeks', 'day_list'], weeks: { count: 2 }, event_gap: '3px' },
      { mode: 'weeks', weeks: { count: 2 }, event_gap: '3px' },
      'week',
    ],
    // A mode the editor doesn't know stays where it was.
    [
      { modes: ['weeks', 'day_list', 'future'] },
      { mode: 'weeks', modes: ['weeks', 'day_list', 'future', 'full_month'] },
      'week',
    ],
    [
      { mode: 'day_list', modes: ['weeks', 'day_list', 'future'] },
      { mode: 'day_list', modes: ['weeks', 'day_list', 'future', 'full_month'] },
      'day_list',
    ],
  ])('leaves the start alone as the last mode is checked: %j', async (month, saved, start) => {
    const editor = await on(card(month), MODES);
    await press(editor, box('month'));
    expect(lastConfig(editor)!.month).toEqual(saved);
    const again = await on(structuredClone(lastConfig(editor)), MODES);
    for (const each of [editor, again]) {
      await openPageOf(each, START);
      expect(valueOf(each, START)).toBe(start);
    }
  });

  it('keeps the mode a narrow card opens in, and says why', async () => {
    const narrow = { view: 'month', mode: 'weeks', below: 900 };
    const editor = await on(card({}, { narrow }), MODES);
    expect(boxes(editor)).toEqual([
      ['month', true, 'Full Month, Opens In'],
      ['week', true, 'Weeks, Narrow Start'],
      ['day_list', true, null],
    ]);
    expect(text(setting(editor, MODES))).toContain(
      'A narrow card opens in Weeks, so viewers can always pick it there.',
    );
    const before = lastConfig(editor);
    await press(editor, box('week'));
    expect([boxes(editor)[1][1], lastConfig(editor)]).toEqual([true, before]);
    await press(editor, box('day_list'));
    expect(lastConfig(editor)!.month).toEqual({ modes: ['full_month', 'weeks'] });
    // One the list already leaves out joins it with the next change.
    const listed = await on(card({ modes: ['full_month'] }, { narrow }), MODES);
    expect(boxes(listed)[1][1]).toBe(true);
    await press(listed, box('day_list'));
    expect(lastConfig(listed)!.month).toBeUndefined();
  });

  it('writes nothing into full size’s own list as something else changes', async () => {
    for (const modes of [[], ['future'], ['full_month']]) {
      for (const mode of ['weeks', 'day_list']) {
        const overlay = { view: 'month', month: { mode, modes } };
        const editor = await mountEditor(card({ event_gap: '3px' }, { overlay }));
        await changeField(editor, 'card:title' as FieldId, 'Home');
        expect(lastConfig(editor)).toMatchObject({ title: 'Home', overlay });
        expect(lastConfig(editor)!.overlay).toEqual(overlay);
      }
    }
    // The card's own list, which full size takes, still leaves it the mode it opens in.
    const overlay = { view: 'month', month: { mode: 'weeks' } };
    const editor = await on(card({}, { overlay }), MODES);
    await press(editor, box('week'));
    expect(lastConfig(editor)!.overlay).toEqual({
      view: 'month',
      month: { mode: 'weeks', modes: ['full_month', 'day_list', 'weeks'] },
    });
  });
});
