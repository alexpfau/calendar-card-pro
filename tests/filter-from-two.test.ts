/**
 * When the calendar filter is there, and in which form: from two calendars or lists that can be
 * hidden, as chips from two profiles, and with a menu that lists one profile's calendars and lists
 * directly. Whatever is hidden stays in reach. On a real card, `todos.js` in; only Home Assistant is
 * a fake.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  $,
  ANNA,
  CHORES,
  type Card,
  ERRANDS,
  SHOPPING,
  home,
  mount as mountCard,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import { overlayConfig } from '../src/config/overlay';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();
beforeEach(() => localStorage.clear());

type Hosted = Card & {
  editMode: boolean;
  readonly _hasResettable: boolean;
  readonly _calendarFilter: {
    readonly hiddenCalendars: ReadonlySet<string>;
    toggleCalendar(id: string): void;
  };
};

const SCHOOL = 'calendar.school';
const CLUB = 'calendar.club';

const anna = (more: Record<string, unknown> = {}) => ({
  id: 'anna',
  name: 'Anna',
  calendars: [ANNA],
  ...more,
});
const ben = (more: Record<string, unknown> = {}) => ({
  id: 'ben',
  name: 'Ben',
  calendars: [SCHOOL],
  ...more,
});
const both = (more: Record<string, unknown> = {}) => anna({ calendars: [ANNA, SCHOOL], ...more });

async function mount(
  profiles: unknown[],
  legend: 'menu' | 'chips' = 'menu',
  more: Record<string, unknown> = {},
): Promise<Hosted> {
  const at = home();
  const named = [
    [SCHOOL, 'School'],
    [CLUB, 'Club'],
  ];
  for (const [id, name] of named) {
    Object.assign(at.hass.states, {
      [id]: {
        ...at.hass.states[ANNA],
        entity_id: id,
        attributes: { friendly_name: name },
      },
    });
  }
  const config = {
    config_version: 7,
    view: 'list',
    entities: undefined,
    profiles,
    toolbar: { show: true, legend, reset: true },
    ...more,
  };
  return (await mountCard(config, at)) as Hosted;
}

const form = (card: Card) => ({
  button: $(card, '.legend-button') !== null,
  chips: card.shadowRoot!.querySelectorAll('.legend-chip').length,
});
const NONE = { button: false, chips: 0 };
const BUTTON = { button: true, chips: 0 };

/** The menu's rows as drawn: each one's words, a list's marked. */
const rows = (card: Card) =>
  [...card.shadowRoot!.querySelectorAll('.legend-menu-row')].map((row) => {
    const words = text(row.querySelector('.legend-menu-label'))!;
    return row.matches('.todo-list') ? `${words} (list)` : words;
  });

const press = async (card: Card, selector: string) => {
  $(card, selector)!.click();
  await settle([card]);
};

const toggle = async (card: Hosted) => {
  card._calendarFilter.toggleCalendar('profile:anna');
  await settle([card]);
};

const hides = (card: Hosted) => [...card._calendarFilter.hiddenCalendars];

describe('where the filter is drawn', () => {
  const twice = [
    { entity: ANNA, event_type: 'timed' },
    { entity: ANNA, event_type: 'all_day' },
  ];
  const conditions = [{ condition: 'user', users: ['ben'] }];

  it.each<[string, unknown[]]>([
    ['one calendar', [anna()]],
    ['one list', [anna({ calendars: undefined, todo_lists: [CHORES] })]],
    ['one calendar beside a profile left out', [anna(), ben({ show_in_legend: false })]],
    ['one calendar beside one its conditions hide', [anna(), ben({ visibility: conditions })]],
    ['one calendar listed twice', [anna({ calendars: twice })]],
  ])('not for %s, in either form', async (_, profiles) => {
    expect(form(await mount(profiles))).toEqual(NONE);
    const chips = await mount(profiles, 'chips');
    expect(form(chips)).toEqual(NONE);
    expect($(chips, '.legend-status')).toBeNull();
  });

  const named = { entity: ERRANDS, name: 'Anna' };
  it.each<[string, unknown, string[]]>([
    ['two calendars', both(), ['Anna', 'School']],
    ['a calendar and a list', anna({ todo_lists: [CHORES] }), ['Anna', 'Chores (list)']],
    [
      'two lists',
      anna({ calendars: undefined, todo_lists: [CHORES, SHOPPING] }),
      ['Chores (list)', 'Shopping (list)'],
    ],
    [
      'a calendar and a list of one name',
      anna({ calendars: [ANNA, SCHOOL, CLUB], todo_lists: [named] }),
      ['Calendar', 'School', 'Club', 'To-do (list)'],
    ],
  ])('as a button for one profile with %s, nothing above its rows', async (_, profile, names) => {
    for (const legend of ['menu', 'chips'] as const) {
      const card = await mount([profile], legend);
      expect(form(card)).toEqual(BUTTON);
      expect(rows(card)).toEqual(names);
      expect(
        $(
          card,
          '.legend-menu-disclose, .legend-menu-heading, .legend-menu-only, .legend-menu-name',
        ),
      ).toBeNull();
      // It counts calendars, and to-do lists are none.
      const lists = names.some((name) => name.endsWith('(list)'));
      expect($(card, '.legend-button')!.getAttribute('aria-label')).toBe(
        lists ? 'Calendars' : `Calendar filter, ${names.length} calendars`,
      );
      card.remove();
    }
  });

  it('as chips from two profiles, the button beside them where a chip can’t do it all', async () => {
    const drawn = async (...profiles: unknown[]) => form(await mount(profiles, 'chips'));
    const mia = { id: 'mia', name: 'Mia', calendars: [CLUB] };
    expect(await drawn(anna(), ben())).toEqual({ button: false, chips: 2 });
    expect(await drawn(anna({ calendars: [ANNA, CLUB] }), ben())).toEqual({
      button: true,
      chips: 2,
    });
    expect(await drawn(anna(), ben(), mia)).toEqual({ button: true, chips: 3 });
    expect(await drawn(anna(), ben({ todo_lists: [CHORES] }))).toEqual({ button: true, chips: 2 });
  });

  it('by the same rule at full size, where what its opener hides stays in reach', async () => {
    const opened = async (profiles: unknown[], hidden: string[] = []) => {
      const opener = await mount(profiles, 'chips');
      const full = document.createElement('calendar-card-pro-dev') as Card & {
        overlayFrame?: unknown;
      };
      full.overlayFrame = { close() {}, hidden };
      full.setConfig(
        overlayConfig((opener as unknown as { config: Record<string, unknown> }).config),
      );
      full.hass = opener.hass;
      document.body.append(full);
      await settle([full]);
      return form(full);
    };
    expect(await opened([anna()])).toEqual(NONE);
    expect(await opened([anna()], ['profile:anna'])).toEqual(BUTTON);
    expect(await opened([both()])).toEqual(BUTTON);
    expect(await opened([anna(), ben()])).toEqual({ button: false, chips: 2 });
  });

  it('on a card of two plain lists as well', async () => {
    const list = (id: string, entity: string) => ({ id, name: id, todo_lists: [entity] });
    const card = await mount([list('home', CHORES), list('shop', SHOPPING)]);
    expect(form(card)).toEqual(BUTTON);
    expect($(card, '.legend-button')!.getAttribute('aria-label')).toBe('Calendars');
  });
});

describe('a profile that holds nothing of its own', () => {
  it('counts, since what is assigned to it is hidden with it, and is no calendar', async () => {
    const people = [
      { id: 'home', name: 'Home', todo_lists: [CHORES] },
      { id: 'ben', name: 'Ben' },
      { id: 'mia', name: 'Mia' },
    ];
    expect(form(await mount(people))).toEqual(BUTTON);
    const jobs = { id: 'home', todo_lists: [CHORES], show_in_legend: false };
    const card = await mount([anna(), ben(), { id: 'mia', name: 'Mia' }, jobs]);
    expect(rows(card)).toEqual(['Anna', 'Ben', 'Mia', 'Not assigned']);
    expect($(card, '.legend-button')!.getAttribute('aria-label')).toBe('Calendars');
  });
});

describe('the number in the button’s name', () => {
  it('is of the calendars its menu offers, each in a profile’s split its own', async () => {
    const card = await mount([both({ calendars: [ANNA, CLUB] }), ben()]);
    expect($(card, '.legend-button')!.getAttribute('aria-label')).toBe(
      'Calendar filter, 3 calendars',
    );
  });
});

describe('focus on a part of the filter that goes', () => {
  /** Ben's calendar shows to Ben alone, so signing in as someone else takes the filter's reason. */
  const conditions = [{ condition: 'user', users: ['ben'] }];
  const signIn = async (card: Hosted, id: string) => {
    card.hass = { ...card.hass, user: { id } } as typeof card.hass;
    await settle([card]);
  };
  const bare = { reset: false, refresh: false, navigation: false, view_switcher: false };
  const forBen = async (legend: 'menu' | 'chips', toolbar: Record<string, unknown> = {}) => {
    const card = await mount([anna(), ben({ visibility: conditions })], legend, {
      config_version: 8,
      view: 'agenda',
      agenda: { modes: ['list'] },
      toolbar: { show: true, legend, ...bare, ...toolbar },
    });
    await signIn(card, 'ben');
    return card;
  };
  const focused = (card: Hosted) => card.shadowRoot!.activeElement;

  it('goes from a chip to the row’s next control, else to the card itself', async () => {
    const card = await forBen('chips', { overlay: true });
    $(card, '.legend-chip')!.focus();
    await signIn(card, 'mia');
    expect(form(card)).toEqual(NONE);
    expect(focused(card)?.matches('.toolbar-end > button')).toBe(true);
    card.remove();

    const alone = await forBen('chips');
    $(alone, '.legend-chip')!.focus();
    await signIn(alone, 'mia');
    expect(form(alone)).toEqual(NONE);
    expect(focused(alone)?.localName).toBe('ha-card');
    // For this focus alone: it leaves no tab stop behind.
    ($(alone, 'ha-card') as HTMLElement).blur();
    expect($(alone, 'ha-card')!.hasAttribute('tabindex')).toBe(false);
  });

  it('goes from a chip to the first of those left', async () => {
    const mia = { id: 'mia', name: 'Mia', calendars: [CLUB] };
    const card = await mount([anna(), mia, ben({ visibility: conditions })], 'chips');
    await signIn(card, 'ben');
    $(card, '.legend-chip[data-calendar="profile:ben"]')!.focus();
    await signIn(card, 'mia');
    expect((focused(card) as HTMLElement).dataset.calendar).toBe('profile:anna');
  });

  it('stays on a checkbox in the open menu, and goes to another where its row went', async () => {
    const check = (id: string) => `.legend-menu-row[data-calendar="${id}"] .legend-menu-check`;
    for (const [id, after] of [
      ['profile:anna', 'profile:anna'],
      ['profile:ben', 'profile:anna'],
    ]) {
      const card = await forBen('menu');
      await press(card, '.legend-button');
      $(card, check(id))!.focus();
      await signIn(card, 'mia');
      expect($<HTMLDialogElement>(card, '.legend-menu')!.open).toBe(true);
      expect(focused(card)).toBe($(card, check(after)));
      card.remove();
    }
  });
});

describe('one profile’s menu', () => {
  it('hides a calendar on its own and names it alone', async () => {
    const card = await mount([both({ todo_lists: [CHORES] })]);
    await press(card, '.legend-button');
    await press(card, '.legend-menu-row[data-calendar="source:anna/calendar.school"] input');
    expect($(card, '.legend-button')!.getAttribute('aria-label')).toBe('Calendars. Hidden: School');
    const boxes = card.shadowRoot!.querySelectorAll<HTMLInputElement>('.legend-menu-check');
    expect([...boxes].map((box) => box.checked)).toEqual([true, false, true]);
  });
});

describe('a single calendar that is hidden', () => {
  it('keeps the button where it starts hidden, shown or not', async () => {
    const card = await mount([anna({ hidden_by_default: true })], 'chips');
    expect(form(card)).toEqual(BUTTON);
    await press(card, '.legend-button');
    await press(card, '.legend-menu-check');
    expect(hides(card)).toEqual([]);
    $<HTMLDialogElement>(card, '.legend-menu')!.close();
    await settle([card]);
    expect(form(card)).toEqual(BUTTON);
  });

  it('keeps it where this device hid it, until the menu that showed it closes', async () => {
    const before = await mount([anna()]);
    await toggle(before);
    before.remove();

    const card = await mount([anna()]);
    expect([hides(card), form(card)]).toEqual([['profile:anna'], BUTTON]);
    await press(card, '.legend-button');
    const menu = $<HTMLDialogElement>(card, '.legend-menu')!;
    await press(card, '.legend-menu-check');
    expect(hides(card)).toEqual([]);
    expect(menu.open && menu.isConnected).toBe(true);
    $(card, '.legend-button')!.focus();
    menu.close();
    await settle([card]);
    expect(form(card)).toEqual(NONE);
    // A keyboard is not dropped at the start of the page.
    expect(card.shadowRoot!.activeElement?.matches('button, ha-card')).toBe(true);
  });

  it('comes back from the emptied days as well, which take the filter with them', async () => {
    const card = await mount([anna()]);
    await toggle(card);
    const show = $(card, '.calendars-hidden-show')!;
    show.focus();
    show.click();
    await settle([card]);
    expect([hides(card), form(card)]).toEqual([[], NONE]);
    expect(card.shadowRoot!.activeElement).not.toBeNull();
  });

  it('gives Reset something to undo while it is hidden, and nothing else', async () => {
    const card = await mount([anna()], 'menu', {
      config_version: 8,
      view: 'agenda',
      agenda: { modes: ['list'] },
      time_grid: { lanes_switch: false },
      toolbar: { show: true, reset: true, navigation: false, view_switcher: false },
    });
    expect(card._hasResettable).toBe(false);
    await toggle(card);
    expect(card._hasResettable).toBe(true);
    await press(card, '.reset-button');
    expect([hides(card), form(card), card._hasResettable]).toEqual([[], NONE, false]);
  });

  it('is drawn as configured while the card is edited', async () => {
    const card = await mount([anna()]);
    await toggle(card);
    expect(form(card)).toEqual(BUTTON);
    card.editMode = true;
    await settle([card]);
    expect(form(card)).toEqual(NONE);
  });
});
