import { afterEach, describe, expect, it, vi } from 'vitest';

import { captureMonthDayMonth } from '../src/rendering/month-day-ink';
import type { DayMotionPicture, DayMotionSurface } from '../src/rendering/month-day-motion';
import { prepareDayShot } from '../src/rendering/month-day-shot';

vi.mock('../src/rendering/month-day-ink', () => ({
  captureMonthDayMonth: vi.fn(),
  captureMonthDayGrid: vi.fn(),
}));

const outer = new DOMRect(0, 0, 320, 600);

function boxed<T extends HTMLElement>(node: T, box = outer): T {
  Object.defineProperties(node, {
    getBoundingClientRect: { value: () => box },
    clientWidth: { value: box.width },
    clientHeight: { value: box.height },
  });
  return node;
}

/** Every effect the cohort would start, by the element it moves. */
function started(clips = true) {
  const on: Element[] = [];
  vi.stubGlobal(
    'KeyframeEffect',
    class {
      constructor(target: Element) {
        on.push(target);
      }
    },
  );
  vi.stubGlobal(
    'Animation',
    class {
      startTime: number | null = null;
      cancel() {}
    },
  );
  // Stubbed whole: happy-dom hands out a new `CSS` on each read, so a spy on one reaches no other.
  vi.stubGlobal('CSS', {
    supports: (property: string, value?: string) =>
      property === 'overflow' && value === 'clip' ? clips : true,
  });
  return on;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the Day a Month opens', () => {
  it.each([true, false])(
    'fades the hours in as one group, its parts rising inside its clip but the all-day band (clip %s)',
    (clips) => {
      const on = started(clips);
      const card = boxed(document.createElement('div'));
      const content = boxed(document.createElement('div'));
      const grid = document.createElement('div');
      grid.className = 'grid-container';
      const band = document.createElement('div');
      band.className = 'grid-allday-row';
      const hours = ['grid-head', 'grid-axis', 'grid-rules', 'grid-event'].map((name) => {
        const node = document.createElement('div');
        node.className = name;
        return node;
      });
      grid.append(hours[0], band, ...hours.slice(1));
      content.append(grid);
      card.append(content);
      document.body.append(card);
      const leaving = document.createElement('div');
      const layer = document.createElement('div');
      const picture: DayMotionPicture = {
        card,
        outer,
        origin: outer,
        layer,
        root: layer.attachShadow({ mode: 'open' }),
        budget: {} as DayMotionPicture['budget'],
      };
      const surface = { route: {}, content, ready: true } as unknown as DayMotionSurface;
      const shot = prepareDayShot(
        {
          route: 'month',
          month: {
            copies: new Map([['below', { ink: leaving, copies: new Map(), sources: [] }]]),
            weekMarks: [],
          } as never,
        },
        picture,
        surface,
        '2027-02-11',
        () => [],
        1,
      );
      expect(shot?.play(0, {} as DocumentTimeline)).toBeDefined();
      expect(on).toContain(grid);
      // The band only fades, once; without a clip to keep a rise out of the scroll range, nothing rises.
      expect(on.filter((node) => node === band)).toHaveLength(1);
      for (const part of hours) expect(on.includes(part)).toBe(clips);
    },
  );

  it.each([true, false])(
    'goes back to a clipped Month whose only painted week the Day strip carries (carrier %s)',
    (carrier) => {
      const on = started();
      const card = boxed(document.createElement('div'));
      const content = boxed(document.createElement('div'));
      card.append(content);
      document.body.append(card);
      const weekRow = document.createElement('div');
      vi.mocked(captureMonthDayMonth).mockReturnValue({
        copies: new Map(),
        anchor: {
          element: document.createElement('div'),
          box: new DOMRect(0, 200, 320, 60),
          clip: new DOMRect(0, 200, 320, 40),
        },
        weekMarks: [],
      } as never);
      const layer = document.createElement('div');
      const picture: DayMotionPicture = {
        card,
        outer,
        origin: outer,
        layer,
        root: layer.attachShadow({ mode: 'open' }),
        budget: {} as DayMotionPicture['budget'],
      };
      const surface = { route: {}, content, ready: true } as unknown as DayMotionSurface;
      const hours = document.createElement('div');
      const copy = (ink: HTMLElement) => ({ ink, copies: new Map(), sources: [] });
      const shot = prepareDayShot(
        {
          route: 'day',
          day: new Map([
            ['grid', copy(hours)],
            ...(carrier ? [['week', copy(weekRow)] as const] : []),
          ]) as never,
          week: carrier ? new DOMRect(0, 40, 320, 60) : undefined,
          height: 300,
        },
        picture,
        surface,
        '2027-02-11',
        () => [],
        1,
      );
      if (!carrier) {
        expect(shot).toBeUndefined();
        return;
      }
      expect(shot?.play(0, {} as DocumentTimeline)).toBeDefined();
      expect(on).toContain(weekRow);
      expect(on).toContain(hours);
    },
  );
});
