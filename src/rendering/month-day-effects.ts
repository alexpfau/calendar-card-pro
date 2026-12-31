import type { MotionEffect } from './motion-ticket';
import { TIMING } from '../config/constants';

let spring: string | undefined;

interface Pieces {
  /** Moving copies, grouped into rigid pieces after capture. */
  readonly week?: HTMLElement;
  readonly above?: HTMLElement;
  readonly below?: HTMLElement;
  readonly pane?: HTMLElement;
  readonly weekMarks?: ReadonlyArray<HTMLElement>;
  readonly anchorless?: HTMLElement;
  readonly dayWeek?: HTMLElement;
  /** Native Day pieces going forward, copies on Back. */
  readonly grid: ReadonlyArray<HTMLElement>;
  readonly dayBand?: HTMLElement;
  readonly dayFacts?: HTMLElement;
}

interface Measures {
  /** Day week slot minus the tapped Month row, in CSS pixels. */
  readonly weekTravel: number;
  readonly belowTravel: number;
  readonly gridHeight: number;
  readonly weekForm?: 'normal' | 'low' | 'anchorless';
}

export interface DayEffectPart {
  readonly element: HTMLElement;
  readonly frames: ReadonlyArray<Keyframe>;
  readonly live?: boolean;
  readonly delay?: number;
  readonly duration?: number;
  /** Its own curve, where it keeps a clock of its own: the header controls' short fades. */
  readonly easing?: string;
}

export interface WeekdayBand {
  readonly height: number;
  readonly cells: ReadonlyArray<{ readonly x: number; readonly y: number; readonly text: string }>;
}

/** Reads the native weekday boxes before their owner unmounts. The gutter has no ink. */
export function weekdayBand(element: HTMLElement): WeekdayBand {
  return {
    height: element.getBoundingClientRect().height,
    cells: Array.from(element.querySelectorAll(':scope > .month-weekday'), (cell) => {
      const { left, top, width, height } = cell.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2, text: cell.textContent.trim() };
    }),
  };
}

/** Leaves identical weekday ink in place; otherwise blends the two fixed bands. */
export function dayBandParts(
  from: { readonly copy: HTMLElement; readonly box: WeekdayBand } | undefined,
  to: HTMLElement | undefined,
): DayEffectPart[] {
  if (from && to) {
    const { height, cells } = weekdayBand(to);
    if (
      from.box.height === height &&
      from.box.cells.length === 7 &&
      cells.length === 7 &&
      from.box.cells.every(({ x, y, text }, at) => {
        const next = cells[at];
        return Math.abs(x - next.x) <= 0.5 && Math.abs(y - next.y) <= 0.5 && text === next.text;
      })
    )
      return [];
  }
  const fade = (start: number, end: number, inAt: number, outAt: number): Keyframe[] => [
    { opacity: start },
    { opacity: start, offset: inAt },
    { opacity: end, offset: outAt },
    { opacity: end },
  ];
  const parts: DayEffectPart[] = [];
  if (from) {
    parts.push({
      element: from.copy,
      frames: to
        ? fade(1, 0, 0.2, 0.5)
        : [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
    });
  }
  if (to) {
    parts.push({
      element: to,
      frames: fade(0, 1, 0.2, 0.5).map((frame) => ({ ...frame, clipPath: 'inset(0)' })),
      live: true,
    });
  }
  return parts;
}

/** Whether the browser has `overflow: clip`, which keeps the Day's rising hours out of the scroll range. */
export const clipsOverflow = (): boolean =>
  typeof CSS === 'undefined' ||
  typeof CSS.supports !== 'function' ||
  CSS.supports('overflow', 'clip');

/** Describes the fresh shot; the native Day is animated in place only going forward. */
export function monthDayParts(
  forward: boolean,
  pieces: Pieces,
  { weekTravel, belowTravel, gridHeight, weekForm = 'normal' }: Measures,
): DayEffectPart[] {
  const parts: DayEffectPart[] = [];
  const add = (
    element: HTMLElement | undefined,
    frames: ReadonlyArray<Keyframe>,
    live = false,
    delay = 0,
  ): void => {
    if (element) parts.push({ element, frames, live, delay });
  };
  const y = (px: number) => `translateY(${px}px)`;
  // Keep the transform independent of the opacity knots by omitting it from intermediate frames.
  const move = (from: number, to: number) => [{ transform: y(from) }, { transform: y(to) }];
  const out = (end: number, opacity: string | number = 1) => [
    { opacity },
    { opacity: 0, offset: end },
    { opacity: 0 },
  ];
  const inBy = (end: number) => [{ opacity: 0 }, { opacity: 1, offset: end }, { opacity: 1 }];
  const together = (from: number, to: number, fade: ReadonlyArray<Keyframe>): Keyframe[] => {
    const [first, ...middle] = fade;
    const last = middle.pop();
    return [{ ...first, transform: y(from) }, ...middle, { ...last, transform: y(to) }];
  };
  if (forward) {
    add(
      pieces.week,
      weekForm === 'normal' ? move(0, weekTravel) : together(0, weekTravel, out(0.5)),
    );
    add(pieces.above, together(0, weekTravel, out(0.5)));
    add(pieces.below, together(0, belowTravel, out(0.6)));
    add(pieces.pane, out(weekForm === 'anchorless' ? 0.35 : 0.5));
    add(pieces.anchorless, out(0.35));
    for (const mark of pieces.weekMarks ?? []) {
      add(mark, out(0.35, getComputedStyle(mark).opacity || 1));
    }
    if (weekForm === 'anchorless') {
      add(
        pieces.dayWeek,
        [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1, offset: 0.7 }, { opacity: 1 }],
        true,
      );
    }
    const rise = 0.66 * gridHeight;
    // Without `overflow: clip`, as in Safari before 16, nothing can keep the rise out of the scroll
    // range, so there the hours only fade in.
    const rises = clipsOverflow();
    for (const piece of pieces.grid) {
      // The hours fade in as one group, and clip what rises below them: a transform would add the
      // way it still has to go to the area's scroll range, which a hand could scroll into and the
      // browser would take back once they rest. The clip ends with the effect.
      add(
        piece,
        inBy(0.35).map((frame) => ({ ...frame, overflowY: 'clip' })),
        true,
        TIMING.MONTH_DAY_STAGGER,
      );
      // What is in the group rises, all but the all-day band, which stands still and only fades.
      if (rises)
        for (const child of piece.children) {
          if (child instanceof HTMLElement && child !== pieces.dayBand) {
            add(child, move(rise, 0), true, TIMING.MONTH_DAY_STAGGER);
          }
        }
    }
    const arrive = [
      { opacity: 0 },
      { opacity: 0, offset: 0.55 },
      { opacity: 1, offset: 0.85 },
      { opacity: 1 },
    ];
    add(pieces.dayBand, arrive, true);
    add(pieces.dayFacts, arrive, true);
  } else {
    add(pieces.week, move(0, -weekTravel));
    add(pieces.above, together(weekTravel, 0, inBy(0.5)));
    add(pieces.below, together(belowTravel, 0, inBy(0.5)));
    add(pieces.pane, inBy(0.5));
    add(pieces.anchorless, together(belowTravel, 0, inBy(0.5)));
    if (weekForm === 'anchorless') add(pieces.dayWeek, out(0.35));
    for (const piece of pieces.grid) add(piece, move(0, gridHeight + 1));
    add(pieces.dayBand, out(0.35));
    add(pieces.dayFacts, out(0.35));
  }
  return parts;
}

/** How everything between Month and Day travels: a spring where the browser draws one. */
export function dayMotionEasing(): string {
  return (spring ??= CSS.supports('animation-timing-function', TIMING.MONTH_DAY_SPRING)
    ? TIMING.MONTH_DAY_SPRING
    : TIMING.MONTH_DAY_FALLBACK);
}

/** Installs the whole cohort before its caller unveils native ink. */
export function playDayParts(
  parts: ReadonlyArray<DayEffectPart>,
  startTime: number,
  timeline: DocumentTimeline,
): MotionEffect[] {
  const easing = dayMotionEasing();
  const effects: Array<MotionEffect & { readonly animation: Animation }> = [];
  try {
    for (const { element, frames, live, delay, duration, easing: own } of parts) {
      const animation = new Animation(
        new KeyframeEffect(element, [...frames], {
          duration: duration ?? TIMING.MONTH_DAY_TRAVEL,
          delay: delay ?? 0,
          fill: 'both',
          easing: own ?? easing,
        }),
        timeline,
      );
      effects.push({ animation, target: element, live });
      animation.startTime = startTime;
    }
    return effects;
  } catch (error) {
    for (const { animation } of effects) {
      void animation.finished.catch(() => {});
      animation.cancel();
    }
    throw error;
  }
}
