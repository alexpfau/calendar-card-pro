/**
 * The upgrade into profiles, read against the v7.2 card (backlog item 821).
 *
 * Every card of the corpus (`fixtures/profile-corpus.json`: the 41 cards the migration was
 * designed against, the maintainer's example in two forms, the family of four, the café, and the
 * cases the profile rules add) is read twice: by the v7.2 card, frozen as a record
 * (`fixtures/profile-corpus-v72.json`, written by `fixtures/profile-corpus-v72.recorder.txt` run
 * at feature/v7.2 c444abc1, which calls that build's own resolvers), and by this card, through
 * `migrate()` and the projection. Each source must draw the same: label, accent, title color,
 * scale, private, every other option, its lane's partition, Who Sees It for every viewer, its chip's
 * start state, and its chip's members, which may split where the receipt says so but never merge.
 *
 * The planted defects at the end each break one rule and must be caught, so a green run is not an
 * oracle that cannot see.
 */

import { describe, expect, it } from 'vitest';

import record from './fixtures/profile-corpus-v72.json';
import corpus from './fixtures/profile-corpus.json';
import {
  type Allowed,
  type DrawnCard,
  differences,
  entryOptions,
  holds,
  labelSignature,
  verdicts,
} from './helpers/profile-oracle';
import * as Config from '../src/config/config';
import { migrate, shapeOf } from '../src/config/migrate';
import { DEFAULT_ACCENT_COLOR } from '../src/config/profile-colors';
import * as Profiles from '../src/config/profiles';
import type * as Types from '../src/config/types';
import { calendarColors, linkedColor, listColors } from '../src/todos/colors';
import { listLabel, listLane, normalizeTodoLists, withProfileLooks } from '../src/todos/config';
import * as EventUtils from '../src/utils/events';
import * as Helpers from '../src/utils/helpers';

type Raw = Record<string, unknown>;
const CARDS = corpus as Record<string, Raw>;
const RECORD = record as unknown as Record<string, DrawnCard>;

/**
 * The profile's avatar ahead of a calendar's or list's own label, as one part the way a v7.2
 * label held it, where the card draws one (`rendering/avatar.ts`, `todos/list-avatar.ts`): the
 * picture, person, icon or emoji written, else the person linked, else its initials. A list that is
 * its profile alone, under the list's own name, draws none.
 *
 * @param config - The card as it reads its configuration
 * @param owner - The profile's id
 * @param show - The child's `show_avatar`
 * @param list - The list's name, for a list
 * @returns The part and its profile's `avatar_size`, or undefined where none leads
 */
function avatarPart(
  config: Types.Config,
  owner: string | undefined,
  show: unknown,
  list?: string,
): { part: string; size?: unknown } | undefined {
  if (show === false || owner === undefined) return undefined;
  const profile = config._profiles?.profiles.find((each) => each.id === owner);
  if (profile === undefined || profile.avatar === 'none') return undefined;
  const source = profile.avatar ?? profile.person;
  const fold = (text: unknown) =>
    String(text ?? '')
      .trim()
      .toLowerCase();
  if (
    list !== undefined &&
    source === undefined &&
    profile.calendars.length === 0 &&
    profile.lists.length <= 1 &&
    fold(list) === fold(Profiles.profileNameOn(profile, config, undefined))
  ) {
    return undefined;
  }
  return { part: source ?? `initials:${owner}`, size: profile.avatar_size };
}

/**
 * The parts drawn ahead of a title: the avatar's, then the label's own.
 *
 * @param avatar - The avatar's part, where one leads
 * @param own - The label as drawn
 * @returns The parts
 */
function withAvatar(avatar: { part: string } | undefined, own: unknown): unknown[] {
  const parts = Helpers.labelParts(own as Types.EntityConfig['label']);
  return avatar === undefined ? parts : [avatar.part, ...parts];
}

/**
 * Whether a calendar's accent draws as the card's: none written, or the card's own.
 *
 * @param accent - The calendar's accent
 * @param card - The card's `accent_color` as written
 * @returns True where it draws the card's accent
 */
function sameAccent(accent: unknown, card: unknown): boolean {
  const own = typeof card === 'string' && card.trim() !== '' ? card.trim() : DEFAULT_ACCENT_COLOR;
  return accent === undefined || accent === null || accent === own;
}

/**
 * What this card draws for a configuration in the profile shape, as the oracle reads it.
 *
 * @param profiled - A configuration in the profile shape
 * @param viewers - The viewers to judge for
 * @returns The drawing
 */
function readProfiled(profiled: Raw, viewers: ReadonlyArray<string>): DrawnCard {
  const read = Config.readProfileConfig(profiled);
  const config = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Raw,
    read.config,
  ) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  Config.applyProfiles(config, read.profiles);
  const entries = config.entities as Types.EntityConfig[];
  const listed = new Set(Profiles.listedUnits(entries));
  const start = new Set(Profiles.startHiddenUnits(entries));
  const count: Record<string, number> = {};
  const drawnEntries = entries.map((entry) => {
    const n = (count[entry.entity] = (count[entry.entity] ?? 0) + 1);
    const unit = Profiles.filterUnit(entry);
    const label = EventUtils.getEntityLabel(entry.entity, config, {
      _matchedConfig: entry,
    } as Types.CalendarEventData);
    const avatar = avatarPart(config, entry._ownerId, entry.show_avatar);
    return {
      key: `${entry.entity}#${n}`,
      label: labelSignature(
        withAvatar(avatar, label),
        entry.label_type,
        entry.label_icon_color,
        entry.label_image_size ?? avatar?.size,
        entry._lookFrom ?? entry.entity,
      ),
      // The card's accent written on a calendar draws as the card's own (DESIGN A22: a profile's
      // first Automatic color is the card's accent), so it reads as none, as v7.2 recorded it.
      accent: sameAccent(entry.accent_color, profiled.accent_color)
        ? null
        : (entry.accent_color ?? null),
      title: entry.color ?? null,
      private: entry.private === true,
      scale: typeof entry.text_scale === 'number' ? entry.text_scale : 1,
      options: entryOptions({ ...entry, name: entry.name } as Raw),
      lane: entry.lane ?? entry.entity,
      unit,
      listed: listed.has(unit),
      startHidden: start.has(unit),
      visible: verdicts(viewers, (viewer) => holds(entry.visibility, viewer)),
    };
  });
  const resolved = withProfileLooks(
    normalizeTodoLists(config.todo_lists),
    config._profiles?.lists,
    config.accent_color,
  );
  const registry = new Map<string, string>();
  const own = resolved.map((list) => list.color ?? linkedColor(list.look ?? list.linked, registry));
  const colors = listColors(own, calendarColors(config), true);
  const drawnLists = resolved.map((list, at) => {
    const drawn = listLabel(list);
    const avatar = avatarPart(
      config,
      Profiles.listOwner(list.entity, config),
      list.show_avatar,
      list.name ?? list.entity,
    );
    return {
      key: list.entity,
      label: labelSignature(
        withAvatar(avatar, drawn?.label.label),
        drawn?.label.label_type,
        drawn?.label.label_icon_color,
        undefined,
        drawn?.from,
      ),
      color: (list.look && linkedColor(list.look, registry)) ?? colors[at],
      scale: list.look?.text_scale ?? list.text_scale ?? 1,
      lane: listLane(list.lane, config.entities) ?? 'none',
      unit: Profiles.profileKey(Profiles.listOwner(list.entity, config) ?? list.entity),
      visible: verdicts(viewers, (viewer) => holds(list.visibility, viewer)),
    };
  });
  return { viewers, entries: drawnEntries, lists: drawnLists, calendarOrder: [...listed] };
}

/**
 * What the upgrade of a card says it changes, in the oracle's terms.
 *
 * @param raw - The card as written
 * @returns What may differ
 */
function allowedFor(raw: Raw): Allowed {
  const { receipt } = migrate(raw);
  // A split unit's key names a calendar, a list, or `identity:<id>`; the oracle's members are
  // `entity#n` and list ids, so every source of a split unit is named.
  const splitUnits = receipt.splits.flatMap((split) => {
    const flat = Config.readProfileConfig(migrate(raw).config).profiles;
    return split.into.flatMap((id) => {
      const profile = flat.profiles.find((each) => each.id === id);
      return profile ? [...profile.calendars.map((entity) => `${entity}#1`), ...profile.lists] : [];
    });
  });
  // A profile given an Automatic color other than the card's accent draws in it (DESIGN A22).
  const read = Config.readProfileConfig(migrate(raw).config);
  const card =
    typeof raw.accent_color === 'string' && raw.accent_color.trim() !== ''
      ? raw.accent_color.trim()
      : DEFAULT_ACCENT_COLOR;
  const moved = new Set(
    (receipt.automatic ?? []).filter((each) => each.color !== card).map((each) => each.id),
  );
  const count: Record<string, number> = {};
  const recolored: string[] = [];
  for (const entry of read.config.entities as Types.EntityConfig[]) {
    const n = (count[entry.entity] = (count[entry.entity] ?? 0) + 1);
    if (moved.has(entry._ownerId ?? '')) recolored.push(`${entry.entity}#${n}`);
  }
  for (const [list, { owner }] of Object.entries(read.profiles.lists)) {
    // The v7.2 reading was recorded without Home Assistant's registry, so on a card whose accent
    // follows it a linked list drew the lists' palette there, in an order the upgrade cannot
    // know: it keeps the order a registry holding every calendar's color gives.
    if (moved.has(owner) || raw.accent_color === 'home-assistant') recolored.push(list);
  }
  return { splitUnits, order: Array.isArray(raw.identities), recolored };
}

const OLD = Object.entries(CARDS).filter(([, raw]) => !Array.isArray(raw.profiles));

describe('the upgrade draws every corpus card as v7.2 did', () => {
  it('has a v7.2 reading for every old card, and the corpus is the full one', () => {
    expect(OLD.length).toBeGreaterThanOrEqual(48);
    expect(Object.keys(RECORD).sort()).toEqual(OLD.map(([name]) => name).sort());
  });

  it.each(OLD)('%s', (name, raw) => {
    const recorded = RECORD[name];
    const before = {
      ...recorded,
      entries: recorded.entries.map((entry) =>
        sameAccent(entry.accent, raw.accent_color) ? { ...entry, accent: null } : entry,
      ),
    };
    const after = readProfiled(migrate(raw).config as Raw, before.viewers);
    expect(differences(before, after, allowedFor(raw))).toEqual([]);
  });
});

describe('migrate()', () => {
  it.each(OLD)('is idempotent and stamps 7: %s', (_name, raw) => {
    const once = migrate(raw).config;
    expect(once.config_version).toBe(7);
    expect(shapeOf(once)).toBe('current');
    expect(migrate(once).config).toBe(once);
  });

  it.each(OLD)('keeps every card-wide key as written: %s', (_name, raw) => {
    const { config } = migrate(raw);
    for (const [key, value] of Object.entries(raw)) {
      if (['entities', 'todo_lists', 'identities'].includes(key)) continue;
      expect(config[key]).toEqual(value);
    }
  });

  it.each(OLD)('mints unique, valid ids: %s', (_name, raw) => {
    const ids = (migrate(raw).config.profiles as Raw[]).map((profile) => profile.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it('passes a newer version through untouched', () => {
    const raw = { config_version: 8, profiles: [{ id: 'anna' }] };
    expect(migrate(raw).config).toBe(raw);
    expect(migrate(raw).receipt.kind).toBe('future');
  });

  it('stamps a profile card written without a version, and changes nothing else', () => {
    const raw = { profiles: [{ id: 'anna', calendars: ['calendar.anna'] }] };
    expect(migrate(raw).config).toEqual({ ...raw, config_version: 7 });
  });

  it('appends an old part written beside profiles, its ids clear of theirs', () => {
    const raw = {
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      entities: ['calendar.anna', 'calendar.ben'],
    };
    const profiles = migrate(raw).config.profiles as Raw[];
    expect(profiles.map((profile) => profile.id)).toEqual(['anna', 'anna_2', 'ben']);
  });

  it('takes ids from the first child’s object id, never from a name', () => {
    const raw = { entities: [{ entity: 'calendar.demo_anna', name: 'Anna' }] };
    expect((migrate(raw).config.profiles as Raw[])[0]).toMatchObject({ id: 'demo_anna' });
    expect((migrate(raw).config.profiles as Raw[])[0].name).toBeUndefined();
  });

  it('maps every old filter key to the profiles that hold it now', () => {
    const raw = CARDS['two entries of one calendar in two colors and lanes'];
    const { receipt, config } = migrate(raw);
    const ids = (config.profiles as Raw[]).map((profile) => `profile:${profile.id}`);
    expect(receipt.successors['calendar.family']).toEqual(ids);
    expect(receipt.splits).toEqual([
      { unit: 'calendar.family', into: ids.map((key) => key.slice(8)), by: ['lane'] },
    ]);
  });

  it('keeps a list’s own chip where its calendar is left out of the filter (A6)', () => {
    const raw = CARDS["a calendar left out of the filter keeps its linked list's chip (A6)"];
    const profiles = migrate(raw).config.profiles as Raw[];
    const list = profiles.find((profile) => (profile.todo_lists as unknown[] | undefined)?.length)!;
    expect(list.calendars).toBeUndefined();
    expect(list.name).toBe('Errands');
    expect(list.show_in_legend).toBeUndefined();
  });

  it('writes a linked calendar’s scale onto its list, and nothing onto a loose one', () => {
    const raw = CARDS['a linked list takes its calendar scale as its own'];
    const profiles = migrate(raw).config.profiles as Raw[];
    // Its calendar wrote no color, so it drew the lists' palette, which it keeps as its own now
    // that its profile draws the card's accent (DESIGN A22).
    expect(profiles[0].todo_lists).toEqual([
      { entity: 'todo.anna', text_scale: 1.3, show_avatar: false, color: 'var(--purple-color)' },
    ]);
    // A list alone takes the palette color it drew as its profile's.
    expect(profiles[1]).toMatchObject({
      lane: false,
      color: 'var(--pink-color)',
      todo_lists: [{ entity: 'todo.ben' }],
    });
  });

  it('moves a picture or an emoji to the avatar alone, leaving the calendar’s label', () => {
    const picture = migrate(CARDS['picture label moves to the avatar, its size with it']).config
      .profiles as Raw[];
    expect(picture[0]).toMatchObject({ avatar: '/local/anna.png', avatar_size: '24px' });
    expect(picture[0].calendars).toEqual(['calendar.anna']);
    const emoji = migrate(CARDS['emoji label moves to the avatar']).config.profiles as Raw[];
    expect(emoji[0]).toMatchObject({ avatar: '🗑️' });
    // The avatar's circle draws where the emoji drew; nothing keeps it beside the avatar.
    expect(emoji[0].calendars).toEqual([
      {
        entity: 'calendar.trash',
        event_color: 'var(--pink-color)',
        allday_expires_at: '10:00',
      },
    ]);
  });

  it('moves an emoji only where the avatar draws it as one', () => {
    const upgrade = (label: string) =>
      (migrate({ entities: [{ entity: 'calendar.a', label }] }).config.profiles as Raw[])[0];
    // A flag and a joined family draw whole on the avatar.
    for (const glyph of ['🇺🇸', '👨‍👩‍👧‍👦']) {
      expect(upgrade(glyph), glyph).toMatchObject({ avatar: glyph, calendars: ['calendar.a'] });
    }
    // home-assistant moves to the avatar alone, as every other icon does.
    expect(upgrade('home-assistant')).toMatchObject({
      avatar: 'home-assistant',
      calendars: ['calendar.a'],
    });
    // A symbol and a run of emoji read as text: they stay the calendar's label.
    for (const text of ['€', '10€', '•', '→', '🎂🎉🎈🎁🎊🥳']) {
      expect(upgrade(text).calendars, text).toEqual([
        { entity: 'calendar.a', label: text, show_avatar: false },
      ]);
    }
    // An emoji joined to a word would draw only its initial: it stays the calendar's label.
    const joined = upgrade('🎉Go');
    expect(joined.avatar).toBeUndefined();
    expect(joined.calendars).toEqual([{ entity: 'calendar.a', label: '🎉Go', show_avatar: false }]);
  });

  it('moves a home-assistant label to the avatar alone, from calendars, lists and a v7.2 look', () => {
    const linked = (
      migrate({
        entities: [{ entity: 'calendar.ben', label: 'home-assistant' }],
        todo_lists: [
          { entity: 'todo.ben', link_calendar: 'calendar.ben', label: 'home-assistant' },
        ],
      }).config.profiles as Raw[]
    )[0];
    expect(linked).toMatchObject({ avatar: 'home-assistant' });
    expect(linked.calendars).toEqual(['calendar.ben']);
    // The list keeps the color it drew in, and neither a label nor show_avatar.
    expect(linked.todo_lists).toEqual([{ entity: 'todo.ben', color: 'var(--purple-color)' }]);
    const look = (
      migrate({
        identities: [{ id: 'ben', label: 'home-assistant' }],
        entities: [{ entity: 'calendar.ben', belongs_to: 'ben' }],
      }).config.profiles as Raw[]
    )[0];
    expect(look).toMatchObject({ id: 'ben' });
    // The look drew an icon ahead of the titles, so nothing turns the avatar off or keeps a label.
    expect(look.calendars).toEqual(['calendar.ben']);
  });

  it('never spreads a calendar’s emoji to its sibling', () => {
    const profiles = migrate(CARDS['a calendar emoji never spreads to its sibling']).config
      .profiles as Raw[];
    expect(profiles[0].avatar).toBeUndefined();
    expect(profiles[0].calendars).toEqual([
      { entity: 'calendar.anna', label: '🎂', show_avatar: false },
      { entity: 'calendar.anna', show_avatar: false, blocklist: 'x' },
    ]);
  });

  it('keeps private and the title color per calendar, splitting nothing', () => {
    const profiles = migrate(CARDS['private and title color stay per entry, no split']).config
      .profiles as Raw[];
    expect(profiles).toHaveLength(1);
    expect(profiles[0].calendars).toEqual([
      { entity: 'calendar.ben', show_avatar: false, private: true },
      { entity: 'calendar.ben', event_color: 'red', show_avatar: false, event_type: 'all_day' },
    ]);
  });

  it('drops an old key the profile shape would read, and says so', () => {
    // `show_mark` was a draft's name the profile shape does not read: carried, inert.
    const { config, receipt } = migrate(
      CARDS['duck 7b: an old entry with an unknown show_mark: false'],
    );
    expect((config.profiles as Raw[])[0]).toMatchObject({ avatar: 'mdi:star' });
    expect((config.profiles as Raw[])[0].calendars).toEqual([
      { entity: 'calendar.a', show_mark: false },
    ]);
    const raw = { entities: [{ entity: 'calendar.a', show_avatar: true, event_color: 'red' }] };
    const after = migrate(raw);
    expect((after.config.profiles as Raw[])[0].calendars).toEqual([
      { entity: 'calendar.a', show_avatar: false },
    ]);
    expect(after.receipt.dropped.map((each) => each.key).sort()).toEqual([
      'event_color',
      'show_avatar',
    ]);
    expect(receipt.kind).toBe('upgraded');
  });

  it('carries a leftover group: and every unknown key, inert', () => {
    const raw = { entities: [{ entity: 'calendar.a', group: 'Birthdays', future_key: 1 }] };
    expect((migrate(raw).config.profiles as Raw[])[0].calendars).toEqual([
      { entity: 'calendar.a', show_avatar: false, group: 'Birthdays', future_key: 1 },
    ]);
  });

  it('keeps a v7.2 identity’s id, name, person and color', () => {
    const profiles = migrate(CARDS['v7.2 person with a picture of her own']).config
      .profiles as Raw[];
    expect(profiles).toEqual([
      {
        id: 'anna',
        person: 'person.anna',
        color: '#e91e63',
        calendars: ['calendar.anna'],
        todo_lists: ['todo.anna'],
      },
    ]);
  });
});

describe('the migration-safety review', () => {
  it('binds an entity-less state condition to the calendar or list it guarded', () => {
    const raw = {
      entities: [
        {
          entity: 'calendar.anna',
          visibility: [{ condition: 'state', state: 'on' }],
        },
      ],
      todo_lists: [{ entity: 'todo.anna', link_calendar: 'calendar.anna' }],
    };
    const profile = (migrate(raw).config.profiles as Raw[])[0];
    const conditions = JSON.stringify(profile);
    expect(conditions).not.toMatch(/"condition":"state","state":"on"\}/);
    expect(conditions).toContain('"entity":"calendar.anna"');
    const lists = profile.todo_lists as Raw[];
    for (const list of lists) {
      if (typeof list === 'string') continue;
      for (const each of (list.visibility as Raw[] | undefined) ?? []) {
        expect(each.entity).toBeDefined();
      }
    }
  });

  it('binds a state condition written without `condition` to what it guarded', () => {
    const [profile] = migrate({
      entities: [{ entity: 'calendar.a', visibility: [{ state_not: 'on' }] }],
      todo_lists: [{ entity: 'todo.x', link_calendar: 'calendar.a' }],
    }).config.profiles as Raw[];
    expect(profile.visibility).toEqual([{ state_not: 'on', entity: 'calendar.a' }]);
  });

  it('keeps a kept profile’s id when a v7.2 identity asks for it too, by aliasing the identity', () => {
    const raw = {
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      identities: [{ id: 'anna', kind: 'shared', name: 'Anna B', color: '#3f51b5' }],
      entities: [{ entity: 'calendar.anna_b', belongs_to: 'anna' }],
    };
    const profiles = migrate(raw).config.profiles as Raw[];
    const ids = profiles.map((profile) => profile.id);
    expect(ids[0]).toBe('anna');
    expect(profiles[0].calendars).toEqual(['calendar.anna']);
    expect(new Set(ids).size).toBe(ids.length);
    const moved = profiles.find((profile) => profile.name === 'Anna B')!;
    // It drew nothing ahead of its calendar's titles, so its avatar stays off there.
    expect(moved.calendars).toEqual([{ entity: 'calendar.anna_b', show_avatar: false }]);
  });

  it('keeps a v7.2 identity’s label of several parts on its children, the avatar off', () => {
    const raw = {
      identities: [
        { id: 'anna', kind: 'shared', name: 'Anna', color: '#e91e63', label: ['🎂', 'Anna'] },
      ],
      entities: [{ entity: 'calendar.anna', belongs_to: 'anna' }],
      todo_lists: [{ entity: 'todo.anna', belongs_to: 'anna' }],
    };
    const profile = (migrate(raw).config.profiles as Raw[])[0];
    const calendars = profile.calendars as Raw[];
    expect(calendars[0]).toMatchObject({ label: ['🎂', 'Anna'], show_avatar: false });
    const lists = profile.todo_lists as Raw[];
    expect(lists[0]).toMatchObject({ label: ['🎂', 'Anna'], show_avatar: false });
  });

  it('starts a list split off a calendar the filter left out shown, its chip its own (A6)', () => {
    const raw = CARDS["a calendar left out of the filter keeps its linked list's chip (A6)"];
    const profiles = migrate(raw).config.profiles as Raw[];
    const list = profiles.find((profile) => (profile.todo_lists as unknown[] | undefined)?.length)!;
    expect(list.hidden_by_default).toBeUndefined();
  });
});

describe('lanes across the upgrade', () => {
  /** Each calendar's and list's lane key as the card reads the upgraded configuration. */
  const lanes = (raw: Raw) => {
    const config = Config.readProfileConfig(raw).config as Raw;
    return {
      calendars: (config.entities as Raw[]).map((entry) => [entry.entity, entry.lane]),
      lists: ((config.todo_lists as Raw[] | undefined) ?? []).map((list) => [
        list.entity,
        list.lane,
      ]),
    };
  };

  it('keeps a lane named for a calendar in that calendar’s own lane, a list’s too', () => {
    const read = lanes({
      entities: ['calendar.a', { entity: 'calendar.b', lane: 'calendar.a' }],
      todo_lists: [{ entity: 'todo.x', lane: 'calendar.a' }],
    });
    const [[, a], [, b]] = read.calendars;
    expect(b).toBe(a);
    expect(read.lists[0][1]).toBe(a);
  });

  it('mints no id a lane is named, so the lane keeps its name', () => {
    const { config } = migrate({
      entities: [
        { entity: 'calendar.kids', lane: 'kids' },
        { entity: 'calendar.school', lane: 'kids' },
      ],
    });
    const profiles = config.profiles as Raw[];
    expect(profiles.map((profile) => profile.lane)).toEqual(['kids', 'kids']);
    expect(profiles.map((profile) => profile.id)).not.toContain('kids');
  });

  it('gives a list whose lane names a calendar the card lacks no lane, its link’s included', () => {
    const read = lanes({
      entities: [{ entity: 'calendar.a', lane: 'Home' }],
      todo_lists: [
        { entity: 'todo.x', link_calendar: 'calendar.a', lane: 'calendar.missing' },
        { entity: 'todo.y', lane: 'calendar.Family plans' },
      ],
    });
    expect(read.lists).toEqual([
      ['todo.x', undefined],
      ['todo.y', 'calendar.Family plans'],
    ]);
  });

  it('draws a v7.2 identity’s icon as its avatar, not as its calendars’ and lists’ labels', () => {
    const [profile] = migrate({
      identities: [{ id: 'work', kind: 'shared', name: 'Work', label: 'mdi:briefcase' }],
      entities: [{ entity: 'calendar.a', belongs_to: 'work' }],
      todo_lists: [{ entity: 'todo.a', belongs_to: 'work' }],
    }).config.profiles as Raw[];
    expect(profile).toMatchObject({ id: 'work', avatar: 'mdi:briefcase' });
    expect(profile.calendars).toEqual(['calendar.a']);
    expect(profile.todo_lists).toEqual(['todo.a']);
  });

  it('keeps a v7.2 identity’s label of words as its children’s own, the avatar off', () => {
    const [profile] = migrate({
      identities: [{ id: 'work', kind: 'shared', name: 'Work', label: 'Office' }],
      entities: [{ entity: 'calendar.a', belongs_to: 'work' }],
    }).config.profiles as Raw[];
    expect(profile.calendars).toEqual([
      { entity: 'calendar.a', label: 'Office', show_avatar: false },
    ]);
  });

  it('keeps a v7.2 identity split by Who Sees It in one lane', () => {
    const profiles = migrate({
      lanes: true,
      identities: [{ id: 'work', kind: 'shared', name: 'Work', label: 'mdi:briefcase' }],
      entities: [
        { entity: 'calendar.a', belongs_to: 'work' },
        {
          entity: 'calendar.b',
          belongs_to: 'work',
          visibility: [{ condition: 'user', users: ['u1'] }],
        },
      ],
    }).config.profiles as Raw[];
    expect(profiles).toHaveLength(2);
    expect(profiles[1].lane).toBe('work');
    const read = lanes({ config_version: 7, profiles });
    expect(read.calendars[1][1]).toBe(read.calendars[0][1]);
  });

  it('keeps a lane whose name starts with @ as written', () => {
    const profiles = migrate({
      entities: [
        { entity: 'calendar.a', lane: '@Home' },
        { entity: 'calendar.b', lane: '@Home' },
      ],
    }).config.profiles as Raw[];
    expect(profiles.map((profile) => profile.lane)).toEqual(['@Home', '@Home']);
  });
});

describe('what the upgrade leaves out', () => {
  it('drops a list id the card never read, and says so, rather than keep a profile of nothing', () => {
    const { config, receipt } = migrate({
      entities: ['calendar.family'],
      todo_lists: ['todo.shopping', 'todo.Groceries'],
    });
    const ids = (config.profiles as Raw[]).map((profile) => profile.id);
    expect(ids).toEqual(['family', 'shopping']);
    expect(receipt.dropped).toContainEqual({
      source: 'todo.Groceries',
      key: 'entity',
      why: 'a list naming no to-do list',
    });
  });

  it('drops an entry naming no entity, and a list’s entry among the calendars, and says so', () => {
    const { config, receipt } = migrate({
      entities: ['nonsense', 'calendar.family', 'todo.chores'],
      todo_lists: ['todo.chores'],
    });
    expect((config.profiles as Raw[]).map((profile) => profile.id)).toEqual(['family', 'chores']);
    expect(receipt.dropped).toEqual(
      expect.arrayContaining([
        { source: 'nonsense', key: 'entity', why: 'an entry naming no entity' },
        { source: 'todo.chores', key: 'entity', why: 'a list named among the calendars' },
      ]),
    );
  });
});

describe('the oracle can see', () => {
  const card = 'family of four: personal + work, a split family calendar, a household list';
  const viewers = () => RECORD[card].viewers;
  const after = (change: (profiles: Raw[]) => void) => {
    const config = JSON.parse(JSON.stringify(migrate(CARDS[card]).config)) as Raw;
    change(config.profiles as Raw[]);
    return differences(RECORD[card], readProfiled(config, viewers()), allowedFor(CARDS[card]));
  };

  it('is clean on the card unchanged', () => {
    expect(after(() => {})).toEqual([]);
  });

  it.each<[string, (profiles: Raw[]) => void]>([
    [
      'a dropped calendar option',
      (profiles) => {
        const child = (profiles[3].calendars as Raw[])[0];
        delete child.allowlist;
      },
    ],
    [
      'two profiles merged',
      (profiles) => {
        profiles[0].calendars = [
          ...(profiles[0].calendars as Raw[]),
          ...(profiles[1].calendars as Raw[]),
        ];
        profiles.splice(1, 1);
      },
    ],
    [
      'everything under one profile',
      (profiles) => {
        profiles[0].calendars = profiles.flatMap((profile) => (profile.calendars as Raw[]) ?? []);
        profiles.splice(1);
      },
    ],
    ['a color lost', (profiles) => delete profiles[0].color],
    ['Who Sees It lost', (profiles) => profiles.forEach((profile) => delete profile.visibility)],
    ['a lane lost', (profiles) => profiles.forEach((profile) => delete profile.lane)],
    [
      'an avatar shown where none drew',
      (profiles) => {
        for (const profile of profiles) {
          for (const child of (profile.calendars as Raw[]) ?? []) {
            if (typeof child === 'object') delete child.show_avatar;
          }
          profile.avatar = 'mdi:star';
        }
      },
    ],
  ])('catches %s', (_name, change) => {
    expect(after(change)).not.toEqual([]);
  });
});
