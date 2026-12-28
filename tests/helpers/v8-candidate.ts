/**
 * This tree's reader as a candidate for the comparison with v7.3's
 * (`scripts/v7-oracle/README.md`): the migration into v8's shape, and what the card then draws from
 * it, read through the modules the card uses.
 *
 *   node scripts/v7-oracle/compare.mjs tests/helpers/v8-candidate.ts --allow 2,9,10,14,35,E2,E4,S7 --gate
 */
import { omit } from './v8-cards';
import type { Answer, Candidate, Raw, Surface } from '../../scripts/v7-oracle/comparison.mjs';
import * as Config from '../../src/config/config';
import { OVERLAY_ACTION } from '../../src/config/constants';
import * as DayLine from '../../src/config/day-line';
import { overlaySize } from '../../src/config/overlay';
import * as ProfileUtils from '../../src/config/profiles';
import * as TodoConfig from '../../src/config/todo-config';
import type * as Types from '../../src/config/types';
import { upgrade, migrate as upgraded } from '../../src/config/v8/migrate';
import { composeFullSize } from '../../src/config/v8/overlay';
import { layoutModes, readStarts } from '../../src/config/v8/resolve';
import { toRuntime } from '../../src/config/v8/runtime';
import { shapeOf } from '../../src/config/v8/shape';
import { V8_KEYS, type View as ViewV8 } from '../../src/config/v8/types';
import * as View from '../../src/config/view';
import { VIEWS } from '../../src/config/views';
import { TODO_CHOICE_MEMBERS } from '../../src/todos/choice';
import { isTodoListId } from '../../src/todos/id';
import { keysOf } from '../../src/utils/choice-carry';
import * as DeviceChoices from '../../src/utils/device-choices';
import { isConfigBlock } from '../../src/utils/helpers';
import { monthRowsConfig } from '../../src/utils/month-day';
import * as StartDate from '../../src/utils/start-date';

type Words = Surface['offers'][number];
type Frame = Parameters<typeof TodoConfig.resolveTodoSetup>[2];

export const migrate = (raw: Raw): Raw => upgraded(raw) as Raw;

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
  // `scroll`, `narrow_scroll`, `lane_headers` and `next_day_at` are v8's alone: v7 has no answer to
  // hold them to.
  const own = [
    'weather',
    'start',
    'modes',
    'weeks',
    'scroll',
    'narrow_scroll',
    'lane_headers',
    'next_day_at',
  ];
  return [...keys].filter((key) => !own.includes(key));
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
  // The mode button is a control v7.3 has not.
  const toolbar = omit({ ...Config.resolveToolbar(merged) }, 'switcherViews', 'modeButton');
  const switcher: Words[] = [...Config.switcherEntries(merged, todos)];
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
      // v7 has no Day List to open in.
      start: View.monthStartsAtWeek(merged) ? 'week' : 'month',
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
        ([key, value]) =>
          !ELSEWHERE.has(key) &&
          !VIEWS.some((view) => OPTIONS[view].includes(key)) &&
          // An option only v8 has is no answer of v7's while it stands at its default.
          !(key in V8_KEYS.root && value === Config.DEFAULT_CONFIG[key as keyof Types.Config]),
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
    todoText:
      todos.kind === 'none'
        ? {}
        : { event_font_size: merged.event_font_size, time_font_size: merged.time_font_size },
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
  // Full size has no height of its own to say: its card fills the screen (`SIZE_OPTIONS`).
  const full = configure({ card_height: 'auto', ...toRuntime(composed) }, frame, search);
  return {
    card: surface(config, card),
    full: surface(composed, full),
    size: overlaySize(config as Pick<Types.Config, 'overlay'>),
    opensFullSize:
      (toolbar.show && toolbar.overlay) ||
      actions.some((action) => isConfigBlock(action) && action.action === OVERLAY_ACTION),
  };
}

const devices = new WeakMap<Raw, ReturnType<typeof deviceNow>>();

/**
 * {@link deviceNow}, worked out once for a card: the comparison asks it of the same one for every
 * state of a device's storage, and nothing in it depends on that.
 */
function deviceOf(raw: Raw) {
  let known = devices.get(raw);
  if (known === undefined) devices.set(raw, (known = deviceNow(raw)));
  return known;
}

/** A card as its choices see it, and which of them it reads, as far as its configuration says. */
function deviceNow(raw: Raw) {
  const step = upgrade(raw);
  const { merged, todos } = configure(toRuntime(step.config as Raw));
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
    config: step.config as Raw,
    old: () => keysOf(step, raw),
  };
}

/** Every member of the to-do choices, whatever it holds: what a reader makes of it is not asked. */
const ANYTHING = Object.fromEntries(
  Object.keys(TODO_CHOICE_MEMBERS).map((member) => [member, () => true]),
);

export const remember: Candidate['remember'] = (raw, storage, { path, preview = false }) => {
  // The editor's preview draws the card as written, whatever the device chose.
  if (preview) return {};
  const card = deviceOf(raw);
  if (!card.switcher && !card.legend && !card.lists) return {};
  const choosing = DeviceChoices.choosingCard(card.config, card.old);
  const choices = DeviceChoices.chosenOn(choosing, storage)?.choices ?? {};
  // Once it has drawn.
  DeviceChoices.carryOlder(choosing, storage);
  const memory: Record<string, unknown> = {};
  if (card.switcher) {
    const view = DeviceChoices.chosenView(choices, card.config);
    if (view && view !== card.merged.view && Config.switcherOffers(card.merged).includes(view)) {
      memory.view = view;
    }
  }
  const start = DeviceChoices.startsHidden(card.config);
  const hidden = DeviceChoices.chosenHidden(choosing, choices, start).sort();
  const [lists, units] = [hidden.filter(isTodoListId), hidden.filter((key) => !isTodoListId(key))];
  if (card.legend) memory.hidden = units;
  if (card.only) memory.only = DeviceChoices.chosenOnly(choices);
  if (card.lists) {
    const todos = DeviceChoices.chosenTodos(choices, ANYTHING);
    memory.todos = { ...todos, hiddenLists: lists };
    memory.sidebarWidth = DeviceChoices.chosenWidth(choices, path);
  }
  return memory;
};

export const forget: Candidate['forget'] = (raw, storage, { path }) => {
  const { config, old } = deviceOf(raw);
  DeviceChoices.resetChoices(DeviceChoices.choosingCard(config, old), path, storage);
};
