/**
 * What a card says of its layouts' modes, as the editor shows and keeps it (backlog item 764): the mode
 * Agenda opens in, those it offers and full size's own survive every change that isn't theirs, and what
 * a page, the preview, a pick, search, Stored Settings and Quick Setup say of them is what the card
 * draws.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  goOverview,
  lastConfig,
  mountEditor,
  openPageOf,
  resultRows,
  searchFor,
} from './helpers/editor-host';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes } from '../src/config/v8/resolve';
import type { FieldId } from '../src/rendering/editor/field-index';
import type { Route } from '../src/rendering/editor/navigation';
import { PICK_PARTS } from '../src/rendering/editor/pick';
import { open, toNested } from '../src/rendering/editor/profiles';
import {
  buildQuickSetupConfig,
  initialAnswers,
  replacements,
} from '../src/rendering/editor/quick-setup';
import type { PickedPart } from '../src/rendering/editor/views/pick';

type Raw = Record<string, unknown>;

const STARTS = 'layout:list.start' as FieldId;
const PICKS = 'layout:list.modes' as FieldId;
const VIEW = 'display:view' as FieldId;

const card = (rest: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  card_id: 'anna',
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  ...rest,
});
const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();

async function press(editor: EditorElement, key: string): Promise<void> {
  const target = $(editor, `[data-focus="${CSS.escape(key)}"]`);
  expect(target, key).not.toBeNull();
  target!.click();
  await editor.updateComplete;
}

/** Agenda's Which Events, where its modes are. */
async function modesPage(config: Raw): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await press(editor, 'layout:agenda');
  await press(editor, 'nav:which_events');
  if ($(editor, '[data-focus="mode:all"]')?.getAttribute('aria-pressed') === 'false') {
    await press(editor, 'mode:all');
  }
  return editor;
}

/** The mode full size opens Agenda in. */
const fullMode = (yaml: Raw) => layoutModes(composeFullSize(yaml), 'agenda').opens;

afterEach(() => document.body.replaceChildren());

describe('the mode Agenda opens in', () => {
  it.each([
    { mode: 'summary', modes: ['summary'], summary: { lines: 3 } },
    { mode: 'summary' },
    { modes: ['summary', 'day_cards'] },
    { mode: 'day_cards', modes: ['day_cards'] },
    { mode: 'list', modes: ['list', 'summary'] },
  ])('stays %j as Starting Layout picks Agenda', async (agenda) => {
    for (const view of ['month', 'time_grid']) {
      const editor = await mountEditor(card({ view, agenda }));
      await goOverview(editor);
      $(editor, 'input[name="view"][value="list"]')!.click();
      await editor.updateComplete;
      const { view: starts, ...saved } = lastConfig(editor)!;
      expect(starts ?? 'agenda').toBe('agenda');
      expect(saved).toEqual(card({ agenda }));
    }
  });

  it.each<[Raw, string, string[]]>([
    [{ modes: ['summary'] }, 'summary', ['summary']],
    [{ modes: ['day_cards'] }, 'day_cards', ['day_cards']],
    [{ modes: ['summary', 'day_cards'] }, 'summary', ['summary', 'day_cards']],
    [{ modes: ['day_cards', 'list'] }, 'list', ['list', 'day_cards']],
  ])('is shown as %j has it, which nothing written names', async (agenda, start, offered) => {
    const editor = await modesPage(card({ agenda }));
    const select = $(editor, `[data-field="${STARTS}"]`)!.querySelector('ha-form') as unknown as {
      data: Raw;
    };
    expect(JSON.stringify(select.data)).toContain(`"start":"${start}"`);
    if ($(editor, `[data-composed][data-field="${PICKS}"]`) === null) {
      await press(editor, `fold:${PICKS}`);
    }
    const boxes = [
      ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(
        `[data-field="${PICKS}"] input[type="checkbox"]`,
      ),
    ];
    expect(boxes.filter((box) => box.checked).map((box) => box.value)).toEqual(offered);
    expect(
      boxes.filter((box) => box.getAttribute('aria-disabled') === 'true').map((box) => box.value),
    ).toEqual([start]);
    // Nothing of it is written with another setting.
    await changeField(editor, 'content:days_to_show' as FieldId, 5);
    expect(lastConfig(editor)!.agenda).toEqual({ ...agenda, days_to_show: 5 });
  });

  it.each(['summary', 'day_cards'])(
    'leaves the switcher’s list and its order alone as it becomes %s',
    async (mode) => {
      for (const views of [
        ['agenda', 'time_grid'],
        ['time_grid', 'agenda', 'month', 'year'],
      ]) {
        const rest = { view: 'month', views, toolbar: { show: true, view_switcher: true } };
        const editor = await modesPage(card(rest));
        await changeField(editor, STARTS, mode);
        expect(lastConfig(editor)).toEqual(card({ ...rest, agenda: { mode } }));
        await goOverview(editor);
        await changeField(editor, VIEW, 'grid');
        expect(lastConfig(editor)).toEqual(card({ ...rest, view: 'time_grid', agenda: { mode } }));
      }
    },
  );
});

describe('full size, as the card’s modes change', () => {
  it('leaves the lists alone where neither names To-dos', async () => {
    const rest = {
      profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
      view: 'month',
      views: ['time_grid', 'agenda'],
      overlay: { view: 'agenda', views: ['agenda', 'month'] },
    };
    const editor = await modesPage(card(rest));
    await changeField(editor, STARTS, 'list');
    expect(lastConfig(editor)).toBeUndefined();
    await changeField(editor, STARTS, 'summary');
    // Full size goes on as a list, which it took from the card.
    const overlay = { ...rest.overlay, agenda: { mode: 'list' } };
    expect(lastConfig(editor)).toEqual(card({ ...rest, agenda: { mode: 'summary' }, overlay }));
  });

  it('keeps the start written for it, offered with it', async () => {
    const before = card({
      agenda: { mode: 'day_cards', modes: ['day_cards', 'summary'] },
      overlay: { view: 'agenda', agenda: { mode: 'summary' } },
    });
    const editor = await modesPage(before);
    await changeField(editor, PICKS, ['day_cards']);
    const after = lastConfig(editor)!;
    expect(after.agenda).toEqual({ mode: 'day_cards', modes: ['day_cards'] });
    expect(after.overlay).toEqual({
      view: 'agenda',
      agenda: { mode: 'summary', modes: ['day_cards', 'summary'] },
    });
    expect([fullMode(before), fullMode(after)]).toEqual(['summary', 'summary']);
  });

  it('keeps the modes written for it, whichever the card opens in then', async () => {
    for (const modes of [
      ['day_cards', 'summary'],
      ['summary', 'day_cards'],
    ]) {
      const before = card({
        agenda: { mode: 'summary' },
        overlay: { view: 'agenda', agenda: { modes } },
      });
      const editor = await modesPage(before);
      await changeField(editor, STARTS, 'list');
      const { overlay } = lastConfig(editor)! as { overlay: { agenda: Raw } };
      expect(overlay.agenda.modes).toEqual(modes);
      expect(fullMode(lastConfig(editor)!)).toBe('summary');
    }
  });

  it('opens what its own page says by name', async () => {
    const editor = await mountEditor(
      card({ overlay: { view: 'month', agenda: { mode: 'summary' } } }),
    );
    await changeField(editor, 'actions:overlay.view' as FieldId, 'list');
    expect(fullMode(lastConfig(editor)!)).toBe('list');
  });
});

describe('the preview of all of Agenda', () => {
  const wanted = (editor: EditorElement) =>
    (
      editor as unknown as { _previewedScope(): { view: string; config: Raw } | undefined }
    )._previewedScope();

  it('is the card as it opens where it opens in Agenda, in any mode', async () => {
    for (const mode of ['list', 'summary', 'day_cards']) {
      const editor = await modesPage(card({ agenda: { mode, modes: [mode] } }));
      expect(wanted(editor), mode).toBeUndefined();
    }
  });

  it('is Agenda’s own start on a card that opens elsewhere', async () => {
    const editor = await modesPage(card({ view: 'month', agenda: { mode: 'day_cards' } }));
    expect(wanted(editor)!.view).toBe('column');
  });
});

describe('a part picked in the preview', () => {
  it.each([
    ['summary', 'Event Appearance · Summary'],
    ['list', 'Event Appearance · List'],
  ])('opens in the mode that sets it, %s, whatever else the card says', async (mode, title) => {
    const agenda = { mode, days_to_show: 4, event_gap: '4px', [mode]: { event_font_size: '22px' } };
    const editor = await mountEditor(card({ agenda }));
    const host = Object.assign(document.createElement('div'), {
      effectiveView: 'list',
      config: { list: mode === 'summary' ? { mode } : {} },
    });
    const line = mode === 'summary' ? 'summary-line' : 'line';
    host.attachShadow({ mode: 'open' }).innerHTML =
      `<p class="${line}"><b class="event-title"></b></p>`;
    document.body.append(host);
    const target = PICK_PARTS.find(([parts]) => parts.split(', ').includes('.event-title'))![1];
    (editor as unknown as { _pickPart(part: PickedPart): void })._pickPart({
      element: host.shadowRoot!.querySelector('.event-title')!,
      target,
    } as unknown as PickedPart);
    await editor.updateComplete;
    expect(text($(editor, '.page-title'))).toBe(title);
    const size = 'events:event_font_size' as FieldId;
    await changeField(editor, size, '18px');
    expect((lastConfig(editor)!.agenda as Raw)[mode]).toEqual({ event_font_size: '18px' });
  });
});

describe('search', () => {
  /** The first row of a query for a setting. */
  async function found(config: Raw, query: string, id: string) {
    const editor = await mountEditor(config);
    await searchFor(editor, query);
    const row = resultRows(editor).find((each) => each.id === id && each.mode === undefined)!;
    return { editor, row };
  }
  const page = (editor: EditorElement) =>
    (editor as unknown as { _nav: { route: Route } })._nav.route;

  it('reads another layout’s setting as its page does, and names the modes that have it', async () => {
    const config = card({ view: 'month', agenda: { summary: { lines: 3 } } });
    const { row } = await found(config, 'Lines per Day', 'layout:list.lines');
    expect(row.meta).toContain('Up to 3');
    expect(row.tag).toBe('Only in Summary');
  });

  it('opens a setting the mode named has not on all of Agenda', async () => {
    const { editor, row } = await found(
      card(),
      'agenda.summary.show_location',
      'events:show_location',
    );
    expect(row.meta).toContain('Agenda: On');
    await press(editor, row.key);
    expect(page(editor)).toEqual({ kind: 'page', page: 'events', scope: 'agenda' });
    expect($(editor, '.jump')).not.toBeNull();
  });

  it('says which mode a value is set for', async () => {
    const config = card({ agenda: { summary: { event_gap: '7px' } } });
    const { editor, row } = await found(config, 'agenda.summary.event_gap', 'layout:event_gap');
    expect(row.meta).toContain('Set for Summary');
    await press(editor, row.key);
    expect(page(editor)).toMatchObject({ scope: 'agenda', mode: 'summary' });
  });
});

describe('Stored Settings', () => {
  /** Every line of the page, its group's title before it. */
  async function lines(config: Raw): Promise<{ editor: EditorElement; said: string }> {
    const editor = await mountEditor(config);
    await press(editor, 'more:audit');
    return { editor, said: text($(editor, '.page')) };
  }

  it('lists Weeks’ count with Month, whose Reset All takes it', async () => {
    const weeks = { mode: 'weeks', weeks: { count: 3 } };
    const { editor, said } = await lines(card({ view: 'month', month: weeks }));
    expect(said).toContain('Weeks Shown');
    expect(said).not.toContain('Kept as Written');
    const all = [...editor.shadowRoot!.querySelectorAll<HTMLElement>('button')].find((each) =>
      text(each).startsWith('Reset All in Month'),
    )!;
    all.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).not.toHaveProperty('month');
  });

  it('names the mode Agenda opens in where the one written is left out', async () => {
    const { said } = await lines(card({ agenda: { mode: 'summary', modes: ['day_cards'] } }));
    expect(said).toContain('Viewers Can Pick leaves it out, so Agenda opens in Day Cards');
  });

  it('words every choice of Lines per Day', async () => {
    const all = await lines(card({ agenda: { summary: { lines: 0 } } }));
    expect(all.said).toContain('As many as needed');
    expect(all.said).not.toContain('From YAML');
    expect((await lines(card({ agenda: { summary: { lines: 2 } } }))).said).toContain('Up to 2');
  });

  it('lists what full size says of Agenda, and no list of the switcher’s nobody wrote', async () => {
    const overlay = { agenda: { mode: 'summary', modes: ['summary'] } };
    const { said } = await lines(card({ overlay }));
    expect(said).toMatch(/Opens In in Agenda ?Summary/);
    expect(said).toMatch(/Viewers Can Pick in Agenda ?Summary/);
    expect(said).not.toContain('view_switcher_layouts');
    // So Quick Setup names what of it a story replaces.
    const { working } = open(card({ overlay }));
    const answers = initialAnswers(working, 'family_hub', {});
    const built = buildQuickSetupConfig(working, answers);
    const kept = (toNested(built).overlay as Raw | undefined)?.agenda as Raw | undefined;
    const replaced = replacements(working, built).map(({ line }) => line.text);
    for (const key of ['mode', 'modes'] as const) {
      if (JSON.stringify(kept?.[key]) !== JSON.stringify(overlay.agenda[key])) {
        expect(replaced).toContain(`overlay.agenda.${key}`);
      }
    }
    expect(kept?.mode).toBeUndefined();
  });
});

describe('a Reset or a Remove', () => {
  /** A card without a line of its YAML, and without the blocks that leaves empty. */
  function without(from: Raw, [key, ...rest]: string[]): Raw {
    const { [key]: held, ...out } = from;
    if (rest.length === 0) return out;
    const inner = without(held as Raw, rest);
    return Object.keys(inner).length === 0 ? out : { ...from, [key]: inner };
  }
  const cards = [
    { view: 'month', agenda: { mode: 'day_cards', modes: ['day_cards'] } },
    { agenda: { mode: 'day_cards' } },
    { view: 'agenda', agenda: { mode: 'summary', modes: ['summary', 'day_cards'] } },
    { views: ['agenda', 'month'], agenda: { modes: ['summary'], summary: { lines: 2 } } },
    { view: 'month', month: { mode: 'weeks', modes: ['weeks', 'day_list'], weeks: { count: 3 } } },
    { overlay: { view: 'agenda', agenda: { mode: 'day_cards' } } },
    { overlay: { view: 'agenda', agenda: { modes: ['summary'] } } },
    {
      view: 'time_grid',
      agenda: { mode: 'day_cards', day_cards: { event_gap: '7px' } },
      overlay: {
        view: 'agenda',
        views: ['agenda', 'month'],
        agenda: { mode: 'summary', modes: ['summary', 'list'], event_gap: '2px' },
        month: { mode: 'weeks', modes: ['weeks'], weeks: { count: 2 } },
      },
    },
  ].map((rest) => card(rest));
  const lineOf = (path: string) => path.split('.');

  it.each(cards)('of Stored Settings takes out its line and nothing else: %j', async (yaml) => {
    const first = await mountEditor(yaml);
    await press(first, 'more:audit');
    const paths = [...first.shadowRoot!.querySelectorAll<HTMLElement>('[data-audit]')]
      .map((row) => row.dataset.audit!)
      // Full size's rows lead to its page, whose own are next.
      .filter((path) => !/^(profiles|overlay)/.test(path));
    for (const path of paths) {
      const editor = await mountEditor(yaml);
      await press(editor, 'more:audit');
      await press(editor, `more:audit:${path}`);
      const actions = editor.shadowRoot!.querySelectorAll<HTMLElement>(
        `[data-audit="${CSS.escape(path)}"] .strip button`,
      );
      [...actions].find((button) => /^(Reset|Remove)/.test(text(button)))!.click();
      await editor.updateComplete;
      expect(lastConfig(editor), path).toEqual(without(yaml, lineOf(path)));
    }
  });

  it('of Full-Size Settings does, too', async () => {
    let removed = 0;
    for (const yaml of cards) {
      const opened = async () => {
        const editor = await mountEditor(yaml);
        await press(editor, 'nav:full_size');
        return editor;
      };
      const keys = [
        ...(await opened()).shadowRoot!.querySelectorAll<HTMLElement>(
          '[data-focus^="full-size:remove:"]',
        ),
      ].map((button) => button.dataset.focus!);
      for (const key of keys) {
        const editor = await opened();
        await press(editor, key);
        const path = key.slice('full-size:remove:'.length);
        expect(lastConfig(editor), path).toEqual(without(yaml, lineOf(path)));
        expect($(editor, `[data-focus="${CSS.escape(key)}"]`), path).toBeNull();
        removed += 1;
      }
    }
    // The mode and modes of the layout it opens in are settings of the page's own.
    expect(removed).toBeGreaterThan(3);
  });

  it('is offered for a Starting Layout somebody wrote, and for no other', async () => {
    const rows = async (yaml: Raw) => {
      const editor = await mountEditor(yaml);
      await press(editor, 'more:audit');
      return $(editor, '[data-audit="view"]');
    };
    expect(await rows(card({ agenda: { mode: 'day_cards' } }))).toBeNull();
    expect(await rows(card({ view: 'agenda', agenda: { mode: 'day_cards' } }))).not.toBeNull();
  });

  it.each<[Raw, string, string]>([
    [{ agenda: { mode: 'summary' } }, 'agenda.mode', 'List'],
    [{ agenda: { mode: 'summary', modes: ['summary', 'day_cards'] } }, 'agenda.mode', 'Summary'],
    [{ month: { mode: 'weeks' } }, 'month.mode', 'Full Month'],
    [{ month: { mode: 'weeks', modes: ['weeks'] } }, 'month.mode', 'Weeks'],
  ])('of %j says what applies then, and only that is the default', async (rest, path, word) => {
    const layout = path.split('.')[0];
    const editor = await mountEditor(card(rest));
    await press(editor, `layout:${layout}`);
    await press(editor, 'nav:which_events');
    const start = layout === 'agenda' ? 'layout:list.start' : 'layout:month.start';
    expect(text($(editor, `[data-focus="reset:${start}"]`))).toBe(`Reset (${word})`);
    const stored = await mountEditor(card(rest));
    await press(stored, 'more:audit');
    const isDefault = layoutModes(card(rest), layout as 'agenda').opens;
    const then = layoutModes(without(card(rest), lineOf(path)), layout as 'agenda').opens;
    expect(text($(stored, `[data-audit="${path}"]`)).includes('Same as the Default')).toBe(
      isDefault === then,
    );
  });

  it.each<[string, Raw, string, string, string, boolean]>([
    [
      'which_events',
      { mode: 'day_cards', modes: ['day_cards'], show_empty_days: false },
      'show_empty_days',
      'content:show_empty_days',
      'Reset (On)',
      false,
    ],
    [
      'which_events',
      { mode: 'list', modes: ['list', 'summary'], show_empty_days: false },
      'show_empty_days',
      'content:show_empty_days',
      'Reset (Off)',
      true,
    ],
    [
      'which_events',
      { show_empty_days: false },
      'show_empty_days',
      'content:show_empty_days',
      'Reset',
      false,
    ],
    [
      'which_events',
      { show_empty_days: false, day_cards: { show_empty_days: true } },
      'show_empty_days',
      'content:show_empty_days',
      'Reset (Off)',
      true,
    ],
    [
      'day_header',
      { mode: 'summary', modes: ['summary'], day_font_size: '22px' },
      'day_font_size',
      'day_header:day_font_size',
      'Reset (20px)',
      false,
    ],
  ])(
    'on all of Agenda’s %s, for %j, says what the modes it offers go back to',
    async (topic, agenda, key, id, label, isDefault) => {
      const editor = await mountEditor(card({ agenda }));
      await press(editor, 'layout:agenda');
      await press(editor, `nav:${topic}`);
      if ($(editor, '[data-focus="mode:all"]')!.getAttribute('aria-pressed') === 'false') {
        await press(editor, 'mode:all');
      }
      expect(text($(editor, `[data-focus="reset:${id}"]`))).toBe(label);
      const stored = await mountEditor(card({ agenda }));
      await press(stored, 'more:audit');
      const row = text($(stored, `[data-audit="agenda.${key}"]`));
      expect(row.includes('Same as the Default')).toBe(isDefault);
    },
  );

  it('of Offered On, and the choice itself, offer To-dos in a list that left them out', async () => {
    const mixed = {
      profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
      view: 'month',
      views: ['agenda', 'time_grid'],
    };
    const wanted = card({ ...mixed, views: ['agenda', 'time_grid', 'todos'] });
    const offered = 'card:todos.view_in' as FieldId;
    const picked = await mountEditor(card(mixed));
    await changeField(picked, offered, 'card');
    expect(lastConfig(picked)).toEqual(wanted);
    const editor = await mountEditor(card(mixed));
    await openPageOf(editor, offered);
    await press(editor, `reset:${offered}`);
    expect(lastConfig(editor)).toEqual(wanted);
  });
});

it('leaves the starting layout as written, or unwritten, as another mode opens', async () => {
  const modes = ['list', 'summary', 'day_cards'];
  for (const view of [undefined, 'agenda', 'month']) {
    for (const from of [undefined, ...modes]) {
      for (const to of modes.filter((mode) => mode !== (from ?? 'list'))) {
        const start = { ...(view && { view }) };
        const editor = await modesPage(card({ ...start, ...(from && { agenda: { mode: from } }) }));
        await changeField(editor, STARTS, to);
        const { agenda, ...rest } = lastConfig(editor)!;
        expect(rest, `${view} ${from} ${to}`).toEqual(card(start));
        expect((agenda as Raw | undefined)?.mode ?? 'list').toBe(to);
      }
    }
  }
});

it('says why a page opens on a mode by what decides it', async () => {
  const agenda = {
    list: { event_gap: '8px' },
    day_cards: { event_gap: '9px', day_spacing: '13px', show_time: false },
  };
  const editor = await mountEditor(card({ agenda }));
  await press(editor, 'layout:agenda');
  await press(editor, 'nav:size_spacing');
  expect(text($(editor, '.mode-line'))).toContain(
    'The page opens here because this card sets more for List, which it opens in, than for all of Agenda.',
  );
});
