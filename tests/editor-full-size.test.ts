/**
 * Full Size: Opening & Switching's second row on the overview, which says what is set, and its
 * Full-Size Settings page. The page holds what the card opens
 * full size with, its Layout and Days To Show, then its toolbar as the card's own is drawn on Card
 * & Header, each saying where its value comes from, then whatever else `overlay:` holds, each line
 * with Remove. Opening it writes nothing; Taps and the toolbar's chips lead to it. Names are
 * invented.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  besidePreview,
  changeField,
  factsOf,
  formOf,
  goOverview,
  goPage,
  labelOf,
  lastConfig,
  mountEditor,
  openPageOf,
  pressReset,
  pageReportsOf as reportsOf,
  searchFor,
  stateWordOf,
  storedLists,
  valueOf,
} from './helpers/editor-host';
import { read } from './helpers/v8-candidate';
import * as Config from '../src/config/config';
import { overlayConfig } from '../src/config/overlay';
import type * as Types from '../src/config/types';
import { migrate } from '../src/config/v8/migrate';
import { composeFullSize } from '../src/config/v8/overlay';
import { toRuntime } from '../src/config/v8/runtime';
import { monthNarrowScroll, smallMonthConfig } from '../src/config/view';
import { DRAWN_VIEWS } from '../src/config/views';
import {
  fullSizeLayoutsOwn,
  fullSizePreview,
  fullSizeSource,
} from '../src/rendering/editor/full-size';
import { toNested, toWorking } from '../src/rendering/editor/profiles';
import { overlayFormBlock, stripOverlayDefaults } from '../src/rendering/editor/value';
import { SWITCHER_LAYOUTS } from '../src/rendering/editor/workspace';

const VIEW = 'actions:overlay.view';
const DAYS = 'actions:overlay.days_to_show';
const TOOLBAR = 'actions:overlay.toolbar.show';
const LEGEND = 'actions:overlay.toolbar.legend';
const LAYOUTS = 'actions:overlay.toolbar.view_switcher_layouts';

/** A full-size toolbar control's field. */
const control = (name: string): string => `actions:overlay.toolbar.${name}`;

const CARD = { entities: ['calendar.anna'], view: 'list' };

/**
 * A small List with a lean toolbar that opens full size on a tap, as on a wall tablet: the toolbar
 * shown with Add Event, Calendar Filter, Refresh, Search and the switcher turned off.
 */
const LEAN = {
  config_version: Config.CURRENT_CONFIG_VERSION,
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
  view: 'list',
  tap_action: { action: 'overlay' },
  toolbar: {
    show: true,
    add_event: false,
    legend: false,
    refresh: false,
    search: false,
    view_switcher: false,
  },
};

const merged = (config: Record<string, unknown>): Types.Config =>
  ({ ...Config.DEFAULT_CONFIG, ...config }) as Types.Config;

type Editor = Awaited<ReturnType<typeof mountEditor>>;

const $ = (editor: Editor, selector: string): HTMLElement | null =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);

const text = (element: Element | null | undefined): string =>
  element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

/** The overlay block the editor last wrote, `undefined` where it wrote none. */
const lastOverlay = (editor: Editor): unknown => reportsOf(editor).slice(-1)[0]?.overlay;

/** The toolbar chips the open page draws, each with a check while pressed. */
const chipsOf = (editor: Editor): string[] =>
  [
    ...editor.shadowRoot!.querySelectorAll('.page .chip-group[aria-label="Controls"] button.chip'),
  ].map(
    (chip) =>
      `${text(chip.querySelector('span'))}${chip.getAttribute('aria-pressed') === 'true' ? ' ✓' : ''}`,
  );

/** The lines under the toolbar's chips saying where their values come from. */
const chipFacts = (editor: Editor): string[] =>
  [
    ...editor.shadowRoot!.querySelectorAll('[data-heading="heading_toolbar"] .chip-source .fact'),
  ].map(text);

/** The rows under Also Set for Full Size: each line's label and value. */
const lines = (editor: Editor): string[][] =>
  [...editor.shadowRoot!.querySelectorAll('[data-full-size]')].map((row) => [
    text(row.querySelector('.audit-line > span:first-child')),
    text(row.querySelector('.audit-value')),
  ]);

afterEach(() => {
  document.body.replaceChildren();
});

describe('Full Size on the overview', () => {
  it('says where full size opens, its days there, and how many layouts it offers', async () => {
    const row = async (overlay?: Record<string, unknown>, rest = {}): Promise<string> => {
      const editor = await mountEditor({ ...migrate(CARD), ...rest, ...(overlay && { overlay }) });
      const at = $(editor, '[data-focus="nav:full_size"]');
      expect(text(at?.querySelector('.nav-title'))).toBe('Full-Size Settings');
      return text(at?.querySelector('.nav-summary'));
    };
    expect(await row()).toBe('Opens in Grid (Several Days) · 7 days · 4 layouts in the switcher');
    // Month draws its weeks, whatever the days say.
    expect(await row({ view: 'month', days_to_show: 3 })).toBe(
      'Opens in Month (Full Month) · 4 layouts in the switcher',
    );
    expect(await row({ time_grid: { mode: 'day' }, views: ['time_grid', 'month'] })).toBe(
      'Opens in Grid (Day) · 2 layouts in the switcher',
    );
    expect(await row({ view: 'agenda', days_to_show: 5, toolbar: { show: false } })).toBe(
      'Opens in Agenda (List) · 5 days',
    );
    // From a card that starts on its To-do view full size opens on it, where one width does.
    const profiles = [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.household'] }];
    expect(await row(undefined, { profiles, narrow: { view: 'todos' } })).toBe(
      'Opens in Grid (Several Days), narrow cards in To-do · 7 days · 5 layouts in the switcher',
    );
    expect(await row(undefined, { profiles, view: 'todos' })).toBe(
      'Opens in To-do · 5 layouts in the switcher',
    );
  });

  it('opens the page, and writes nothing', async () => {
    const editor = await mountEditor({
      ...CARD,
      overlay: { toolbar: { search: false }, days_to_show: 14 },
    });
    const before = reportsOf(editor).length;
    await goPage(editor, 'full_size');
    expect($(editor, '.page[data-page="full_size"]')).not.toBeNull();
    expect(text($(editor, '.page-title'))).toBe('Full-Size Settings');
    expect([labelOf(editor, VIEW), labelOf(editor, DAYS), labelOf(editor, TOOLBAR)]).toEqual([
      'Layout',
      'Days To Show',
      'Show Toolbar',
    ]);
    expect([valueOf(editor, VIEW), valueOf(editor, DAYS), valueOf(editor, TOOLBAR)]).toEqual([
      'grid',
      14,
      true,
    ]);
    expect(reportsOf(editor)).toHaveLength(before);
  });
});

describe('the page’s settings', () => {
  it('say whether each is the full-size default or set for full size', async () => {
    const editor = await mountEditor({ ...CARD, days_to_show: 3, overlay: { days_to_show: 14 } });
    await goPage(editor, 'full_size');
    expect(stateWordOf(editor, VIEW)).toBe('Full-Size Default');
    expect(stateWordOf(editor, DAYS)).toBe('Set for Full Size');
    expect(stateWordOf(editor, TOOLBAR)).toBe('Full-Size Default');
  });

  it('writes only what changes, and drops a value back at the default', async () => {
    const editor = await mountEditor({
      ...CARD,
      tap_action: { action: 'overlay' },
      overlay: { toolbar: { search: false }, days_to_show: 14 },
    });
    await openPageOf(editor, VIEW);

    await changeField(editor, VIEW, 'month');
    expect(lastOverlay(editor)).toEqual({
      toolbar: { search: false },
      days_to_show: 14,
      view: 'month',
    });
    await changeField(editor, VIEW, 'grid');
    await changeField(editor, DAYS, 5);
    expect(lastOverlay(editor)).toEqual({ toolbar: { search: false }, days_to_show: 5 });
    await changeField(editor, DAYS, 7);
    expect(lastOverlay(editor)).toEqual({ toolbar: { search: false } });

    await changeField(editor, TOOLBAR, false);
    expect(lastOverlay(editor)).toEqual({ toolbar: { search: false, show: false } });
    await changeField(editor, TOOLBAR, true);
    expect(lastOverlay(editor)).toEqual({ toolbar: { search: false } });
  });

  describe('Days To Show', () => {
    const minimum = (editor: Editor): number | undefined => {
      const node = JSON.stringify(formOf(editor, DAYS)!.schema).match(/"number":\{"min":(\d+)/);
      return node ? Number(node[1]) : undefined;
    };
    const note = (editor: Editor): string =>
      text($(editor, `[data-setting="${DAYS}"] .field-note`));

    afterEach(() => {
      vi.useRealTimers();
    });

    /**
     * Types into the box as Home Assistant's number box takes it: a digit joins what the box shows,
     * which is what its form was last handed, or the first replaces it where the box is selected.
     */
    const type = async (editor: Editor, keys: string, over = false): Promise<void> => {
      let isSelected = over;
      for (const key of keys) {
        await changeField(
          editor,
          DAYS,
          Number(isSelected ? key : `${String(valueOf(editor, DAYS))}${key}`),
        );
        isSelected = false;
      }
    };
    const pause = async (editor: Editor): Promise<void> => {
      await vi.advanceTimersByTimeAsync(1100);
      await editor.updateComplete;
    };
    /** Focus leaves the box, as a press or Tab takes it. */
    const leave = async (editor: Editor): Promise<void> => {
      formOf(editor, DAYS)!.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, composed: true }),
      );
      await vi.advanceTimersByTimeAsync(200);
      await editor.updateComplete;
    };
    const daysSaved = (editor: Editor): unknown[] =>
      reportsOf(editor).map(({ overlay }) => (overlay as Record<string, unknown>)?.days_to_show);

    it.each([
      [5, true, '1'],
      [undefined, true, '1'],
      [16, false, ''],
    ])('saves 14 over %s, however long the pause after its 1', async (count, over, first) => {
      const editor = await mountEditor({
        ...CARD,
        ...(count !== undefined && { overlay: { days_to_show: count } }),
      });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      // Over 16 the 6 is deleted, which leaves the 1.
      await (first === '' ? changeField(editor, DAYS, 1) : type(editor, first, over));
      expect(valueOf(editor, DAYS)).toBe(1);
      await pause(editor);
      expect(note(editor)).toContain('1 is not saved');
      expect(valueOf(editor, DAYS)).toBe(1);
      await type(editor, '4');
      expect(daysSaved(editor)).toEqual([14]);
      expect(note(editor)).toBe('');
      expect(valueOf(editor, DAYS)).toBe(14);
    });

    it('saves what is typed into a box emptied first, and the default where nothing is', async () => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5 } });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      await changeField(editor, DAYS, undefined);
      expect(valueOf(editor, DAYS)).toBeUndefined();
      await type(editor, '1', true);
      await pause(editor);
      await type(editor, '4');
      expect(daysSaved(editor)).toEqual([14]);
      expect(lastOverlay(editor)).toEqual({ days_to_show: 14 });
      await changeField(editor, DAYS, undefined);
      await pause(editor);
      expect([valueOf(editor, DAYS), note(editor)]).toEqual([undefined, '']);
      await leave(editor);
      expect([lastOverlay(editor), valueOf(editor, DAYS)]).toEqual([undefined, 7]);
      // One step, as any change is.
      $(editor, '[data-focus="undo"]')!.click();
      await editor.updateComplete;
      expect([lastOverlay(editor), valueOf(editor, DAYS)]).toEqual([{ days_to_show: 14 }, 14]);
    });

    it('keeps the saved count where the browser reads a number as empty halfway through', async () => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5 } });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      // Chromium sends nothing for "1." and for "-".
      for (const [before, count] of [
        [1, 1.5],
        [undefined, -3],
      ]) {
        await changeField(editor, DAYS, before);
        await changeField(editor, DAYS, undefined);
        await changeField(editor, DAYS, count);
        await leave(editor);
        expect(valueOf(editor, DAYS)).toBe(5);
      }
      expect(reportsOf(editor)).toHaveLength(0);
    });

    it.each([0, -1, 1.5, 2.5])('never writes %s, and says which count stays', async (count) => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5 } });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      await changeField(editor, DAYS, count);
      expect(valueOf(editor, DAYS)).toBe(count);
      await pause(editor);
      expect(note(editor)).toBe('Not a number of days the card can use, so it stays 5.');
      await leave(editor);
      expect([valueOf(editor, DAYS), note(editor)]).toEqual([5, '']);
      expect(reportsOf(editor)).toHaveLength(0);
    });

    it('drops the 1 and the line where the field is left, before or after the pause', async () => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5 } });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      for (const waits of [false, true]) {
        await type(editor, '1', true);
        if (waits) await pause(editor);
        await leave(editor);
        await pause(editor);
        expect([valueOf(editor, DAYS), note(editor)]).toEqual([5, '']);
      }
      expect(reportsOf(editor)).toHaveLength(0);
    });

    it.each([
      ['a 1', 1, 5],
      ['an emptied box', undefined, 7],
    ])('lets %s go as the press that took the focus ends, not under it', async (_, held, after) => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5, size: 'screen' } });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      await changeField(editor, DAYS, held);
      await pause(editor);
      const page = (): string => $(editor, `[data-setting="${DAYS}"]`)!.outerHTML;
      const before = page();
      const matches = vi.spyOn(editor, 'matches').mockReturnValue(true);
      await leave(editor);
      expect(page()).toBe(before);
      expect(reportsOf(editor)).toHaveLength(0);
      // Home Assistant's box says so itself of a number below its least, which would move the page too.
      expect(valueOf(editor, DAYS)).toBe(held === 1 ? 5 : undefined);
      // The browser may no longer call it pressed once something moved; the release alone ends it.
      matches.mockReturnValue(false);
      window.dispatchEvent(new FocusEvent('focusout'));
      await vi.advanceTimersByTimeAsync(500);
      expect(page()).toBe(before);
      // The press was on another setting's Reset: released, the count settles, then the click acts.
      matches.mockRestore();
      window.dispatchEvent(new MouseEvent('mouseup'));
      await pressReset(editor, 'actions:overlay.size');
      expect([valueOf(editor, DAYS), note(editor)]).toEqual([after, '']);
      expect(lastOverlay(editor)).toEqual(held === 1 ? { days_to_show: 5 } : undefined);
    });

    it('lets it go where the press is canceled, too', async () => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5 } });
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      await changeField(editor, DAYS, undefined);
      const matches = vi.spyOn(editor, 'matches').mockReturnValue(true);
      await leave(editor);
      expect(reportsOf(editor)).toHaveLength(0);
      matches.mockRestore();
      window.dispatchEvent(new Event('pointercancel'));
      await editor.updateComplete;
      expect(lastOverlay(editor)).toBeUndefined();
      expect(reportsOf(editor)).toHaveLength(1);
    });

    it.each([
      ['Undo', 'undo'],
      ['Reset', 'reset'],
      ['a configuration from outside', 'outside'],
    ])('drops it with %s, before the line would come', async (_, by) => {
      const editor = await mountEditor(CARD);
      await openPageOf(editor, DAYS);
      await changeField(editor, DAYS, 5);
      vi.useFakeTimers();
      await type(editor, '1', true);
      if (by === 'undo') $(editor, '[data-focus="undo"]')!.click();
      if (by === 'reset') await pressReset(editor, DAYS);
      if (by === 'outside') {
        editor.setConfig({ ...CARD, overlay: { days_to_show: 9 } } as unknown as Types.Config);
      }
      await editor.updateComplete;
      const saved = by === 'outside' ? 9 : 7;
      expect(valueOf(editor, DAYS)).toBe(saved);
      await pause(editor);
      expect([valueOf(editor, DAYS), note(editor)]).toEqual([saved, '']);
    });

    it('starts at two, and leaves a 1 unwritten, saying where one day is', async () => {
      const editor = await mountEditor({ ...CARD, overlay: { days_to_show: 5 } });
      await openPageOf(editor, DAYS);
      expect(minimum(editor)).toBe(2);
      const before = reportsOf(editor).length;
      vi.useFakeTimers();
      await changeField(editor, DAYS, 1);
      expect(reportsOf(editor)).toHaveLength(before);
      expect(note(editor)).toBe('');
      await vi.advanceTimersByTimeAsync(1000);
      await editor.updateComplete;
      expect(note(editor)).toBe(
        '1 is not saved, since every layout would show one day. For one day, choose Grid under Layout and Day under Opens In.',
      );
      // Any other count is written, and the line goes with it.
      await changeField(editor, DAYS, 3);
      expect(lastOverlay(editor)).toEqual({ days_to_show: 3 });
      expect(note(editor)).toBe('');
    });

    it('says nothing while 14 is typed', async () => {
      const editor = await mountEditor(CARD);
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      await changeField(editor, DAYS, 1);
      await vi.advanceTimersByTimeAsync(300);
      await changeField(editor, DAYS, 14);
      await vi.advanceTimersByTimeAsync(2000);
      await editor.updateComplete;
      expect(reportsOf(editor).map(({ overlay }) => overlay)).toEqual([{ days_to_show: 14 }]);
      expect(note(editor)).toBe('');
    });

    it('keeps a 1 already written, and shows it', async () => {
      // In v8's own shape: an older card's one day is Grid's Day once it is read.
      const editor = await mountEditor({ ...migrate(CARD), overlay: { days_to_show: 1 } });
      await openPageOf(editor, DAYS);
      expect(valueOf(editor, DAYS)).toBe(1);
      expect(minimum(editor)).toBe(1);
      await changeField(editor, 'actions:overlay.size', 'screen');
      expect(lastOverlay(editor)).toEqual({ days_to_show: 1, size: 'screen' });
    });

    it('forgets the 1 on another page', async () => {
      const editor = await mountEditor(CARD);
      await openPageOf(editor, DAYS);
      vi.useFakeTimers();
      await changeField(editor, DAYS, 1);
      await vi.advanceTimersByTimeAsync(1000);
      vi.useRealTimers();
      await goPage(editor, 'card_header');
      await openPageOf(editor, DAYS);
      expect(note(editor)).toBe('');
      expect(valueOf(editor, DAYS)).toBe(7);
    });
  });

  it('resets a value to the full-size default, and leaves no empty block', async () => {
    const editor = await mountEditor({ ...CARD, overlay: { toolbar: { show: false } } });
    await goPage(editor, 'full_size');
    expect(stateWordOf(editor, TOOLBAR)).toBe('Set for Full Size');
    await pressReset(editor, TOOLBAR);
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('overlay');
    expect(valueOf(editor, TOOLBAR)).toBe(true);
    expect(stateWordOf(editor, TOOLBAR)).toBe('Full-Size Default');
  });

  it('says which layout has a count of its own, and lists it to remove', async () => {
    const editor = await mountEditor({ ...CARD, overlay: { time_grid: { days_to_show: 3 } } });
    await goPage(editor, 'full_size');
    expect(factsOf(editor, DAYS)).toEqual(['Full-Size Default', 'Grid Has Its Own: 3']);
    expect(lines(editor)).toEqual([['Days To Show in Grid', '3']]);

    $(editor, '[data-focus="full-size:remove:overlay.time_grid.days_to_show"]')!.click();
    await editor.updateComplete;
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('overlay');
    expect(factsOf(editor, DAYS)).toEqual(['Full-Size Default']);
    expect($(editor, '[data-heading="heading.full_size_more"]')).toBeNull();
  });
});

describe('Day Tap Action at full size', () => {
  const DAY_TAP = 'actions:overlay.day_tap_action';
  const tap = (action: string) => ({ action });
  /** What the card opened full size does with a day, as the card itself works it out. */
  const drawn = (editor: Editor): unknown =>
    overlayConfig(reportsOf(editor).slice(-1)[0]).day_tap_action;

  it('says what a day does there: the card’s own tap where that runs something, else Open Day', async () => {
    const said = async (config: Record<string, unknown>) => {
      const editor = await mountEditor({ ...CARD, ...config });
      await goPage(editor, 'full_size');
      expect(labelOf(editor, DAY_TAP)).toBe('Day Tap Action');
      return [valueOf(editor, DAY_TAP), ...factsOf(editor, DAY_TAP)];
    };
    expect(await said({})).toEqual([tap('open-day'), 'Full-Size Default']);
    // The small card's own tap stays with the small card, and so does a day that does nothing there.
    expect(await said({ tap_action: tap('overlay') })).toEqual([
      tap('open-day'),
      'Full-Size Default',
    ]);
    expect(await said({ day_tap_action: tap('none') })).toEqual([
      tap('open-day'),
      'Full-Size Default',
    ]);
    expect(await said({ day_tap_action: tap('add-event') })).toEqual([
      tap('add-event'),
      'From the Card',
    ]);
    expect(await said({ overlay: { day_tap_action: tap('none') } })).toEqual([
      tap('none'),
      'Set for Full Size',
    ]);
  });

  it('brings adding on an empty day back, for full size alone, and resets to what it did', async () => {
    const editor = await mountEditor({ ...CARD, tap_action: tap('overlay') });
    await openPageOf(editor, DAY_TAP);
    await changeField(editor, DAY_TAP, tap('add-event'));
    expect(lastOverlay(editor)).toEqual({ day_tap_action: tap('add-event') });
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('day_tap_action');
    expect(drawn(editor)).toEqual(tap('add-event'));
    // The page draws it, so it stands under nothing else.
    expect(lines(editor)).toEqual([]);

    await pressReset(editor, DAY_TAP);
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('overlay');
    expect(valueOf(editor, DAY_TAP)).toEqual(tap('open-day'));
  });

  it('writes Open Day where the card’s own day does something else, and nothing where it is so anyway', async () => {
    const editor = await mountEditor({ ...CARD, day_tap_action: tap('add-event') });
    await openPageOf(editor, DAY_TAP);
    await changeField(editor, DAY_TAP, tap('open-day'));
    expect(lastOverlay(editor)).toEqual({ day_tap_action: tap('open-day') });
    expect(drawn(editor)).toEqual(tap('open-day'));
    // Reset says what the day goes back to.
    expect(text($(editor, `[data-setting="${DAY_TAP}"] .line-button`))).toBe('Reset (Add Event)');
    await changeField(editor, DAY_TAP, tap('add-event'));
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('overlay');
  });

  it('writes an action whole, in place of the one before', async () => {
    const editor = await mountEditor({ ...CARD, overlay: { title: 'Big' } });
    await openPageOf(editor, DAY_TAP);
    const runs = { action: 'perform-action', perform_action: 'script.day', data: {} };
    await changeField(editor, DAY_TAP, runs);
    expect(lastOverlay(editor)).toEqual({ title: 'Big', day_tap_action: runs });
    await changeField(editor, DAY_TAP, tap('day-panel'));
    expect(lastOverlay(editor)).toEqual({ title: 'Big', day_tap_action: tap('day-panel') });
  });

  it('follows a tap full size has of its own, which only YAML gives it', async () => {
    const own = { ...CARD, overlay: { tap_action: tap('refresh') } };
    const editor = await mountEditor(own);
    await openPageOf(editor, DAY_TAP);
    expect(valueOf(editor, DAY_TAP)).toEqual(tap('card-tap'));
    await changeField(editor, DAY_TAP, tap('open-day'));
    expect(lastOverlay(editor)).toEqual({ ...own.overlay, day_tap_action: tap('open-day') });
    await changeField(editor, DAY_TAP, tap('card-tap'));
    expect(lastOverlay(editor)).toEqual(own.overlay);
    // One that would open full size again runs nothing there.
    const none = await mountEditor({ ...CARD, overlay: { tap_action: tap('overlay') } });
    await openPageOf(none, DAY_TAP);
    expect(valueOf(none, DAY_TAP)).toEqual(tap('open-day'));
  });

  it('offers full size’s own tap only where a day left without an action takes it', async () => {
    const offered = (editor: Editor): boolean =>
      JSON.stringify(formOf(editor, DAY_TAP)!.schema).includes('"card-tap"');
    const own = { tap_action: tap('refresh'), day_tap_action: tap('none') };
    // The card's own day comes first there, so leaving the line out would open the Day Panel.
    const editor = await mountEditor({ ...CARD, day_tap_action: tap('day-panel'), overlay: own });
    await openPageOf(editor, DAY_TAP);
    expect(offered(editor)).toBe(false);
    await pressReset(editor, DAY_TAP);
    expect(lastOverlay(editor)).toEqual({ tap_action: tap('refresh') });
    expect([valueOf(editor, DAY_TAP), ...factsOf(editor, DAY_TAP)]).toEqual([
      tap('day-panel'),
      'From the Card',
    ]);
    expect(drawn(editor)).toEqual(tap('day-panel'));
    expect(offered(editor)).toBe(false);
    // A card whose day does nothing of its own leaves it to that tap, so there it is a choice.
    const bare = await mountEditor({ ...CARD, overlay: own });
    await openPageOf(bare, DAY_TAP);
    expect(offered(bare)).toBe(true);
    await changeField(bare, DAY_TAP, tap('card-tap'));
    expect(lastOverlay(bare)).toEqual({ tap_action: tap('refresh') });
    expect(valueOf(bare, DAY_TAP)).toEqual(tap('card-tap'));
  });

  it('shows a tap written as nothing as Nothing, and keeps it so', async () => {
    const editor = await mountEditor({
      ...migrate(CARD),
      day_tap_action: tap('day-panel'),
      overlay: { day_tap_action: null },
    });
    await openPageOf(editor, DAY_TAP);
    expect(valueOf(editor, DAY_TAP)).toEqual(tap('none'));
    await changeField(editor, 'actions:overlay.size', 'screen');
    expect(lastOverlay(editor)).toEqual({ day_tap_action: null, size: 'screen' });
  });
});

it('names Summary’s own count beside Days To Show', async () => {
  const editor = await mountEditor({
    type: 'custom:calendar-card-pro',
    config_version: 8,
    profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    overlay: { view: 'agenda', agenda: { summary: { days_to_show: 5 } } },
  });
  await goPage(editor, 'full_size');
  expect(factsOf(editor, DAYS).join()).toContain('Summary Has Its Own: 5');
});

describe('Also Set for Full Size', () => {
  it('lists what else the block holds, each with its value, and removes one', async () => {
    const editor = await mountEditor({
      ...CARD,
      overlay: { view: 'month', show_month: false, title: 'Big', shade: 2 },
    });
    await goPage(editor, 'full_size');
    // In Stored Settings' order: one value for every layout first, then what a layout can have
    // its own of, then what no setting writes.
    expect(lines(editor)).toEqual([
      ['Title', 'Big'],
      ['Show Month', 'Off'],
      ['shade', '2'],
    ]);

    $(editor, '[data-focus="full-size:remove:overlay.show_month"]')!.click();
    await editor.updateComplete;
    expect(lastOverlay(editor)).toEqual({ view: 'month', title: 'Big', shade: 2 });
    expect(lines(editor)).toEqual([
      ['Title', 'Big'],
      ['shade', '2'],
    ]);
  });

  it('says a size line is not in use, on a card without lists too, as the full-size card drops it', async () => {
    const overlay = {
      title: 'Big',
      card_height: '400px',
      time_grid: { max_height: '600px' },
      todos: { sidebar: 'closed' },
    };
    // What the tag claims: the card opened full size takes no size from overlay:, at its top or in
    // a layout's block.
    const full = overlayConfig({ ...CARD, overlay });
    expect(full).not.toHaveProperty('card_height');
    expect(full.time_grid ?? {}).not.toHaveProperty('max_height');

    // Written in v8's shape by hand: an older card's are left out as it opens, as they draw nothing.
    const editor = await mountEditor({ ...migrate(CARD), overlay });
    await goPage(editor, 'full_size');
    const tags = Object.fromEntries(
      [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-full-size]')].map((row) => [
        row.dataset.fullSize,
        text(row.querySelector('.tag.warning')) || null,
      ]),
    );
    expect(tags).toEqual({
      'overlay.title': null,
      'overlay.card_height': 'Not in Use: full size fills the overlay',
      'overlay.time_grid.max_height': 'Not in Use: full size fills the overlay',
      // A to-do line is listed as written on a card without lists, as it always was.
      'overlay.todos': null,
    });
  });

  it('is not drawn while the block holds only the page’s own settings', async () => {
    const more = async (layouts: string[]) => {
      const editor = await mountEditor({
        ...CARD,
        overlay: {
          view: 'list',
          days_to_show: 3,
          toolbar: {
            search: false,
            legend: 'chips',
            size: 'large',
            view_switcher_layouts: layouts,
          },
        },
      });
      await goPage(editor, 'full_size');
      return text($(editor, '[data-heading="heading.full_size_more"]'));
    };
    expect(await more(['list', 'column', 'month'])).toBe('');
    // Nor does which of Agenda's modes it offers, a field of the page's while it opens in Agenda.
    expect(await more(['list', 'month'])).toBe('');
  });
});

describe('the full-size toolbar', () => {
  it('draws the card’s controls but Open Full Size, pressed as full size draws them, and why', async () => {
    const editor = await mountEditor(LEAN);
    await goPage(editor, 'full_size');
    // The switcher and the arrows are the full-size card's own; the rest the card turns off.
    expect(chipsOf(editor)).toEqual([
      'Add Event',
      'Layout Switcher ✓',
      'Mode Button ✓',
      'Calendar Filter',
      'Reset',
      'Refresh',
      'Search',
      'Date Navigation ✓',
    ]);
    expect(chipFacts(editor)).toEqual([
      'Full-Size Default: Layout Switcher (On), Mode Button (On), Date Navigation (On), Layouts in Switcher',
      'From the Card: Add Event (Off), Calendar Filter (Off), Reset (Off), Refresh (Off), Search (Off)',
    ]);
    expect(
      $(editor, `button.chip[data-field="${control('search')}"]`)?.getAttribute('aria-label'),
    ).toBe('Search, From the Card');
    expect($(editor, '.page button.chip[data-field$="toolbar.overlay"]')).toBeNull();
    expect(stateWordOf(editor, control('size'))).toBe('From the Card');
  });

  it('writes a control turned on for full size under overlay alone, the card’s toolbar as it was', async () => {
    const editor = await mountEditor(LEAN);
    await goPage(editor, 'full_size');
    await changeField(editor, control('add_event'), true);
    await changeField(editor, LEGEND, 'menu');
    await changeField(editor, control('refresh'), true);
    await changeField(editor, control('search'), true);

    const { overlay, ...card } = reportsOf(editor).slice(-1)[0];
    expect(overlay).toEqual({
      toolbar: { add_event: true, legend: 'menu', refresh: true, search: true },
    });
    // Everything else, the card's own toolbar included, exactly as written.
    expect(card).toEqual(LEAN);
    expect(chipFacts(editor)).toEqual([
      'Set for Full Size: Add Event (On), Calendar Filter (On), Refresh (On), Search (On)',
      'Full-Size Default: Layout Switcher (On), Mode Button (On), Date Navigation (On), Layouts in Switcher',
      'From the Card: Reset (Off)',
    ]);

    // The card's own controls stay off on Card & Header.
    await goPage(editor, 'card_header');
    expect(chipsOf(editor)).toEqual([
      'Add Event',
      'Layout Switcher',
      'Mode Button',
      'Calendar Filter',
      'Reset',
      'Refresh',
      'Search',
      'Open Full Size',
      'Date Navigation ✓',
    ]);
  });

  it('drops a control pressed back to the card’s, and Reset Controls takes every one back', async () => {
    const editor = await mountEditor({
      ...LEAN,
      overlay: { days_to_show: 5, toolbar: { search: true, refresh: true, size: 'large' } },
    });
    await goPage(editor, 'full_size');
    await changeField(editor, control('search'), false);
    expect(lastOverlay(editor)).toEqual({
      days_to_show: 5,
      toolbar: { refresh: true, size: 'large' },
    });

    const reset = $(editor, '[data-heading="heading_toolbar"] .chip-source .line-button');
    expect(text(reset)).toBe('Reset Controls');
    reset!.click();
    await editor.updateComplete;
    // Arrow & Chip Size is a setting of its own, with its own Reset.
    expect(lastOverlay(editor)).toEqual({ days_to_show: 5, toolbar: { size: 'large' } });
    await pressReset(editor, control('size'));
    expect(lastOverlay(editor)).toEqual({ days_to_show: 5 });
    expect(reportsOf(editor).slice(-1)[0].toolbar).toEqual(LEAN.toolbar);
  });

  it('writes Calendar Filter’s form, and remembers it when pressed on again', async () => {
    const editor = await mountEditor(LEAN);
    await goPage(editor, 'full_size');
    await changeField(editor, LEGEND, 'chips');
    expect(lastOverlay(editor)).toEqual({ toolbar: { legend: 'chips' } });
    expect($(editor, `.qualifier[data-qualifies="${LEGEND}"] input[value="chips"]`)).not.toBeNull();

    // Off is the card's own, so nothing is left for full size.
    await changeField(editor, LEGEND, 'off');
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('overlay');
    $(editor, `button.chip[data-field="${LEGEND}"]`)!.click();
    await editor.updateComplete;
    expect(lastOverlay(editor)).toEqual({ toolbar: { legend: 'chips' } });
  });

  it('turns off for full size a control the card shows, as YAML writes it', async () => {
    const editor = await mountEditor({ ...CARD, toolbar: { show: true } });
    await goPage(editor, 'full_size');
    await changeField(editor, LEGEND, 'off');
    await changeField(editor, control('add_event'), false);
    expect(lastOverlay(editor)).toEqual({ toolbar: { legend: false, add_event: false } });
    expect(reportsOf(editor).slice(-1)[0].toolbar).toEqual({ show: true });
  });

  it('offers the layout full size opens in, kept, and writes the switcher’s list for full size', async () => {
    const editor = await mountEditor({ ...CARD, overlay: { view: 'month' } });
    await goPage(editor, 'full_size');
    const boxes = [
      ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(
        `.qualifier[data-qualifies="${control('view_switcher')}"] input[data-value]`,
      ),
    ];
    expect(boxes.map((box) => box.getAttribute('aria-label') ?? box.value)).toEqual([
      'agenda',
      'grid',
      'Month, Starting Layout',
      'year',
    ]);
    expect(valueOf(editor, LAYOUTS)).toEqual([...SWITCHER_LAYOUTS]);

    await changeField(editor, LAYOUTS, ['agenda', 'grid', 'month']);
    expect(lastOverlay(editor)).toEqual({
      view: 'month',
      toolbar: { view_switcher_layouts: ['list', 'column', 'grid', 'month'] },
    });
    expect(reportsOf(editor).slice(-1)[0]).not.toHaveProperty('toolbar');
    // Every layout again is what full size offers anyway.
    await changeField(editor, LAYOUTS, [...DRAWN_VIEWS]);
    expect(lastOverlay(editor)).toEqual({ view: 'month' });
  });

  it('keeps the switcher at two layouts when full size opens in the one it offered', async () => {
    const editor = await mountEditor({
      ...CARD,
      overlay: { toolbar: { view_switcher_layouts: ['month'] } },
    });
    await openPageOf(editor, VIEW);
    // Grid, where it opens, and Month.
    await changeField(editor, VIEW, 'month');
    expect(lastOverlay(editor)).toEqual({
      view: 'month',
      toolbar: { view_switcher_layouts: ['month', 'grid'] },
    });
    // One step: Undo takes back both.
    $(editor, '[data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(lastOverlay(editor)).toEqual({ toolbar: { view_switcher_layouts: ['month'] } });
  });

  it.each([
    ['', ['time_grid', 'month']],
    [' with lists', ['month', 'time_grid']],
  ])('does so in v8’s own shape too, on a card%s', async (lists, views) => {
    // An older card has both layouts from the upgrade already.
    const editor = await mountEditor({
      config_version: 8,
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'], ...(lists && { todo_lists: ['todo.chores'] }) },
      ],
      overlay: { views: ['month'] },
    });
    await openPageOf(editor, VIEW);
    await changeField(editor, VIEW, 'month');
    expect(lastConfig(editor)!.overlay).toEqual({ view: 'month', views });
    $(editor, '[data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.overlay).toEqual({ views: ['month'] });
  });

  it('keeps the full-size list as written on a card with lists when its layout changes', async () => {
    const lists = { ...CARD, todo_lists: ['todo.chores'], toolbar: { show: true } };
    // Others stay beside the one picked, so the list is left exactly as written.
    const editor = await mountEditor({
      ...lists,
      overlay: { view: 'grid', toolbar: { view_switcher_layouts: ['month', 'grid', 'todos'] } },
    });
    await openPageOf(editor, VIEW);
    await changeField(editor, VIEW, 'month');
    expect(lastOverlay(editor)).toEqual({
      view: 'month',
      toolbar: { view_switcher_layouts: ['month', 'grid', 'todos'] },
    });
    // Without To-dos the layout left is appended, in one step.
    const without = await mountEditor({
      ...lists,
      overlay: { view: 'grid', toolbar: { view_switcher_layouts: ['month'] } },
    });
    await openPageOf(without, VIEW);
    await changeField(without, VIEW, 'month');
    expect(lastOverlay(without)).toEqual({
      view: 'month',
      toolbar: { view_switcher_layouts: ['month', 'grid'] },
    });
    $(without, '[data-focus="undo"]')!.click();
    await without.updateComplete;
    expect(lastOverlay(without)).toEqual({
      view: 'grid',
      toolbar: { view_switcher_layouts: ['month'] },
    });
  });

  it('withholds the controls while full size shows no toolbar, as the card’s own', async () => {
    const editor = await mountEditor({ ...CARD, overlay: { toolbar: { show: false } } });
    await goPage(editor, 'full_size');
    expect(chipsOf(editor)).toEqual([]);
    // Arrow & Chip Size waits in its place; a chip a gate withholds is not drawn at all.
    expect(
      [
        ...editor.shadowRoot!.querySelectorAll('[data-heading="heading_toolbar"] .setting-gated'),
      ].map((row) => row.getAttribute('aria-label')),
    ).toEqual(['Arrow & Chip Size. Appears once Show Toolbar is on.']);
    await changeField(editor, TOOLBAR, true);
    expect(chipsOf(editor)).toHaveLength(8);
  });
});

describe('the lines leading to Full-Size Settings', () => {
  it('lead there from Taps while a tap or a hold opens the card full size', async () => {
    // A day's `overlay` runs nothing, so it leads nowhere.
    for (const day_tap_action of [undefined, { action: 'overlay' }]) {
      const none = await mountEditor({ ...CARD, ...(day_tap_action && { day_tap_action }) });
      await goPage(none, 'taps_refresh');
      expect($(none, '[data-focus="xlink:full_size"]')).toBeNull();
    }

    const hold = await mountEditor({
      ...CARD,
      hold_action: { action: 'overlay' },
      overlay: { days_to_show: 5 },
    });
    await goPage(hold, 'taps_refresh');
    const link = $(hold, '[data-focus="xlink:full_size"]');
    expect(text(link?.closest('.page-line'))).toBe(
      'Opens full size in Grid, 5 days: Full-Size Settings',
    );
    link!.click();
    await hold.updateComplete;
    expect($(hold, '.page[data-page="full_size"]')).not.toBeNull();
  });

  it('name the mode it opens in, and the days that mode draws', async () => {
    const line = async (overlay: Record<string, unknown>) => {
      const editor = await mountEditor({
        type: 'custom:calendar-card-pro',
        config_version: 8,
        profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
        hold_action: { action: 'overlay' },
        overlay,
      });
      await goPage(editor, 'taps_refresh');
      const link = $(editor, '[data-focus="xlink:full_size"]');
      return text(link?.closest('.page-line'));
    };
    const summary = { days_to_show: 5 };
    expect(await line({ view: 'agenda', agenda: { mode: 'summary', summary } })).toBe(
      'Opens full size in Summary, 5 days: Full-Size Settings',
    );
    expect(await line({ view: 'agenda', agenda: { mode: 'list', summary } })).toBe(
      'Opens full size in List, 7 days: Full-Size Settings',
    );
    expect(await line({ time_grid: { days_to_show: 2 } })).toBe(
      'Opens full size in Grid, 2 days: Full-Size Settings',
    );
    expect(await line({ view: 'time_grid', time_grid: { mode: 'day' } })).toBe(
      'Opens full size in Grid, 1 day: Full-Size Settings',
    );
  });

  it('lead there from the toolbar’s chips while Open Full Size is pressed', async () => {
    const off = await mountEditor({ ...CARD, toolbar: { show: true } });
    await goPage(off, 'card_header');
    expect($(off, '[data-focus="xlink:full_size:toolbar"]')).toBeNull();

    const on = await mountEditor({
      ...CARD,
      toolbar: { show: true, overlay: true },
      overlay: { view: 'month' },
    });
    await goPage(on, 'card_header');
    const link = $(on, '[data-focus="xlink:full_size:toolbar"]');
    expect(text(link?.closest('.page-line'))).toBe('Opens full size in Month: Full-Size Settings');
    link!.click();
    await on.updateComplete;
    expect($(on, '.page[data-page="full_size"]')).not.toBeNull();
    await goOverview(on);
    expect($(on, '.page')).toBeNull();
  });
});

/** What the card draws from a configuration the preview is handed. */
const drawnFrom = (config: Record<string, unknown>) =>
  (
    read(toNested(config), {}) as unknown as {
      card: { kind: string; start: string; offers: string[] };
    }
  ).card;

describe('the preview on Full-Size Settings', () => {
  type Previewing = {
    _previewedScope():
      | {
          view: string;
          config: Record<string, unknown>;
          authored?: Record<string, unknown>;
          fullSize?: true;
          start?: 'todos';
        }
      | undefined;
  };
  const previewed = (editor: Editor) => (editor as unknown as Previewing)._previewedScope();
  const line = (editor: Editor) => text($(editor, '.scope-preview-text'));
  const SAYS = 'Preview shows the full-size view, as wide as this dialog. Full size adds Close.';

  it('draws the card as full size opens it, and says so, while the page is open', async () => {
    const editor = await mountEditor(LEAN);
    await besidePreview(editor);
    expect(previewed(editor)).toBeUndefined();
    await goPage(editor, 'full_size');
    // Grid, with the toolbar's own defaults over the card's, and no Open Full Size: the editor's
    // working form, which the preview's card is handed nested again (`views/scope-preview.ts`).
    const shown = previewed(editor)!;
    expect(shown).toMatchObject({ view: 'grid', fullSize: true });
    expect(Object.keys(shown).sort()).toEqual(['authored', 'config', 'fullSize', 'view']);
    // The preview is no overlay, so it is told what full size settles by itself.
    expect(toNested(shown.config)).toEqual({
      ...composeFullSize(migrate(LEAN)),
      month: { day_list: { narrow_scroll: 'on' } },
    });
    expect(toNested(shown.authored!)).toEqual(migrate(LEAN));
    expect(line(editor)).toBe(SAYS);

    // An edit there reaches the preview at once.
    await changeField(editor, control('search'), true);
    expect(previewed(editor)?.config).toMatchObject({ toolbar: { search: true } });

    // Back to the card as it opens, on the overview and in a search begun on the page.
    await goOverview(editor);
    expect(previewed(editor)).toBeUndefined();
    expect($(editor, '.scope-preview-text')).toBeNull();
    await goPage(editor, 'full_size');
    await searchFor(editor, 'refresh');
    expect(previewed(editor)).toBeUndefined();
  });

  it.each([
    [undefined, undefined, true],
    ['auto', undefined, true],
    ['off', undefined, false],
    ['off', 'auto', true],
    ['on', 'off', false],
  ])('runs its list on under a small month as full size does: %s, %s', (card, full, runs) => {
    const under = (value: unknown) =>
      value === undefined ? {} : { month: { day_list: { narrow_scroll: value } } };
    const raw = toWorking({
      ...migrate(LEAN),
      ...under(card),
      overlay: { view: 'month', ...under(full) },
    });
    const drawn = toRuntime(toNested(fullSizePreview(raw).config)) as unknown as Types.Config;
    expect(monthNarrowScroll(smallMonthConfig(drawn), false)).toBe(runs);
  });

  it('takes the opener’s lists and body, as the full-size card does', async () => {
    const editor = await mountEditor({
      ...LEAN,
      profiles: [...LEAN.profiles, { id: 'chores', todo_lists: ['todo.chores'] }],
      todos: { view_in: 'full_size' },
      overlay: { todo_lists: [] },
    });
    await goPage(editor, 'full_size');
    const kept = previewed(editor);
    expect(storedLists(toNested(kept!.config))).toEqual(['todo.chores']);
    expect(kept?.start).toBeUndefined();
    // It offers To-do, though the card leaves it out.
    expect(drawnFrom(kept!.config).offers).toContain('todos');

    const starts = await mountEditor({
      ...LEAN,
      profiles: [...LEAN.profiles, { id: 'chores', todo_lists: ['todo.chores'] }],
      view: 'todos',
    });
    await goPage(starts, 'full_size');
    expect(previewed(starts)).toMatchObject({ view: 'grid', start: 'todos' });
  });

  it('draws a lists-only card’s to-dos, as full size opens it, whatever layouts its switcher writes (backlog item 641)', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      todo_lists: ['todo.chores'],
      tap_action: { action: 'overlay' },
      overlay: { toolbar: { view_switcher_layouts: ['grid', 'month'] } },
    });
    await goPage(editor, 'full_size');
    const kept = previewed(editor)!;
    expect(kept.start).toBeUndefined();
    expect(storedLists(toNested(kept.config))).toEqual(['todo.chores']);
    // The preview's card holds the lists and no calendar, so it draws its to-dos, as the full-size
    // card of a card without calendars does whatever its switcher leaves out.
    expect(drawnFrom(kept.config)).toMatchObject({ kind: 'todo-only', start: 'todos' });
  });

  it('draws full size in the layout it opens in, the card’s own layout included', async () => {
    const editor = await mountEditor({ ...LEAN, overlay: { view: 'list', days_to_show: 14 } });
    await goPage(editor, 'full_size');
    expect(previewed(editor)).toMatchObject({
      view: 'list',
      config: { view: 'list', days_to_show: 14 },
      fullSize: true,
    });
  });
});

describe('where a full-size value comes from', () => {
  it('is set where overlay: holds it, else the full-size card’s own or the card’s', () => {
    const card = { title: 'Family', days_to_show: 7, compact_events_to_show: 3 };
    expect(fullSizeSource({ ...card, overlay: { days_to_show: 5 } }, ['days_to_show'])).toBe('set');
    // Seven days are the full-size card's own even where the card shows seven too.
    expect(fullSizeSource(card, ['days_to_show'])).toBe('default');
    expect(fullSizeSource(card, ['view'])).toBe('default');
    expect(fullSizeSource(card, ['toolbar', 'show'])).toBe('default');
    // How large it is drawn is the overlay's own, never the card's.
    expect(fullSizeSource(card, ['size'])).toBe('default');
    expect(fullSizeSource({ ...card, overlay: { size: 'screen' } }, ['size'])).toBe('set');
    // The card's title reaches the full-size card; its compact limit is left out.
    expect(fullSizeSource(card, ['title'])).toBe('card');
    expect(fullSizeSource(card, ['compact_events_to_show'])).toBe('default');
    // A day opens at full size where the card says nothing, or leaves a day's tap to its own; a day
    // action of its own reaches the full-size card. So with an event's.
    expect(fullSizeSource(card, ['day_tap_action'])).toBe('default');
    expect(
      fullSizeSource({ ...card, day_tap_action: { action: 'none' } }, ['day_tap_action']),
    ).toBe('default');
    const script = { action: 'perform-action', perform_action: 'script.plan_day' };
    expect(fullSizeSource({ ...card, day_tap_action: script }, ['day_tap_action'])).toBe('card');
    expect(
      fullSizeSource({ ...card, event_tap_action: { action: 'none' } }, ['event_tap_action']),
    ).toBe('default');
    expect(
      fullSizeSource({ ...card, event_tap_action: { action: 'navigate' } }, ['event_tap_action']),
    ).toBe('card');
  });

  it('names each layout whose own count the block holds, where the layout keeps one', () => {
    const raw = {
      overlay: {
        time_grid: { days_to_show: 3 },
        column: { days_to_show: 5 },
        month: { days_to_show: 9 },
      },
    };
    expect(fullSizeLayoutsOwn(raw, ['days_to_show'])).toEqual([
      { view: 'column', value: 5 },
      { view: 'grid', value: 3 },
    ]);
  });
});

describe('the overlay block as stored', () => {
  it('drops what the full-size card opens with anyway, unless the YAML holds it', () => {
    expect(stripOverlayDefaults(merged({ overlay: { view: 'grid' } }))).toBeUndefined();
    expect(stripOverlayDefaults(merged({ overlay: { size: 'panel' } }))).toBeUndefined();
    expect(stripOverlayDefaults(merged({ overlay: { size: 'panel' } }), { size: 'panel' })).toEqual(
      {
        size: 'panel',
      },
    );
    expect(stripOverlayDefaults(merged({ overlay: { size: 'screen' } }))).toEqual({
      size: 'screen',
    });
    expect(stripOverlayDefaults(merged({ overlay: { view: 'grid' } }), { view: 'grid' })).toEqual({
      view: 'grid',
    });
    expect(
      stripOverlayDefaults(merged({ overlay: { days_to_show: 7, toolbar: { show: true } } })),
    ).toBeUndefined();
    expect(
      stripOverlayDefaults(merged({ overlay: { days_to_show: 7, toolbar: { show: true } } }), {
        days_to_show: 7,
        toolbar: { show: true },
      }),
    ).toEqual({ days_to_show: 7, toolbar: { show: true } });
    expect(stripOverlayDefaults(merged({ overlay: { view: 'list', title: 'Big' } }))).toEqual({
      view: 'list',
      title: 'Big',
    });
  });

  it('drops a block a reset emptied, and keeps one the YAML holds empty', () => {
    const emptied = merged({ overlay: { toolbar: {}, time_grid: { days_to_show: undefined } } });
    expect(stripOverlayDefaults(emptied, { toolbar: { show: false } })).toBeUndefined();
    expect(stripOverlayDefaults(merged({ overlay: { time_grid: {} } }), { time_grid: {} })).toEqual(
      { time_grid: {} },
    );
  });

  it('shows the block as written, with what the full-size card opens with filled in', () => {
    const toolbar = {
      show: true,
      legend: 'menu',
      add_event: true,
      view_switcher: true,
      mode_button: 'auto',
      view_switcher_layouts: [...DRAWN_VIEWS],
      reset: false,
      refresh: true,
      search: true,
      navigation: true,
      size: 'normal',
    };
    expect(overlayFormBlock(merged({}))).toEqual({
      view: 'grid',
      mode: 'same',
      modes: ['day', 'days'],
      days_to_show: 7,
      day_tap_action: { action: 'open-day' },
      size: 'panel',
      toolbar,
    });
    // Each control as full size draws it: the card's own where neither says otherwise.
    expect(
      overlayFormBlock(
        merged({
          toolbar: { search: false, legend: false, navigation: false },
          overlay: { view: 'month', title: 'Big', toolbar: { show: false, size: 'large' } },
        }),
      ),
    ).toEqual({
      view: 'month',
      mode: 'same',
      modes: ['month', 'week', 'day_list'],
      title: 'Big',
      days_to_show: 7,
      day_tap_action: { action: 'open-day' },
      size: 'panel',
      toolbar: { ...toolbar, show: false, search: false, legend: 'off', size: 'large' },
    });
  });

  it('drops a toolbar line that leaves full size as it would be, unless the YAML holds it', () => {
    const card = { toolbar: { show: true, search: false, legend: false } };
    // The same as the card's, the same as full size's own, and the card's default: all nothing.
    const same = {
      search: false,
      navigation: true,
      refresh: true,
      view_switcher_layouts: DRAWN_VIEWS,
    };
    expect(stripOverlayDefaults(merged({ ...card, overlay: { toolbar: same } }))).toBeUndefined();
    expect(
      stripOverlayDefaults(merged({ ...card, overlay: { toolbar: same } }), {
        toolbar: { search: false },
      }),
    ).toEqual({ toolbar: { search: false } });
    expect(
      stripOverlayDefaults(
        merged({
          ...card,
          overlay: {
            toolbar: { search: true, legend: 'menu', view_switcher_layouts: ['grid', 'month'] },
          },
        }),
      ),
    ).toEqual({
      toolbar: { search: true, legend: 'menu', view_switcher_layouts: ['grid', 'month'] },
    });
  });
});
