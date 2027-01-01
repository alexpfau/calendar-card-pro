import { describe, expect, it, vi } from 'vitest';

import { MotionOwner } from '../src/rendering/motion-ticket';

describe('one motion at a time', () => {
  it('ends the one before, with all it holds, before the next begins', () => {
    const owner = new MotionOwner();
    const said: string[] = [];
    const first = owner.wrap(
      (ticket) => ticket,
      () => said.push('first is over'),
    );
    owner.wrap(
      () => said.push('second begins'),
      () => said.push('second is over'),
    );
    expect(said).toEqual(['first is over', 'second begins']);
    // One that is over ends nothing any more.
    owner.end(first);
    expect(said).toHaveLength(2);
    owner.end(owner.current!);
    expect([said[2], owner.current]).toEqual(['second is over', null]);
  });

  it('keeps nothing of one that did not begin', () => {
    const owner = new MotionOwner();
    const cleanup = vi.fn();
    for (const nothing of [false, null]) owner.wrap(() => nothing, cleanup);
    expect(owner.current).toBeNull();
    expect(cleanup).toHaveBeenCalledTimes(2);
  });
});
