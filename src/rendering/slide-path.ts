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

/** The leg under way at a time, which the last one is ever after. */
const legAt = (legs: readonly Leg[], time: number): Leg =>
  legs.find(({ at, ms }) => time < at + ms) ?? legs[legs.length - 1];

const partOf = ({ at, ms }: Leg, time: number): number =>
  Math.max(0, Math.min(1, (time - at) / ms));

/** Where it is at a time. */
export const placeAt = (legs: readonly Leg[], time: number): number => {
  const leg = legAt(legs, time);
  const { from, to, ms, sets, ends } = leg;
  const part = partOf(leg, time);
  const left = 1 - part;
  const turns = part * left * (sets * left - ends * part) * ms;
  return from + (to - from) * part * part * (3 - 2 * part) + turns;
};

/** How fast it is then, in pixels a millisecond, back below 0. */
export const speedAt = (legs: readonly Leg[], time: number): number => {
  const leg = legAt(legs, time);
  const { at, from, to, ms, sets, ends } = leg;
  if (time >= at + ms) return 0;
  const part = partOf(leg, time);
  const left = 1 - part;
  const way = (6 * part * left * (to - from)) / ms;
  return way + sets * left * (left - 2 * part) + ends * part * (part - 2 * left);
};

/** A part of a leg, which goes as that does. */
const cut = (leg: Leg, from: number, until: number): Leg => ({
  at: from,
  ms: until - from,
  from: placeAt([leg], from),
  to: until >= leg.at + leg.ms ? leg.to : placeAt([leg], until),
  sets: speedAt([leg], from),
  ends: until >= leg.at + leg.ms ? leg.ends : speedAt([leg], until),
});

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
      return leg.at + leg.ms <= time ? leg : cut(leg, leg.at, time);
    });
  const at = placeAt(legs, time);
  // Where it was over by then it stands until it goes on: a browser would take all of that time for its way.
  const over = lasts(legs);
  if (over < time) was.push({ at: over, ms: time - over, from: at, to: at, sets: 0, ends: 0 });
  return [...moved(was, by), { at: time, ends: 0, from: at + by, ...next }];
};

/** The same way, so many pixels on. */
export const moved = (legs: readonly Leg[], by: number): Leg[] =>
  legs.map((leg) => ({ ...leg, from: leg.from + by, to: leg.to + by }));

/** The same way, in the same time, over so many times as many pixels. */
export const scaled = (legs: readonly Leg[], by: number): Leg[] =>
  legs.map(({ at, ms, from, to, sets, ends }) => ({
    at,
    ms,
    from: from * by,
    to: to * by,
    sets: sets * by,
    ends: ends * by,
  }));

/** A leg in the parts a browser has curves for, which all end elsewhere than they began: one that turns around may not. */
const inCurves = (leg: Leg): Leg[] => {
  const { at, ms, from, to, sets, ends } = leg;
  if (Math.abs(to - from) >= 1 || (sets === 0 && ends === 0)) return [leg];
  // A third of the way in it is off both ends, whichever way it turned.
  const turn = at + ms / 3;
  return [cut(leg, at, turn), cut(leg, turn, at + ms)];
};

/** How much is seen of what moves, by where it is: evenly more or less from one whole step to the next. */
interface Fades {
  readonly seen: (px: number) => number;
  readonly step: number;
}

/** A leg in parts that each go from one whole step to the next at most, along which a fade is even. */
const inSteps = (leg: Leg, step: number): Leg[] => {
  const { at, ms, from, to } = leg;
  const way = Math.sign(to - from);
  const next = way * (Math.floor((way * from + 0.5) / step) + 1) * step;
  if (way === 0 || step <= 0 || way * (to - next) < 0.5) return [leg];
  let [before, after] = [at, at + ms];
  while (after - before > 0.1) {
    const middle = (before + after) / 2;
    if (way * (placeAt([leg], middle) - next) < 0) before = middle;
    else after = middle;
  }
  if (after >= at + ms) return [leg];
  return [cut(leg, at, after), ...inSteps(cut(leg, after, at + ms), step)];
};

/**
 * The way as a browser plays it, by what each place on it makes of what moves.
 *
 * @param legs - The way
 * @param transform - Where what moves is drawn, by where it is
 * @param fades - How much of it is seen, where that changes on the way
 * @returns The keyframes, and how long they take
 */
export const framesOf = (
  legs: readonly Leg[],
  transform: (px: number) => string,
  fades?: Fades,
): { readonly frames: Keyframe[]; readonly duration: number } => {
  const duration = lasts(legs);
  const at = (px: number): Keyframe => ({
    transform: transform(px),
    ...(fades && { opacity: fades.seen(px) }),
  });
  const frames: Keyframe[] = [];
  const [first] = legs;
  if (first.at > 0) frames.push({ offset: 0, ...at(first.from) });
  const parts = legs.flatMap(inCurves);
  for (const leg of fades ? parts.flatMap((each) => inSteps(each, fades.step)) : parts) {
    const third = leg.to === leg.from ? 0 : leg.ms / 3 / (leg.to - leg.from);
    frames.push({
      offset: leg.at / duration,
      ...at(leg.from),
      easing: `cubic-bezier(0.3333, ${(leg.sets * third).toFixed(4)}, 0.6667, ${(1 - leg.ends * third).toFixed(4)})`,
    });
  }
  frames.push({ offset: 1, ...at(legs[legs.length - 1].to) });
  return { frames, duration };
};

/**
 * Does something once so many frames were drawn, between two of them: a browser takes over what is set off
 * then with the very next one, and what is set off within a frame only with the one after, which a long draw
 * holds up.
 *
 * @param count - How many
 * @param run - What
 * @returns Calls it off
 */
export function betweenFrames(count: number, run: () => void): () => void {
  let frame = 0;
  let task: ReturnType<typeof setTimeout> | undefined;
  const wait = (left: number): void => {
    frame = requestAnimationFrame(() => {
      if (left > 1) wait(left - 1);
      else task = setTimeout(run);
    });
  };
  wait(count);
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(task);
  };
}

/** Does something in the frame so many on, and says how to call it off. */
export function afterFrames(count: number, run: () => void): () => void {
  let frame = requestAnimationFrame(function next() {
    count -= 1;
    if (count > 0) frame = requestAnimationFrame(next);
    else run();
  });
  return () => cancelAnimationFrame(frame);
}
