import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Endpoint, MotionOwner, type MotionResources } from '../src/rendering/motion-ticket';

const year: Endpoint = { route: 'year', key: '2027', layout: 'wide' };
const month: Endpoint = { route: 'month', key: '2027-02', layout: 'wide' };
const day: Endpoint = { route: 'day', key: '2027-02-02', layout: 'wide' };
const fresh = () => 'fresh' as const;
const reverse = () => 'reverse' as const;

function effect() {
  let settle!: (animation: Animation) => void;
  let fail!: (reason: Error) => void;
  const finished = new Promise<Animation>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  const animation = {
    finished,
    cancel: vi.fn(),
    reverse: vi.fn(),
  };
  return {
    animation,
    finish: async () => {
      settle({} as Animation);
      await Promise.resolve();
      await Promise.resolve();
    },
    fail: () => fail(new Error('effect canceled')),
  };
}

describe('one motion owner', () => {
  let owner: MotionOwner;
  const update = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    update.mockClear();
    owner = new MotionOwner(update);
  });

  afterEach(() => {
    if (owner.current) owner.cancel(owner.current, 'disconnect');
    owner.dropDetached();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not let a Year callback end a newer Month–Day picture or swipe', async () => {
    const releaseYear = vi.fn();
    const releaseDay = vi.fn();
    const releaseSwipe = vi.fn();
    const a = owner.admit('year-month', 1, year, month, fresh, { release: releaseYear }).ticket;
    const old = effect();
    owner.play(a, () => [old]);
    const b = owner.admit('month-day', 2, month, day, fresh, { release: releaseDay }).ticket;
    await old.finish();
    owner.land(a, 'deadline');
    owner.land(a, 'layout');
    owner.cancel(a, 'edit');
    expect(releaseYear).toHaveBeenCalledExactlyOnceWith(a);
    expect(releaseDay).not.toHaveBeenCalled();
    expect(owner.current).toBe(b);

    const swipe = owner.wrap((ticket) => ticket, releaseSwipe);
    owner.land(b, 'user');
    owner.land(b, 'layout');
    owner.complete(b);
    owner.end(a);
    owner.end(b);
    await vi.advanceTimersByTimeAsync(1500);
    expect(releaseDay).toHaveBeenCalledExactlyOnceWith(b);
    expect(releaseSwipe).not.toHaveBeenCalled();
    expect(owner.current).toBe(swipe);
  });

  it('keeps a native admission owned through the deferred draw', async () => {
    const release = vi.fn();
    const request = vi.fn();
    const { ticket } = owner.admit('month-day', 1, month, day, () => 'land', {
      release,
      requestLanding: request,
    });
    expect(ticket.step).toBe('motion');
    expect(ticket.state).toBe('landing');
    expect(request).toHaveBeenCalledExactlyOnceWith(ticket);
    await vi.advanceTimersByTimeAsync(16);
    expect(release).not.toHaveBeenCalled();
    expect(owner.current).toBe(ticket);
    owner.landingDrawn(ticket);
    expect(release).toHaveBeenCalledExactlyOnceWith(ticket);
  });

  it.each(['commit', 'guard', 'disconnect'] as const)(
    'keeps the stopped picture until %s and restores the reused or detached node',
    async (exit) => {
      const node = document.createElement('div');
      document.body.append(node);
      node.style.setProperty('opacity', '0.9', 'important');
      const readStyle = getComputedStyle(node);
      vi.spyOn(readStyle, 'getPropertyValue').mockImplementation((name) =>
        name === 'transform' ? 'translateY(45px)' : '0.4',
      );
      vi.spyOn(window, 'getComputedStyle').mockReturnValue(readStyle);
      const release = vi.fn();
      const landing = vi.fn();
      const moving = effect();
      const { ticket } = owner.admit('month-day', 1, month, day, fresh, {
        release,
        requestLanding: landing,
      });
      owner.play(ticket, () => [{ ...moving, target: node, live: true }]);
      await vi.advanceTimersByTimeAsync(119);
      expect(moving.animation.cancel).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(ticket.landReason).toBe('deadline');
      expect(moving.animation.cancel).toHaveBeenCalledOnce();
      expect(node.style.transform).toBe('translateY(45px)');
      expect(node.style.opacity).toBe('0.4');
      expect(landing).toHaveBeenCalledExactlyOnceWith(ticket);
      expect(release).not.toHaveBeenCalled();
      if (exit === 'commit') owner.landingDrawn(ticket);
      if (exit === 'disconnect') {
        node.remove();
        owner.cancel(ticket, 'disconnect');
        document.body.append(node);
      }
      if (exit === 'guard') {
        await vi.advanceTimersByTimeAsync(999);
        expect(owner.current).toBe(ticket);
        await vi.advanceTimersByTimeAsync(1);
      }
      expect(release).toHaveBeenCalledExactlyOnceWith(ticket);
      expect(owner.current).toBeNull();
      expect(node.style.transform).toBe('');
      expect(node.style.opacity).toBe('0.9');
      expect(node.style.getPropertyPriority('opacity')).toBe('important');
      expect(update).toHaveBeenCalledTimes(exit === 'guard' ? 1 : 0);
      node.remove();
    },
  );

  it('keeps a clip an effect gave with the frozen pose until the landing is drawn', () => {
    // A scroller's range, as a browser reads it: what stands translated in the group reaches it
    // unless the group clips.
    const area = document.createElement('div');
    const group = document.createElement('div');
    const hours = document.createElement('div');
    group.append(hours);
    area.append(group);
    document.body.append(area);
    Object.defineProperty(area, 'scrollHeight', {
      get: () => (group.style.overflowY === 'clip' ? 400 : 400 + (hours.style.transform ? 132 : 0)),
    });
    const playing = new Map<Element, Record<string, string>>([
      [group, { transform: 'none', opacity: '0.6', 'overflow-y': 'clip' }],
      [hours, { transform: 'translateY(132px)', opacity: '1', 'overflow-y': 'visible' }],
    ]);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (node) =>
        ({
          getPropertyValue: (name: string) => playing.get(node as Element)?.[name] ?? '',
        }) as CSSStyleDeclaration,
    );
    const { ticket } = owner.admit('month-day', 1, month, day, fresh, {});
    owner.play(ticket, () => [
      { ...effect(), target: group, live: true },
      { ...effect(), target: hours, live: true },
    ]);
    owner.land(ticket, 'user');
    // Between the landing and its drawn commit, where the Day pins and places its hours.
    expect(hours.style.transform).toBe('translateY(132px)');
    expect(area.scrollHeight).toBe(400);
    owner.landingDrawn(ticket);
    expect(group.style.overflowY).toBe('');
    expect(hours.style.transform).toBe('');
    expect(area.scrollHeight).toBe(400);
    area.remove();
  });

  it.each(['effects', 'endpoint', 'neither'] as const)(
    'keeps and reverses the live cohort when %s reaches its gate first',
    async (first) => {
      const complete = vi.fn();
      const transfer = vi.fn();
      const resources = { complete, transfer };
      const moving = effect();
      const reversed = effect();
      let finished = moving.animation.finished;
      const animation = {
        ...moving.animation,
        get finished() {
          return finished;
        },
        reverse: vi.fn(() => {
          finished = reversed.animation.finished;
        }),
      };
      const old = owner.admit('year-month', 1, year, month, fresh, resources).ticket;
      owner.play(old, () => [{ animation }]);
      await vi.advanceTimersByTimeAsync(80);
      const next = owner.admit('year-month', 1, month, year, reverse, resources).ticket;
      expect(old.state).toBe('done');
      expect(animation.reverse).toHaveBeenCalledOnce();
      expect(transfer).toHaveBeenCalledExactlyOnceWith(old, next, 'keep');
      expect(moving.animation.cancel).not.toHaveBeenCalled();
      if (first === 'neither') {
        await vi.advanceTimersByTimeAsync(119);
        expect(next.state).toBe('playing');
        await vi.advanceTimersByTimeAsync(1);
        expect(next.landReason).toBe('deadline');
        return;
      }
      if (first === 'effects') {
        await reversed.finish();
        expect(complete).not.toHaveBeenCalled();
        owner.ready(next);
      } else {
        owner.ready(next);
        await moving.finish();
        await vi.advanceTimersByTimeAsync(121);
        expect(next.state).toBe('playing');
        expect(complete).not.toHaveBeenCalled();
        await reversed.finish();
      }
      expect(complete).toHaveBeenCalledExactlyOnceWith(next);
      expect(owner.current).toBeNull();
    },
  );

  it.each([
    ['at the start', 0, 1, false],
    ['before its clock resolves', null, 1, false],
    ['at the end of a reversed run', 300, -1, false],
    ['mid-flight', 150, 1, true],
  ] as const)('turns a kept cohort %s without rewinding it', (_, time, rate, reverses) => {
    const moving = effect();
    const animation = {
      ...moving.animation,
      currentTime: time as number | null,
      playbackRate: rate as number,
      effect: { getComputedTiming: () => ({ endTime: 300 }) },
    };
    const old = owner.admit('year-month', 1, year, month, fresh, {}).ticket;
    owner.play(old, () => [{ animation: animation as unknown as Animation }]);
    owner.admit('year-month', 1, month, year, reverse, {});
    expect(animation.reverse).toHaveBeenCalledTimes(reverses ? 1 : 0);
    expect(animation.playbackRate).toBe(reverses ? rate : -rate);
    expect(animation.currentTime).toBe(time);
  });

  it('freezes before canceling and restores the original ledger after the new effects finish', async () => {
    const node = document.createElement('div');
    node.style.transform = 'translateY(5px)';
    const oldEffect = effect();
    const start = vi.fn(effect);
    const play = () => [start()];
    const complete = vi.fn();
    const transfer = vi.fn<NonNullable<MotionResources['transfer']>>((from, to, mode) => {
      expect(owner.current).toBe(to);
      expect(from.state).toBe('playing');
      expect(mode).toBe('freeze');
      expect(oldEffect.animation.cancel).not.toHaveBeenCalled();
      expect(getComputedStyle(node).getPropertyValue('transform')).toBe('translateY(25px)');
    });
    const old = owner.admit('month-day', 1, month, day, fresh, { transfer }).ticket;
    owner.play(old, () => [{ ...oldEffect, target: node, live: true }]);
    node.style.transform = 'translateY(25px)';
    oldEffect.animation.cancel.mockImplementation(() => {
      expect(node.style.transform).toBe('translateY(25px)');
      oldEffect.fail();
    });
    // The test changes the painted style through the sampler, not the original inline ledger.
    const style = getComputedStyle(node);
    vi.spyOn(style, 'getPropertyValue').mockImplementation(() => 'translateY(25px)');
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(style);
    node.style.transform = 'translateY(5px)';
    const next = owner.admit('month-day', 1, day, month, reverse, { complete }).ticket;
    expect(transfer).toHaveBeenCalledExactlyOnceWith(old, next, 'freeze');
    owner.play(next, play);
    expect(start).not.toHaveBeenCalled();
    expect(next.state).toBe('frozen');
    await Promise.resolve();
    owner.ready(next);
    expect(complete).not.toHaveBeenCalled();
    owner.play(next, play);
    expect(start).toHaveBeenCalledOnce();
    await start.mock.results[0].value.finish();
    expect(complete).toHaveBeenCalledExactlyOnceWith(next);
    expect(node.style.transform).toBe('translateY(5px)');
  });

  it('cancels the cohort if its factory retires the ticket before returning it', () => {
    const moving = effect();
    moving.animation.cancel.mockImplementationOnce(moving.fail);
    const ticket = owner.admit('month-day', 1, month, day, fresh, {}).ticket;
    owner.play(ticket, () => {
      owner.cancel(ticket, 'disconnect');
      return [moving];
    });
    expect(moving.animation.cancel).toHaveBeenCalledOnce();
    expect(owner.current).toBeNull();
  });

  it.each(['admit', 'disconnect'] as const)('drops a detached holder on %s', async (exit) => {
    const drop = vi.fn();
    const resources: MotionResources = { land: () => drop };
    const { ticket } = owner.admit('month-day', 1, month, day, fresh, resources);
    await vi.advanceTimersByTimeAsync(120);
    owner.landingDrawn(ticket);
    expect(owner.current).toBeNull();
    expect(drop).not.toHaveBeenCalled();
    if (exit === 'admit') owner.admit('year-month', 2, year, month, fresh, {});
    else owner.dropDetached();
    expect(drop).toHaveBeenCalledOnce();
  });

  it("keeps a detached holder when another's drop asks, and lets its own clear it", async () => {
    const drop = vi.fn();
    const { ticket } = owner.admit('month-day', 1, month, day, fresh, { land: () => drop });
    await vi.advanceTimersByTimeAsync(120);
    owner.landingDrawn(ticket);
    owner.dropDetached(() => undefined);
    expect(drop).not.toHaveBeenCalled();
    owner.dropDetached(drop);
    expect(drop).toHaveBeenCalledOnce();
    owner.dropDetached();
    expect(drop).toHaveBeenCalledOnce();
  });
});
