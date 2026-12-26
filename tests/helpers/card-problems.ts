/**
 * Every way the card would misread a card printed in the docs: an option it doesn't have, one in a
 * place that doesn't read it, one its own reading drops, and a line v8 gave a new place. Held to the
 * code's own tables, so a new option is covered the day it lands. `example-stories.test.ts` plants a
 * card for each rule; `docs-yaml.test.ts` runs them over every page.
 */
import { vi } from 'vitest';

import {
  DEFAULT_CONFIG,
  DEPRECATED_CONFIG_MAP,
  DEPRECATED_ENTITY_CONFIG_MAP,
  normalizeEntities,
} from '../../src/config/config';
import { migrate } from '../../src/config/migrate';
import { ignoredInOverlay } from '../../src/config/overlay';
import { readProfiles } from '../../src/config/profiles';
import type * as Types from '../../src/config/types';
import { LAYOUT_NAMES, modesOf } from '../../src/config/v8/layouts';
import { reportConfig } from '../../src/config/v8/report';
import { V8_CONFIG_VERSION, shapeOf } from '../../src/config/v8/shape';
import { V8_KEYS } from '../../src/config/v8/types';
import {
  COLUMN_ONLY_KEYS,
  COLUMN_OVERRIDE_KEYS,
  LIST_OVERRIDE_KEYS,
  MONTH_ONLY_KEYS,
  MONTH_OVERRIDE_KEYS,
  TIME_GRID_ONLY_KEYS,
  reachableViews,
  viewBlockFor,
} from '../../src/config/view';
import { TODO_DEFAULTS, normalizeTodoLists, resolveTodos } from '../../src/todos/config';
import { hasOwn, isConfigBlock } from '../../src/utils/helpers';
import * as Logger from '../../src/utils/logger';
import { buildConfig } from '../fixtures';

export type Card = Record<string, unknown>;

const VIEW_BLOCK_KEYS: Record<string, ReadonlySet<string>> = {
  list: new Set<string>(LIST_OVERRIDE_KEYS),
  column: new Set<string>([...COLUMN_OVERRIDE_KEYS, ...COLUMN_ONLY_KEYS]),
  time_grid: new Set<string>([...COLUMN_OVERRIDE_KEYS, ...TIME_GRID_ONLY_KEYS]),
  month: new Set<string>([...MONTH_OVERRIDE_KEYS, ...MONTH_ONLY_KEYS]),
};
const TOOLBAR_KEYS = new Set(Object.keys({ ...DEFAULT_CONFIG.toolbar, ...TODO_DEFAULTS.toolbar }));
const WEATHER_KEYS: Record<string, ReadonlySet<string>> = {
  '': new Set(Object.keys(DEFAULT_CONFIG.weather ?? {})),
  date: new Set(Object.keys(DEFAULT_CONFIG.weather?.date ?? {})),
  event: new Set(Object.keys(DEFAULT_CONFIG.weather?.event ?? {})),
};
const ROOT_KEYS = new Set([
  ...Object.keys(DEFAULT_CONFIG),
  ...Object.keys(TODO_DEFAULTS),
  'type',
  // Home Assistant's own, and card-mod's.
  'grid_options',
  'card_mod',
  'config_version',
  'identities',
  'profiles',
  'list',
  'column',
  'time_grid',
  'month',
]);

/** What stands at the top level of a card in v8's shape. */
const V8_ROOT_KEYS = new Set([...ROOT_KEYS, ...Object.keys(V8_KEYS.root)]);

/** What the card reports of the lines of its layouts, and of its `overlay`'s, as they are written. */
function reported(card: Card): string[] {
  const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
  try {
    reportConfig(card, true);
    return warn.mock.calls.map(([message]) => message);
  } finally {
    warn.mockRestore();
  }
}

/** Whether two values read alike: a calendar's `rules` come back as a list of their own. */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const keysOf = (value: unknown): string[] =>
  value && typeof value === 'object' ? Object.keys(value as object) : [];

/** Every way the card would misread `card`, as one line each. */
export function problems(card: Card): string[] {
  const out: string[] = [];
  const isV8 = card.config_version === V8_CONFIG_VERSION;
  const rootKeys = isV8 ? V8_ROOT_KEYS : ROOT_KEYS;
  for (const key of Object.keys(card)) {
    if (key in DEPRECATED_CONFIG_MAP) out.push(`deprecated ${key}`);
    else if (!rootKeys.has(key)) out.push(`unknown ${key}`);
  }
  if (isV8) {
    if (shapeOf(card) !== 'v8') out.push('a line v8 has a new place for');
    out.push(...reported(card));
  }
  for (const key of keysOf(card.toolbar)) {
    if (!TOOLBAR_KEYS.has(key)) out.push(`unknown toolbar.${key}`);
  }
  for (const key of keysOf(card.overlay)) {
    if (ignoredInOverlay([key]) === 'todos') out.push(`overlay.${key} is not read there`);
  }
  if (isConfigBlock(card.todos)) {
    for (const key of Object.keys(card.todos)) {
      if (!hasOwn(TODO_DEFAULTS.todos, key)) out.push(`unknown todos.${key}`);
    }
    resolveTodos(card.todos, (message) => out.push(message));
  } else if (hasOwn(card, 'todos')) {
    out.push('todos must be a mapping');
  }
  const lists = normalizeTodoLists(card.todo_lists, (message) => out.push(message));
  if (Array.isArray(card.todo_lists)) {
    for (const entry of card.todo_lists) {
      const kept = lists.find((list) => list.entity === entry?.entity);
      if (kept) {
        for (const key of keysOf(entry)) {
          if (!hasOwn(kept, key)) out.push(`unknown todo_lists.${key}`);
        }
      }
    }
  }
  // The weather written before v6 at the top level, and each layout's own, which names no entity.
  const weatherProblems = (path: string, weather: unknown, ownEntity: boolean) => {
    for (const key of keysOf(weather)) {
      if (!WEATHER_KEYS[''].has(key) || (key === 'entity' && !ownEntity)) {
        out.push(`unknown ${path}.${key}`);
      }
    }
    for (const part of ['date', 'event'] as const) {
      for (const key of keysOf((weather as Record<string, unknown> | undefined)?.[part])) {
        if (!WEATHER_KEYS[part].has(key)) out.push(`unknown ${path}.${part}.${key}`);
      }
    }
  };
  weatherProblems('weather', card.weather, true);
  // The same card still draws, but the editor converts it the moment a reader opens what they
  // have just pasted, with an upgrade receipt; a story writes `weather_entity` and each layout's.
  if ('weather' in card) out.push('weather written before v6');
  // v8 writes a forecast under a layout or one of its modes.
  for (const layout of isV8 ? LAYOUT_NAMES : []) {
    const block = isConfigBlock(card[layout]) ? card[layout] : {};
    weatherProblems(`${layout}.weather`, block.weather, false);
    for (const mode of modesOf(layout)) {
      const own = isConfigBlock(block[mode]) ? block[mode].weather : undefined;
      weatherProblems(`${layout}.${mode}.weather`, own, false);
    }
  }
  for (const [block, allowed] of isV8 ? [] : Object.entries(VIEW_BLOCK_KEYS)) {
    for (const key of keysOf(card[block])) {
      if (key === 'weather')
        weatherProblems(`${block}.weather`, (card[block] as Card).weather, false);
      else if (!allowed.has(key)) out.push(`${block}.${key} is not read there`);
    }
  }

  // A profile's key must survive the card's reading (`config/profiles.ts` › `readProfiles`), or
  // the card never reads it: one whose id the card does not keep is dropped whole. An older card's
  // `identities` reach the card through the upgrade to profiles (`config/migrate.ts`), each an id
  // the upgrade must keep, with its keys.
  const check = (label: string, written: unknown, profiles: unknown) => {
    if (!Array.isArray(written)) {
      if (written !== undefined) out.push(`${label} must be a list`);
      return;
    }
    const read = readProfiles(profiles).map(({ profile }) => profile);
    written.forEach((each, i) => {
      if (!isConfigBlock(each)) return void out.push(`${label}[${i}] is dropped`);
      // One without an id takes it from its name, or its first calendar or list.
      const own = each.id === undefined ? readProfiles([each])[0]?.profile : undefined;
      const kept = (own ?? read.find((profile) => profile.id === each.id)) as
        Record<string, unknown> | undefined;
      if (kept === undefined) return void out.push(`${label}[${i}] is dropped`);
      for (const key of Object.keys(each)) {
        // A profile's id and an identity's kind name it, and its children are read below.
        if (['id', 'kind', 'calendars', 'todo_lists'].includes(key)) continue;
        if (kept[key] === undefined) out.push(`${label}[${i}].${key} is dropped`);
      }
    });
  };
  check('profiles', card.profiles, card.profiles);
  if (hasOwn(card, 'identities')) {
    const upgraded = migrate(card).config as Record<string, unknown>;
    check('identities', card.identities, upgraded.profiles);
  }

  // A per-calendar key must survive `normalizeEntities` unchanged, or it never reaches anything.
  // `tsc` already fails on a key missing from its projection (AGENTS.md, "A per-calendar option
  // missing from `normalizeEntities` is a compile error"); this also catches a value it rewrites.
  const entities = (card.entities ?? []) as Array<Record<string, unknown>>;
  const kept = normalizeEntities(entities as unknown as Parameters<typeof normalizeEntities>[0]);
  entities.forEach((entity, i) => {
    for (const [key, value] of Object.entries(entity)) {
      if (key in DEPRECATED_ENTITY_CONFIG_MAP) out.push(`deprecated entities[${i}].${key}`);
      else if (!same((kept[i] as unknown as Record<string, unknown>)[key], value)) {
        out.push(`entities[${i}].${key} is dropped`);
      }
    }
  });
  // So must a profile's calendar's, written in the profile shape: its own color as `color`, its
  // events' as `event_color` (`config/migrate.ts`).
  const SPELLED: Record<string, string> = { color: 'accent_color', event_color: 'color' };
  (Array.isArray(card.profiles) ? card.profiles : []).forEach((profile, p) => {
    const children = isConfigBlock(profile) ? profile.calendars : undefined;
    (Array.isArray(children) ? children : []).forEach((child, c) => {
      if (!isConfigBlock(child)) return;
      const entry = Object.fromEntries(
        Object.entries(child).map(([key, value]) => [SPELLED[key] ?? key, value]),
      );
      const [read] = normalizeEntities([entry] as unknown as Parameters<
        typeof normalizeEntities
      >[0]) as unknown as Array<Record<string, unknown>>;
      for (const [key, value] of Object.entries(child)) {
        if (!same((read as Record<string, unknown>)[SPELLED[key] ?? key], value)) {
          out.push(`profiles[${p}].calendars[${c}].${key} is dropped`);
        }
      }
    });
  });

  // v8's layouts take the card's value over their own default.
  if (isV8) return out;

  // A root value never reaches a view whose block carries its own default for that key, so
  // a page describing it as card-wide would be describing nothing in that view.
  const merged = buildConfig(card as unknown as Partial<Types.Config>);
  for (const view of reachableViews(merged)) {
    const blockKey = view === 'grid' ? 'time_grid' : view;
    const own = (card[blockKey] ?? {}) as Record<string, unknown>;
    for (const key of Object.keys(viewBlockFor(view)?.defaultOverrides ?? {})) {
      if (key in card && !(key in own)) out.push(`${key} is shadowed in ${view} by its default`);
    }
  }
  return out;
}
