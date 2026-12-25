/**
 * One mode of a layout edited by itself (`one-mode.ts`, `layout-lines.ts` › `seenIn`): what a page of
 * it shows is what the card reads there, a change moves that mode's line in the YAML and no other,
 * and a reset takes it out again. No page of the editor offers it yet.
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
import * as DayLine from '../src/config/day-line';
import type * as Types from '../src/config/types';
import { type Place, appliesToMode, modesOf, viewOf } from '../src/config/v8/layouts';
import { nearest } from '../src/config/v8/resolve';
import { toRuntime } from '../src/config/v8/runtime';
import { shapeOf } from '../src/config/v8/shape';
import { layoutWeather, resolveEffectiveConfig } from '../src/config/view';
import type { IndexedField } from '../src/rendering/editor/field-index';
import * as LayoutLines from '../src/rendering/editor/layout-lines';
import { MODES_TO_EDIT, inMode, stateIn } from '../src/rendering/editor/one-mode';
import { toNested, toWorking } from '../src/rendering/editor/profiles';
import { reset } from '../src/rendering/editor/reset';
import * as Routing from '../src/rendering/editor/routing';
import { universeIndex } from '../src/rendering/editor/universe';
import * as Value from '../src/rendering/editor/value';
import type { WriteState } from '../src/rendering/editor/write-frames';

/** A card as the editor holds it once it is open, and what a change to it saves. */
function open(card: Raw) {
  const raw = LayoutLines.settled(toWorking(migrate(card)));
  const config = {
    ...Config.DEFAULT_CONFIG,
    ...Value.dayTapShown(raw),
    ...raw,
  } as unknown as Types.Config;
  Object.assign(config, DayLine.rootDefaults(LayoutLines.drawn(raw), config));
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
  if ('number' in selector) return Number(shown) === 3 ? 4 : 3;
  if ('select' in selector) {
    const options = (selector.select.options as Array<string | { value: string }>).map((option) =>
      typeof option === 'string' ? option : option.value,
    );
    return options.find((option) => option !== shown);
  }
  if (!('text' in selector)) return undefined;
  return /color/.test(node.name) ? (shown === '#123456' ? '#654321' : '#123456') : undefined;
}

/** The fields a page of a mode's view offers for options that mode reads, each one key and no more. */
const fieldsOf = (place: Place): IndexedField[] =>
  [...universeIndex('en', viewOf(place)!).fields.values()].filter(
    ({ id, node, dataPath, configKeys }) =>
      !/^(calendar|button|todo)/.test(id) &&
      (dataPath.length === 0
        ? configKeys.length === 1 &&
          configKeys[0] === node.name &&
          Routing.destination(node.name, viewOf(place)!) !== undefined
        : dataPath[0] === 'weather') &&
      appliesToMode(dataPath[0] ?? node.name, place) &&
      // One day is one day, whatever its block says.
      !(place.mode === 'day' && node.name === 'days_to_show'),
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
      'agenda.summary',
      'agenda.day_cards',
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

  it('shows what the card draws in that mode', () => {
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
          if (nearest(yaml, place, dataPath[0] ?? node.name)?.value === null) continue;
          const at = [...dataPath, node.name].reduce<unknown>(
            (from, key) => (from as Raw)?.[key],
            dataPath.length > 0 ? { weather: layoutWeather(merged, view) } : drawn,
          );
          const value = Routing.atPath(shown, dataPath, node.name);
          expect([name(place), card, [...dataPath, node.name], value ?? null]).toEqual([
            name(place),
            card,
            [...dataPath, node.name],
            at ?? null,
          ]);
        }
      }
    }
  });

  it(
    'writes the mode’s own line and no other, and a reset takes it out',
    { timeout: 120_000 },
    () => {
      let written = 0;
      for (const [round, card] of CARDS.entries()) {
        const { state, saved } = open(card);
        const before = saved(state);
        for (const place of MODES_TO_EDIT) {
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
            const path = [place.layout, place.mode, ...dataPath, node.name].join('.');
            // A mode's first line for the forecast takes along what its layout says of it.
            const forecast = `${name(place)}.weather.`;
            const others = Object.keys(lines).filter((line) => line !== path);
            const along = others.filter(
              (line) =>
                line.startsWith(forecast) &&
                lines[line] ===
                  line
                    .slice(forecast.length)
                    .split('.')
                    .reduce<unknown>(
                      (at, key) => (at as Raw)?.[key],
                      before[place.layout]?.weather,
                    ),
            );
            // Set to the default, a value of the forecast needs no line once the others are taken along.
            expect([card, path in lines || along.length > 0, others]).toEqual([card, true, along]);
            // The page shows it, and the card takes it there, whatever its other lines say. One the
            // mode would have without it, and nobody wrote so, is no line of its own.
            expect([path, shownIn(after)]).toEqual([path, picked]);
            if (lines[path] === undefined) continue;
            expect([path, nearest(yaml, place, dataPath[0] ?? node.name)?.from]).toEqual([
              path,
              'mode',
            ]);

            const cleared = inMode(
              after,
              place,
              (seen) => reset(seen, { kind: 'field', field, workspace }).state,
            );
            // A line that stood there before goes as well, which is what a reset is for.
            expect([path, moved(yaml, saved(cleared))]).toEqual([path, { [path]: undefined }]);
          }
        }
      }
      expect(written).toBeGreaterThan(1500);
    },
  );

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
