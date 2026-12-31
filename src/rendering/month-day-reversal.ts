/**
 * A Month ↔ Day shot reversed mid-flight (§7.3, transfer mode `'freeze'`): each piece's two ends,
 * copies of the live pieces the switch takes away, and the way each piece goes on from where it is
 * painted to the other end.
 */
import { type ApertureCopy, capturePaint } from './aperture-copy';
import { gridPaintPieces } from './grid-paint';
import type { DayEffectPart } from './month-day-effects';
import { type PaintBox, intersectPaint } from './month-paint';

/** A piece's pose at one end: only what its motion changes. */
export interface Pose {
  readonly transform?: string;
  readonly opacity?: number;
}

/** What a Day copy hands over to, crossfading into the live part as a reversal goes on to Day. */
export type Crossfade = 'grid' | 'facts' | 'band';

/** A piece's pose at each end of the shot, and where on its curve its opacity gets there. */
export interface End {
  readonly month: Pose;
  readonly day: Pose;
  /** The offset where the opacity reaches the end it heads for. */
  readonly k: number;
  readonly origin?: string;
  readonly crossfade?: Crossfade;
}

const number = (value: unknown): number | undefined =>
  value === undefined || value === null || value === '' ? undefined : Number(value);

/** Reads a piece's two ends from its frames: the first is the end it leaves, the last where it goes. */
export function endsOf(
  frames: ReadonlyArray<Keyframe>,
  forward: boolean,
  crossfade?: Crossfade,
): End | undefined {
  const moves = frames.filter((frame) => frame.transform !== undefined);
  const fades = frames.filter((frame) => frame.opacity !== undefined);
  if (!moves.length && !fades.length) return undefined;
  const at = (frame: Keyframe, index: number): number =>
    frame.offset ?? (frames.length > 1 ? index / (frames.length - 1) : 1);
  const left: Pose = {
    transform: moves[0]?.transform as string | undefined,
    opacity: number(fades[0]?.opacity),
  };
  const reached: Pose = {
    transform: moves[moves.length - 1]?.transform as string | undefined,
    opacity: number(fades[fades.length - 1]?.opacity),
  };
  let k = 1;
  if (reached.opacity !== undefined && left.opacity !== reached.opacity) {
    const index = frames.findIndex((frame) => number(frame.opacity) === reached.opacity);
    if (index > 0) k = at(frames[index], index);
  }
  const origin = frames[0]?.transformOrigin as string | undefined;
  return {
    month: forward ? left : reached,
    day: forward ? reached : left,
    k,
    origin,
    crossfade,
  };
}

/** The opacity an element paints with, every ancestor up to the card included: none where hidden. */
export function paintedOpacity(element: Element, card: Element): number {
  if (getComputedStyle(element).visibility === 'hidden') return 0;
  let opacity = 1;
  for (let node: Element | null = element; node && node !== card; node = node.parentElement) {
    opacity *= Number(getComputedStyle(node).opacity || 1);
  }
  return opacity;
}

/** How far a transform moves a piece down: a computed matrix, or a `translateY` as written. */
export function translatedY(element: Element): number {
  const transform = getComputedStyle(element).transform;
  if (!transform || transform === 'none') return 0;
  const values = /matrix(3d)?\(([^)]*)\)/.exec(transform)?.[2]?.split(',').map(Number);
  if (values) return (values.length === 16 ? values[13] : values[5]) || 0;
  return travelOf(transform);
}

/** How far a `translateY` moves, as an end writes it. */
export const travelOf = (transform: string | undefined): number =>
  Number(/translateY\((-?[\d.e+-]+)px\)/.exec(transform ?? '')?.[1] ?? 0);

/** The pose a frozen piece paints with now, written on it when it was frozen. */
function frozenPose(element: HTMLElement): { transform: string; opacity: number } {
  const style = getComputedStyle(element);
  return { transform: style.transform || 'none', opacity: Number(style.opacity || 1) };
}

/**
 * The frames that take a frozen piece from where it is painted to one end, on the full curve: its
 * transform all the way, its opacity by the offset its first motion took to get there.
 */
export function toward(
  element: HTMLElement,
  end: End,
  toDay: boolean,
  fadeTo?: { readonly opacity: number; readonly k: number },
): Keyframe[] {
  const target = toDay ? end.day : end.month;
  const now = frozenPose(element);
  const first: Keyframe = {};
  const last: Keyframe = {};
  const frames: Keyframe[] = [first];
  if (target.transform !== undefined) {
    first.transform = now.transform;
    last.transform = target.transform;
    if (end.origin) first.transformOrigin = last.transformOrigin = end.origin;
  }
  const opacity = fadeTo?.opacity ?? target.opacity;
  const k = fadeTo?.k ?? end.k;
  if (opacity !== undefined) {
    first.opacity = now.opacity;
    if (k > 0 && k < 1) frames.push({ opacity, offset: k });
    last.opacity = opacity;
  }
  frames.push(last);
  return frames;
}

/** A copy of something the switch takes away, made where and as it was painted. */
export interface Snapshot {
  readonly ink: HTMLElement;
  readonly end: End;
}

interface Picture {
  readonly card: HTMLElement;
  readonly outer: PaintBox;
  readonly origin: PaintBox;
  readonly root: ShadowRoot;
}

/** The fade a snapshot of a live piece makes: there at the end it was going to, gone at the other. */
const liveEnd = (toDay: boolean, crossfade?: Crossfade): End => ({
  month: { opacity: toDay ? 0 : 1 },
  day: { opacity: toDay ? 1 : 0 },
  k: 0.35,
  crossfade,
});

/**
 * Copies the live pieces a reversal takes away, each as and where it is painted, with the opacity it
 * paints at: the hours as their parts stand in their rise, which then travel as one. Returns
 * undefined where any could not be copied in time, which leaves the reversal to land instead.
 *
 * @param live - The live pieces the cohort animates, the hours' group and the parts it holds among them
 * @param toDay - Whether the shot was going to Day when it reversed
 * @param slide - How far the hours go down as Back takes them away (the area's height and a pixel)
 * @param budget - What copying may cost, until the reversal's own deadline
 * @param endOf - A piece's own ends, where it has its own rule: the title's blend
 * @param unpainted - Told of each live piece that paints nothing yet, which has no copy to make
 */
export function snapshotLive(
  picture: Picture,
  live: ReadonlyArray<HTMLElement>,
  toDay: boolean,
  slide: number,
  budget: ApertureCopy,
  endOf: (element: HTMLElement) => End | undefined = () => undefined,
  unpainted: (element: HTMLElement) => void = () => undefined,
): Snapshot[] | undefined {
  const { card, outer, origin, root } = picture;
  const snapshots: Snapshot[] = [];
  const group = live.find((element) => element.matches('.grid-container'));
  const inGroup = (element: HTMLElement) => group !== undefined && group.contains(element);
  if (group?.isConnected) {
    const pieces = gridPaintPieces(group, outer, budget);
    if (!pieces) return undefined;
    const rising = [...group.children].find(
      (child) => !child.matches('.grid-allday-row') && translatedY(child) !== 0,
    );
    const rise = rising ? translatedY(rising) : 0;
    const hours = pieces.hours.length && capturePaint(card, origin, pieces.hours, budget);
    if (hours === undefined) return undefined;
    if (hours) {
      hours.ink.style.opacity = String(paintedOpacity(group, card));
      root.prepend(hours.ink);
      snapshots.push({
        ink: hours.ink,
        end: {
          month: { transform: `translateY(${slide}px)` },
          day: { transform: `translateY(${-rise}px)` },
          k: 1,
          crossfade: 'grid',
        },
      });
    }
    const band = group.querySelector<HTMLElement>(':scope > .grid-allday-row');
    const allDay = pieces.allDay.length && capturePaint(card, origin, pieces.allDay, budget);
    if (allDay === undefined) return undefined;
    if (allDay && band) {
      allDay.ink.style.opacity = String(paintedOpacity(band, card));
      root.prepend(allDay.ink);
      // The band rides the hours' fade: it hands over with them.
      snapshots.push({ ink: allDay.ink, end: liveEnd(toDay, toDay ? 'grid' : undefined) });
    }
  }
  for (const element of live) {
    if (element === group || inGroup(element) || !element.isConnected) continue;
    const opacity = paintedOpacity(element, card);
    if (opacity <= 0) {
      unpainted(element);
      continue;
    }
    const box = element.getBoundingClientRect();
    const clip = intersectPaint(outer, box);
    if (!clip) continue;
    const copy = capturePaint(card, origin, [{ element, box, clip }], budget);
    if (!copy) return undefined;
    const twin = copy.copies.get(element);
    if (twin) {
      // The ink layer carries the opacity it painted with, so the copy itself paints whole; it
      // stands at the box measured with any pose a freeze wrote, so it carries none of that again.
      twin.style.opacity = '1';
      twin.style.removeProperty('transform');
      twin.style.visibility = 'visible';
    }
    copy.ink.style.opacity = String(opacity);
    root.append(copy.ink);
    const crossfade: Crossfade | undefined = element.matches('.day-facts')
      ? 'facts'
      : element.matches('.week-band')
        ? 'band'
        : undefined;
    snapshots.push({
      ink: copy.ink,
      end: endOf(element) ?? liveEnd(toDay, toDay ? crossfade : undefined),
    });
  }
  return budget.allowed ? snapshots : undefined;
}

/**
 * The live Day a reversal goes on to, crossfading in under its copies: the hours fade in as one group,
 * what they hold rising from where the copies paint inside its clip, all but the all-day band.
 *
 * @param from - How far the hours' copy stands below where the Day draws them, as it turns
 */
export function liveDayParts(
  card: HTMLElement,
  content: HTMLElement,
  kinds: ReadonlySet<Crossfade>,
  from: number,
  rises: boolean,
): DayEffectPart[] | undefined {
  const parts: DayEffectPart[] = [];
  const fade = (end = 0.35): Keyframe[] => [
    { opacity: 0 },
    { opacity: 1, offset: end },
    { opacity: 1 },
  ];
  if (kinds.has('grid')) {
    const grid = content.querySelector<HTMLElement>('.grid-container');
    if (!grid) return undefined;
    parts.push({
      element: grid,
      frames: fade().map((frame) => ({ ...frame, overflowY: 'clip' })),
      live: true,
    });
    if (rises && Math.abs(from) >= 0.5)
      for (const child of grid.children) {
        if (child instanceof HTMLElement && !child.matches('.grid-allday-row'))
          parts.push({
            element: child,
            frames: [{ transform: `translateY(${from}px)` }, { transform: 'translateY(0px)' }],
            live: true,
          });
      }
  }
  for (const [kind, selector] of [
    ['facts', '.day-facts'],
    ['band', '.week-band'],
  ] as const) {
    if (!kinds.has(kind)) continue;
    const element = card.querySelector<HTMLElement>(selector);
    if (element) parts.push({ element, frames: fade(), live: true });
  }
  return parts;
}
