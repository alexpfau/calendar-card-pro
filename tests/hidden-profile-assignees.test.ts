/**
 * A profile its own conditions hide from the viewer, with a name of its own, where a to-do's people
 * are chosen, named, filtered or announced (backlog item 953): it is offered nowhere and named
 * nowhere, and a to-do already given to it stays its own through whatever this viewer changes. On a
 * real card, `todos.js` in; only Home Assistant is a fake.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  ANNA,
  CHORES,
  type Card,
  ERRANDS,
  type Home,
  SHOPPING,
  adds,
  details,
  home,
  key,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import type { SearchPanelParams } from '../src/rendering/search-panel';
import { ONLY_UNASSIGNED } from '../src/utils/view-choice';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();
beforeEach(() => localStorage.clear());

const DANA = 'calendar.dana';
const PERSON = 'person.dana';
/** Her name, her color, her picture and her avatar's letters, wherever they could be drawn. */
const HIDDEN = /Dana|#d0a0d0|dana\.png|\bDQ\b/;

/** Dana is shown to Mia alone; Maya links the same Home Assistant person after her. */
const PROFILES = [
  {
    id: 'dana',
    name: 'Dana Quinn',
    person: PERSON,
    color: '#d0a0d0',
    calendars: [DANA],
    visibility: [{ condition: 'user', users: ['mia'] }],
  },
  { id: 'anna', name: 'Anna', avatar: 'initials', calendars: [ANNA], todo_lists: [CHORES] },
  { id: 'ben', name: 'Ben', avatar: 'initials', todo_lists: [ERRANDS] },
  { id: 'maya', name: 'Maya', avatar: 'initials', person: PERSON },
];

const CARD = {
  config_version: 8,
  entities: undefined,
  todo_lists: undefined,
  profiles: PROFILES,
  view: 'agenda',
  views: ['agenda', 'time_grid', 'month', 'todos'],
  toolbar: { show: true, search: true, legend: 'chips' },
  todos: { sidebar_min_rows: 2 },
};

const line = (who: string) => `CCP-META/1: assignee=${who}`;
const TODAY = '2026-11-20';
/** Hers; hers and Ben's; hers as an older build wrote it; and nobody's. */
const VISIT = pushed('v1', 'Book the visit', { due: TODAY, description: line('dana') });
const CAR = pushed('c1', 'Wash the car', { due: TODAY, description: line('dana,ben') });
const OLD = pushed('o1', 'Order the lamp', { due: TODAY, description: line(PERSON) });
const DUST = pushed('d1', 'Dust the shelves', { due: TODAY });
const ITEMS = [VISIT, CAR, OLD, DUST];

const places = (): Home => {
  const at = home();
  Object.assign(at.hass.states, {
    [DANA]: { ...at.hass.states[ANNA], entity_id: DANA, attributes: { friendly_name: 'Dana Q' } },
    [PERSON]: {
      ...at.hass.states[ANNA],
      entity_id: PERSON,
      attributes: { friendly_name: 'Dana Quinn', entity_picture: '/dana.png' },
    },
  });
  return at;
};

const signIn = async (card: Card, id: string) => {
  card.hass = { ...card.hass, user: { id } } as typeof card.hass;
  await settle([card]);
};

/** A card, seen by someone Dana is hidden from. */
async function shown(config: Record<string, unknown> = {}, items: unknown[] = ITEMS) {
  const at = places();
  const card = await mount({ ...CARD, ...config }, at, items);
  return { at, card };
}

const press = async (card: Card, selector: string) => {
  expect($(card, selector), selector).not.toBeNull();
  $(card, selector)!.click();
  await settle([card]);
};

const onChores = async (card: Card) => {
  await press(card, '[data-view="todos"]');
  await press(card, `.todo-rail [data-at="list:${CHORES}"]`);
};

/** Everything a root says or draws of someone. */
const said = (root: ParentNode): string =>
  [
    root.textContent ?? '',
    ...[...root.querySelectorAll('*')].flatMap((element) =>
      ['aria-label', 'title', 'alt', 'aria-description', 'src', 'style', 'data-label'].map((name) =>
        element.getAttribute(name),
      ),
    ),
  ].join(' | ');

const updates = (at: Home) =>
  at.fake.calls
    .filter((call) => call.message.service === 'update_item')
    .map((call) => call.message.service_data);

const row = (card: Card, uid: string) =>
  $(card, `.todo-pane [data-key="${CSS.escape(key(CHORES, uid))}"]`)!;

const words = (card: Card, uid: string) => said(row(card, uid)).replace(/\s+/g, ' ');

/** Opens a to-do's row for editing, as a press on its title does. */
async function edit(card: Card, uid: string): Promise<HTMLElement> {
  row(card, uid)
    .querySelector('.todo-title')!
    .dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  await settle([card]);
  return $(card, '.todo-edit-row')!;
}

const pill = (root: ParentNode) => choiceAt(root, '.todo-picker-assignees')!;

async function pick(card: Card, root: ParentNode, who: string) {
  if (!pill(root).menu.open) pill(root).trigger.click();
  await settle([card]);
  pill(root)
    .options.find((each) => each.dataset.label === who)!
    .dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  await settle([card]);
}

const send = async (card: Card) => {
  $(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
  );
  await settle([card]);
};

const OFFERED = ['None', 'Anna', 'Ben', 'Maya'];

/** The add form at full size on a card in Chores, opened from its add row with a title typed. */
async function addForm(card: Card) {
  const adding = `.todo-pane .todo-add-row[data-list="${CHORES}"]`;
  const field = $<HTMLTextAreaElement>(card, `${adding} .todo-add-field`)!;
  field.focus();
  field.value = 'Buy bulbs';
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle([card]);
  let asked: { dialogTag: string; dialogParams: unknown } | undefined;
  card.addEventListener('show-dialog', (event) => {
    asked = (event as CustomEvent<typeof asked>).detail;
  });
  await press(card, `${adding} .todo-add-info`);
  const form = document.createElement(asked!.dialogTag) as Card & {
    showDialog(params: unknown): void;
  };
  form.hass = card.hass;
  form.showDialog(asked!.dialogParams);
  document.body.append(form);
  const draw = () => settle([form, card]);
  await draw();
  const root = form.shadowRoot!;
  const people = () => choiceAt(root, '.todo-pick[data-pick="assignees"]')!;
  const pickHere = async (who: string) => {
    people()
      .options.find((each) => each.dataset.label === who)!
      .click();
    await draw();
  };
  const add = async () => {
    [...root.querySelectorAll<HTMLButtonElement>('button')]
      .find((each) => text(each) === 'Add')!
      .click();
    await draw();
  };
  people().trigger.click();
  await draw();
  return { root, draw, people, pickHere, add };
}

describe('a named profile hidden from this viewer', () => {
  it('is offered and named to whoever does see it', async () => {
    const { card } = await shown();
    await signIn(card, 'mia');
    await onChores(card);
    expect(words(card, 'v1')).toContain('assigned to Dana Quinn');
    expect(words(card, 'o1')).toContain('assigned to Dana Quinn');
    expect(pill(await edit(card, 'd1')).labels).toEqual([
      'None',
      'Dana Quinn',
      'Anna',
      'Ben',
      'Maya',
    ]);
  });

  it('is not named on a to-do’s row, nor taken for the next profile of her person', async () => {
    const { card } = await shown();
    await onChores(card);
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
    expect(words(card, 'v1')).toContain('not assigned');
    expect(words(card, 'c1')).toContain('assigned to Ben');
    expect(words(card, 'o1')).toContain('not assigned');
    expect(row(card, 'v1').querySelector('.todo-faces')).toBeNull();
    expect(row(card, 'o1').querySelector('.todo-faces')).toBeNull();
  });

  it.each(['agenda', 'time_grid', 'month'])('is not named on a day of %s', async (view) => {
    const { card } = await shown({ view });
    const root = card.shadowRoot!;
    expect(said(root)).toContain('Book the visit');
    expect(said(root)).not.toMatch(HIDDEN);
    await signIn(card, 'mia');
    expect(said(root)).toMatch(HIDDEN);
  });

  it('is not offered in the details, and stays on a to-do given to someone else too', async () => {
    const { at, root, draw, press: button } = await details('v1', { config: CARD, chores: ITEMS });
    const people = () => choiceAt(root, '.todo-pick[data-pick="assignees"]')!;
    people().trigger.click();
    await draw();
    expect(people().labels).toEqual(OFFERED);
    expect(text(root.querySelector('.todo-pick[data-pick="assignees"] .field-value'))).toBe('None');
    expect(said(root)).not.toMatch(HIDDEN);
    people()
      .options.find((each) => each.dataset.label === 'Ben')!
      .click();
    await draw();
    await button('Save');
    expect(updates(at)).toEqual([{ item: 'v1', description: line('ben,dana') }]);
  });

  it('stays on a to-do this viewer moves to another list', async () => {
    const {
      at,
      root,
      pick: list,
      button,
      press: go,
    } = await details('v1', {
      config: CARD,
      chores: ITEMS,
    });
    await list(ERRANDS);
    expect(said(root)).not.toMatch(HIDDEN);
    await go(button('Move') ? 'Move' : 'Save');
    expect(adds(at)[0].message.service_data).toMatchObject({ description: line('dana') });
  });

  it('is not offered in a row edited in place, and stays when someone is picked', async () => {
    const { at, card } = await shown();
    await onChores(card);
    let open = await edit(card, 'c1');
    expect(pill(open).labels).toEqual(OFFERED);
    expect(pill(open).trigger.getAttribute('aria-label')).toBe('Assigned to, Ben');
    await pick(card, open, 'Anna');
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
    await send(card);
    expect(updates(at)).toEqual([{ item: 'c1', description: line('ben,anna,dana') }]);
    // The older name goes back as it stood, never as Maya, who links the same person.
    open = await edit(card, 'o1');
    await pick(card, open, 'Maya');
    await send(card);
    expect(updates(at)[1]).toEqual({ item: 'o1', description: line(`maya,${PERSON}`) });
  });

  it('stays where the conditions show her while the row is still open', async () => {
    const { at, card } = await shown();
    await onChores(card);
    await pick(card, await edit(card, 'c1'), 'Anna');
    await signIn(card, 'mia');
    expect($(card, '.todo-edit-row')).not.toBeNull();
    await send(card);
    expect(updates(at)).toEqual([{ item: 'c1', description: line('ben,anna,dana') }]);
  });

  it('is not offered as a to-do is added', async () => {
    const { card } = await shown();
    await onChores(card);
    const adding = `.todo-pane .todo-add-row[data-list="${CHORES}"]`;
    const field = $<HTMLTextAreaElement>(card, `${adding} .todo-add-field`)!;
    field.focus();
    field.value = 'Buy bulbs';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    const add = $(card, adding)!;
    expect(pill(add).labels).toEqual(OFFERED);
    expect(said(add)).not.toMatch(HIDDEN);
  });

  it('is no choice of the filter, which reads her to-dos as nobody’s', async () => {
    const { card } = await shown();
    const root = card.shadowRoot!;
    const chips = [...root.querySelectorAll<HTMLElement>('.legend-chip')];
    expect(chips.map((chip) => chip.dataset.calendar)).not.toContain('profile:dana');
    expect(root.querySelector('.legend-menu-only[aria-label*="Dana"]')).toBeNull();
    const filter = (card as unknown as { _calendarFilter: { setOnly(key: string | null): void } })
      ._calendarFilter;
    const titles = () =>
      [...root.querySelectorAll('.todo-pane .todo-row[data-key] .todo-title')].map(text);
    await onChores(card);
    filter.setOnly(ONLY_UNASSIGNED);
    await settle([card]);
    expect(titles()).toEqual(['Book the visit', 'Order the lamp', 'Dust the shelves']);
    // Maya's, who links the same person, are not hers.
    filter.setOnly('profile:maya');
    await settle([card]);
    expect(titles()).toEqual([]);
    expect(said(root)).not.toMatch(HIDDEN);
  });

  it('leaves the details open as the conditions hide her, and keeps what None took off', async () => {
    const {
      at,
      card,
      element,
      root,
      draw,
      type,
      press: button,
    } = await details('v1', {
      config: CARD,
      chores: ITEMS,
      beforeShow: () => {},
    });
    const seen = async (id: string) => {
      await signIn(card, id);
      await draw();
    };
    await seen('mia');
    const people = () => choiceAt(root, '.todo-pick[data-pick="assignees"]')!;
    expect(people().labels).toContain('Dana Quinn');
    people().trigger.click();
    await draw();
    people()
      .options.find((each) => each.dataset.label === 'None')!
      .click();
    await draw();
    await seen('ben');
    expect(element.isConnected).toBe(true);
    expect(people().labels).toEqual(OFFERED);
    expect(said(root)).not.toMatch(HIDDEN);
    await type('textarea', 'Book the checkup');
    await button('Save');
    expect(updates(at)).toEqual([{ item: 'v1', rename: 'Book the checkup' }]);
  });

  it('leaves an open add form as the conditions hide her, and is given nothing by it', async () => {
    const { at, card } = await shown();
    await signIn(card, 'mia');
    await onChores(card);
    const { root, draw, people, pickHere, add } = await addForm(card);
    await pickHere('Dana Quinn');
    await pickHere('Ben');
    await signIn(card, 'ben');
    await draw();
    expect(people().labels).toEqual(OFFERED);
    expect(said(root)).not.toMatch(HIDDEN);
    await add();
    expect(adds(at)[0].message.service_data).toMatchObject({
      item: 'Buy bulbs',
      description: line('ben'),
    });
  });

  describe('as a window is resized while the button that sends is held', () => {
    /** Whether the window is wide enough to show her; no listener is told, as none is yet. */
    let wide = true;
    const real = window.matchMedia;
    beforeEach(() => {
      wide = true;
      window.matchMedia = ((query: string) => ({
        ...real.call(window, query),
        media: query,
        matches: query === '(min-width: 1240px)' ? wide : false,
        addEventListener: () => {},
        removeEventListener: () => {},
      })) as typeof window.matchMedia;
      return () => {
        window.matchMedia = real;
      };
    });
    const visibility = [{ condition: 'screen', media_query: '(min-width: 1240px)' }];
    const WIDE = { ...CARD, profiles: [{ ...PROFILES[0], visibility }, ...PROFILES.slice(1)] };

    it('keeps what Save in the details took off, and gives her nothing in a row edited in place', async () => {
      const {
        at,
        card,
        root,
        draw,
        type,
        press: button,
      } = await details('v1', {
        config: WIDE,
        chores: ITEMS,
      });
      const people = () => choiceAt(root, '.todo-pick[data-pick="assignees"]')!;
      expect(people().labels).toContain('Dana Quinn');
      people().trigger.click();
      await draw();
      people().options[0].click();
      await draw();
      await type('textarea', 'Book the checkup');
      wide = false;
      await button('Save');
      expect(updates(at)).toEqual([{ item: 'v1', rename: 'Book the checkup' }]);
      // The card has drawn what it judged for that.
      expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);

      wide = true;
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle([card]);
      const open = await edit(card, 'd1');
      await pick(card, open, 'Dana Quinn');
      await pick(card, open, 'Ben');
      wide = false;
      await send(card);
      expect(updates(at)[1]).toEqual({ item: 'd1', description: line('ben') });
    });

    it('gives her nothing in a to-do added', async () => {
      const { at, card } = await shown(WIDE);
      await onChores(card);
      const adding = `.todo-pane .todo-add-row[data-list="${CHORES}"]`;
      const field = $<HTMLTextAreaElement>(card, `${adding} .todo-add-field`)!;
      field.focus();
      field.value = 'Buy bulbs';
      field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await settle([card]);
      await pick(card, $(card, adding)!, 'Dana Quinn');
      await pick(card, $(card, adding)!, 'Ben');
      // An event's details open meanwhile hear of it with the draw the write asks for.
      const heard = vi.fn();
      (card as unknown as { _openEvents: Set<() => void> })._openEvents.add(heard);
      wide = false;
      await press(card, `${adding} .todo-add-send`);
      expect(adds(at)[0].message.service_data).toMatchObject({ description: line('ben') });
      expect(heard).toHaveBeenCalled();
    });

    it('gives her nothing in a to-do added in the form', async () => {
      const { at, card } = await shown(WIDE);
      await onChores(card);
      const { pickHere, add } = await addForm(card);
      await pickHere('Dana Quinn');
      await pickHere('Ben');
      wide = false;
      await add();
      expect(adds(at)[0].message.service_data).toMatchObject({ description: line('ben') });
    });

    describe('and what it sends still waits its turn', () => {
      /** Reconnects, which has every add wait for its list to answer. */
      const reconnect = (at: Home) => {
        at.fake.emit('disconnected');
        at.fake.emit('ready');
      };
      const narrow = async (card: Card) => {
        wide = false;
        (card as unknown as { requestUpdate(): void }).requestUpdate();
        await settle([card]);
        expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
      };

      it('gives her nothing in a to-do added, in its row or in the form', async () => {
        const { at, card } = await shown(WIDE);
        await onChores(card);
        const adding = `.todo-pane .todo-add-row[data-list="${CHORES}"]`;
        const { pickHere, add } = await addForm(card);
        await pickHere('Dana Quinn');
        await pickHere('Ben');
        const field = $<HTMLTextAreaElement>(card, `${adding} .todo-add-field`)!;
        field.focus();
        field.value = 'Buy soil';
        field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await settle([card]);
        await pick(card, $(card, adding)!, 'Dana Quinn');
        await pick(card, $(card, adding)!, 'Ben');
        reconnect(at);
        await add();
        await press(card, `${adding} .todo-add-send`);
        expect(adds(at)).toHaveLength(0);

        await narrow(card);
        at.fake.push(CHORES, ITEMS);
        await settle([card]);
        expect(adds(at).map((call) => call.message.service_data)).toEqual([
          expect.objectContaining({ item: 'Buy bulbs', description: line('ben') }),
          expect.objectContaining({ item: 'Buy soil', description: line('ben') }),
        ]);
      });

      it('sends nothing the list no longer takes, where she is seen again by then', async () => {
        const { at, card } = await shown(WIDE);
        await onChores(card);
        const adding = `.todo-pane .todo-add-row[data-list="${CHORES}"]`;
        const { pickHere, add } = await addForm(card);
        await pickHere('Dana Quinn');
        const field = $<HTMLTextAreaElement>(card, `${adding} .todo-add-field`)!;
        field.focus();
        field.value = 'Buy soil';
        field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await settle([card]);
        await pick(card, $(card, adding)!, 'Dana Quinn');
        reconnect(at);
        // Hidden as both are sent, which then need no notes.
        wide = false;
        await add();
        await press(card, `${adding} .todo-add-send`);
        const chores = at.hass.states[CHORES];
        const attributes = { ...chores.attributes, supported_features: 127 - 64 };
        card.hass = at.fake.withState(CHORES, { ...chores, attributes }) as typeof card.hass;
        wide = true;
        await settle([card]);
        at.fake.push(CHORES, ITEMS);
        await settle([card]);
        expect(adds(at)).toHaveLength(0);
        expect(text($(card, '.todo-pending-row.todo-failed'))).toContain('Buy soil');
      });

      it.each([
        ['gives her nothing', 'd1', ['Dana Quinn', 'Ben'], 'ben'],
        ['keeps what None took off', 'v1', ['None'], 'dana'],
      ])('%s in a to-do moved', async (_, uid, picks, left) => {
        const opened = await details(uid, { config: WIDE, chores: ITEMS });
        const { at, card, root, draw } = opened;
        const people = () => choiceAt(root, '.todo-pick[data-pick="assignees"]')!;
        people().trigger.click();
        await draw();
        for (const who of picks) {
          people()
            .options.find((each) => each.dataset.label === who)!
            .click();
          await draw();
        }
        await opened.pick(ERRANDS);
        // Another to-do on its way to Errands, which the move waits for.
        await press(card, `.todo-rail [data-at="list:${ERRANDS}"]`);
        const adding = `.todo-pane .todo-add-row[data-list="${ERRANDS}"]`;
        const field = $<HTMLTextAreaElement>(card, `${adding} .todo-add-field`)!;
        field.focus();
        field.value = 'Post the letter';
        field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await settle([card]);
        await press(card, `${adding} .todo-add-send`);
        await opened.press(opened.button('Move') ? 'Move' : 'Save');
        expect(adds(at)).toHaveLength(1);

        await narrow(card);
        adds(at)[0].resolve({});
        at.fake.push(ERRANDS, [pushed('p1', 'Post the letter')]);
        await draw();
        expect(adds(at)[1].message.service_data).toMatchObject({ description: line(left) });
      });
    });
  });

  it('is said to lose its notes where a move would lose a line that is not shown', async () => {
    const lost = [line(PERSON), line('dana'), 'CCP-META/1:'].join('\n');
    const { root, pick: list } = await details('r1', {
      config: {
        ...CARD,
        profiles: [...PROFILES, { id: 'home', name: 'Home', todo_lists: [SHOPPING] }],
      },
      chores: [pushed('r1', 'Keep the receipt', { due: TODAY, description: lost })],
    });
    expect(root.querySelector('.todo-move-line')).toBeNull();
    await list(SHOPPING);
    expect(text(root.querySelector('.todo-move-line'))).toContain("Shopping doesn't keep notes.");
    expect(said(root)).not.toMatch(/dana/i);
  });

  it('is no longer named by what the filter said last', async () => {
    const { card } = await shown();
    await signIn(card, 'mia');
    const filter = (
      card as unknown as {
        _calendarFilter: { setOnly(key: string | null, said?: boolean): void };
      }
    )._calendarFilter;
    const status = () => text($(card, '.legend-status, .legend-menu-status'));
    filter.setOnly('profile:dana', true);
    await settle([card]);
    expect(status()).toBe('Only Dana Quinn shown.');
    await signIn(card, 'ben');
    expect(status()).toBe('');
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
  });

  it('is not named by a search’s results', async () => {
    const { card } = await shown();
    let params: SearchPanelParams | undefined;
    card.addEventListener('show-dialog', (event) => {
      params = (event as CustomEvent<{ dialogParams: SearchPanelParams }>).detail.dialogParams;
    });
    await press(card, '.search-button');
    params!.source.attach({ changed: () => {}, close: () => {} });
    await settle([card]);
    const found = (term: string) =>
      params!.source.find(term).groups.flatMap((group) => group.hits.map((hit) => hit.row));
    expect(found('visit').map((each) => each.title)).toEqual(['Book the visit']);
    const people = ['visit', 'car', 'lamp'].map((term) =>
      found(term).flatMap((each) => each.people?.map((person) => person.name) ?? []),
    );
    expect(people).toEqual([['Anna'], ['Ben'], ['Anna']]);
    expect(found('Dana')).toEqual([]);
  });

  it('is not named by an older line in the notes, which every edit keeps', async () => {
    const older = line(PERSON);
    const receipt = pushed('r1', 'Keep the receipt', {
      due: TODAY,
      description: `Saved in March\n${older}\n${line('ben')}`,
    });
    const {
      at,
      root,
      card,
      type,
      press: button,
    } = await details('r1', {
      config: CARD,
      chores: [receipt],
    });
    const notes = () => root.querySelector<HTMLTextAreaElement>('textarea.notes, .notes textarea');
    const field =
      notes() ?? root.querySelectorAll('textarea')[1] ?? root.querySelector('textarea')!;
    expect(field.value).toBe('Saved in March');
    for (const each of [root, card.shadowRoot!]) {
      expect(said(each)).not.toContain('CCP-META');
      expect(said(each)).not.toMatch(/dana/i);
    }
    let params: SearchPanelParams | undefined;
    card.addEventListener('show-dialog', (event) => {
      params = (event as CustomEvent<{ dialogParams: SearchPanelParams }>).detail.dialogParams;
    });
    await press(card, '.search-button');
    params!.source.attach({ changed: () => {}, close: () => {} });
    await settle([card]);
    expect(params!.source.find('dana').groups).toEqual([]);
    expect(params!.source.find('march').groups).toHaveLength(1);
    field.dataset.test = 'notes';
    await type('[data-test="notes"]', 'Saved in April');
    await button('Save');
    expect(updates(at)).toEqual([
      { item: 'r1', description: `Saved in April\n${older}\n${line('ben')}` },
    ]);
  });

  it('is not named by what another device sends, nor touched by an edit begun before it', async () => {
    const { at, card } = await shown({}, [DUST]);
    await onChores(card);
    at.fake.push(CHORES, [pushed('d1', 'Dust the shelves', { description: line('dana') })]);
    await settle([card]);
    expect(words(card, 'd1')).toContain('not assigned');
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
    await edit(card, 'd1');
    at.fake.push(CHORES, [pushed('d1', 'Dust the shelves', { description: line('dana,ben') })]);
    await settle([card]);
    const field = $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!;
    field.value = 'Dust them all';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await send(card);
    expect(updates(at)).toEqual([{ item: 'd1', rename: 'Dust them all' }]);
  });

  it('is not named as a to-do is checked off, nor changed as that is taken back', async () => {
    const { at, card } = await shown();
    await onChores(card);
    const ring = () => row(card, 'v1').querySelector<HTMLInputElement>('input.todo-ring')!;
    ring().click();
    await settle([card]);
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
    ring().click();
    await settle([card]);
    vi.advanceTimersByTime(20000);
    await settle([card]);
    expect(updates(at)).toEqual([]);
    ring().click();
    await settle([card]);
    vi.advanceTimersByTime(20000);
    await settle([card]);
    expect(updates(at)).toEqual([{ item: 'v1', status: 'completed' }]);
  });

  it('leaves nobody to choose where only one profile is left to see', async () => {
    const [dana, anna] = PROFILES;
    const { card } = await shown({
      profiles: [dana, { ...anna, todo_lists: [CHORES, SHOPPING] }],
    });
    await onChores(card);
    const open = await edit(card, 'v1');
    expect(open.querySelector('.todo-picker-assignees')).toBeNull();
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
  });
});
