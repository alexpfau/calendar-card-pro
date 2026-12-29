/**
 * What Reset promises for a line several modes share. Each mode that takes the line goes back to a default
 * of its own, and some of those differ: a month's line is 1px in a List and none in Day Cards. So a value
 * is named only where every mode a viewer can be brought to has that one. Which modes those are is written
 * out here for each card, and the value is held to the card's own reading of the configuration without
 * the line, for every option.
 */
import { describe, expect, it } from 'vitest';

import { editLayout, lineOf, mountEditor, openPageOf } from './helpers/editor-host';
import { configure } from './helpers/v8-candidate';
import { DEFAULT_CONFIG } from '../src/config/config';
import { OLD_BLOCKS, viewOf } from '../src/config/v8/layouts';
import { toRuntime } from '../src/config/v8/runtime';
import { resolveEffectiveConfig } from '../src/config/view';
import {
  type FieldId,
  type IndexedField,
  buildFieldIndex,
  schemaCtx,
} from '../src/rendering/editor/field-index';
import { placesOf, readsField } from '../src/rendering/editor/modes';
import { type PlanCtx, hasLayoutCopy, resetOutcome } from '../src/rendering/editor/plan';
import { open } from '../src/rendering/editor/profiles';
import { resetText } from '../src/rendering/editor/shown';
import { universeIndex } from '../src/rendering/editor/universe';

type Raw = Record<string, unknown>;

const ANNA = {
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};
const SWITCHER = { toolbar: { show: true, navigation: true, view_switcher: true } };

/** Layout Defaults as the editor holds it for a card. */
function shared(card: Raw): PlanCtx {
  const raw = open(card).working as Raw;
  const config = {
    ...structuredClone(DEFAULT_CONFIG),
    ...structuredClone(raw),
  } as PlanCtx['config'];
  return {
    workspace: 'shared',
    config,
    raw,
    present: buildFieldIndex(schemaCtx(config as never, 'shared', 'en')),
    universe: universeIndex('en', 'shared'),
    added: new Set(),
    showEverySetting: true,
    entryKeys: [],
  };
}

function outcomeOf(card: Raw, id: FieldId) {
  const ctx = shared(card);
  return resetOutcome(ctx.present.fields.get(id) ?? ctx.universe.fields.get(id)!, ctx);
}

type At = readonly ['agenda' | 'time_grid' | 'month', string];

/** What the modes that read an option draw for it, by the card's own reading. */
function drawn(card: Raw, field: IndexedField, modes: ReadonlyArray<At>): unknown[] {
  const [key] = field.configKeys;
  return placesOf('agenda')
    .concat(placesOf('time_grid'), placesOf('month'))
    .filter(({ layout, mode }) => modes.some(([its, name]) => its === layout && name === mode))
    .filter((place) => readsField(field, place))
    .map(({ layout, mode }) => {
      const own = { ...card, [layout]: { ...(card[layout] as Raw), mode, modes: [mode] } };
      const view = viewOf({ layout, mode }) as keyof typeof OLD_BLOCKS;
      const { merged } = configure(toRuntime(own));
      return (resolveEffectiveConfig(merged, view) as unknown as Raw)[key];
    });
}

/** What a dropdown or a text says for a value the card reads as another. */
const WORDS: Readonly<Record<string, readonly [says: unknown, reads: unknown]>> = {
  filter_duplicates: ['off', false],
  show_week_numbers: ['none', null],
  remove_location_country: ['keep', false],
  card_height: ['', undefined],
  card_max_height: ['', 'none'],
};

const LINES: ReadonlyMap<string, unknown> = new Map(
  Object.entries(DEFAULT_CONFIG).map(([key, shipped]) => [
    key,
    typeof shipped === 'boolean' ? !shipped : typeof shipped === 'number' ? shipped + 1 : '33px',
  ]),
);

const LIST: At = ['agenda', 'list'];
const COLUMN_LIST: At = ['agenda', 'column_list'];
const SUMMARY: At = ['agenda', 'summary'];
const DAY_CARDS: At = ['agenda', 'day_cards'];
const DAYS: At = ['time_grid', 'days'];
const MONTHS: At[] = [
  ['month', 'full_month'],
  ['month', 'weeks'],
  ['month', 'day_list'],
];
const EVERY: At[] = [LIST, COLUMN_LIST, SUMMARY, DAY_CARDS, DAYS, ['time_grid', 'day'], ...MONTHS];
const AGENDA = { views: ['agenda'] };
const only = (...modes: string[]) => ({ agenda: { mode: modes[0], modes } });

describe('Reset of a line for the whole card', () => {
  it.each<[string, Raw, At[]]>([
    ['every layout', SWITCHER, EVERY],
    ['Agenda alone', { ...SWITCHER, ...AGENDA }, EVERY.slice(0, 4)],
    ['List alone', { ...SWITCHER, ...AGENDA, ...only('list') }, [LIST]],
    ['List and Summary', { ...SWITCHER, ...AGENDA, ...only('list', 'summary') }, [LIST, SUMMARY]],
    // A mode nobody can pick is none that counts.
    ['no toolbar', { ...AGENDA, ...only('list', 'summary') }, [LIST]],
    [
      'no mode button',
      { toolbar: { show: true, mode_button: false }, ...AGENDA, ...only('list', 'summary') },
      [LIST],
    ],
    [
      'no layout switcher',
      { toolbar: { show: true, view_switcher: false }, ...only('list') },
      [LIST],
    ],
    // One it opens in when it is narrow, or full size, does.
    [
      'a narrow start in Summary',
      {
        ...SWITCHER,
        ...AGENDA,
        ...only('list'),
        narrow: { view: 'agenda', mode: 'summary', below: 600 },
      },
      [LIST, SUMMARY],
    ],
    [
      'full size in Summary',
      {
        toolbar: { show: true, overlay: true },
        ...AGENDA,
        ...only('list'),
        overlay: { view: 'agenda', ...AGENDA, ...only('summary') },
      },
      [LIST, SUMMARY],
    ],
    [
      'full size nothing opens',
      { ...AGENDA, ...only('list'), overlay: { view: 'agenda', ...AGENDA, ...only('summary') } },
      [LIST],
    ],
  ])('names what %s goes back to, and only where that is one value', (_name, more, modes) => {
    const wrong: string[] = [];
    let named = 0;
    const fields = [...universeIndex('en', 'shared').fields.values()].filter(
      (field) =>
        field.dataPath.length === 0 &&
        field.configKeys.length === 1 &&
        field.configKeys[0] === field.node.name &&
        LINES.has(field.node.name) &&
        hasLayoutCopy(field),
    );
    for (const field of fields) {
      const key = field.node.name;
      const bare = { ...ANNA, view: 'agenda', ...more };
      const values = drawn(bare, field, modes);
      if (values.length === 0) continue;
      const agree = values.every((value) => value === values[0]);
      const outcome = outcomeOf({ ...bare, [key]: LINES.get(key) }, field.id);
      const [says, reads] = WORDS[key] ?? [];
      const expected = key in WORDS && values[0] === reads ? says : values[0];
      const isRight = agree ? outcome !== undefined && outcome.value === expected : !outcome;
      if (!isRight) wrong.push(`${field.id}: ${JSON.stringify([values, outcome])}`);
      if (outcome) named += 1;
    }
    expect(wrong).toEqual([]);
    expect(named).toBeGreaterThan(30);
  });

  it('is plain for an older card’s month line, whose List goes to another than Day Cards', () => {
    const old = {
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: ANNA.profiles,
      view: 'list',
      toolbar: { show: true, navigation: true },
      month_separator_width: '2px',
      month_separator_label: true,
    };
    for (const id of [
      'separators:month_separator_width',
      'separators:month_separator_color',
    ] as const) {
      const outcome = outcomeOf(old, id);
      expect(outcome, id).toBeUndefined();
      expect(resetText('reset', outcome, 'Month Rule', (key) => key, String).label).toBe(
        'reset.reset',
      );
    }
  });

  it('counts no mode with a line nearer, wherever that stands', () => {
    const width = 'separators:month_separator_width' as const;
    const card = { ...ANNA, ...SWITCHER, ...AGENDA, month_separator_width: '2px' };
    const cards = only('list', 'day_cards').agenda;
    expect(outcomeOf({ ...card, agenda: cards }, width)).toBeUndefined();
    const own = { ...cards, list: { month_separator_width: '3px' } };
    expect(outcomeOf({ ...card, agenda: own }, width)).toEqual({ kind: 'default', value: '0px' });
    // Column List has List's.
    const like = { ...own, mode: 'column_list', modes: ['column_list', 'day_cards'] };
    expect(outcomeOf({ ...card, agenda: like }, width)).toEqual({ kind: 'default', value: '0px' });
    // At full size a line for all of it is one, too.
    const size = 'day_header:day_font_size' as const;
    const full = {
      ...ANNA,
      toolbar: { show: true, overlay: true },
      ...AGENDA,
      ...only('list'),
      day_font_size: '33px',
      overlay: { view: 'agenda', ...AGENDA, ...only('summary'), day_font_size: '40px' },
    };
    expect(outcomeOf(full, size)).toEqual({ kind: 'default', value: '26px' });
  });
});

describe('Reset of a line for all of Agenda', () => {
  const FIELD = 'separators:month_separator_width' as const;
  const labelOn = async (agenda: Raw, toolbar: Raw = { show: true }) => {
    const editor = await mountEditor({ ...ANNA, ...AGENDA, toolbar, agenda });
    await editLayout(editor, 'agenda');
    await openPageOf(editor, FIELD);
    const all = editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="mode:all"]');
    if (all?.getAttribute('aria-pressed') === 'false') {
      all.click();
      await editor.updateComplete;
    }
    return lineOf(editor, FIELD)?.querySelector('[data-reset-keys]')?.textContent?.trim();
  };

  it('names what the modes that take it go back to', async () => {
    const both = { month_separator_width: '2px', mode: 'list', modes: ['list', 'day_cards'] };
    expect(await labelOn(both)).toBe('Reset');
    expect(await labelOn({ ...both, modes: ['list', 'summary'] })).toBe('Reset (1px)');
    // Column List keeps List's own.
    const like = { mode: 'column_list', modes: ['column_list', 'day_cards'] };
    expect(await labelOn({ ...both, ...like, list: { month_separator_width: '3px' } })).toBe(
      'Reset (0px)',
    );
    // Day Cards, which nobody can pick without the button.
    expect(await labelOn(both, { show: true, mode_button: false })).toBe('Reset (1px)');
  });
});

describe('Reset of a calendar’s own line', () => {
  const FIELD = 'calendar:show_time' as const;
  const labelOf = async (agenda: Raw, toolbar: Raw = { show: true }) => {
    const calendars = [{ entity: 'calendar.anna', show_time: true }];
    const editor = await mountEditor({
      ...ANNA,
      ...AGENDA,
      profiles: [{ id: 'anna', calendars }],
      toolbar,
      agenda,
    });
    await openPageOf(editor, FIELD);
    return lineOf(editor, FIELD)?.querySelector('[data-reset-keys]')?.textContent?.trim();
  };

  it('follows the card in every mode that draws it, not in one per view', async () => {
    const modes = { mode: 'list', modes: ['list', 'column_list'] };
    const hidden = { show_time: false };
    expect(await labelOf(modes)).toBe('Reset (Always show)');
    expect(await labelOf({ ...modes, list: hidden })).toBe('Reset (Never show)');
    const differ = { ...modes, column_list: hidden };
    expect(await labelOf(differ)).toBe('Reset (Follow the card)');
    expect(await labelOf(differ, { show: false })).toBe('Reset (Always show)');
  });
});
