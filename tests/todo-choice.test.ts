/**
 * The to-do choice store (`src/utils/todo-choice.ts`, spec §8.8): what a device chose for a card's
 * to-dos, in a key of its own beside the legacy `calendar_card_pro_view_choice`, which it never
 * touches.
 */

import { describe, expect, it } from 'vitest';

import { memoryStorage } from './memory-storage';
import { TODO_CHOICE_MEMBERS } from '../src/todos/choice';
import {
  MAX_TODO_CHOICES,
  TODO_CHOICE_STORAGE_KEY,
  readTodoChoice,
  writeTodoChoice,
} from '../src/utils/todo-choice';
import { VIEW_CHOICE_STORAGE_KEY, writeViewChoice } from '../src/utils/view-choice';

const stored = (storage: Storage) =>
  JSON.parse(storage.getItem(TODO_CHOICE_STORAGE_KEY) ?? 'null') as {
    version: number;
    choices: Record<string, Record<string, unknown>>;
  } | null;

describe('the to-do choice store', () => {
  it('reads nothing where nothing is stored, and what was written where it was', () => {
    const storage = memoryStorage();
    expect(readTodoChoice('card', storage, TODO_CHOICE_MEMBERS)).toEqual({});
    expect(writeTodoChoice('card', { surface: 'todos', destination: 'all' }, storage, 10)).toBe(
      true,
    );
    expect(readTodoChoice('card', storage, TODO_CHOICE_MEMBERS)).toEqual({
      surface: 'todos',
      destination: 'all',
    });
    expect(stored(storage)).toEqual({
      version: 1,
      choices: { card: { surface: 'todos', destination: 'all', at: 10 } },
    });
  });

  it('changes the members a choice names together, keeps the rest, and forgets undefined', () => {
    const storage = memoryStorage();
    writeTodoChoice(
      'card',
      { surface: 'todos', sidebarOpen: true, hiddenLists: ['todo.a'] },
      storage,
      1,
    );
    writeTodoChoice('card', { surface: 'calendar', sidebarOpen: undefined }, storage, 2);
    expect(readTodoChoice('card', storage, TODO_CHOICE_MEMBERS)).toEqual({
      surface: 'calendar',
      hiddenLists: ['todo.a'],
    });
  });

  it('forgets a card’s entry on Reset, and the key once no entry is left', () => {
    const storage = memoryStorage();
    writeTodoChoice(
      'anna',
      { destination: 'all', listSorts: { 'todo.chores': 'custom' } },
      storage,
      1,
    );
    expect(readTodoChoice('anna', storage)).toEqual({});
    expect(readTodoChoice('anna', storage, TODO_CHOICE_MEMBERS)).toEqual({
      destination: 'all',
      listSorts: { 'todo.chores': 'custom' },
    });
    writeTodoChoice('ben', { add: 'todo' }, storage, 2);
    writeTodoChoice('anna', null, storage, 3);
    expect(Object.keys(stored(storage)!.choices)).toEqual(['ben']);
    writeTodoChoice('ben', { add: undefined }, storage, 4);
    expect(storage.getItem(TODO_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it(`keeps the newest ${MAX_TODO_CHOICES} entries`, () => {
    const storage = memoryStorage();
    for (let at = 0; at <= MAX_TODO_CHOICES; at += 1) {
      writeTodoChoice(`card-${at}`, { surface: 'todos' }, storage, at);
    }
    const kept = Object.keys(stored(storage)!.choices);
    expect(kept).toHaveLength(MAX_TODO_CHOICES);
    expect(kept).not.toContain('card-0');
    expect(kept[0]).toBe(`card-${MAX_TODO_CHOICES}`);
  });

  it('reads only the members it knows and finds valid, and keeps every other one it holds', () => {
    const storage = memoryStorage();
    storage.setItem(
      TODO_CHOICE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        choices: {
          card: {
            surface: 'drawer',
            sidebarMode: 'today',
            hiddenLists: ['todo.a', 7],
            laterMember: { kept: true },
            // An earlier build's rail, now the sidebar's state too: kept, never read.
            railOpen: false,
            at: 5,
          },
        },
      }),
    );
    expect(readTodoChoice('card', storage, TODO_CHOICE_MEMBERS)).toEqual({ sidebarMode: 'today' });
    writeTodoChoice('card', { destination: 'today' }, storage, 6);
    expect(stored(storage)!.choices.card).toEqual({
      surface: 'drawer',
      sidebarMode: 'today',
      hiddenLists: ['todo.a', 7],
      laterMember: { kept: true },
      railOpen: false,
      destination: 'today',
      at: 6,
    });
  });

  it.each([
    [
      'another version',
      JSON.stringify({ version: 2, choices: { card: { surface: 'todos', at: 1 } } }),
    ],
    ['text that is no JSON', '{"version":1,'],
    ['JSON of another shape', JSON.stringify(['todos'])],
  ])('leaves %s as it is rather than writing over it', (_name, text) => {
    const storage = memoryStorage();
    storage.setItem(TODO_CHOICE_STORAGE_KEY, text);
    expect(readTodoChoice('card', storage, TODO_CHOICE_MEMBERS)).toEqual({});
    expect(writeTodoChoice('card', { surface: 'todos' }, storage, 2)).toBe(false);
    expect(storage.getItem(TODO_CHOICE_STORAGE_KEY)).toBe(text);
  });

  it('reads only the card’s own members by default, the rest being todos.js’s', () => {
    const storage = memoryStorage();
    writeTodoChoice(
      'card',
      {
        surface: 'todos',
        sidebarOpen: false,
        hiddenLists: ['todo.a'],
        destination: 'all',
        add: 'todo',
      },
      storage,
      1,
    );
    expect(readTodoChoice('card', storage)).toEqual({
      surface: 'todos',
      sidebarOpen: false,
      hiddenLists: ['todo.a'],
    });
  });

  it('answers false where storage refuses, and where there is none', () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(writeTodoChoice('card', { surface: 'todos' }, refusing, 1)).toBe(false);
    expect(writeTodoChoice('card', { surface: 'todos' }, null, 1)).toBe(false);
    expect(readTodoChoice('card', null, TODO_CHOICE_MEMBERS)).toEqual({});
  });

  it('never touches the legacy key, a full map of fifty included', () => {
    const storage = memoryStorage();
    for (let at = 0; at < 50; at += 1) writeViewChoice(`other-${at}`, 'month', storage, at);
    const legacy = storage.getItem(VIEW_CHOICE_STORAGE_KEY);
    writeTodoChoice('card', { surface: 'todos', hiddenLists: ['todo.a'] }, storage, 99);
    writeTodoChoice('card', null, storage, 100);
    readTodoChoice('card', storage, TODO_CHOICE_MEMBERS);
    expect(storage.getItem(VIEW_CHOICE_STORAGE_KEY)).toBe(legacy);
  });
});
