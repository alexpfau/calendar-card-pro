import type { DayMotionPart } from './day-motion-holds';
import { type NumeralPaint, numeralParts, readNumerals } from './day-numerals';
import {
  type DayEffectPart,
  dayBandParts,
  monthDayParts,
  playDayParts,
  weekdayBand,
} from './month-day-effects';
import { captureMonthDayGrid, captureMonthDayMonth, monthAnchorsOf } from './month-day-ink';
import type { DayMotionPicture, DayMotionSurface } from './month-day-motion';
import type { Crossfade } from './month-day-reversal';
import { type PaintBox, intersectPaint } from './month-paint';
import type { MotionEffect } from './motion-ticket';
import * as Logger from '../utils/logger';

type MonthInk = NonNullable<ReturnType<typeof captureMonthDayMonth>>;
type DayInk = NonNullable<ReturnType<typeof captureMonthDayGrid>>;
type DaysIn = Parameters<typeof captureMonthDayMonth>[2];

export type DayShotSource = {
  readonly band?: ReturnType<typeof weekdayBand>;
  readonly numerals?: NumeralPaint;
} & (
  | { readonly route: 'month'; readonly month: MonthInk }
  | {
      readonly route: 'day';
      readonly day: DayInk;
      readonly week?: PaintBox;
      readonly height: number;
    }
);

function context(picture: DayMotionPicture, area: HTMLElement) {
  const view = area.getBoundingClientRect();
  const left = view.left + area.clientLeft;
  const top = view.top + area.clientTop;
  const port = intersectPaint(picture.outer, {
    left,
    top,
    right: left + area.clientWidth,
    bottom: top + area.clientHeight,
  });
  return port && { ...picture, area, port };
}

/**
 * Where the Month in `area` paints the day's numeral, told as a capture tells its anchor: within the
 * same port, counting what the ticket `held` hides.
 */
export function monthAnchors(
  picture: DayMotionPicture,
  area: HTMLElement,
  key: string,
  daysIn: DaysIn,
  held: number,
): PaintBox[] {
  const ctx = context(picture, area);
  return ctx ? monthAnchorsOf(ctx, key, daysIn, held) : [];
}

/** Finds the week named by the selected control, never a visually neighboring control. */
function dayWeekFor(card: HTMLElement, key: string): HTMLElement | undefined {
  const week = card.querySelector<HTMLElement>('.week-row');
  if (!week || ![...week.children].some((cell) => cell.getAttribute('data-day') === key)) return;
  return week;
}

function monthNumerals(month: MonthInk, copy: boolean): NumeralPaint | undefined {
  const { anchor } = month;
  if (!anchor) return;
  const twin = copy ? month.copies.get('week')?.copies.get(anchor.element) : undefined;
  return !copy || twin ? readNumerals(anchor.element, 'month', anchor.clip, twin) : undefined;
}

/** Captures the already presented surface without cloning unpainted days or hours. */
export function captureDayShot(
  picture: DayMotionPicture,
  surface: DayMotionSurface,
  key: string,
  daysIn: DaysIn,
): DayShotSource | undefined {
  const ctx = context(picture, surface.content);
  if (!ctx) return;
  if (surface.route.route === 'month') {
    const month = captureMonthDayMonth(ctx, key, daysIn);
    if (!month) return;
    for (const name of ['below', 'above', 'anchorless', 'pane', 'week', 'band'] as const) {
      const ink = month.copies.get(name)?.ink;
      if (ink) picture.root.append(ink);
    }
    const band = month.copies.get('band')?.sources[0]?.element;
    return {
      route: 'month',
      month,
      band: band ? weekdayBand(band) : undefined,
      numerals: monthNumerals(month, true),
    };
  }
  const grid = surface.content.querySelector<HTMLElement>('.grid-container');
  if (!grid) return;
  const band = picture.card.querySelector<HTMLElement>('.week-band') ?? undefined;
  const day = captureMonthDayGrid(ctx, grid, band);
  if (!day) return;
  for (const name of ['grid', 'allDay', 'week', 'band', 'facts'] as const) {
    const ink = day.get(name)?.ink;
    if (ink) picture.root.append(ink);
  }
  const week = dayWeekFor(picture.card, key);
  const weekCopy = week && day.get('week')?.copies.get(week);
  return {
    route: 'day',
    day,
    band: day.get('band') && band ? weekdayBand(band) : undefined,
    week: week?.getBoundingClientRect(),
    numerals: weekCopy ? readNumerals(week, 'day', picture.outer, weekCopy) : undefined,
    height: ctx.port.bottom - ctx.port.top,
  };
}

interface Prepared {
  readonly unveil: ReadonlyArray<DayMotionPart>;
  /** Every piece the cohort moves, with its frames: a turn reads each one's two ends from them. */
  readonly parts: ReadonlyArray<DayEffectPart>;
  /** The Day copies on Back, by the live part each hands over to should the shot turn to Day. */
  readonly crossfades: ReadonlyMap<HTMLElement, Crossfade>;
  /** Where the Month draws the day's week, and the Day its week strip: what a turn lands on. */
  readonly monthWeek?: PaintBox;
  readonly dayWeek?: PaintBox;
  /** How far the hours go down on Back: the area's height and a pixel. */
  readonly slide: number;
  attach(): void;
  play(start: number, timeline: DocumentTimeline): MotionEffect[] | undefined;
}

/** Reads the committed destination while its ink is held and prepares one synchronized cohort. */
export function prepareDayShot(
  source: DayShotSource,
  picture: DayMotionPicture,
  surface: DayMotionSurface,
  key: string,
  daysIn: DaysIn,
  owner: number,
): Prepared | undefined {
  const ctx = context(picture, surface.content);
  if (!ctx) return;
  const { card, root, outer } = picture;
  const forward = source.route === 'month';
  const month = forward
    ? source.month
    : captureMonthDayMonth(ctx, key, daysIn, owner, source.week !== undefined);
  if (!month) return;
  const named = month.anchor?.box;
  const incomingWeek = forward ? dayWeekFor(card, key) : undefined;
  const week = forward ? incomingWeek?.getBoundingClientRect() : source.week;
  const copy = (name: Parameters<MonthInk['copies']['get']>[0]) => month.copies.get(name)?.ink;
  const day = !forward ? source.day : undefined;
  const dayWeek = forward ? incomingWeek : day?.get('week')?.ink;
  const grid = forward ? surface.content.querySelector<HTMLElement>('.grid-container') : undefined;
  const dayBand = forward
    ? (grid?.querySelector<HTMLElement>('.grid-allday-row') ?? undefined)
    : day?.get('allDay')?.ink;
  const dayFacts = forward
    ? (card.querySelector<HTMLElement>('.day-facts') ?? undefined)
    : day?.get('facts')?.ink;
  // The hours fade in as one group, what they hold rising inside it; the all-day band only fades.
  const hours = [forward ? grid : day?.get('grid')?.ink].filter((node) => node != null);
  // On Back a clipped Month may leave nothing to copy but the week the Day strip carries.
  const carried = !forward && !!(named && source.week && dayWeek);
  if (!hours.length || (!forward && !month.copies.size && !carried)) return;
  const gridHeight = forward ? ctx.port.bottom - ctx.port.top : source.height;
  const low = forward && !dayWeek;
  const linked = !!(named && week);
  const weekTravel = linked
    ? week.top - named.top
    : low && named
      ? (copy('band')
          ? (month.copies.get('band')?.sources[0]?.box.bottom ?? ctx.port.top)
          : ctx.port.top) - named.bottom
      : 0;
  const parts = monthDayParts(
    forward,
    {
      week: forward ? copy('week') : linked ? dayWeek : undefined,
      above: linked || low ? copy('above') : undefined,
      below: linked || low || !forward ? copy('below') : undefined,
      pane: copy('pane'),
      weekMarks: forward ? month.weekMarks : undefined,
      anchorless: copy('anchorless'),
      dayWeek,
      grid: hours,
      dayBand,
      dayFacts,
    },
    {
      weekTravel,
      belowTravel: Math.max(0, outer.bottom - (named?.bottom ?? ctx.port.top)),
      gridHeight,
      weekForm: low ? 'low' : linked ? 'normal' : 'anchorless',
    },
  );
  if (linked && source.numerals) {
    const arriving = forward
      ? readNumerals(incomingWeek, 'day', outer)
      : monthNumerals(month, false);
    if (arriving)
      parts.push(...numeralParts(source.numerals, arriving, forward ? weekTravel : -weekTravel));
  }
  const unveil: DayMotionPart[] = [];
  const departingBand = forward ? copy('band') : day?.get('band')?.ink;
  const arrivingBand = forward
    ? card.querySelector<HTMLElement>('.week-band')
    : surface.content.querySelector<HTMLElement>('.month-weekdays');
  const bands = dayBandParts(
    source.band && departingBand ? { copy: departingBand, box: source.band } : undefined,
    arrivingBand ?? undefined,
  );
  parts.push(...bands);
  if (bands.some((part) => part.live)) unveil.push('band');
  if (forward) {
    unveil.push('grid', 'allday', 'facts');
    if (!linked && !low) unveil.push('weekRow', 'numerals');
  } else {
    // The Month week is carried by the Day strip until it lands here.
    if (!linked) {
      const anchor = copy('week');
      if (anchor) parts.push({ element: anchor, frames: [{ opacity: 0 }, { opacity: 1 }] });
    }
  }
  const crossfades = new Map<HTMLElement, Crossfade>();
  if (day) {
    for (const [name, kind] of [
      ['grid', 'grid'],
      ['allDay', 'grid'],
      ['facts', 'facts'],
      ['band', 'band'],
    ] as const) {
      const ink = day.get(name)?.ink;
      if (ink) crossfades.set(ink, kind);
    }
  }
  return {
    unveil,
    parts,
    crossfades,
    monthWeek: named,
    dayWeek: week,
    slide: gridHeight + 1,
    attach: () => {
      if (forward) return;
      for (const name of ['below', 'above', 'anchorless', 'pane'] as const) {
        const ink = copy(name);
        if (ink) root.append(ink);
      }
      const anchor = copy('week');
      if (!linked && anchor) root.append(anchor);
    },
    play: (start, timeline) => {
      try {
        return playDayParts(parts, start, timeline);
      } catch (error) {
        Logger.warn('Could not start the Month and Day transition', error);
        return undefined;
      }
    },
  };
}
