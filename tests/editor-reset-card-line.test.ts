/**
 * What Reset promises for a line written for the whole card. Each mode that takes the line goes back to
 * a default of its own, and some of those differ: a month's line is 1px in a List and none in Day Cards.
 * So a value is named only where every such mode has that one, which is held here to the card's own
 * reading of the configuration without the line, for every option.
 */
import { describe, expect, it } from 'vitest';

import { configure } from './helpers/v8-candidate';
import { DEFAULT_CONFIG } from '../src/config/config';
import { OLD_BLOCKS, viewOf } from '../src/config/v8/layouts';
import { layoutModes } from '../src/config/v8/resolve';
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

/** What each mode the card offers draws for an option, by the card's own reading. */
function drawn(
  card: Raw,
  field: IndexedField,
  layouts: ReadonlyArray<'agenda' | 'time_grid' | 'month'>,
) {
  const [key] = field.configKeys;
  return layouts.flatMap((layout) =>
    placesOf(layout)
      .filter(({ mode }) => layoutModes(card, layout).offered.includes(mode))
      .filter((place) => readsField(field, place))
      .map(({ mode }) => {
        const own = { ...card, [layout]: { ...(card[layout] as Raw), mode } };
        const view = viewOf({ layout, mode }) as keyof typeof OLD_BLOCKS;
        const { merged } = configure(toRuntime(own));
        return (resolveEffectiveConfig(merged, view) as unknown as Raw)[key];
      }),
  );
}

const LINES: ReadonlyArray<readonly [string, unknown]> = Object.entries(DEFAULT_CONFIG).map(
  ([key, shipped]) => [
    key,
    typeof shipped === 'boolean' ? !shipped : typeof shipped === 'number' ? shipped + 1 : '33px',
  ],
);

describe('Reset of a line for the whole card', () => {
  it.each<[string, Raw, ReadonlyArray<'agenda' | 'time_grid' | 'month'>]>([
    ['every layout', SWITCHER, ['agenda', 'time_grid', 'month']],
    ['Agenda alone', { ...SWITCHER, views: ['agenda'] }, ['agenda']],
    [
      'List alone',
      { ...SWITCHER, views: ['agenda'], agenda: { mode: 'list', modes: ['list'] } },
      ['agenda'],
    ],
  ])('names a value exactly where %s goes back to one', (_name, more, layouts) => {
    const wrong: string[] = [];
    let [named, plain] = [0, 0];
    const fields = [...universeIndex('en', 'shared').fields.values()].filter(
      (field) =>
        field.dataPath.length === 0 && field.configKeys.length === 1 && hasLayoutCopy(field),
    );
    for (const field of fields) {
      const [key] = field.configKeys;
      const line = LINES.find(([option]) => option === key)?.[1];
      if (line === undefined || field.node.name !== key) continue;
      const bare = { ...ANNA, ...more };
      const values = drawn(bare, field, layouts);
      if (values.length === 0) continue;
      const agree = values.every((value) => value === values[0]);
      const says = outcomeOf({ ...bare, [key]: line }, field.id) !== undefined;
      if (says) named++;
      else plain++;
      if (says !== agree) wrong.push(`${field.id}: ${JSON.stringify(values)}, named: ${says}`);
    }
    expect(wrong).toEqual([]);
    expect(named).toBeGreaterThan(30);
    if (layouts.length > 1) expect(plain).toBeGreaterThan(8);
  });

  it('is plain Reset for an older card’s month line, whose List goes to another than Day Cards', () => {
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

  it('counts no mode with a line of its own, nor one nobody can open', () => {
    const width = 'separators:month_separator_width' as const;
    const list = { mode: 'list', modes: ['list', 'summary'] };
    const card = { ...ANNA, ...SWITCHER, views: ['agenda'], month_separator_width: '2px' };
    expect(outcomeOf({ ...card, agenda: list }, width)).toEqual({ kind: 'default', value: '1px' });
    const cards = { mode: 'list', modes: ['list', 'day_cards'] };
    expect(outcomeOf({ ...card, agenda: cards }, width)).toBeUndefined();
    const own = { ...cards, list: { month_separator_width: '3px' } };
    expect(outcomeOf({ ...card, agenda: own }, width)).toEqual({ kind: 'default', value: '0px' });
  });
});
