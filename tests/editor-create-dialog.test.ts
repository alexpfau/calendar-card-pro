/**
 * The create dialog's requests (backlog item 821, RD3 §9): an answer from Home Assistant lands on
 * the dialog that asked for it, an icon picked while it waits included, and on no other.
 */

import { describe, expect, it, vi } from 'vitest';

import { mountEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';
import { type CreateResult, create } from '../src/rendering/editor/create-in-ha';

vi.mock('../src/rendering/editor/create-in-ha', async (original) => ({
  ...(await original<typeof import('../src/rendering/editor/create-in-ha')>()),
  create: vi.fn(),
}));

interface Creating {
  readonly kind: 'list' | 'calendar';
  readonly name: string;
  readonly icon: string;
  readonly busy: boolean;
  readonly result?: CreateResult;
  readonly request?: number;
}

/** The dialog's state and its Create, as its controls drive them. */
interface Driven {
  _creating?: Creating;
  _runCreate(): Promise<void>;
}

/** A Home Assistant answer the test hands over when it chooses. */
function pending(): { promise: Promise<CreateResult>; answer(result: CreateResult): void } {
  let answer!: (result: CreateResult) => void;
  const promise = new Promise<CreateResult>((resolve) => (answer = resolve));
  return { promise, answer };
}

const CARD = {
  config_version: Config.CURRENT_CONFIG_VERSION,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};

describe('the create dialog’s requests', () => {
  it('finishes the request an icon was picked during', async () => {
    const editor = await mountEditor(CARD);
    const driven = editor as unknown as Driven;
    const ha = pending();
    vi.mocked(create).mockReturnValue(ha.promise);
    driven._creating = { kind: 'list', name: 'Chores', icon: '', busy: false };
    const run = driven._runCreate();
    expect(driven._creating?.busy).toBe(true);
    driven._creating = { ...driven._creating!, icon: 'mdi:broom' };
    ha.answer({ kind: 'created', entity: 'todo.chores' });
    await run;
    // Used, so the dialog closed: it is not left waiting.
    expect(driven._creating).toBeUndefined();
  });

  it('leaves a dialog opened after it alone', async () => {
    const editor = await mountEditor(CARD);
    const driven = editor as unknown as Driven;
    const ha = pending();
    vi.mocked(create).mockReturnValue(ha.promise);
    driven._creating = { kind: 'list', name: 'Groceries', icon: '', busy: false };
    const run = driven._runCreate();
    driven._creating = undefined;
    const trips: Creating = { kind: 'calendar', name: 'Trips', icon: '', busy: false };
    driven._creating = trips;
    ha.answer({ kind: 'created', entity: 'todo.groceries' });
    await run;
    expect(driven._creating).toEqual(trips);
  });
});
