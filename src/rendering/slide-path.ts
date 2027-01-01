/**
 * The way something slides, which may be bent while the browser plays it: where a browser shows it by now is
 * nothing a page can tell, least of all a busy one. Safari is up to 90 px on from where it says, so what is
 * stopped there, or begun anew from there, jumps back. The same motion given another way to go on from the
 * moment of the change has no seam, however late that comes to the screen.
 */

/** A part of the way, in pixels by milliseconds since it began: how far, and how fast at either end. */
export interface Leg {
  readonly at: number;
  readonly ms: number;
  readonly from: number;
  readonly to: number;
  readonly sets: number;
  readonly ends: number;
}

/** How long what is behind it is still kept, which a screen that lags may yet show, in milliseconds. */
const BEHIND = 200;

/** The two heights between which a browser's curve goes from 0 to 1, with its handles a third of the time in. */
const handles = ({ from, to, ms, sets, ends }: Leg): readonly [number, number] => {
  const third = ms / 3 / (to - from);
  return to === from ? [0, 1] : [sets * third, 1 - ends * third];
};

/** The leg under way at a time, which the last one is ever after. */
const legAt = (legs: readonly Leg[], time: number): Leg =>
  legs.find(({ at, ms }) => time < at + ms) ?? legs[legs.length - 1];

const partOf = ({ at, ms }: Leg, time: number): number =>
  Math.max(0, Math.min(1, (time - at) / ms));

/** Where it is at a time. */
export const placeAt = (legs: readonly Leg[], time: number): number => {
  const leg = legAt(legs, time);
  const [one, two] = handles(leg);
  const part = partOf(leg, time);
  const left = 1 - part;
  const done = 3 * left * left * part * one + 3 * left * part * part * two + part ** 3;
  return leg.from + (leg.to - leg.from) * done;
};

/** How fast it is then, in pixels a millisecond, back below 0. */
export const speedAt = (legs: readonly Leg[], time: number): number => {
  const leg = legAt(legs, time);
  const [one, two] = handles(leg);
  const part = partOf(leg, time);
  if (time >= leg.at + leg.ms) return 0;
  const left = 1 - part;
  const steep = 3 * left * left * one + 6 * left * part * (two - one) + 3 * part * part * (1 - two);
  return ((leg.to - leg.from) * steep) / leg.ms;
};

/** How long it takes in all. */
export const lasts = (legs: readonly Leg[]): number => {
  const { at, ms } = legs[legs.length - 1];
  return at + ms;
};

/**
 * Bends it: what is behind it stays as it was, and it goes on another way from there.
 *
 * @param legs - Its way so far
 * @param time - When, since it began
 * @param next - Where it goes, in how long, setting off how fast
 * @param by - How far off its way it is all along, as a finger has it
 * @returns The way with that bend
 */
export const bent = (
  legs: readonly Leg[],
  time: number,
  next: { readonly to: number; readonly ms: number; readonly sets: number },
  by = 0,
): Leg[] => {
  const was = legs
    .filter(({ at, ms }) => at < time && at + ms > time - BEHIND)
    .map((leg): Leg => {
      const isOver = leg.at + leg.ms <= time;
      return {
        ...leg,
        from: leg.from + by,
        to: (isOver ? leg.to : placeAt(legs, time)) + by,
        ms: isOver ? leg.ms : time - leg.at,
        ends: isOver ? leg.ends : speedAt(legs, time),
      };
    });
  return [...was, { at: time, ends: 0, from: placeAt(legs, time) + by, ...next }];
};

/** The way as a browser plays it, by what each place on it makes of what moves. */
export const framesOf = (
  legs: readonly Leg[],
  transform: (px: number) => string,
): { readonly frames: Keyframe[]; readonly duration: number } => {
  const duration = lasts(legs);
  const frames: Keyframe[] = [];
  const [first] = legs;
  if (first.at > 0) frames.push({ offset: 0, transform: transform(first.from) });
  for (const leg of legs) {
    const [one, two] = handles(leg);
    frames.push({
      offset: leg.at / duration,
      transform: transform(leg.from),
      easing: `cubic-bezier(0.3333, ${one.toFixed(4)}, 0.6667, ${two.toFixed(4)})`,
    });
  }
  frames.push({ offset: 1, transform: transform(legs[legs.length - 1].to) });
  return { frames, duration };
};
