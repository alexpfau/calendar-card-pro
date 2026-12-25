/**
 * Moving a to-do from its details (spec §12.1, §12.2, §12.4): the List row as a choice where the
 * to-do can move, the draft re-gated by the list chosen, the lines before Save, "Moving…" with
 * Close alone, and how each end shows: the popover closed and the card saying so, editable again
 * where nothing was sent, and read-only otherwise. Drawn on a real card with a fake Home
 * Assistant; the protocol itself is `todo-move.test.ts`'s.
 */

import { describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { pickEventDate } from './helpers/event-date-picker';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  CHORES,
  CHORE_ITEMS,
  DUST,
  ERRANDS,
  INBOX,
  LETTER,
  LIST_CARD,
  MILK,
  REPAIRS,
  SHOPPING,
  adds,
  details,
  key,
  lastPopoverParams,
  lines,
  removes,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { COPY_TIMEOUT } from '../src/todos/move';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

describe('the List row', () => {
  it('is a choice of every other list that can take it, its own first, where the to-do can move', async () => {
    const { root } = await details('d1');
    const choice = choiceAt(root, '.cell.calendar')!;
    expect(choice.trigger.getAttribute('aria-label')).toBe('List, Chores');
    expect(choice.menu.getAttribute('aria-label')).toBe('List');
    expect(
      choice.options.map((option) => [option.dataset.key, option.getAttribute('aria-selected')]),
    ).toEqual([
      [CHORES, 'true'],
      [SHOPPING, 'false'],
      [ERRANDS, 'false'],
      [REPAIRS, 'false'],
      [INBOX, 'false'],
    ]);
    expect(root.querySelector('.todo-move-line')).toBeNull();
  });

  it('offers no list the filter hides (670)', async () => {
    // Each list is hidden with its profile's chip.
    const { root } = await details('d1', { hide: ['profile:errands', 'profile:repairs'] });
    expect(choiceAt(root, '.cell.calendar')!.keys).toEqual([CHORES, SHOPPING, INBOX]);
  });

  it('asks to reopen a completed to-do first, and stays plain for one with no status', async () => {
    const completed = await details('c1', { destination: 'completed' });
    expect(choiceAt(completed.root, '.cell.calendar')).toBeNull();
    expect(lines(completed.root)).toBe('Reopen it to move it to another list.');
    document.body.replaceChildren();
    const none = await details('n1');
    expect(choiceAt(none.root, '.cell.calendar')).toBeNull();
    expect(none.root.querySelector('.todo-move-line')).toBeNull();
  });

  it('stays plain, with no line, under either lock', async () => {
    for (const todos of [{ allow_edit: false }, { allow_delete: false }]) {
      const { root } = await details('d1', { config: { todos } });
      expect(choiceAt(root, '.cell.calendar')).toBeNull();
      expect(text(root.querySelector('.cell.calendar .field-value'))).toBe('Chores');
      expect(root.querySelector('.todo-move-line')).toBeNull();
      document.body.replaceChildren();
    }
  });
});

describe('before Save', () => {
  it('keeps 23:59 on a datetime-only list and renames without writing a due', async () => {
    const item = pushed('r1', 'Fix the porch', { due: '2026-11-22T23:59:59Z' });
    const { at, root, draw, press, type } = await details('r1', {
      source: REPAIRS,
      repairs: [item],
    });
    const due = root.querySelector<HTMLButtonElement>('.todo-due-summary')!;
    const readout = text(due);
    due.click();
    await draw();
    const time = root.querySelector<HTMLInputElement>('input[type="time"]')?.value;
    await type('textarea.title', 'Fix the front porch');
    await press('Save');
    expect(at.fake.calls.map((call) => [call.message.service, call.message.service_data])).toEqual([
      ['update_item', { item: 'r1', rename: 'Fix the front porch' }],
    ]);
    expect(readout).toContain('23:59');
    expect(time).toBe('23:59');
  });

  it('keeps a placeholder’s original instant when choosing a list that requires time', async () => {
    const item = pushed('r1', 'Fix the porch', { due: '2026-11-22T23:59:59Z' });
    const { at, root, pick, press } = await details('r1', { chores: [item] });
    expect(text(root.querySelector('.todo-due-summary'))).not.toContain('23:59');
    await pick(REPAIRS);
    const timeField = root.querySelector('input[type="time"]');
    await press('Save');
    expect(adds(at).map((call) => call.message.service_data)).toEqual([
      { item: 'Fix the porch', due_datetime: '2026-11-22T23:59:59+00:00' },
    ]);
    expect(timeField).toBeNull();
  });

  it('keeps a move’s selected target while it is unavailable and when it returns', async () => {
    const { at, root, pick, listState, draw, button, press } = await details('d1');
    const trigger = choiceAt(root, '.cell.calendar')!.trigger;
    await pick(SHOPPING);
    await listState(SHOPPING, 'unavailable');
    const held = () => choiceAt(root, '.cell.calendar')!;
    expect(held().value).toBe(SHOPPING);
    expect(held().labels[held().keys.indexOf(SHOPPING)]).toBe('Shopping · Unavailable');
    expect(text(trigger.querySelector('.field-value'))).toBe('Shopping · Unavailable');
    expect(button('Save')!.disabled).toBe(true);
    expect(getComputedStyle(button('Save')!).opacity).toBe('0.5');
    await listState(SHOPPING, '2');
    at.fake.push(SHOPPING, []);
    await draw();
    expect(held().trigger).toBe(trigger);
    expect(held().value).toBe(SHOPPING);
    expect(text(trigger.querySelector('.field-value'))).toBe('Shopping');
    expect(getComputedStyle(button('Save')!).opacity).not.toBe('0.5');
    await press('Save');
    expect(adds(at)[0]?.message.target).toEqual({ entity_id: SHOPPING });
  });

  it('says what the list chosen cannot keep, and what a move is, hiding what it drops', async () => {
    const { root, pick } = await details('w1');
    expect(root.querySelector('textarea.notes')).not.toBeNull();
    await pick(SHOPPING);
    expect(lines(root)).toBe(
      "Shopping doesn't keep notes. Shopping doesn't keep dates. Moves it as a new to-do. " +
        "Details Home Assistant doesn't show, such as subtasks, may not carry over.",
    );
    expect(root.querySelector('textarea.notes')).toBeNull();
    expect(root.querySelector('.todo-due-summary')).toBeNull();
    expect(choiceAt(root, '.cell.calendar')!.trigger.getAttribute('aria-describedby')).toBe(
      'todo-move-lines',
    );
    // Back to its own list, everything returns as it was.
    await pick(CHORES);
    expect(root.querySelector('.todo-move-line')).toBeNull();
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe('Twice a week');
  });

  // A step held while a time field has focus belongs to its popover (issue #1123): one ended while
  // its field had focus, which sends no blur, must not hand its step to the next on the card.
  it('lets a popover’s held time step go with it, so the next one steps its own time', async () => {
    const OFF_STEP = pushed('w9', 'Feed the cat', { due: '2026-11-21T18:47:00+00:00' });
    const { card, element, root, draw } = await details('w1', {
      chores: [...CHORE_ITEMS, OFF_STEP],
    });
    const time = () => root.querySelector<HTMLInputElement>('.todo-due input[type="time"]');
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    expect([time()!.value, time()!.getAttribute('step')]).toEqual(['18:30', '300']);
    time()!.dispatchEvent(new Event('focus'));
    // The next to-do opened in the same popover ends this one's session; the field had no blur.
    $(card, `[data-key="${CSS.escape(key(CHORES, 'w9'))}"] .todo-info`)!.click();
    await draw();
    (element as unknown as { showDialog(params: unknown): void }).showDialog(lastPopoverParams());
    await draw();
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    expect([time()!.value, time()!.getAttribute('step')]).toEqual(['18:47', '60']);
  });

  it('keeps a timed due’s day on a list of dates', async () => {
    const { root, pick } = await details('w1');
    await pick(ERRANDS);
    expect(lines(root)).toMatch(/^Errands doesn't keep times\. Moves it as a new to-do\./);
    expect(text(root.querySelector('.todo-due-summary'))).not.toMatch(/18:30/);
  });

  it('starts the time a list requires, as Time does, and a cleared one asks for it', async () => {
    const { at, root, pick, draw, press } = await details('b1');
    await pick(REPAIRS);
    const time = root.querySelector<HTMLInputElement>('input[type="time"]')!;
    expect(time.getAttribute('aria-required')).toBe('true');
    const save = () =>
      [...root.querySelectorAll<HTMLButtonElement>('button')].find(
        (each) => text(each) === 'Save',
      )!;
    // Due on the 22nd, two days from now at 10:00: this hour, on its day, whole and ready to save.
    expect([time.value, time.className]).toEqual(['10:00', 'clock-field']);
    expect(root.querySelector('.todo-required')).toBeNull();
    expect(save().disabled).toBe(false);
    // Cleared by hand, it stays cleared: Save waits, and leaving it says so in the error ink.
    time.value = '';
    time.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await draw();
    expect(save().disabled).toBe(true);
    time.dispatchEvent(new Event('blur'));
    await draw();
    expect(text(root.querySelector('.todo-required.todo-error'))).toBe('Required');
    expect([time.value, time.className]).toEqual(['', 'clock-field todo-blank']);
    // Another list and back starts it again, as a new choice.
    await pick(CHORES);
    await pick(REPAIRS);
    expect(root.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('10:00');
    await press('Save');
    expect(adds(at).map((call) => call.message.service_data)).toEqual([
      { item: 'Bins out', due_datetime: '2026-11-22T10:00:00+00:00' },
    ]);
  });

  it('warns a repeating to-do may stop repeating, on Todoist alone here', async () => {
    const todoist = await details('d1', { entities: { [CHORES]: { platform: 'todoist' } } });
    await todoist.pick(SHOPPING);
    expect(lines(todoist.root)).toMatch(/Chores may stop repeating it\.$/);
    document.body.replaceChildren();
    const local = await details('d1', { entities: { [CHORES]: { platform: 'local_todo' } } });
    await local.pick(SHOPPING);
    expect(lines(local.root)).not.toMatch(/repeating/);
  });
});

describe('a title cleared in its details', () => {
  const footWords = (root: ShadowRoot) =>
    [...root.querySelectorAll('.foot button')].map((each) => text(each));
  const enter = (root: ShadowRoot) =>
    root
      .querySelector('textarea.title')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));

  it('offers Cancel and no Save, and sends nothing on Return, alone, with notes changed, or with a move', async () => {
    const { at, root, draw, pick, type } = await details('w1');
    for (const blank of ['', '   ']) {
      await type('textarea.title', blank);
      expect(footWords(root), JSON.stringify(blank)).toEqual(['Delete', 'Cancel']);
      enter(root);
      await draw();
      expect(root.querySelector('textarea.title'), 'still open').not.toBeNull();
    }
    await type('textarea.notes', 'Once a week');
    expect(footWords(root)).toEqual(['Delete', 'Cancel']);
    enter(root);
    await draw();
    await pick(ERRANDS);
    expect(footWords(root)).toEqual(['Delete', 'Cancel']);
    enter(root);
    await draw();
    expect(at.fake.calls).toEqual([]);
    expect(root.querySelector('textarea.title')).not.toBeNull();
    // A title again, and Save is back with every edit.
    await pick(CHORES);
    await type('textarea.title', 'Water the ferns');
    expect(footWords(root)).toEqual(['Delete', 'Cancel', 'Save']);
    enter(root);
    await draw();
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      expect.objectContaining({ rename: 'Water the ferns', description: 'Once a week' }),
    ]);
  });
});

describe('Save', () => {
  it('moves it with the draft’s edits, says Moving… with Close alone, then closes and says so', async () => {
    const { at, card, root, draw, pick, press } = await details('d1');
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.value = 'Dust the top shelves';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await pick(SHOPPING);
    await press('Save');
    expect(text(root.querySelector('.foot [role="status"]'))).toBe('Moving…');
    expect([...root.querySelectorAll('.foot button')].map((each) => text(each))).toEqual(['Close']);
    expect(root.querySelector('[aria-haspopup="listbox"]:not([disabled]), textarea')).toBeNull();
    // The edit goes to the copy; the source is never updated.
    expect(at.fake.calls.map((call) => [call.message.service, call.message.service_data])).toEqual([
      ['add_item', { item: 'Dust the top shelves' }],
    ]);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the top shelves')]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORE_ITEMS });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item !== DUST),
    );
    await draw();
    // Its own step, not a vanished to-do: no frozen line before it closed.
    expect(root.querySelector('[role="alert"]')).toBeNull();
    // It closes, playing its way out.
    await vi.advanceTimersByTimeAsync(1_000);
    await draw();
    expect(root.querySelector('dialog')!.open).toBe(false);
    expect(text($(card, '.todo-status'))).toBe('Moved to Shopping');
  });

  it('keeps going once closed, and says how it ended in the card', async () => {
    const { at, card, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    await press('Close');
    adds(at)[0].resolve();
    await draw();
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    await draw();
    expect(text($(card, '.todo-status'))).toBe(
      "Shopping didn't confirm a copy. Nothing was deleted from Chores.",
    );
    expect(removes(at)).toEqual([]);
  });

  it('settles read-only with Close where something was sent and nothing moved', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].resolve();
    await draw();
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT);
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe(
      "Shopping didn't confirm a copy. Nothing was deleted from Chores.",
    );
    expect([...root.querySelectorAll('.foot button')].map((each) => text(each))).toEqual(['Close']);
    expect(root.querySelector('[aria-haspopup="listbox"]:not([disabled]), textarea')).toBeNull();
  });

  it('is editable again where nothing was sent, with Home Assistant’s error', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].reject({ code: 'service_validation_error', message: 'Shopping is full' });
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe(
      "Couldn't move it. Nothing changed. Shopping is full",
    );
    expect(choiceAt(root, '.cell.calendar')!.value).toBe(SHOPPING);
    expect(removes(at)).toEqual([]);
    // No longer moving it, the popover freezes as any does once its to-do leaves the list.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item !== DUST),
    );
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe('This to-do is no longer available.');
  });
});

describe('a vanished source (spec §11.3)', () => {
  it('does not freeze the popover moving it: the move’s own line says what happened', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the shelves')]);
    await draw();
    // Gone from Chores before the delete: the move ends without deleting.
    const without = CHORE_ITEMS.filter((item) => item !== DUST);
    at.fake.push(CHORES, without);
    at.fake.reads[0].resolve({ items: without });
    await draw();
    expect([...root.querySelectorAll('[role="alert"]')].map((each) => text(each))).toEqual([
      "It's no longer in Chores. A copy was added to Shopping.",
    ]);
    expect(removes(at)).toEqual([]);
  });
});

describe('what a move draft carries', () => {
  /** The service data of a call. */
  const data = (call: { message: Record<string, unknown> }) =>
    call.message.service_data as Record<string, unknown>;

  it('never edits the to-do where it is once the list chosen can no longer take it', async () => {
    const { at, root, draw, pick, type, button, listState, press } = await details('d1');
    await type('textarea.title', 'Dust the top shelves');
    await pick(SHOPPING);
    await listState(SHOPPING, 'unavailable');
    expect(button('Save')!.disabled).toBe(true);
    const title = root.querySelector('textarea.title')!;
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await draw();
    expect(at.fake.calls).toEqual([]);
    // With no list left to take it, the choice stays, the one chosen marked unavailable.
    for (const list of [ERRANDS, REPAIRS, INBOX]) await listState(list, 'unavailable');
    expect(
      choiceAt(root, '.cell.calendar')!.options.map((option) => [
        option.dataset.key,
        option.getAttribute('aria-disabled') === 'true',
      ]),
    ).toEqual([
      [CHORES, false],
      [SHOPPING, true],
    ]);
    expect(button('Save')!.disabled).toBe(true);
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await draw();
    expect(at.fake.calls).toEqual([]);
    // Its own list again, Save edits it there.
    await pick(CHORES);
    await press('Save');
    expect(at.fake.calls.map((call) => [call.message.service, data(call)])).toEqual([
      ['update_item', { item: 'd1', rename: 'Dust the top shelves' }],
    ]);
  });

  it('carries what the list chosen keeps, though the to-do’s own list updates nothing', async () => {
    const { at, root, pick, type, button, press } = await details('i1', { source: INBOX });
    expect(root.querySelector('textarea.title')).toBeNull();
    await pick(REPAIRS);
    const time = root.querySelector<HTMLInputElement>('input[type="time"]')!;
    expect(time.getAttribute('aria-required')).toBe('true');
    // Started at this hour on its day, so Save is ready before anything is typed.
    expect(time.value).toBe('10:00');
    expect(button('Save')!.disabled).toBe(false);
    await type('input[type="time"]', '09:15');
    expect(button('Save')!.disabled).toBe(false);
    await press('Save');
    expect(adds(at).map(data)).toEqual([
      { item: 'Post the letter', due_datetime: '2026-11-25T09:15:00+00:00' },
    ]);
  });

  it('hides the time a list of dates drops, and brings typed notes and the time back', async () => {
    const { root, draw, pick, type } = await details('w1');
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    expect(root.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('18:30');
    await type('textarea.notes', 'Twice a week, more in summer');
    await pick(ERRANDS);
    expect(root.querySelector('input[type="time"]')).toBeNull();
    await pick(SHOPPING);
    expect(root.querySelector('textarea.notes')).toBeNull();
    await pick(CHORES);
    expect(root.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('18:30');
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe(
      'Twice a week, more in summer',
    );
  });

  it('starts one move however often Save is pressed', async () => {
    const { at, draw, pick, button } = await details('d1');
    await pick(SHOPPING);
    const save = button('Save')!;
    save.click();
    save.click();
    await draw();
    expect(adds(at)).toHaveLength(1);
  });

  it('does not save notes drafted for a move after returning to a list without notes', async () => {
    const { at, root, pick, type, press } = await details('m1', { source: SHOPPING });
    await pick(CHORES);
    await type('textarea.notes', 'For the chores list');
    await pick(SHOPPING);
    expect(root.querySelector('textarea.notes')).toBeNull();
    await type('textarea.title', 'Oat milk');
    await press('Save');
    expect(at.fake.calls.map((call) => [call.message.service, data(call)])).toEqual([
      ['update_item', { item: 'm1', rename: 'Oat milk' }],
    ]);
  });

  it('drops a title and due drafted for a move after returning to a list that updates nothing', async () => {
    const { at, root, draw, pick, type, button } = await details('i1', { source: INBOX });
    await pick(CHORES);
    await type('textarea.title', 'Post both letters');
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    await pickEventDate(
      root.querySelector<HTMLButtonElement>('.todo-due .date-field')!,
      '2026-11-27',
    );
    await draw();
    await pick(INBOX);
    // Inbox takes neither: its own title and due are shown, and there is nothing to save.
    expect(root.querySelector('textarea.title')).toBeNull();
    expect(text(root.querySelector('.cell.title'))).toMatch(/^Post the letter\b/);
    expect(text(root.querySelector('.todo-due-summary'))).toMatch(/25/);
    expect(button('Save')).toBeUndefined();
    expect(at.fake.calls).toEqual([]);
    // Chosen again, the list that takes them brings both back.
    await pick(CHORES);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.title')!.value).toBe(
      'Post both letters',
    );
    expect(root.querySelector<HTMLButtonElement>('.todo-due .date-field')!.value).toBe(
      '2026-11-27',
    );
  });

  /** Gives the card a `hass` where a list supports other features. */
  const features = async (
    opened: Awaited<ReturnType<typeof details>>,
    listId: string,
    mask: number,
  ) => {
    const hass = opened.card.hass!;
    const state = hass.states[listId];
    opened.card.hass = {
      ...hass,
      states: {
        ...hass.states,
        [listId]: { ...state, attributes: { ...state.attributes, supported_features: mask } },
      },
    } as typeof hass;
    await opened.draw();
  };

  it('drops notes drafted for a move on a list that keeps notes but updates nothing', async () => {
    const opened = await details('i1', { source: INBOX });
    const { at, root, pick, type, button } = opened;
    // Inbox keeps notes now, and still updates nothing.
    await features(opened, INBOX, 3 | 64);
    await pick(CHORES);
    await type('textarea.notes', 'Stamps in the drawer');
    await pick(INBOX);
    expect(root.querySelector('.cell.notes')).toBeNull();
    expect(button('Save')).toBeUndefined();
    expect(at.fake.calls).toEqual([]);
  });

  it('keeps notes drafted for a move set aside on a list that updates, once it starts keeping notes', async () => {
    const opened = await details('m1', { source: SHOPPING });
    const { at, root, pick, type, button } = opened;
    await pick(CHORES);
    await type('textarea.notes', 'Oat, not soy');
    await pick(SHOPPING);
    // Shopping keeps notes now.
    await features(opened, SHOPPING, 15 | 64);
    (opened.element as unknown as { requestUpdate(): void }).requestUpdate();
    await opened.draw();
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe('');
    expect(button('Save')).toBeUndefined();
    expect(at.fake.calls).toEqual([]);
  });

  it('sends no part of an edit made where it is once its list stops keeping dates', async () => {
    const opened = await details('w1');
    const { at, root, draw, type, press } = opened;
    await type('textarea.title', 'Water the ferns');
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    await pickEventDate(
      root.querySelector<HTMLButtonElement>('.todo-due .date-field')!,
      '2026-11-24',
    );
    await draw();
    await features(opened, CHORES, 127 - 16 - 32);
    await press('Save');
    expect(at.fake.calls.filter((call) => call.message.service === 'update_item')).toEqual([]);
  });

  it('keeps showing the title it sent while the write is on its way', async () => {
    const opened = await details('d1');
    const { at, root, type, pick, press } = opened;
    await pick(SHOPPING);
    await type('textarea.title', 'Dust the top shelves');
    await pick(CHORES);
    await press('Save');
    expect(at.fake.calls.map((call) => call.message.service)).toEqual(['update_item']);
    await features(opened, CHORES, 127 - 4);
    // Drawn again, as anything that redraws the popover would.
    (opened.element as unknown as { requestUpdate(): void }).requestUpdate();
    await opened.draw();
    expect(text(root.querySelector('.cell.title'))).toMatch(/^Dust the top shelves\b/);
  });

  it('shows the title it moves while moving from a list that updates nothing', async () => {
    const { root, pick, type, press } = await details('i1', { source: INBOX });
    await pick(CHORES);
    await type('textarea.title', 'Post both letters');
    await press('Save');
    expect(text(root.querySelector('.foot [role="status"]'))).toBe('Moving…');
    expect(text(root.querySelector('.cell.title'))).toMatch(/^Post both letters\b/);
  });

  it('keeps a due drafted for a move out of an edit where the to-do’s own list keeps no dates', async () => {
    const dated = pushed('m1', 'Milk', { due: '2026-11-23' });
    const { at, root, draw, pick, type, press } = await details('m1', {
      source: SHOPPING,
      shopping: [dated],
    });
    await pick(CHORES);
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    await pickEventDate(
      root.querySelector<HTMLButtonElement>('.todo-due .date-field')!,
      '2026-11-24',
    );
    await draw();
    await pick(SHOPPING);
    await type('textarea.title', 'Oat milk');
    await press('Save');
    expect(at.fake.calls.map((call) => [call.message.service, data(call)])).toEqual([
      ['update_item', { item: 'm1', rename: 'Oat milk' }],
    ]);
  });

  it('shows the due it sent once a move settles', async () => {
    const { at, root, draw, pick, press } = await details('d1');
    root.querySelector<HTMLButtonElement>('.todo-due-summary')!.click();
    await draw();
    const on = root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!;
    on.checked = true;
    on.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    await draw();
    await pickEventDate(
      root.querySelector<HTMLButtonElement>('.todo-due .date-field')!,
      '2026-12-09',
    );
    await draw();
    await pick(ERRANDS);
    await press('Save');
    expect(adds(at).map(data)).toEqual([{ item: 'Dust the shelves', due_date: '2026-12-09' }]);
    adds(at)[0].resolve();
    await draw();
    at.fake.push(ERRANDS, [pushed('e1', 'Dust the shelves', { due: '2026-12-09' })]);
    await draw();
    at.fake.reads[0].reject({ code: 'unknown_error' });
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe(
      'A copy was added to Errands. Nothing was deleted from Chores.',
    );
    expect(text(root.querySelector('.todo-due-summary'))).not.toMatch(/No date/);
    expect(text(root.querySelector('.todo-due-summary'))).toMatch(/9/);
  });

  it('keeps saying how its move went when its list leaves the card mid-move', async () => {
    const { at, card, root, draw, pick, press } = await details('d1');
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', 'Dust the shelves')]);
    await draw();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna'],
      ...LIST_CARD,
      todo_lists: [SHOPPING, ERRANDS, REPAIRS, INBOX],
    });
    await draw();
    at.fake.reads[0]?.resolve({ items: CHORE_ITEMS });
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe(
      'A copy was added to Shopping. Nothing was deleted from Chores.',
    );
    expect(removes(at)).toEqual([]);
  });
});

/**
 * A to-do that leaves under its details, moved here, hands focus on once they close, where
 * closing found nothing to give it back to (spec §13.3): never to the page.
 */
describe('focus once the details of a moved to-do close', () => {
  /** Moves the to-do to Shopping and lets the details play their way out. */
  const moveAway = async (opened: Awaited<ReturnType<typeof details>>, uid: string) => {
    const { at, draw, pick, press } = opened;
    const item = CHORE_ITEMS.find((each) => each.uid === uid)!;
    await pick(SHOPPING);
    await press('Save');
    adds(at)[0].resolve();
    await draw();
    at.fake.push(SHOPPING, [MILK, pushed('s1', item.summary)]);
    await draw();
    at.fake.reads[0].resolve({ items: CHORE_ITEMS });
    await draw();
    removes(at)[0].resolve();
    await draw();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((each) => each !== item),
    );
    await draw();
    await vi.advanceTimersByTimeAsync(1_000);
    await draw();
    expect(opened.root.querySelector('dialog')!.open).toBe(false);
    expect(text($(opened.card, '.todo-status'))).toBe('Moved to Shopping');
  };

  /** What holds focus in the card, through its shadow root. */
  const focused = (card: Parameters<typeof $>[0]) => card.shadowRoot!.activeElement as HTMLElement;

  it('goes to the next row’s details in the To-dos view', async () => {
    const opened = await details('d1');
    const order = [...opened.card.shadowRoot!.querySelectorAll<HTMLElement>('[data-key]')].map(
      (row) => row.dataset.key,
    );
    await moveAway(opened, 'd1');
    const active = focused(opened.card);
    expect(active?.classList.contains('todo-body')).toBe(true);
    const now = active.closest<HTMLElement>('[data-key]')!.dataset.key;
    expect(order.indexOf(now)).toBe(order.indexOf(key(CHORES, 'd1')) + 1);
  });

  it('goes to the next row’s details in the sidebar', async () => {
    const opened = await details('w1', { within: '.todo-sidebar' });
    await moveAway(opened, 'w1');
    const active = focused(opened.card);
    expect(active?.classList.contains('todo-body')).toBe(true);
    expect(active.closest('.todo-sidebar')).not.toBeNull();
    expect(active.closest('[data-key]')?.getAttribute('data-key')).toBe(key(CHORES, 'b1'));
  });

  it('goes down its day’s chain on the calendar', async () => {
    const opened = await details('w1', {
      within: '.content-container',
      config: { view: 'list' },
    });
    await moveAway(opened, 'w1');
    const active = focused(opened.card);
    // Its day held nothing else: the next day's first.
    expect(active?.classList.contains('todo-body')).toBe(true);
    expect(active.closest('.content-container')).not.toBeNull();
    expect(active.closest('[data-key]')?.getAttribute('data-key')).toBe(key(CHORES, 'b1'));
  });

  it('comes back to its own control on its day where the to-do was only drawn anew', async () => {
    // An Inbox to-do on its day, which nothing redraws, and which a chain would hand focus to.
    const PARCEL = pushed('i2', 'Post the parcel', { due: '2026-11-21' });
    const opened = await details('w1', {
      within: '.content-container',
      config: { view: 'list' },
      inbox: [LETTER, PARCEL],
    });
    const { card, element, draw } = opened;
    const opener = `.content-container [data-key="${CSS.escape(key(CHORES, 'w1'))}"] .todo-body`;
    const before = card.shadowRoot!.querySelector(opener);
    expect(
      card.shadowRoot!.querySelector(`[data-key="${CSS.escape(key(INBOX, 'i2'))}"]`),
    ).not.toBeNull();
    // Chores stops taking updates: its rows can no longer be checked, so each is drawn anew.
    const hass = card.hass!;
    const chores = hass.states[CHORES];
    card.hass = {
      ...hass,
      states: {
        ...hass.states,
        [CHORES]: { ...chores, attributes: { ...chores.attributes, supported_features: 123 } },
      },
    } as typeof hass;
    await draw();
    expect(before?.isConnected).toBe(false);
    (element as unknown as { closeDialog(): boolean }).closeDialog();
    await vi.advanceTimersByTimeAsync(1_000);
    await draw();
    expect(focused(card)).toBe(card.shadowRoot!.querySelector(opener));
  });

  it('never gives focus to an inert copy drawn to be measured, as the Day List’s', async () => {
    const opened = await details('w1', {
      within: '.content-container',
      // Days that are no buttons: a day's own button is where focus goes before the next to-do.
      config: { view: 'list', day_tap_action: { action: 'none' } },
    });
    const { card, element, draw } = opened;
    const cell = card
      .shadowRoot!.querySelector(
        `.content-container [data-key="${CSS.escape(key(CHORES, 'w1'))}"]`,
      )!
      .closest<HTMLElement>('[data-todo-day]')!;
    // A narrow month measures its Day List from such a copy (`renderListStaging`); here the row
    // folds away behind "+N more" while its details are open, and only the copy is left.
    const copy = document.createElement('div');
    copy.setAttribute('inert', '');
    copy.setAttribute('aria-hidden', 'true');
    copy.append(cell.cloneNode(true));
    card.shadowRoot!.querySelector('.content-container')!.append(copy);
    cell.remove();
    (element as unknown as { closeDialog(): boolean }).closeDialog();
    await vi.advanceTimersByTimeAsync(1_000);
    await draw();
    const active = focused(card);
    expect(active?.classList.contains('todo-body')).toBe(true);
    expect(active.closest('[inert]')).toBeNull();
  });
});

// RV1 finding 57: a to-do without a uid is known by its place alone, which the next one takes once
// it goes, so its details must not take on whatever reads there next.
describe('a to-do without a uid (spec §11.3)', () => {
  const STAMPS = pushed(null, 'Buy stamps', { description: 'For the letters' });
  const CALL = pushed(null, 'Call Ben');
  const place = (index: number) => `ord\n${CHORES}\n${index}`;
  const title = (root: ShadowRoot) => text(root.querySelector('#popover-title'));
  const alert = (root: ShadowRoot) => text(root.querySelector('[role="alert"]'));

  it('freezes on itself when it goes and the next one takes its place', async () => {
    const { at, root, draw } = await details('', { chores: [STAMPS, CALL], rowKey: place(0) });
    expect(title(root)).toBe('To-do: Buy stamps');
    expect(alert(root)).toBeUndefined();
    at.fake.push(CHORES, [CALL]);
    await draw();
    expect(alert(root)).toBe('This to-do is no longer available.');
    expect(title(root)).toBe('To-do: Buy stamps');
    expect(text(root.querySelector('.notes'))).toBe('For the letters');
    expect(
      root.querySelector(
        'textarea, [aria-haspopup="listbox"]:not([disabled]), input[type="checkbox"]:not([disabled])',
      ),
    ).toBeNull();
    const words = [...root.querySelectorAll('button')].map((each) => text(each));
    expect(words.filter((each) => each === 'Save' || each === 'Delete')).toEqual([]);
    // It stays frozen when the place holds one that reads as it did again.
    at.fake.push(CHORES, [STAMPS]);
    await draw();
    expect(alert(root)).toBe('This to-do is no longer available.');
  });

  it('stays as it was where nothing changed', async () => {
    const { at, root, draw } = await details('', { chores: [STAMPS, CALL], rowKey: place(0) });
    at.fake.push(CHORES, [{ ...STAMPS }, { ...CALL }]);
    await draw();
    expect(alert(root)).toBeUndefined();
  });

  // Which of two copies went cannot be told, so it might be this one.
  it('freezes where copies that read exactly alike moved, as one before them goes', async () => {
    const { at, root, draw } = await details('', {
      chores: [CALL, STAMPS, { ...STAMPS }],
      rowKey: place(1),
    });
    at.fake.push(CHORES, [STAMPS, { ...STAMPS }]);
    await draw();
    expect(alert(root)).toBe('This to-do is no longer available.');
  });

  it('freezes where a copy that reads exactly alike went or came', async () => {
    for (const after of [
      [{ ...STAMPS }, CALL],
      [STAMPS, { ...STAMPS }, { ...STAMPS }, CALL],
    ]) {
      const { at, root, draw } = await details('', {
        chores: [STAMPS, { ...STAMPS }, CALL],
        rowKey: place(0),
      });
      at.fake.push(CHORES, after);
      await draw();
      expect(alert(root)).toBe('This to-do is no longer available.');
      expect(title(root)).toBe('To-do: Buy stamps');
      document.body.replaceChildren();
    }
  });

  it('freezes on the to-do pressed when it goes before the popover first draws', async () => {
    const { root } = await details('', {
      chores: [STAMPS, CALL],
      rowKey: place(0),
      beforeShow: (at) => at.fake.push(CHORES, [CALL]),
    });
    expect(alert(root)).toBe('This to-do is no longer available.');
    expect(title(root)).toBe('To-do: Buy stamps');
  });
});

describe('a frozen popover (spec §11.3)', () => {
  it('shows and deletes nothing that takes its key later, and lets an asked delete go', async () => {
    const { at, root, draw, press, button } = await details('d1');
    await press('Delete');
    expect(button('Delete item')).toBeDefined();
    // A second item with its uid makes both lose their identity: the popover freezes.
    const other = pushed('d1', 'Dust the car');
    at.fake.push(CHORES, [...CHORE_ITEMS, other]);
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe('This to-do is no longer available.');
    expect(button('Delete item')).toBeUndefined();
    // The other one alone keeps the uid, and with it the popover's key.
    at.fake.push(CHORES, [...CHORE_ITEMS.filter((item) => item !== DUST), other]);
    await draw();
    expect(text(root.querySelector('#popover-title'))).toBe('To-do: Dust the shelves');
    expect(button('Delete')).toBeUndefined();
    expect(removes(at)).toEqual([]);
  });

  it('freezes on a change it never drew, as two arrive between draws', async () => {
    const { at, root, draw, press, button } = await details('d1');
    await press('Delete');
    const other = pushed('d1', 'Dust the car');
    at.fake.push(CHORES, [...CHORE_ITEMS, other]);
    at.fake.push(CHORES, [...CHORE_ITEMS.filter((item) => item !== DUST), other]);
    await draw();
    expect(text(root.querySelector('[role="alert"]'))).toBe('This to-do is no longer available.');
    expect(text(root.querySelector('#popover-title'))).toBe('To-do: Dust the shelves');
    expect(button('Delete item')).toBeUndefined();
    expect(removes(at)).toEqual([]);
  });
});
