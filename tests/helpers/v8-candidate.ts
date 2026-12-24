/**
 * This tree's reader as a candidate for the comparison with v7.3's
 * (`scripts/v7-oracle/README.md`): the migration into v8's shape, and what the card then draws from
 * it, read through the modules the card uses.
 *
 *   node scripts/v7-oracle/compare.mjs tests/helpers/v8-candidate.ts --allow 2,35,E2,E4,S7 --gate
 */
import { omit } from './v8-cards';
import type { Answer, Candidate, Raw, Surface } from '../../scripts/v7-oracle/comparison.mjs';
import * as Config from '../../src/config/config';
import { OVERLAY_ACTION } from '../../src/config/constants';
import * as DayLine from '../../src/config/day-line';
import * as Profiles from '../../src/config/migrate';
import { overlaySize } from '../../src/config/overlay';
import * as ProfileUtils from '../../src/config/profiles';
import * as TodoConfig from '../../src/config/todo-config';
import type * as Types from '../../src/config/types';
import { OLD_BLOCKS } from '../../src/config/v8/layouts';
import { migrate as upgrade } from '../../src/config/v8/migrate';
import { composeFullSize } from '../../src/config/v8/overlay';
import { layoutModes, readStarts } from '../../src/config/v8/resolve';
import { toRuntime } from '../../src/config/v8/runtime';
import { shapeOf } from '../../src/config/v8/shape';
import type { View as ViewV8 } from '../../src/config/v8/types';
import * as View from '../../src/config/view';
import { VIEWS } from '../../src/config/views';
import {
  type ChoiceStore,
  carryChoices,
  forgetChoices,
  readChoice,
} from '../../src/utils/choice-carry';
import { isConfigBlock } from '../../src/utils/helpers';
import { monthRowsConfig } from '../../src/utils/month-day';
import * as StartDate from '../../src/utils/start-date';
import { configFingerprint } from '../../src/utils/view-choice';

type Words = Surface['offers'][number];
type Frame = Parameters<typeof TodoConfig.resolveTodoSetup>[2];

export const migrate = (raw: Raw): Raw => upgrade(raw) as Raw;

/** `CalendarCardPro.setConfig`, over what the card reads of a configuration in v8's shape. */
export function configure(written: Raw, frame?: Frame, search = '') {
  const read = Config.readProfileConfig(written);
  const raw = read.config;
  const merged = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Raw,
    raw,
  ) as unknown as Types.Config;
  if (StartDate.isUrlAnchored(merged.start_date)) {
    merged.start_date = StartDate.resolveUrlStartDate(
      merged.start_date as string,
      search,
    ).startDate;
  }
  merged.entities = Config.normalizeEntities(merged.entities);
  Config.applyProfiles(merged, read.profiles);
  const todos = TodoConfig.resolveTodoSetup(raw, merged, frame);
  if (todos.kind !== 'none' && (merged.view as string) === 'todos')
    merged.view = todos.returnLayout;
  Config.normalizeNumericOptions(merged);
  Object.assign(merged, DayLine.rootDefaults(raw, merged, todos));
  if (todos.kind === 'mixed' && todos.onCalendarDays) {
    Object.assign(merged, {
      _todoDays: {
        dayLine: {
          list: DayLine.drawsDayLine(raw, 'list', todos),
          column: DayLine.drawsDayLine(raw, 'column', todos),
        },
        scale: TodoConfig.calendarDayScale(merged.todo_lists, merged.entities),
      },
    });
  }
  Config.normalizeLengthOptions(merged);
  View.validateView(merged);
  return { merged, todos, raw };
}

/** What stands in an answer of its own, or is drawn never. */
const ELSEWHERE = new Set<string>([
  ...VIEWS.map((view) => View.VIEW_BLOCKS[view]!.blockKey),
  'config_version',
  'view',
  'overlay',
  'entities',
  'profiles',
  '_profiles',
  'identities',
  'todo_lists',
  'todos',
  'toolbar',
  'weather',
  'weather_entity',
  Config.PICKER_CALENDAR_KEY,
  ...Object.keys(Config.DEPRECATED_CONFIG_MAP),
]);

const optionsOf = (view: Types.EffectiveView) => {
  const { overrideKeys, onlyKeys, pinned } = View.VIEW_BLOCKS[view]!;
  const keys = new Set([...overrideKeys, ...onlyKeys, ...Object.keys(pinned ?? {})]);
  return [...keys].filter((key) => !['weather', 'start', 'weeks'].includes(key));
};
/** What a day under Month's narrow weeks reads: Month's, without what only its weeks have. */
const DAY_LIST_OPTIONS = optionsOf('month').filter(
  (key) => !View.VIEW_BLOCKS.month!.onlyKeys.includes(key),
);
const pick = (from: Raw, keys: ReadonlyArray<string>): Raw =>
  Object.fromEntries(keys.map((key) => [key, from[key]]));
const OPTIONS = Object.fromEntries(VIEWS.map((view) => [view, optionsOf(view)]));

function layoutOptions(
  { merged, raw, todos }: ReturnType<typeof configure>,
  view: Types.EffectiveView,
) {
  const effective = View.resolveEffectiveConfig(merged, view) as unknown as Raw;
  const only = {
    list: undefined,
    column: View.resolveColumnOption,
    grid: View.resolveTimeGridOption,
    month: View.resolveMonthOption,
  }[view] as ((config: Types.Config, key: string) => unknown) | undefined;
  const options: Raw = Object.fromEntries(
    OPTIONS[view].map((key) => [
      key,
      View.VIEW_BLOCKS[view]!.onlyKeys.includes(key) ? only!(merged, key) : effective[key],
    ]),
  );
  if (view === 'month') {
    const narrow = View.resolveCardSize(merged, 'month', 'narrow');
    Object.assign(options, {
      narrow_card_height: narrow.height,
      narrow_card_max_height: narrow.max,
    });
  }
  if (view === 'list') {
    const compact = View.resolveCompactCardSize(merged);
    Object.assign(options, {
      compact_card_height: compact.height,
      compact_card_max_height: compact.max,
    });
  }
  if (view === 'list' || view === 'column') {
    const line = DayLine.drawsDayLine(raw, view, todos);
    options['day line drawn'] = line;
    options['today indicator anchored'] =
      line && DayLine.withDayLine(merged, raw, view)._dayLine?.anchorToday === true;
  }
  return options;
}

/** v8's views in v7's words: Agenda as the views its modes are drawn by. */
function inWords(config: Raw, views: ReadonlyArray<ViewV8>): Words[] {
  const { offered } = layoutModes(config, 'agenda');
  return views.flatMap((view): Words[] =>
    view === 'agenda'
      ? [
          ...(offered.includes('list') ? (['list'] as const) : []),
          ...(offered.includes('day_cards') ? (['column'] as const) : []),
        ]
      : [view === 'time_grid' ? 'grid' : view],
  );
}

function surface(config: Raw, configured: ReturnType<typeof configure>): Surface {
  const { merged, todos } = configured;
  const starts = readStarts(config, todos.kind);
  const word = (view: ViewV8): Words =>
    view === 'agenda' && layoutModes(config, 'agenda').opens === 'day_cards'
      ? 'column'
      : inWords(config, [view])[0];
  const toolbar = omit({ ...Config.resolveToolbar(merged) }, 'switcherViews');
  // The switcher the card draws, and Year where v8 offers it, which it doesn't draw yet.
  const drawn: Words[] = [...Config.switcherEntries(merged, todos)];
  const switcher =
    drawn.length > 0 && starts.offered.includes('year')
      ? [
          ...drawn.filter((view) => view !== 'todos'),
          'year' as const,
          ...drawn.filter((view) => view === 'todos'),
        ]
      : drawn;
  const options = Object.fromEntries(
    VIEWS.map((view) => [view, layoutOptions(configured, view)]),
  ) as Surface['options'];
  const weather = Object.fromEntries(
    VIEWS.map((view) => {
      const drawn = View.drawnViewWeather(merged, view);
      const position = drawn?.position || 'date';
      return [view, !drawn?.entity || position === 'none' ? 'none' : { ...drawn, position }];
    }),
  ) as Surface['weather'];
  // A day under the narrow weeks, as the card draws its rows.
  const month = View.resolveEffectiveConfig(merged, 'month');
  const dayList = monthRowsConfig(
    weather.month === 'none' ? month : { ...month, weather: weather.month as Types.WeatherConfig },
    true,
  ) as unknown as Raw;
  return {
    kind: todos.kind,
    start: word(starts.start),
    back: word(starts.under),
    offers: inWords(config, starts.offered),
    switcher,
    month: {
      start: View.resolveMonthOption(merged, 'start'),
      weeks: View.monthStartsAtWeek(merged) ? View.monthWeekRows(merged) : null,
      count: View.resolveMonthOption(merged, 'weeks'),
    },
    options: { ...options, dayList: pick(dayList, DAY_LIST_OPTIONS) },
    weather: {
      ...weather,
      dayList: weather.month === 'none' ? 'none' : (dayList.weather as Raw),
    },
    card: Object.fromEntries(
      Object.entries(merged).filter(
        ([key]) => !ELSEWHERE.has(key) && !VIEWS.some((view) => OPTIONS[view].includes(key)),
      ),
    ),
    toolbar,
    sidebar: {
      opens: todos.sidebar,
      mode: todos.sidebarMode,
      width: todos.sidebarWidth,
      listsOnDays: todos.onCalendarDays,
    },
    // The sidebar and the To-dos view take their text from the card's own lines, in every layout.
    ...({
      todoText:
        todos.kind === 'none'
          ? {}
          : { event_font_size: merged.event_font_size, time_font_size: merged.time_font_size },
    } as object),
    sources: {
      profiles: merged._profiles?.profiles,
      entities: merged.entities,
      todo_lists: merged.todo_lists,
      todos: todos.kind !== 'none' && isConfigBlock(merged.todos) ? merged.todos : {},
    },
  };
}

export function read(
  config: Raw,
  { search }: { readonly search?: string },
): Answer | { readonly newer: true } {
  if (shapeOf(config) === 'future') return { newer: true };
  const card = configure(toRuntime(config), undefined, search);
  const { merged, todos, raw } = card;
  const composed = composeFullSize(config);
  if ('todos' in config) composed.todos = config.todos;
  else delete composed.todos;
  const reachable = readStarts(composed, todos.kind).offered.includes('todos');
  const frame: Frame =
    todos.kind === 'none'
      ? {}
      : ({ todos: { setup: { ...todos, startsOnTodos: false, reachable } } } as never);
  const toolbar = Config.resolveToolbar(merged);
  const actions = [
    raw.tap_action,
    raw.hold_action,
    ...(toolbar.show ? toolbar.buttons.map((button) => button.tap_action) : []),
  ];
  return {
    card: surface(config, card),
    full: surface(composed, configure(toRuntime(composed, todos.kind), frame, search)),
    size: overlaySize(config as Pick<Types.Config, 'overlay'>),
    opensFullSize:
      (toolbar.show && toolbar.overlay) ||
      actions.some((action) => isConfigBlock(action) && action.action === OVERLAY_ACTION),
  };
}

/** The card's fingerprints, and which stores it reads, as far as its configuration says. */
function deviceOf(raw: Raw) {
  const config = migrate(raw);
  const { merged, todos } = configure(toRuntime(config));
  const { config: profiles, receipt } = Profiles.migrate(raw);
  const toolbar = Config.resolveToolbar(merged);
  const out = new Set(ProfileUtils.listsByFlag(merged, 'left_out'));
  const units = TodoConfig.filterableIds(ProfileUtils.listedUnits(merged.entities), todos);
  const legend = toolbar.show && toolbar.legend !== false && units.some((key) => !out.has(key));
  const switcher = Config.switcherEntries(merged, todos).length > 0;
  const people = merged._profiles?.profiles ?? [];
  const plainLists =
    todos.kind === 'todo-only' &&
    people.every(({ lists, person }) => lists.length === 1 && person === undefined);
  const lists = todos.kind !== 'none';
  return {
    merged,
    switcher,
    legend,
    only: legend && todos.lists.length > 0 && people.length > 1 && !plainLists,
    lists,
    successors: receipt.successors,
    keys: {
      key: configFingerprint(config),
      profiles: configFingerprint(profiles),
      written: configFingerprint(raw),
    },
    stores: [
      ...(switcher || legend ? (['view'] as const) : []),
      ...(lists ? (['todos', 'width'] as const) : []),
    ] as ChoiceStore[],
  };
}

export const remember: Candidate['remember'] = (raw, storage, { path, preview = false }) => {
  // The editor's preview draws the card as written, whatever the device chose.
  if (preview) return {};
  const card = deviceOf(raw);
  const { keys } = card;
  carryChoices(keys, card.stores, card.successors, storage);
  const memory: Record<string, unknown> = {};
  const choice = readChoice('view', keys.key, storage);
  if (card.switcher) {
    const view = VIEWS.find((each) => {
      const { place } = OLD_BLOCKS[each];
      return place.layout === choice.view && place.mode === (choice.mode ?? place.mode);
    });
    if (view && view !== card.merged.view && Config.switcherOffers(card.merged).includes(view)) {
      memory.view = view;
    }
  }
  if (card.legend && Array.isArray(choice.hidden)) memory.hidden = [...choice.hidden].sort();
  if (card.only && choice.only !== undefined) memory.only = choice.only;
  if (card.lists) {
    const todos = omit(readChoice('todos', keys.key, storage), 'at');
    if (Array.isArray(todos.hiddenLists)) todos.hiddenLists = [...todos.hiddenLists].sort();
    if (Object.keys(todos).length > 0) memory.todos = todos;
    const width = readChoice('width', keys.key, storage, path).sidebarWidth;
    if (width !== undefined) memory.sidebarWidth = width;
  }
  return memory;
};

export const forget: Candidate['forget'] = (raw, storage, { path }) => {
  const { keys, stores } = deviceOf(raw);
  forgetChoices(keys, stores, path, storage);
};
