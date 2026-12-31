import { describe, expect, it, vi } from 'vitest';

import { MotionOwner, type MotionTicket } from '../src/rendering/motion-ticket';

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

  it('keeps nothing of one that did not begin, and still counts it', () => {
    const owner = new MotionOwner();
    const cleanup = vi.fn();
    for (const nothing of [false, null]) owner.wrap(() => nothing, cleanup);
    expect([owner.current, owner.revision]).toEqual([null, 2]);
    expect(cleanup).toHaveBeenCalledTimes(2);
  });

  it('asks what plays before that ends', () => {
    const owner = new MotionOwner();
    let isOpening = true;
    owner.wrap(
      (ticket) => ticket,
      () => (isOpening = false),
    );
    const next: MotionTicket = owner.wrap(
      (ticket) => ticket,
      () => {},
      () => isOpening,
    );
    expect(next.consumeWithoutMotion).toBe(true);
  });
});
