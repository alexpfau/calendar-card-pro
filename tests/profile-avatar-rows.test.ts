/**
 * Profiles' avatars on a mounted card (backlog item 821): a calendar's prefix is its profile's
 * avatar and its own label, `show_avatar: false` takes the avatar away and leaves the label; a lane
 * one profile has carries the avatar in its header and its rows leave theirs out, while a lane
 * several profiles share keeps each row's own (A12); an assignee's face is its profile's avatar,
 * which `show_avatar: false` never hides; a completed to-do keeps its avatar and label.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { pushed } from './helpers/todo-fakes';
import { mountStory, settle, shadow } from './story-card';
import { pickerStarter } from '../src/config/config';
import * as Profiles from '../src/rendering/editor/profiles';
import * as QuickSetup from '../src/rendering/editor/quick-setup';
import { identityStyles } from '../src/rendering/identity-styles';
import { listAvatarData } from '../src/todos/list-avatar';

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const STATES = {
  'person.anna': {
    entity_id: 'person.anna',
    state: 'home',
    attributes: { friendly_name: 'Anna', entity_picture: '/api/image/anna.png' },
  },
};

const at = (hour: number, minutes = 0) =>
  new Date(Date.UTC(2026, 5, 17, hour, minutes)).toISOString();

const PAYLOAD = {
  'calendar.anna': [{ summary: 'Dentist', start: { dateTime: at(11) }, end: { dateTime: at(12) } }],
  'calendar.anna_work': [
    { summary: 'Standup', start: { dateTime: at(12) }, end: { dateTime: at(13) } },
  ],
  'calendar.ben': [{ summary: 'Gym', start: { dateTime: at(14) }, end: { dateTime: at(15) } }],
};

const PROFILES = [
  {
    id: 'anna',
    name: 'Anna',
    person: 'person.anna',
    color: '#e91e63',
    calendars: [
      'calendar.anna',
      { entity: 'calendar.anna_work', label: 'Work', label_type: 'tag', show_avatar: false },
    ],
    todo_lists: [{ entity: 'todo.anna', show_avatar: false }],
  },
  { id: 'ben', name: 'Ben Work', color: '#ffeb3b', calendars: ['calendar.ben'] },
];

const line = (who: string) => `CCP-META/1: assignee=${who}`;

const ITEMS = {
  'todo.anna': [
    pushed('a1', 'Buy stamps', { description: line('ben'), due: '2026-06-17' }),
    pushed('a2', 'Water plants', { due: '2026-06-17' }),
  ],
};

async function mount(
  extra: Record<string, unknown> = {},
  items: object = {},
  payload: object = PAYLOAD,
) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  const card = await mountStory(
    { type: 'custom:calendar-card-pro-dev', config_version: 7, profiles: PROFILES, ...extra },
    { payload: payload as never, states: STATES, todoItems: items as never },
  );
  await settle(card);
  return { card, root: shadow(card) };
}

/** An event row's summary, by its title. */
const summaryOf = (root: ShadowRoot, title: string) =>
  [...root.querySelectorAll('.summary')].find((each) =>
    each.querySelector('.event-title')?.textContent?.includes(title),
  );

/** What leads a row's title: each avatar's kind and each label's text, in order. */
const leadOf = (summary: Element | undefined) =>
  [...(summary?.children ?? [])]
    .filter((child) => !child.classList.contains('event-title'))
    .map((child) =>
      child.classList.contains('ccp-avatar')
        ? `avatar:${child.className.match(/ccp-avatar-(picture|initials|icon|emoji)/)?.[1]}`
        : child.classList.contains('label-tag')
          ? `tag:${child.textContent}`
          : child.className,
    );

describe('a profile’s avatar ahead of its calendars’ events', () => {
  it('leads each calendar, and show_avatar: false leaves the calendar’s own label', async () => {
    const { root } = await mount({ view: 'list', days_to_show: 1 });
    expect(leadOf(summaryOf(root, 'Dentist'))).toEqual(['avatar:picture']);
    expect(leadOf(summaryOf(root, 'Standup'))).toEqual(['tag:Work']);
    expect(leadOf(summaryOf(root, 'Gym'))).toEqual(['avatar:initials']);
    // A row's avatar is a label's 1em, 14px, and draws both letters (backlog item 890).
    expect(summaryOf(root, 'Gym')!.querySelector('.ccp-avatar')!.textContent).toBe('BW');
  });

  it('names its profile to assistive technology in Grid, and while show_labels hides it', async () => {
    // An avatar took the place of a picture or icon label that named the calendar.
    const grid = await mount({ view: 'grid', days_to_show: 1 });
    const block = [...grid.root.querySelectorAll('[aria-label]')].find((each) =>
      each.getAttribute('aria-label')?.includes('Gym'),
    );
    expect(block?.getAttribute('aria-label')?.replace(/[\u2068\u2069]/g, '')).toMatch(
      /^Ben Work, Gym/,
    );
    const hidden = await mount({ view: 'list', days_to_show: 1, show_labels: false });
    const summary = summaryOf(hidden.root, 'Gym')!;
    expect(summary.querySelector('.ccp-avatar')).toBeNull();
    expect(summary.closest('.event-content')!.querySelector('.label-name')?.textContent).toContain(
      'Ben Work',
    );
  });

  it('draws both letters on a Month line and a Grid block, where "BW" and "B" stay apart', async () => {
    const { root } = await mount({ view: 'month' });
    const gym = [...root.querySelectorAll('.month-line')].find((line) =>
      line.textContent?.includes('Gym'),
    );
    expect(gym?.querySelector('.ccp-avatar')?.textContent).toBe('BW');
    expect(gym?.querySelector('.ccp-avatar')?.classList.contains('ccp-avatar-pair')).toBe(true);
    expect(gym?.hasAttribute('data-gives-way')).toBe(true);
    const grid = await mount({ view: 'grid', days_to_show: 1 });
    const block = [...grid.root.querySelectorAll('.grid-event')].find((each) =>
      each.textContent?.includes('Gym'),
    );
    expect(block?.querySelector('.ccp-avatar')?.textContent).toBe('BW');
  });

  it('leaves the avatar to a lane one profile has, and keeps each row’s own in a shared lane', async () => {
    const own = await mount({ view: 'list', days_to_show: 1, lanes: true });
    const header = own.root.querySelector('.lane-header[data-lane="profile:anna"]');
    expect(header?.querySelector('.ccp-avatar-picture')).not.toBeNull();
    expect(leadOf(summaryOf(own.root, 'Dentist'))).toEqual([]);
    expect(leadOf(summaryOf(own.root, 'Gym'))).toEqual([]);
    document.body.replaceChildren();
    // Ben shares Anna's lane: her avatar heads it, and every row keeps its own.
    const shared = await mount({
      view: 'list',
      days_to_show: 1,
      lanes: true,
      profiles: [PROFILES[0], { ...PROFILES[1], lane: 'anna' }],
    });
    const lanes = [...shared.root.querySelectorAll('.lane-header')].map(
      (each) => (each as HTMLElement).dataset.lane,
    );
    expect(lanes).toEqual(['profile:anna']);
    expect(leadOf(summaryOf(shared.root, 'Dentist'))).toEqual(['avatar:picture']);
    expect(leadOf(summaryOf(shared.root, 'Gym'))).toEqual(['avatar:initials']);
  });
});

describe('a shared lane', () => {
  it('counts a list another profile draws in the lane, and draws a text lane by its name alone', async () => {
    // Ben holds only a list, in Anna's lane: her events keep their avatar.
    const mixed = await mount(
      {
        view: 'list',
        days_to_show: 1,
        lanes: true,
        profiles: [
          { ...PROFILES[0], todo_lists: [] },
          { id: 'ben', name: 'Ben', lane: 'anna', todo_lists: ['todo.anna'] },
        ],
      },
      ITEMS,
    );
    expect(leadOf(summaryOf(mixed.root, 'Dentist'))).toEqual(['avatar:picture']);
    document.body.replaceChildren();
    const text = await mount({
      view: 'list',
      days_to_show: 1,
      lanes: true,
      profiles: [
        { ...PROFILES[0], lane: 'Family', todo_lists: [] },
        { ...PROFILES[1], lane: 'Family' },
      ],
    });
    const header = text.root.querySelector('.lane-header[data-lane="Family"]');
    expect(header?.querySelector('.lane-label')?.children.length).toBe(0);
    expect(header?.querySelector('.lane-name')?.textContent).toBe('Family');
    expect(leadOf(summaryOf(text.root, 'Dentist'))).toEqual(['avatar:picture']);
  });
});

describe('a lane named in free text', () => {
  it('heads itself with the one profile that holds it, and leaves its rows theirs out', async () => {
    const { root } = await mount({
      view: 'list',
      days_to_show: 1,
      lanes: true,
      profiles: [{ ...PROFILES[0], lane: 'Family', todo_lists: [] }, PROFILES[1]],
    });
    const header = root.querySelector('.lane-header[data-lane="Family"]');
    expect(header?.querySelector('.ccp-avatar-picture')).not.toBeNull();
    expect(leadOf(summaryOf(root, 'Dentist'))).toEqual([]);
  });

  it('names a lane only lists of two profiles share alone, and counts no list kept off the days', async () => {
    const lists = (onDays: boolean) =>
      mount(
        {
          view: 'list',
          days_to_show: 1,
          lanes: true,
          profiles: [
            {
              id: 'anna',
              name: 'Anna',
              person: 'person.anna',
              lane: 'Chores',
              todo_lists: [{ entity: 'todo.anna', label: '🧹' }],
            },
            {
              id: 'ben',
              name: 'Ben',
              lane: 'Chores',
              todo_lists: [{ entity: 'todo.ben', show_in_calendar: onDays }],
            },
            { id: 'leo', name: 'Leo', calendars: ['calendar.ben'] },
          ],
        },
        ITEMS,
      );
    const shared = await lists(true);
    const header = shared.root.querySelector('.lane-header[data-lane="Chores"]');
    expect(header?.querySelector('.lane-label')?.children.length).toBe(0);
    document.body.replaceChildren();
    // Ben's list draws nothing on the days, so the lane is Anna's: her avatar heads it.
    const alone = await lists(false);
    const own = alone.root.querySelector('.lane-header[data-lane="Chores"]');
    expect(own?.querySelector('.ccp-avatar-picture')).not.toBeNull();
  });
});

describe('a row several profiles hold', () => {
  it('draws each one’s avatar once, its own first, read by each name', async () => {
    const { root } = await mount(
      {
        view: 'list',
        days_to_show: 1,
        filter_duplicates: true,
        profiles: [
          { id: 'anna', name: 'Anna', person: 'person.anna', calendars: ['calendar.anna'] },
          { id: 'ben', name: 'Ben Work', calendars: ['calendar.ben'] },
        ],
      },
      {},
      {
        'calendar.anna': [
          { summary: 'Zoo', start: { dateTime: at(9) }, end: { dateTime: at(10) } },
        ],
        'calendar.ben': [{ summary: 'Zoo', start: { dateTime: at(9) }, end: { dateTime: at(10) } }],
      },
    );
    // Overlapping as a to-do's assignees do (A32): one stack ahead of the title.
    const stack = summaryOf(root, 'Zoo')!.querySelector(':scope > .ccp-avatar-stack');
    expect(stack?.getAttribute('data-count')).toBe('2');
    expect(stack?.querySelectorAll(':scope > .ccp-avatar.row-avatar')).toHaveLength(2);
    // Read as one picture by both names, its avatars hidden, so every engine says them apart.
    expect(stack?.getAttribute('role')).toBe('img');
    expect(stack?.getAttribute('aria-label')).toBe('Anna, Ben Work');
    expect([...stack!.children].every((each) => each.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
  });

  it('draws a profile by its calendar that shows its avatar, past one that hides it', async () => {
    const zoo = [{ summary: 'Zoo', start: { dateTime: at(9) }, end: { dateTime: at(10) } }];
    const { root } = await mount(
      {
        view: 'list',
        days_to_show: 1,
        filter_duplicates: true,
        profiles: [
          {
            id: 'anna',
            name: 'Anna',
            person: 'person.anna',
            calendars: [{ entity: 'calendar.anna', show_avatar: false }, 'calendar.anna_work'],
          },
          { id: 'ben', name: 'Ben Work', calendars: ['calendar.ben'] },
        ],
      },
      {},
      { 'calendar.anna': zoo, 'calendar.anna_work': zoo, 'calendar.ben': zoo },
    );
    const summary = summaryOf(root, 'Zoo')!;
    const stack = summary.querySelector(':scope > .ccp-avatar-stack');
    expect(stack?.getAttribute('data-count')).toBe('2');
    // Anna holds two calendars, which her face cannot tell apart, so the row's text says it all.
    expect(stack?.getAttribute('aria-hidden')).toBe('true');
    expect(stack?.hasAttribute('aria-label')).toBe(false);
    expect(
      summary
        .closest('.event-content')!
        .querySelector('.label-name')!
        .textContent!.replace(/[\u2068\u2069]/g, ''),
    ).toMatch(/^Anna.*, Ben Work, $/);
  });

  it('stacks them on a Month line and in Grid too', async () => {
    const payload = {
      'calendar.anna': [{ summary: 'Zoo', start: { dateTime: at(9) }, end: { dateTime: at(10) } }],
      'calendar.ben': [{ summary: 'Zoo', start: { dateTime: at(9) }, end: { dateTime: at(10) } }],
    };
    const profiles = [
      { id: 'anna', name: 'Anna', person: 'person.anna', calendars: ['calendar.anna'] },
      { id: 'ben', name: 'Ben Work', calendars: ['calendar.ben'] },
    ];
    for (const view of ['month', 'grid']) {
      const { root } = await mount(
        { view, days_to_show: 1, filter_duplicates: true, profiles },
        {},
        payload,
      );
      const stack = root.querySelector('.ccp-avatar-stack');
      expect(stack?.getAttribute('data-count'), view).toBe('2');
      expect(stack?.closest('.month-line, .grid-event'), view).not.toBeNull();
      document.body.replaceChildren();
    }
  });
});

describe('the profiles’ sheet', () => {
  it('is adopted where Only is drawn, though no chip draws a face', async () => {
    const { card } = await mount(
      {
        view: 'list',
        days_to_show: 1,
        toolbar: { show: true, legend: 'chips' },
        profiles: [
          {
            id: 'anna',
            name: 'Anna',
            avatar: 'none',
            calendars: ['calendar.anna'],
            todo_lists: ['todo.anna'],
          },
          { id: 'ben', name: 'Ben', avatar: 'none', calendars: ['calendar.ben'] },
        ],
      },
      ITEMS,
    );
    const root = shadow(card);
    // Only is chosen in the filter's menu, each row ending in its Only (RD3 §8).
    await vi.waitFor(() => expect(root.querySelector('.legend-menu-only')).not.toBeNull());
    expect(root.querySelector('.legend-chip .ccp-avatar')).toBeNull();
    expect(
      root.adoptedStyleSheets.some(
        (sheet) =>
          sheet === identityStyles.styleSheet ||
          [...sheet.cssRules].some((rule) => rule.cssText.includes('.legend-only')),
      ),
    ).toBe(true);
  });
});

describe('a profile’s avatar on its to-dos', () => {
  it('draws an assignee’s face as its profile’s avatar, which show_avatar: false never hides', async () => {
    const { root } = await mount(
      { view: 'list', days_to_show: 1, todos: { show_in_calendar: true } },
      ITEMS,
    );
    await vi.waitFor(() =>
      expect(root.querySelector('.todo-cell[data-key] .todo-title')).not.toBeNull(),
    );
    const cells = [...root.querySelectorAll('.todo-cell')];
    const stamps = cells.find((cell) => cell.textContent?.includes('Buy stamps'));
    const plants = cells.find((cell) => cell.textContent?.includes('Water plants'));
    // Ben's avatar in the list avatar's place, though Anna's list turns its avatar off.
    const face = stamps?.querySelector('.todo-avatar-lead > .ccp-avatar.row-avatar');
    expect(face?.textContent).toBe('BW');
    expect(face?.getAttribute('style')).toContain('#ffeb3b');
    // Anna's list draws no avatar of its own.
    expect(plants?.querySelector('.ccp-avatar')).toBeNull();
  });

  it('draws nothing for a to-do given to its own list’s profile when that profile draws no avatar', async () => {
    // Ben writes avatar: none and owns his list: assigned to him or to nobody, his to-dos look the
    // same (A17), while Anna's list still shows his initials for a to-do given to him.
    const none = PROFILES.map((profile) =>
      profile.id === 'ben' ? { ...profile, avatar: 'none', todo_lists: ['todo.ben'] } : profile,
    );
    const { root } = await mount(
      { view: 'list', days_to_show: 1, profiles: none },
      {
        'todo.ben': [
          pushed('b1', 'Pump the tires', { description: line('ben'), due: '2026-06-17' }),
          pushed('b2', 'Oil the chain', { due: '2026-06-17' }),
        ],
        ...ITEMS,
      },
    );
    await vi.waitFor(() =>
      expect(root.querySelector('.todo-cell[data-key] .todo-title')).not.toBeNull(),
    );
    const cell = (title: string) =>
      [...root.querySelectorAll('.todo-cell')].find((each) => each.textContent?.includes(title));
    expect(cell('Pump the tires')?.querySelector('.ccp-avatar')).toBeNull();
    expect(cell('Oil the chain')?.querySelector('.ccp-avatar')).toBeNull();
    expect(cell('Buy stamps')?.querySelector('.todo-avatar-lead > .ccp-avatar')?.textContent).toBe(
      'BW',
    );
  });

  it('draws the owner as its list draws it unassigned, and among several as anyone else', async () => {
    // Anna's list turns its avatar off: a to-do given to Anna looks as one given to nobody (A17),
    // and one given to Anna and Ben names both, as show_avatar: false never hides an assignee
    // (backlog item 849).
    const { root } = await mount(
      { view: 'list', days_to_show: 1 },
      {
        'todo.anna': [
          pushed('a3', 'Mail the parcel', { description: line('anna'), due: '2026-06-17' }),
          pushed('a4', 'Book the dentist', { description: line('anna,ben'), due: '2026-06-17' }),
          ...ITEMS['todo.anna'],
        ],
      },
    );
    await vi.waitFor(() =>
      expect(root.querySelector('.todo-cell[data-key] .todo-title')).not.toBeNull(),
    );
    const cell = (title: string) =>
      [...root.querySelectorAll('.todo-cell')].find((each) => each.textContent?.includes(title));
    expect(cell('Mail the parcel')?.querySelector('.todo-avatar-lead')).toBeNull();
    const both = cell('Book the dentist')?.querySelector('.todo-avatar-lead > .todo-slot-stack');
    expect(
      [...(both?.querySelectorAll('.ccp-avatar') ?? [])].map((each) => each.textContent),
    ).toEqual(['A', 'BW']);
    expect(both?.querySelector('.todo-slot-more')).toBeNull();
  });

  it('draws an assignee after a lane’s title with both letters, as the row’s own avatar', async () => {
    const { root } = await mount({ view: 'list', days_to_show: 1, lanes: true }, ITEMS);
    await vi.waitFor(() =>
      expect(root.querySelector('.todo-cell .todo-faces-after')).not.toBeNull(),
    );
    expect(root.querySelector('.todo-cell .todo-faces-after .ccp-avatar')?.textContent).toBe('BW');
  });

  it('draws no face after a lane’s title for a to-do given to its list’s own profile alone', async () => {
    // Anna's lane heads itself with her avatar: her to-do given to her looks as one given to
    // nobody there (A12, A17), while one given to her and Ben names both.
    const { root } = await mount(
      { view: 'list', days_to_show: 1, lanes: true },
      {
        'todo.anna': [
          pushed('a3', 'Mail the parcel', { description: line('anna'), due: '2026-06-17' }),
          pushed('a4', 'Book the dentist', { description: line('anna,ben'), due: '2026-06-17' }),
          ...ITEMS['todo.anna'],
        ],
      },
    );
    await vi.waitFor(() =>
      expect(root.querySelector('.todo-cell .todo-faces-after')).not.toBeNull(),
    );
    const cell = (title: string) =>
      [...root.querySelectorAll('.todo-cell')].find((each) => each.textContent?.includes(title));
    expect(cell('Mail the parcel')?.querySelector('.todo-faces-after')).toBeNull();
    expect(cell('Water plants')?.querySelector('.todo-faces-after')).toBeNull();
    expect(
      [...(cell('Book the dentist')?.querySelectorAll('.todo-faces-after .ccp-avatar') ?? [])].map(
        (each) => each.textContent,
      ),
    ).toEqual(['A', 'BW']);
  });

  it('draws a row’s avatar at the profile’s avatar_size, the title hanging after it', async () => {
    const sized = PROFILES.map((profile) =>
      profile.id === 'anna'
        ? { ...profile, avatar_size: '1.5em', todo_lists: [{ entity: 'todo.anna' }] }
        : profile,
    );
    const { root } = await mount(
      { view: 'list', days_to_show: 1, profiles: sized },
      { 'todo.anna': [pushed('a2', 'Water plants', { due: '2026-06-17' })] },
    );
    // On the summary, not the avatar, so the hanging indent reads the size the avatar is drawn at.
    const summary = summaryOf(root, 'Dentist')!;
    expect(summary.getAttribute('style')).toBe('--ccp-avatar-size: 1.5em');
    expect(summary.querySelector('.ccp-avatar')!.getAttribute('style')).not.toContain('size');
    expect(summaryOf(root, 'Gym')!.hasAttribute('style')).toBe(false);
    await vi.waitFor(() => expect(root.querySelector('.todo-cell .todo-title')).not.toBeNull());
    const title = root.querySelector<HTMLElement>('.todo-cell .todo-title')!;
    expect(title.querySelector(':scope > .todo-avatar-lead > .ccp-avatar')).not.toBeNull();
    expect(title.getAttribute('style')).toBe('--ccp-avatar-size: 1.5em');
  });

  it('keeps a Month line’s avatar at the line’s own size, whatever avatar_size says', async () => {
    const sized = PROFILES.map((profile) =>
      profile.id === 'anna' ? { ...profile, avatar_size: '30px' } : profile,
    );
    const { root } = await mount({ view: 'month', profiles: sized });
    const avatar = [...root.querySelectorAll('.month-line')]
      .find((each) => each.textContent?.includes('Dentist'))
      ?.querySelector('.ccp-avatar');
    expect(avatar).not.toBeNull();
    expect(avatar!.getAttribute('style') ?? '').not.toContain('size');
    expect(avatar!.closest('[style*="--ccp-avatar-size"]')).toBeNull();
  });

  it('draws no avatar for a profile that is its one list under the list’s own name', async () => {
    const rows = async (profile: Record<string, unknown>) => {
      const { root } = await mount(
        { view: 'list', days_to_show: 1, profiles: [profile, PROFILES[1]] },
        { 'todo.anna': [pushed('a2', 'Water plants', { due: '2026-06-17' })] },
      );
      await vi.waitFor(() => expect(root.querySelector('.todo-cell .todo-title')).not.toBeNull());
      const avatar = root.querySelector('.todo-cell .ccp-avatar');
      document.body.replaceChildren();
      return avatar;
    };
    const list = { entity: 'todo.anna', name: 'Chores' };
    // An older card's list, read as a profile of its own: its name is the list's.
    expect(await rows({ id: 'chores', name: ' chores ', todo_lists: [list] })).toBeNull();
    // A picture an older list's label moved to is the profile's own avatar, and leads its rows.
    expect(
      await rows({ id: 'chores', name: 'Chores', avatar: 'person.anna', todo_lists: [list] }),
    ).not.toBeNull();
    // A profile of its own name, or one that holds a calendar too, leads its list's rows.
    expect(await rows({ id: 'anna', name: 'Anna', todo_lists: [list] })).not.toBeNull();
    expect(
      await rows({
        id: 'chores',
        name: 'Chores',
        calendars: ['calendar.anna'],
        todo_lists: [list],
      }),
    ).not.toBeNull();
  });

  it('keeps a completed to-do’s avatar and label', async () => {
    const { root } = await mount(
      {
        view: 'list',
        days_to_show: 1,
        todos: { show_completed: true },
        profiles: [
          {
            ...PROFILES[0],
            todo_lists: [{ entity: 'todo.anna', label: 'Errands', label_type: 'tag' }],
          },
          PROFILES[1],
        ],
      },
      {
        'todo.anna': [
          pushed('a3', 'Return parcel', {
            status: 'completed',
            due: '2026-06-17',
            completed: '2026-06-17T08:00:00Z',
          }),
        ],
      },
    );
    await vi.waitFor(() =>
      expect(root.querySelector('.todo-cell.todo-cell-done, .todo-completed')).not.toBeNull(),
    );
    const done = root.querySelector('.todo-completed')!;
    expect(done.querySelector('.ccp-avatar-picture')).not.toBeNull();
    expect(done.querySelector('.label-tag')?.textContent).toBe('Errands');
  });
});

describe('a card with one profile (backlog item 895)', () => {
  const BEN = { id: 'ben', calendars: ['calendar.ben'] };

  /** What leads Gym's row on a list card of these profiles. */
  const gymLead = async (profiles: unknown[], extra: Record<string, unknown> = {}) => {
    const { root } = await mount({ view: 'list', days_to_show: 1, profiles, ...extra });
    const summary = summaryOf(root, 'Gym');
    expect(summary).toBeDefined();
    const lead = leadOf(summary);
    document.body.replaceChildren();
    return lead;
  };

  it('draws no Automatic initials before its titles', async () => {
    expect(await gymLead([BEN])).toEqual([]);
    // A card written before profiles reads as one profile whose calendar draws none, as before.
    expect(
      await gymLead([], {
        config_version: undefined,
        profiles: undefined,
        entities: ['calendar.ben'],
      }),
    ).toEqual([]);
  });

  it('draws an avatar the profile writes, a linked person, or one its calendar turns on', async () => {
    expect(await gymLead([{ ...BEN, avatar: 'mdi:home' }])).toEqual(['avatar:icon']);
    expect(await gymLead([{ ...BEN, avatar: 'BW' }])).toEqual(['avatar:initials']);
    expect(await gymLead([{ ...BEN, person: 'person.anna' }])).toEqual(['avatar:picture']);
    expect(
      await gymLead([{ ...BEN, calendars: [{ entity: 'calendar.ben', show_avatar: true }] }]),
    ).toEqual(['avatar:initials']);
    // An older card's icon label became its one profile's avatar, and keeps leading its rows.
    expect(
      await gymLead([], {
        config_version: undefined,
        profiles: undefined,
        entities: [{ entity: 'calendar.ben', label: 'mdi:dumbbell' }],
      }),
    ).toEqual(['avatar:icon']);
  });

  it('counts every profile the configuration holds: one of lists alone, and one a condition hides', async () => {
    expect(await gymLead([BEN, { id: 'shopping', todo_lists: ['todo.shopping'] }])).toEqual([
      'avatar:initials',
    ]);
    const hidden = {
      id: 'anna',
      calendars: ['calendar.anna'],
      visibility: [{ condition: 'user', users: ['nobody'] }],
    };
    expect(await gymLead([BEN, hidden])).toEqual(['avatar:initials']);
  });

  it('holds in what Quick Setup builds, as its preview draws it in the story’s own layout', async () => {
    const opening = Profiles.open(pickerStarter(['calendar.ben'])).working;
    const build = (story: 'simple_agenda' | 'family_hub') => {
      const answers = { ...QuickSetup.initialAnswers(opening, story, STATES), weather: '' };
      return Profiles.toNested(
        QuickSetup.buildQuickSetupConfig(
          opening,
          story === 'family_hub'
            ? QuickSetup.withPeople(answers, [{ key: 1, name: 'Ben', sources: ['calendar.ben'] }])
            : { ...answers, calendars: ['calendar.ben'] },
        ),
      );
    };
    const agenda = await mount({ ...build('simple_agenda'), days_to_show: 1 });
    const summary = summaryOf(agenda.root, 'Gym');
    expect(summary).toBeDefined();
    expect(leadOf(summary)).toEqual([]);
    document.body.replaceChildren();
    const hub = await mount({ ...build('family_hub'), days_to_show: 1 });
    const block = [...hub.root.querySelectorAll('.grid-event')].find((each) =>
      each.textContent?.includes('Gym'),
    );
    expect(block).toBeDefined();
    expect(block!.querySelector('.ccp-avatar')).toBeNull();
    document.body.replaceChildren();
  });

  it('keeps marking a list by its lone profile’s avatar where the list is named', () => {
    const session = {
      everyList: () => [{ entity: 'todo.anna' }],
      host: {
        profiles: () => [
          {
            id: 'anna',
            lists: ['todo.anna'],
            avatar: { shape: { kind: 'initials', letters: 'A' }, name: 'Anna' },
          },
        ],
        config: () => ({
          _profiles: {
            profiles: [{ id: 'anna', calendars: ['calendar.anna'], lists: ['todo.anna'] }],
          },
        }),
      },
      model: () => ({ lists: [{ id: 'todo.anna', name: 'Errands' }] }),
    } as never;
    expect(listAvatarData(session, 'todo.anna')).toBeUndefined();
    expect(listAvatarData(session, 'todo.anna', undefined, true)?.data.name).toBe('Anna');
  });

  it('draws no Automatic initials before its to-dos either, and a second profile brings them back', async () => {
    const water = async (profiles: unknown[]) => {
      const { root } = await mount(
        { view: 'list', days_to_show: 1, profiles },
        { 'todo.anna': [pushed('a2', 'Water plants', { due: '2026-06-17' })] },
      );
      await vi.waitFor(() => expect(root.querySelector('.todo-cell .todo-title')).not.toBeNull());
      const avatar = root.querySelector('.todo-cell .ccp-avatar');
      document.body.replaceChildren();
      return avatar;
    };
    const anna = {
      id: 'anna',
      name: 'Anna',
      calendars: ['calendar.anna'],
      todo_lists: ['todo.anna'],
    };
    expect(await water([anna])).toBeNull();
    expect(
      await water([{ ...anna, todo_lists: [{ entity: 'todo.anna', show_avatar: true }] }]),
    ).not.toBeNull();
    expect(await water([anna, BEN])).not.toBeNull();
  });
});
