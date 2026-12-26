/**
 * Creating a Local To-do list or a Local Calendar from the editor (backlog item 821, RD3 §9),
 * against a fake of Home Assistant's config flow and entity registry.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  type CreateApi,
  create,
  isAdmin,
  likelyEntity,
} from '../src/rendering/editor/create-in-ha';

interface Call {
  readonly how: string;
  readonly path?: string;
  readonly body?: unknown;
}

/** A fake Home Assistant: the step it answers with, and the registry it lists over time. */
function fakeHa(options: {
  readonly step: Record<string, unknown>;
  readonly start?: Record<string, unknown>;
  readonly registry?: ReadonlyArray<ReadonlyArray<Record<string, unknown>>>;
  readonly iconFails?: boolean;
}) {
  const calls: Call[] = [];
  let listed = 0;
  const api: CreateApi = {
    callApi: vi.fn(async (method: string, path: string, body?: unknown) => {
      calls.push({ how: method, path, body });
      if (method === 'POST' && path === 'config/config_entries/flow') {
        return (options.start ?? { flow_id: 'f1', type: 'form', step_id: 'user' }) as never;
      }
      if (method === 'POST') return options.step as never;
      return {} as never;
    }),
    callWS: vi.fn(async (message: Record<string, unknown>) => {
      calls.push({ how: String(message.type), body: message });
      if (message.type === 'config/entity_registry/update' && options.iconFails) {
        throw { body: { message: 'nope' } };
      }
      const pages = options.registry ?? [[]];
      return pages[Math.min(listed++, pages.length - 1)] as never;
    }),
  };
  return { api, calls };
}

describe('creating in Home Assistant', () => {
  it('runs the Local To-do flow, waits for the entity, and sets its icon', async () => {
    const { api, calls } = fakeHa({
      step: { type: 'create_entry', result: { entry_id: 'e1' } },
      registry: [[], [{ entity_id: 'todo.family_chores', config_entry_id: 'e1' }]],
    });
    const result = await create(api, 'list', '  Family Chores ', {
      icon: 'mdi:broom',
      everyMs: 1,
    });
    expect(result).toEqual({ kind: 'created', entity: 'todo.family_chores' });
    expect(calls[0]).toEqual({
      how: 'POST',
      path: 'config/config_entries/flow',
      body: { handler: 'local_todo', show_advanced_options: false },
    });
    expect(calls[1]).toEqual({
      how: 'POST',
      path: 'config/config_entries/flow/f1',
      body: { todo_list_name: 'Family Chores' },
    });
    expect(calls[calls.length - 1]?.body).toEqual({
      type: 'config/entity_registry/update',
      entity_id: 'todo.family_chores',
      icon: 'mdi:broom',
    });
    // A finished flow is not deleted.
    expect(calls.some((call) => call.how === 'DELETE')).toBe(false);
  });

  it('asks Local Calendar for an empty calendar', async () => {
    const { api, calls } = fakeHa({
      step: { type: 'create_entry', result: { entry_id: 'e2' } },
      registry: [[{ entity_id: 'calendar.cafe_shifts', config_entry_id: 'e2' }]],
    });
    expect(await create(api, 'calendar', 'Café Shifts')).toEqual({
      kind: 'created',
      entity: 'calendar.cafe_shifts',
    });
    expect(calls[0].body).toEqual({ handler: 'local_calendar', show_advanced_options: false });
    expect(calls[1].body).toEqual({ calendar_name: 'Café Shifts', import: 'create_empty' });
  });

  it('names the list Home Assistant already has under that name', async () => {
    const { api } = fakeHa({
      step: { type: 'abort', reason: 'already_configured' },
      registry: [
        [
          { entity_id: 'todo.shopping', platform: 'shopping_list' },
          { entity_id: 'todo.family', platform: 'local_todo', original_name: 'Family' },
        ],
      ],
    });
    expect(await create(api, 'list', 'Family')).toEqual({ kind: 'exists', entity: 'todo.family' });
  });

  it('keeps a list made when its icon could not be set', async () => {
    const { api } = fakeHa({
      step: { type: 'create_entry', result: { entry_id: 'e1' } },
      registry: [[{ entity_id: 'todo.chores', config_entry_id: 'e1' }]],
      iconFails: true,
    });
    expect(await create(api, 'list', 'Chores', { icon: 'mdi:broom' })).toEqual({
      kind: 'created',
      entity: 'todo.chores',
      iconFailed: true,
    });
  });

  it('says a creation is slow rather than failed when the entity takes too long', async () => {
    const { api } = fakeHa({
      step: { type: 'create_entry', result: { entry_id: 'e1' } },
      registry: [[]],
    });
    expect(await create(api, 'list', 'Chores', { waitMs: 5, everyMs: 1 })).toEqual({
      kind: 'slow',
    });
  });

  it('reports a refusal with Home Assistant’s words, and closes the flow it opened', async () => {
    const { api, calls } = fakeHa({ step: { type: 'form', errors: { base: 'invalid_name' } } });
    expect(await create(api, 'list', 'Chores')).toEqual({
      kind: 'failed',
      message: 'invalid_name',
    });
    expect(calls[calls.length - 1]).toEqual({
      how: 'DELETE',
      path: 'config/config_entries/flow/f1',
      body: undefined,
    });
  });

  it('makes nothing for a blank name', async () => {
    const { api, calls } = fakeHa({ step: {} });
    expect((await create(api, 'list', '   ')).kind).toBe('failed');
    expect(calls).toEqual([]);
  });

  it('reads an administrator from Home Assistant’s user', () => {
    expect(isAdmin({ user: { is_admin: true } })).toBe(true);
    expect(isAdmin({ user: { is_admin: false } })).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });

  it('shows the entity id a name will most likely take', () => {
    expect(likelyEntity('list', 'Family Chores')).toBe('todo.family_chores');
    expect(likelyEntity('calendar', 'Café Shifts!')).toBe('calendar.cafe_shifts');
    expect(likelyEntity('list', '日本')).toBeUndefined();
  });
});
