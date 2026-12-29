/**
 * One mode of a layout edited by itself (`one-mode.ts`, `layout-lines.ts` › `seenIn`): what a page of
 * it shows is what the card reads there, a change moves that mode's line in the YAML and no other,
 * and a reset takes it out again.
 *
 * Through the writes every page makes (`routing.ts`, `reset.ts`) and the save (`value.ts`), against
 * the rule the card reads its own configuration by.
 */
import { describe, expect, it } from 'vitest';

import { V8_HAND } from './helpers/editor-v8-cards';
import { configure, migrate } from './helpers/v8-candidate';
import { ANNA, type Raw, chooser, newBlocks, omit, someOptions } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import {
  LAYOUTS,
  OLD_BLOCKS,
  type Place,
  appliesToMode,
  modesOf,
  viewOf,
} from '../src/config/v8/layouts';
import { composeFullSize } from '../src/config/v8/overlay';
import { nearest } from '../src/config/v8/resolve';
import { toRuntime } from '../src/config/v8/runtime';
import { shapeOf } from '../src/config/v8/shape';
import type { Mode } from '../src/config/v8/types';
import {
  DAY_LANE_PX,
  VIEW_BLOCKS,
  VIEW_SCOPE,
  layoutWeather,
  resolveEffectiveConfig,
  scrolling,
  smallMonthConfig,
} from '../src/config/view';
import type { IndexedField } from '../src/rendering/editor/field-index';
import * as LayoutLines from '../src/rendering/editor/layout-lines';
import { LAYOUTS_TO_EDIT, MODES_TO_EDIT, inMode, stateIn } from '../src/rendering/editor/one-mode';
import { toNested, toWorking } from '../src/rendering/editor/profiles';
import { reset } from '../src/rendering/editor/reset';
import * as Routing from '../src/rendering/editor/routing';
import { universeIndex } from '../src/rendering/editor/universe';
import * as Value from '../src/rendering/editor/value';
import type { WriteState } from '../src/rendering/editor/write-frames';
import { hasOwn } from '../src/utils/helpers';

/** A card as the editor holds it once it is open, and what a change to it saves. */
function open(card: Raw) {
  const raw = LayoutLines.settled(toWorking(migrate(card)));
  const config = {
    ...Config.DEFAULT_CONFIG,
    ...Value.dayTapShown(raw),
    ...raw,
  } as unknown as Types.Config;
  Object.assign(config, LayoutLines.lineDefaultsOf(raw, config));
  const state: WriteState = {
    config,
    pending: {},
    authoredRootKeys: new Set(Object.keys(raw)),
    entryKeys: (config.entities ?? []).map((_, at) => at),
    buttonKeys: [],
  };
  const saved = (after: Pick<WriteState, 'config'>) =>
    toNested(Value.toStoredConfig(after.config, state.authoredRootKeys, raw)) as Raw;
  return { state, saved };
}

const name = ({ layout, mode }: Place) => `${layout}.${mode}`;

/** Every line two configurations differ in, blocks followed, with its value in the second. */
function moved(before: unknown, after: unknown, path: string[] = []): Record<string, unknown> {
  const isBlock = (value: unknown): value is Raw =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  if (isBlock(before) || isBlock(after)) {
    const [a, b] = [isBlock(before) ? before : {}, isBlock(after) ? after : {}];
    return Object.assign(
      {},
      ...[...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) =>
        moved(a[key], b[key], [...path, key]),
      ),
    ) as Record<string, unknown>;
  }
  return JSON.stringify(before) === JSON.stringify(after) ? {} : { [path.join('.')]: after };
}

/** Another value for a field than the one it shows. */
function another({ node }: IndexedField, shown: unknown): unknown {
  const selector = node.selector as Raw;
  if ('boolean' in selector) return shown !== true;
  // The card holds the fewest days to the count it shows.
  if (node.name === 'min_days_to_show') return Number(shown) === 1 ? 2 : 1;
  if ('number' in selector) return Number(shown) === 3 ? 4 : 3;
  if ('select' in selector) {
    const options = (selector.select.options as Array<string | { value: string }>).map((option) =>
      typeof option === 'string' ? option : option.value,
    );
    return options.find((option) => option !== shown);
  }
  if (!('text' in selector)) return undefined;
  if (/(width|height|size|gap)$/.test(node.name)) return shown === '37px' ? '38px' : '37px';
  return /color/.test(node.name) ? (shown === '#123456' ? '#654321' : '#123456') : undefined;
}

const DAYS: Place = { layout: 'time_grid', mode: 'days' };

const blockOf = (place: Place) => VIEW_BLOCKS[viewOf(place)!]!.blockKey;

/** Where a field's line stands under its mode: a layout's own options by name, Weeks' count by its. */
const lineOf = (place: Place, { node, dataPath }: Pick<IndexedField, 'node' | 'dataPath'>) => {
  if (dataPath[0] !== blockOf(place)) return [...dataPath, node.name];
  return [place.layout === 'month' && node.name === 'weeks' ? 'count' : node.name];
};

/**
 * The block a mode's line is written in: its own, but for what it alone reads of its layout's block,
 * which is one line wherever it stands (`layout-lines.ts` › `readAlone`).
 */
const blockFor = (card: Raw, place: Place, key: string): string[] => {
  const { layout, mode } = place;
  const isIts = LayoutLines.readAlone(place).includes(key);
  const own = ((card[layout] as Raw | undefined)?.[mode] ?? {}) as object;
  return isIts && !hasOwn(own, key) ? [layout] : [layout, mode];
};

/** The fields a page of a mode's view offers for options that mode reads, each one key and no more. */
const fieldsOf = (place: Place): IndexedField[] =>
  [...universeIndex('en', viewOf(place)!).fields.values()].filter(
    ({ id, node, dataPath, configKeys }) =>
      !/^(calendar|button|todo)/.test(id) &&
      (dataPath.length === 0
        ? configKeys.length === 1 &&
          configKeys[0] === node.name &&
          Routing.destination(node.name, viewOf(place)!) !== undefined
        : dataPath[0] === 'weather' ||
          (dataPath[0] === blockOf(place) &&
            !['start', 'modes', 'lanes_switch'].includes(node.name))) &&
      appliesToMode(lineOf(place, { node, dataPath })[0], place) &&
      // One day is one day, whatever its block says, and has nothing between days.
      !(place.mode === 'day' && LayoutLines.readAlone(DAYS).includes(node.name)),
  );

const { random, pick } = chooser(764);
const GENERATED: Raw[] = Array.from({ length: 10 }, () => {
  const blocks = newBlocks({ random, pick }, true);
  for (const place of MODES_TO_EDIT) {
    if (random() < 0.4) {
      blocks[place.layout] = {
        ...(blocks[place.layout] as Raw | undefined),
        [place.mode]: someOptions({ random, pick }, 0.3),
      };
    }
  }
  return { ...ANNA, ...someOptions({ random, pick }, 0.2), ...blocks, config_version: 8 };
});
/**
 * What the others don't write: a line for the whole card List alone reads, one day for the whole card,
 * which is a Grid's Day, and a Grid's forecast.
 */
const MORE: Raw[] = [
  { ...ANNA, compact_events_to_show: 3, compact_days_to_show: 2, config_version: 8 },
  { ...ANNA, days_to_show: 1, config_version: 8 },
  {
    ...ANNA,
    date_vertical_alignment: 'bottom',
    today_indicator_position: '25% 35%',
    config_version: 8,
  },
  {
    ...ANNA,
    time_grid: { weather: { position: 'both', date: { show_low_temp: true }, event: {} } },
    config_version: 8,
  },
];
// Four times over, as each time round writes another quarter of the fields.
const CARDS: ReadonlyArray<Raw> = [...V8_HAND, ...GENERATED, ...MORE.flatMap((c) => [c, c, c, c])];

describe('one mode of a layout, edited by itself', () => {
  it('is every mode a view draws', () => {
    expect(MODES_TO_EDIT.map(name)).toEqual([
      'agenda.list',
      'agenda.column_list',
      'agenda.day_cards',
      'agenda.summary',
      'time_grid.day',
      'time_grid.days',
      'month.full_month',
      'month.weeks',
      'month.day_list',
    ]);
  });

  it('leaves a card nobody changed there as it was', { timeout: 120_000 }, () => {
    const every = [
      ...(readCorpus() as Card[]).filter((_, at) => at % 4 === 0),
      ...(generatedCards({ every: 2400 }) as Card[]),
      ...CARDS.map((card) => ({ card })),
    ].filter(({ card }) => shapeOf(card as Raw) !== 'future');
    expect(every.length).toBeGreaterThan(150);
    for (const { card } of every) {
      const { state, saved } = open(card as Raw);
      const before = saved(state);
      for (const place of MODES_TO_EDIT) {
        const after = saved(inMode(state, place, (seen) => seen));
        expect([name(place), card, after]).toEqual([name(place), card, before]);
      }
    }
  });

  it('shows what the card draws in that mode', { timeout: 120_000 }, () => {
    for (const card of CARDS) {
      const { state } = open(card);
      const yaml = migrate(card);
      for (const place of MODES_TO_EDIT) {
        const view = viewOf(place)!;
        // The card, made to open in the mode.
        const { merged } = configure(
          toRuntime({
            ...yaml,
            view: place.layout,
            [place.layout]: { ...omit(yaml[place.layout] ?? {}, 'modes'), mode: place.mode },
          }),
        );
        const drawn = resolveEffectiveConfig(merged, view) as unknown as Raw;
        const seen = stateIn(state, place);
        const shown = Routing.workspaceFormData(seen.config, view, seen.pending) as Raw;
        for (const { node, dataPath } of fieldsOf(place)) {
          // An empty line resets an option, which the pages of a layout show as the default as well.
          if (nearest(yaml, place, lineOf(place, { node, dataPath })[0])?.value === null) continue;
          const at = [...dataPath, node.name].reduce<unknown>((from, key) => (from as Raw)?.[key], {
            ...drawn,
            weather: layoutWeather(merged, view),
            [blockOf(place)]: Value.VIEW_FORM_BLOCKS[view]?.(merged),
          });
          const value = Routing.atPath(shown, dataPath, node.name);
          // `month.scroll: on`, which the card still reads, goes on as the page says.
          // A week's dates are off where nobody asks for them.
          const drawnAs =
            node.name === 'scroll'
              ? scrolling(at)
              : node.name === 'week_separator_label'
                ? at === true
                : at;
          // One day's lanes have a least width of their own where no line says one (`view.ts`).
          const ofDay = place.mode === 'day' && node.name === 'min_lane_width';
          const said = !ofDay || hasOwn((merged.time_grid ?? {}) as object, node.name);
          expect([name(place), card, [...dataPath, node.name], value ?? null]).toEqual([
            name(place),
            card,
            [...dataPath, node.name],
            said ? (drawnAs ?? null) : DAY_LANE_PX,
          ]);
        }
      }
    }
  });

  // A test per mode: all of them at once ran past the limit on a slow runner.
  it.each(MODES_TO_EDIT.map((place) => [name(place), place] as const))(
    'writes %s’s own line and no other, and a reset takes it out',
    { timeout: 120_000 },
    (_, place) => {
      let written = 0;
      for (const [round, card] of CARDS.entries()) {
        const { state, saved } = open(card);
        const before = saved(state);
        const workspace = viewOf(place)!;
        for (const [at, field] of fieldsOf(place).entries()) {
          // A quarter of the fields on each card, so every one is written on several.
          if ((at + round) % 4 !== 0) continue;
          const { node, dataPath } = field;
          let picked: unknown;
          const shownIn = (of: WriteState) => {
            const seen = stateIn(of, place);
            const data = Routing.workspaceFormData(seen.config, workspace, seen.pending);
            return Routing.atPath(data, dataPath, node.name);
          };
          const change = (seen: WriteState): WriteState => {
            const data = Routing.workspaceFormData(seen.config, workspace, seen.pending);
            const value = another(field, Routing.atPath(data, dataPath, node.name));
            if (value === undefined) return seen;
            picked = value;
            const incoming = Routing.writePath(data, dataPath, node.name, value);
            const schema = Routing.nestedSchema(node, dataPath);
            const frame = { workspace, schema, data };
            return { ...seen, ...Routing.applyWorkspaceChange(seen.config, frame, incoming, {}) };
          };
          const after = inMode(state, place, change);
          const yaml = saved(after);
          const lines = moved(before, yaml);
          if (Object.keys(lines).length === 0) continue;
          written += 1;
          const line = lineOf(place, field);
          const block = blockFor(before, place, line[0]);
          const path = [...block, ...line].join('.');
          // A mode's first line for the forecast takes along what its layout says of it.
          const forecast = `${name(place)}.weather.`;
          // Full size keeps what it says of the layout, which the mode's first line would go over.
          const ofFull = (before.overlay?.[place.layout] as Raw | undefined)?.[line[0]];
          const others = Object.keys(lines).filter(
            (line) =>
              line !== path &&
              !(line === `overlay.${path}` && ofFull !== undefined && lines[line] === ofFull),
          );
          const along = others.filter(
            (line) =>
              line.startsWith(forecast) &&
              lines[line] ===
                line
                  .slice(forecast.length)
                  .split('.')
                  .reduce<unknown>((at, key) => (at as Raw)?.[key], before[place.layout]?.weather),
          );
          // Set to the default, a value of the forecast needs no line once the others are taken along.
          expect([card, path in lines || along.length > 0, others]).toEqual([card, true, along]);
          // The page shows it, and the card takes it there, whatever its other lines say. One the
          // mode would have without it, and nobody wrote so, is no line of its own.
          expect([path, shownIn(after)]).toEqual([path, picked]);
          if (lines[path] === undefined) continue;
          const from = block.length === 2 ? 'mode' : 'layout';
          expect([path, nearest(yaml, place, line[0])?.from]).toEqual([path, from]);

          const cleared = inMode(
            after,
            place,
            (seen) => reset(seen, { kind: 'field', field, workspace }).state,
          );
          // A line that stood there before goes as well, which is what a reset is for.
          expect([path, moved(yaml, saved(cleared))]).toEqual([path, { [path]: undefined }]);
        }
      }
      expect(written).toBeGreaterThan(500);
    },
  );

  /** A write of one field in a mode, through the page's own form. */
  const writing =
    (place: Place, { node, dataPath }: IndexedField, value: unknown) =>
    (seen: WriteState): WriteState => {
      const workspace = viewOf(place)!;
      const data = Routing.workspaceFormData(seen.config, workspace, seen.pending);
      const frame = { workspace, schema: Routing.nestedSchema(node, dataPath), data };
      const incoming = Routing.writePath(data, dataPath, node.name, value);
      return { ...seen, ...Routing.applyWorkspaceChange(seen.config, frame, incoming, {}) };
    };
  const fieldOf = (place: Place, name: string) =>
    fieldsOf(place).find(({ node, dataPath }) => [...dataPath, node.name].join('.') === name)!;

  it('leaves a default written for the layout, once the mode’s line over it is gone', () => {
    let checked = 0;
    for (const place of MODES_TO_EDIT) {
      const workspace = viewOf(place)!;
      // Whatever a card without either line draws there, written for the layout, says nothing yet.
      const plain = stateIn(open({ ...ANNA, view: place.layout }).state, place);
      const shown = Routing.workspaceFormData(plain.config, workspace, {}) as Raw;
      for (const field of fieldsOf(place)) {
        const { node, dataPath } = field;
        const usual = Routing.atPath(shown, dataPath, node.name);
        const other = another(field, usual);
        const line = lineOf(place, field);
        if (line.length > 1 || usual === undefined || other === undefined) continue;
        // The count of weeks is Weeks' alone.
        if (line[0] === 'count') continue;
        const card = {
          ...ANNA,
          view: place.layout,
          [place.layout]: {
            mode: place.mode,
            [line[0]]: usual,
            [place.mode]: { [line[0]]: other },
          },
          config_version: 8,
        };
        const { state, saved } = open(card);
        const cleared = inMode(
          state,
          place,
          (seen) => reset(seen, { kind: 'field', field, workspace }).state,
        );
        checked += 1;
        const path = [place.layout, place.mode, line[0]].join('.');
        expect([path, moved(saved(state), saved(cleared))]).toEqual([path, { [path]: undefined }]);
      }
    }
    expect(checked).toBeGreaterThan(250);
  });

  it('keeps what full size says for the layout as one mode of the card’s gets a line', () => {
    for (const place of MODES_TO_EDIT) {
      const { layout, mode } = place;
      const change = (overlay: Raw): Raw => {
        const { state, saved } = open({ ...ANNA, overlay, config_version: 8 });
        const time = fieldOf(place, 'show_time');
        return saved(inMode(state, place, writing(place, time, false)));
      };
      expect(change({ [layout]: { show_time: true } })).toMatchObject({
        [layout]: { [mode]: { show_time: false } },
        overlay: { [layout]: { show_time: true, [mode]: { show_time: true } } },
      });
      // Nothing to hold where full size takes the card's anyway.
      expect(change({ days_to_show: 5 }).overlay).toEqual({ days_to_show: 5 });
    }
  });

  it('holds for full size only what a layout’s line decides there, option by option', () => {
    const held: string[] = [];
    const left: string[] = [];
    const wrong: string[] = [];
    for (const place of MODES_TO_EDIT) {
      const { layout, mode } = place;
      const view = viewOf(place)!;
      const plain = stateIn(open({ ...ANNA, view: layout }).state, place);
      const shown = Routing.workspaceFormData(plain.config, view, {}) as Raw;
      for (const field of fieldsOf(place)) {
        const { node, dataPath } = field;
        const usual = Routing.atPath(shown, dataPath, node.name);
        const other = another(field, usual);
        const [key, ...deeper] = lineOf(place, field);
        if (deeper.length > 0 || usual === undefined || other === undefined) continue;
        const card = (value: unknown): Raw =>
          migrate({
            ...ANNA,
            overlay: { view: layout, [layout]: { mode, [key]: value } },
            config_version: 8,
          });
        const drawn = (yaml: Raw) => {
          const { merged } = configure(toRuntime(composeFullSize(yaml)));
          return JSON.stringify(resolveEffectiveConfig(smallMonthConfig(merged), view));
        };
        // Whether full size draws the mode by it, as the card reads it.
        const decides = drawn(card(usual)) !== drawn(card(other));
        (decides ? held : left).push(`${name(place)}.${key}`);

        const { state, saved } = open(card(usual));
        const after = saved(inMode(state, place, writing(place, field, other)));
        const added = moved(card(usual).overlay, after.overlay);
        const isRight = decides
          ? drawn(after) === drawn(card(usual))
          : Object.keys(added).length === 0;
        if (!isRight) wrong.push(`${name(place)}.${key}: ${JSON.stringify(added)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(held.length).toBeGreaterThan(200);
    // What full size takes from nowhere, or a mode from its own block alone.
    expect(left.sort()).toEqual([
      'agenda.column_list.height',
      'agenda.column_list.max_height',
      'agenda.day_cards.arrange',
      'agenda.day_cards.day_header_gap',
      'agenda.day_cards.day_header_separator_color',
      'agenda.day_cards.day_header_separator_width',
      'agenda.day_cards.height',
      'agenda.day_cards.max_height',
      'agenda.day_cards.min_day_width',
      'agenda.day_cards.min_days_to_show',
      'agenda.list.height',
      'agenda.list.max_height',
      'agenda.summary.height',
      'agenda.summary.lines',
      'agenda.summary.max_height',
      'month.weeks.count',
      'time_grid.day.height',
      'time_grid.day.max_height',
      'time_grid.days.height',
      'time_grid.days.max_height',
    ]);
  });

  it('keeps full size as it was as the card’s mode loses a line', () => {
    const card = {
      ...ANNA,
      view: 'time_grid',
      time_grid: { mode: 'day', show_time: true, day: { show_time: false } },
      overlay: { show_time: false, time_grid: { mode: 'days' } },
      config_version: 8,
    };
    const { state, saved } = open(card);
    const place: Place = { layout: 'time_grid', mode: 'day' };
    const field = fieldOf(place, 'show_time');
    const after = saved(
      inMode(
        state,
        place,
        (seen) => reset(seen, { kind: 'field', field, workspace: 'grid' }).state,
      ),
    );
    expect(after.time_grid).toEqual({ mode: 'day', show_time: true });
    const full = (yaml: Raw) =>
      resolveEffectiveConfig(configure(toRuntime(composeFullSize(yaml))).merged, 'grid').show_time;
    expect([full(migrate(card)), full(after)]).toEqual([true, true]);
  });

  it('keeps a mode’s line as the other mode is drawn from then on', () => {
    const { state, saved } = open({
      ...ANNA,
      view: 'time_grid',
      time_grid: { day: { show_time: true }, days: { days_to_show: 2, show_time: false } },
      config_version: 8,
    });
    const place: Place = { layout: 'time_grid', mode: 'days' };
    const after = inMode(state, place, writing(place, fieldOf(place, 'days_to_show'), 1));
    expect(saved(after).time_grid).toEqual({
      day: { show_time: true },
      days: { days_to_show: 1, show_time: false },
    });
  });

  it.each<[string, Mode, unknown]>([
    ['a line under the name Month’s page has for the count', 'weeks', { count: 4, weeks: 6 }],
    ['the same the other way around', 'weeks', { weeks: 6, count: 4 }],
    [
      'lines only a layout has',
      'day_list',
      { start: 'week', mode: 'weeks', modes: ['weeks'], narrow_scroll: true, mystery: 1 },
    ],
    ['a mode without a value', 'day_list', null],
    ['a mode with a text', 'day_list', ''],
    ['an empty mode', 'day_list', {}],
  ])('leaves %s as written', (_, mode, lines) => {
    const card = { ...ANNA, view: 'month', month: { mode, [mode]: lines }, config_version: 8 };
    const place: Place = { layout: 'month', mode };
    const { state, saved } = open(card);
    // The save of the layout's own page keeps them, whatever else is changed.
    expect(saved(state).month).toEqual(card.month);
    expect(saved(inMode(state, place, (seen) => seen)).month).toEqual(card.month);
    const sized = inMode(state, place, writing(place, fieldOf(place, 'event_font_size'), '17px'));
    expect(saved(sized).month).toEqual({
      mode,
      [mode]: { ...(lines as Raw | null | ''), event_font_size: '17px' },
    });
  });

  it.each([[null], [{}]])('writes one line over a forecast the mode cleared with %j', (cleared) => {
    let checked = 0;
    for (const place of MODES_TO_EDIT) {
      const field = fieldOf(place, 'weather.position');
      if (field === undefined) continue;
      const { state, saved } = open({
        ...ANNA,
        weather_entity: 'weather.home',
        view: place.layout,
        [place.layout]: {
          mode: place.mode,
          weather: { position: 'event', event: { show_temp: false, show_conditions: false } },
          [place.mode]: { weather: cleared },
        },
        config_version: 8,
      });
      const after = saved(inMode(state, place, writing(place, field, 'event')));
      checked += 1;
      expect([name(place), after[place.layout][place.mode]]).toEqual([
        name(place),
        { weather: { position: 'event' } },
      ]);
    }
    expect(checked).toBe(8);
  });

  it('inherits from its layout before the card, and says where a line stands', () => {
    const { state } = open({
      ...V8_HAND[0],
      event_gap: '7px',
      month: { event_gap: '2px', weeks: { count: 4, event_gap: '3px', day_font_size: '19px' } },
    });
    const [weeks, full]: Place[] = [
      { layout: 'month', mode: 'weeks' },
      { layout: 'month', mode: 'full_month' },
    ];
    const seen = stateIn(state, weeks).config as unknown as Raw;
    expect(seen.month).toEqual({ weeks: 4, event_gap: '3px', day_font_size: '19px' });
    expect(LayoutLines.fromAgenda(seen, 'month', 'event_gap')).toEqual({ value: '2px' });
    expect(LayoutLines.fromAgenda(seen, 'month', 'day_font_size')).toBeUndefined();
    expect(LayoutLines.yamlLine(seen, ['month', 'event_gap'])).toEqual([
      'month',
      'weeks',
      'event_gap',
    ]);
    expect(LayoutLines.yamlLine(seen, ['month', 'weeks'])).toEqual(['month', 'weeks', 'count']);
    expect(LayoutLines.yamlLine(seen, ['month'])).toEqual(['month', 'weeks']);
    // A mode without a line of its own shows none, whatever another mode says.
    expect((stateIn(state, full).config as unknown as Raw).month).toBeUndefined();
    // The layout's own page is Month's as ever.
    const month = (state.config as unknown as Raw).month;
    expect(month).toEqual({ event_gap: '2px', weeks: 4 });
    expect(modesOf('month')).toHaveLength(3);
  });

  it('keeps text being typed in a mode apart from the layout’s', () => {
    const { state } = open(V8_HAND[0]);
    const place: Place = { layout: 'month', mode: 'weeks' };
    const pending: Record<string, string> = { 'month.event_gap': '1r', title: 'x' };
    const shared = { ...state, pending };
    const typed = inMode(shared, place, (seen) => {
      expect(seen.pending).toEqual({ title: 'x' });
      return { ...seen, pending: { ...seen.pending, 'month.event_gap': '2r' } };
    });
    expect(typed.pending['month.event_gap']).toBe('1r');
    expect(stateIn(typed, place).pending).toEqual({ title: 'x', 'month.event_gap': '2r' });
    expect(stateIn(typed, { layout: 'month', mode: 'day_list' }).pending['month.event_gap']).toBe(
      undefined,
    );
    // Accepted, it is held no more, and the layout's stays.
    const done = inMode(typed, place, (seen) => ({
      ...seen,
      pending: { title: 'x' } as Record<string, string>,
    }));
    expect(done.pending).toEqual(shared.pending);
  });
});

/** On a card with lists the day line brings a date on top and, with a tint, a gap (`day-line.ts`). */
it('sees Agenda and Grid as one where a page edits all of their modes', () => {
  expect(LAYOUTS_TO_EDIT).toEqual([{ layout: 'agenda' }, { layout: 'time_grid' }]);
});

describe.each(LAYOUTS_TO_EDIT)('all of $layout, its modes edited together', (EDITED) => {
  const { layout } = EDITED;
  /** What each mode has to itself, which stands under it whatever page changes it. */
  const ownOf = (key: string) =>
    modesOf(layout).find(
      (mode) =>
        LAYOUTS[layout].modes[mode].own.includes(key) ||
        LayoutLines.readAlone({ layout, mode }).includes(key),
    );
  /** The fields of the page, each with the view its block and its form are: Columns' own beside List's. */
  const [first] = LayoutLines.viewsOf(EDITED);
  const FIELDS = LayoutLines.viewsOf(EDITED).flatMap((view) => {
    const place = OLD_BLOCKS[view].place;
    const listed = new Set(fieldsOf(OLD_BLOCKS[first].place).map(({ id }) => id));
    return fieldsOf(place)
      .filter(({ id }) => view === first || !listed.has(id))
      .map((field) => ({ field, view, place }));
  });
  /** A card without what a mode of the layout sets apart, opening in one. */
  const shared = (yaml: Raw, mode: Mode): Raw => {
    const lines = { ...(yaml[layout] as Raw) } as Raw;
    delete lines.modes;
    for (const each of modesOf(layout)) {
      const own = Object.entries((lines[each] ?? {}) as Raw).filter(([key]) => ownOf(key) === each);
      lines[each] = Object.fromEntries(own);
    }
    return { ...yaml, view: layout, [layout]: { ...lines, mode } };
  };

  it('leaves a card nobody changed as it was', { timeout: 120_000 }, () => {
    const corpus = (readCorpus() as Card[]).filter((_, at) => at % 2 === 0).map(({ card }) => card);
    for (const card of [...(corpus as Raw[]), ...CARDS]) {
      if (shapeOf(card) === 'future') continue;
      const { state, saved } = open(card);
      expect([card, saved(inMode(state, EDITED, (seen) => seen))]).toEqual([card, saved(state)]);
    }
  });

  it('shows what a mode without lines of its own draws', { timeout: 120_000 }, () => {
    for (const card of CARDS) {
      const { state } = open(card);
      const yaml = migrate(card);
      const seen = stateIn(state, EDITED);
      for (const { field, view, place } of FIELDS) {
        const { node, dataPath } = field;
        const [key] = lineOf(place, field);
        const alone = shared(yaml, place.mode);
        if (nearest(alone, place, key)?.value === null) continue;
        const { merged } = configure(toRuntime(alone));
        const drawn = {
          ...(resolveEffectiveConfig(merged, view) as unknown as Raw),
          weather: layoutWeather(merged, view),
          [blockOf(place)]: Value.VIEW_FORM_BLOCKS[view]?.(merged),
        };
        const shown = Routing.workspaceFormData(seen.config, view, seen.pending) as Raw;
        const path = [...dataPath, node.name];
        expect([card, path, Routing.atPath(shown, dataPath, node.name) ?? null]).toEqual([
          card,
          path,
          path.reduce<unknown>((from, each) => (from as Raw)?.[each], drawn) ??
            // A week's dates are off where nobody asks for them.
            (key === 'week_separator_label' ? false : null),
        ]);
      }
    }
  });

  it(
    'writes the line all modes share and no other, and a reset takes it out',
    { timeout: 120_000 },
    () => {
      let written = 0;
      for (const [round, card] of CARDS.entries()) {
        const { state, saved } = open(card);
        const before = saved(state);
        for (const [at, { field, view, place }] of FIELDS.entries()) {
          if ((at + round) % 2 !== 0) continue;
          const { node, dataPath } = field;
          const shownIn = (of: WriteState) => {
            const seen = stateIn(of, EDITED);
            const data = Routing.workspaceFormData(seen.config, view, seen.pending);
            return { data, value: Routing.atPath(data, dataPath, node.name) };
          };
          const value = another(field, shownIn(state).value);
          if (value === undefined) continue;
          const after = inMode(state, EDITED, (seen) => {
            const { data } = shownIn(state);
            const frame = { workspace: view, schema: Routing.nestedSchema(node, dataPath), data };
            const incoming = Routing.writePath(data, dataPath, node.name, value);
            return { ...seen, ...Routing.applyWorkspaceChange(seen.config, frame, incoming, {}) };
          });
          const yaml = saved(after);
          const lines = moved(before, yaml);
          const line = lineOf(place, field);
          const own = ownOf(line[0]);
          const block = own ? blockFor(before, { layout, mode: own }, line[0]) : [layout];
          // A line only List reads may stand for the whole card, where an older card wrote it.
          const stood =
            own === undefined &&
            !hasOwn((before[layout] ?? {}) as object, line[0]) &&
            hasOwn(before, line[0]);
          const path =
            stood && VIEW_SCOPE[line[0]]?.size === 1
              ? line.join('.')
              : [...block, ...line].join('.');
          if (Object.keys(lines).length === 0) continue;
          written += 1;
          expect([card, path, Object.keys(lines).filter((each) => each !== path)]).toEqual([
            card,
            path,
            [],
          ]);
          expect([path, shownIn(after).value]).toEqual([path, value]);
          if (lines[path] === undefined) continue;
          const cleared = inMode(
            after,
            EDITED,
            (seen) => reset(seen, { kind: 'field', field, workspace: view }).state,
          );
          expect([path, moved(yaml, saved(cleared))]).toEqual([path, { [path]: undefined }]);
        }
      }
      expect(written).toBeGreaterThan(500);
    },
  );

  it.runIf(layout === 'agenda')('keeps a value one mode would draw otherwise without it', () => {
    // List hides empty days by default and Day Cards shows them, so off says something for all of Agenda.
    const { state, saved } = open({ ...ANNA, view: 'agenda', config_version: 8 });
    const { field } = FIELDS.find(({ field: { node } }) => node.name === 'show_empty_days')!;
    const set = (from: WriteState, value: boolean) =>
      inMode(from, EDITED, (seen) => {
        const data = Routing.workspaceFormData(seen.config, 'list', seen.pending);
        const schema = Routing.nestedSchema(field.node, field.dataPath);
        const incoming = { ...data, show_empty_days: value };
        const frame = { workspace: 'list' as const, schema, data };
        return { ...seen, ...Routing.applyWorkspaceChange(seen.config, frame, incoming, {}) };
      });
    const on = set(state, true);
    expect(saved(on).agenda).toEqual({ show_empty_days: true });
    expect(saved(set(on, false)).agenda).toEqual({ show_empty_days: false });
  });

  it.runIf(layout === 'time_grid')('keeps the width of a lane one day would draw otherwise', () => {
    // 56px is what Several Days takes without a line, and Day 64px.
    const { state, saved } = open({ ...ANNA, time_grid: { lanes: true }, config_version: 8 });
    const { field } = FIELDS.find(({ field: { node } }) => node.name === 'min_lane_width')!;
    const shownIn = (of: WriteState, edited: LayoutLines.Edited) => {
      const seen = stateIn(of, edited);
      return Routing.workspaceFormData(seen.config, 'grid', seen.pending);
    };
    expect(shownIn(state, EDITED).min_lane_width).toBe(56);
    expect(shownIn(state, { layout, mode: 'day' }).min_lane_width).toBe(DAY_LANE_PX);
    const set = (edited: LayoutLines.Edited, value: number) =>
      saved(
        inMode(state, edited, (seen) => {
          const data = Routing.workspaceFormData(seen.config, 'grid', seen.pending);
          const schema = Routing.nestedSchema(field.node, field.dataPath);
          const frame = { workspace: 'grid' as const, schema, data };
          const incoming = { ...data, min_lane_width: value };
          return { ...seen, ...Routing.applyWorkspaceChange(seen.config, frame, incoming, {}) };
        }),
      ).time_grid;
    expect(set(EDITED, 57)).toEqual({ lanes: true, min_lane_width: 57 });
    expect(set({ layout, mode: 'day' }, 56)).toEqual({ lanes: true, day: { min_lane_width: 56 } });
  });
});

describe('what the day line brings, on every layout’s page', () => {
  const lists = {
    profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.a'] }],
  };
  const tinted = { ...lists, event_background_opacity: 20 };

  it.each([
    ['nothing written', tinted],
    // An empty line leaves List what is brought, and Month its own default.
    ['an empty gap for the whole card', { ...tinted, event_gap: null }],
    ['an empty alignment for the whole card', { ...lists, date_vertical_alignment: null }],
    // Summary draws no line.
    ['an Agenda that opens in its Summary', { ...tinted, agenda: { mode: 'summary' } }],
  ])('is what the card draws: %s', (_, extra) => {
    for (const [view, layout] of [
      ['list', 'agenda'],
      ['column', 'agenda'],
      ['grid', 'time_grid'],
      ['month', 'month'],
    ] as const) {
      if (view === 'list' && 'agenda' in extra) continue;
      const card = { ...ANNA, ...extra, view: layout, config_version: 8 };
      const { state } = open(card);
      const { merged } = configure(toRuntime(migrate(card)));
      const drawn = resolveEffectiveConfig(merged, view);
      const shown = Routing.workspaceConfig(state.config, view);
      expect([view, merged.date_vertical_alignment]).toEqual([
        view,
        state.config.date_vertical_alignment,
      ]);
      expect([view, shown.event_gap, shown.date_vertical_alignment]).toEqual([
        view,
        drawn.event_gap,
        drawn.date_vertical_alignment,
      ]);
    }
  });

  it('stays empty as something else is changed', () => {
    const { state, saved } = open({ ...tinted, event_gap: null, config_version: 8 });
    expect(saved({ config: { ...state.config, title: 'Home' } })).toMatchObject({
      title: 'Home',
      event_gap: null,
    });
  });
});
