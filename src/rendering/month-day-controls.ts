/**
 * The header's controls as Month and the Day grid trade them (spec B §5.2): a control both ends
 * draw slides from where it was painted to where it stands now, on the cohort's spring; one only the
 * new end draws fades in at its place; one only the old end drew leaves as a copy that fades out.
 * Back mirrors it, and a reversal starts from where each was painted when it froze (§7.3).
 *
 * The title is not among them: it blends where it stands (§8.4).
 */
import { type ApertureCopy, capturePaint } from './aperture-copy';
import type { DayEffectPart } from './month-day-effects';
import { paintedOpacity } from './month-day-reversal';
import { type PaintBox, intersectPaint } from './month-paint';

/** How long a control the new end adds takes to fade in, and one it drops to fade out. */
export const ARRIVES = 150;
export const LEAVES = 100;
/** Where on the spring a returning control has taken over from its copy (as the grid does, §7.3). */
const HANDOFF = 0.35;

/** The groups whose children are each a control of their own; the title's block is none. */
const GROUPS = '.toolbar-start, .toolbar-end, .toolbar-heading-end';
const TITLE_BLOCK = '.toolbar-identity';
const ALONE = '.header-container > .day-way-back';

/** A control as painted when the motion left it, with a copy to fade out should it go. */
export interface HeldControl {
  readonly key: string;
  readonly box: PaintBox;
  readonly opacity: number;
  /** The copy, not on the card until the control turns out to be gone. */
  readonly copy?: HTMLElement;
}

/** A copy a motion put on the card for a control the other end dropped, kept for a reversal. */
export interface LeftControl {
  readonly key: string;
  readonly box: PaintBox;
  readonly copy: HTMLElement;
}

/** Where a control's middle stands. */
const middle = (box: PaintBox): { x: number; y: number } => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

/**
 * Each control the header draws, the way back included where no toolbar holds it, keyed by what it
 * is and says, in the order drawn: two of the same
 * are told apart by their order. A control whose words change, the way back's among them, is
 * another control, which fades rather than slides.
 */
export function headerControls(card: HTMLElement): Map<string, HTMLElement> {
  const keyed = new Map<string, HTMLElement>();
  const seen = new Map<string, number>();
  const add = (control: Element) => {
    if (!(control instanceof HTMLElement)) return;
    const words = (control.textContent ?? '').replace(/\s+/g, ' ').trim();
    const name = `${control.className}|${words}`;
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    keyed.set(`${name}#${count}`, control);
  };
  for (const row of card.querySelectorAll<HTMLElement>('.card-toolbar')) {
    for (const child of row.children) {
      if (!(child instanceof HTMLElement) || child.matches(TITLE_BLOCK)) continue;
      for (const control of child.matches(GROUPS) ? [...child.children] : [child]) add(control);
    }
  }
  // Without a toolbar, the way back stands on its own under the title.
  for (const control of card.querySelectorAll(ALONE)) add(control);
  return keyed;
}

/**
 * The header's controls as painted now, each copied where it is drawn in case the other end has no
 * place for it. Measured in one batch before anything is written; a control the card does not
 * paint is left out.
 */
export function holdControls(
  card: HTMLElement,
  outer: PaintBox,
  origin: PaintBox,
  budget: ApertureCopy,
): HeldControl[] {
  const held: HeldControl[] = [];
  const measured = [...headerControls(card)].map(([key, element]) => ({
    key,
    element,
    box: element.getBoundingClientRect(),
    opacity: paintedOpacity(element, card),
  }));
  for (const { key, element, box, opacity } of measured) {
    const clip = box.width > 0 && box.height > 0 ? intersectPaint(outer, box) : undefined;
    if (!clip || opacity <= 0) continue;
    const copied = capturePaint(card, origin, [{ element, box, clip }], budget);
    const twin = copied?.copies.get(element);
    if (twin) {
      // The ink carries the opacity it painted with, so the copy itself paints whole; it stands at
      // the box measured with any pose a freeze wrote, so it carries none of that pose again.
      twin.style.opacity = '1';
      twin.style.removeProperty('transform');
      twin.style.visibility = 'visible';
      copied!.ink.style.opacity = String(opacity);
    }
    held.push({ key, box, opacity, copy: copied?.ink });
  }
  return held;
}

/** How far an element's own transform moves it, so its place without it can be told. */
function ownShift(element: Element): { x: number; y: number } {
  const transform = getComputedStyle(element).transform;
  const values = /matrix(3d)?\(([^)]*)\)/
    .exec(transform ?? '')?.[2]
    ?.split(',')
    .map(Number);
  if (values) {
    const [x, y] = values.length === 16 ? [values[12], values[13]] : [values[4], values[5]];
    return { x: x || 0, y: y || 0 };
  }
  const translate = /translate\((-?[\d.e+-]+)px,\s*(-?[\d.e+-]+)px\)/.exec(transform ?? '');
  return translate ? { x: Number(translate[1]), y: Number(translate[2]) } : { x: 0, y: 0 };
}

/** The header's part in a motion, and how to put its copies on the card once its effects are in. */
export interface ControlMotion {
  readonly parts: DayEffectPart[];
  /** Every copy the card holds for the header after `attach`, each one animated or retired. */
  readonly copies: LeftControl[];
  /** Puts the new copies on the card and retires the spent ones: call once the effects are in. */
  readonly attach: () => void;
  /**
   * Takes every copy an earlier motion left off the card, where the effects could not go in: frozen,
   * they would stand over the controls the card now draws.
   */
  readonly retire: () => void;
}

/**
 * The header's part in a motion, against the controls the new end draws: each one held that is
 * still drawn slides there, each new one fades in, and each gone has a copy to fade out. Every copy
 * an earlier motion put there fades out from where and as it paints, but one whose control comes
 * back crossfades into it: the most opaque of its copies, should repeated turns have left several.
 * Reads every box before writing anything, and writes nothing until `attach`.
 */
export function controlParts(
  held: ReadonlyArray<HeldControl>,
  card: HTMLElement,
  root: ShadowRoot,
  earlier: ReadonlyArray<LeftControl> = [],
): ControlMotion {
  const live = headerControls(card);
  const before = new Map(held.map((control) => [control.key, control]));
  const slots = [...live].map(([key, element]) => {
    const box = element.getBoundingClientRect();
    const shift = ownShift(element);
    return {
      key,
      element,
      at: {
        left: box.left - shift.x,
        top: box.top - shift.y,
        right: box.right - shift.x,
        bottom: box.bottom - shift.y,
      },
    };
  });
  type Showing = LeftControl & { opacity: number; shift: { x: number; y: number } };
  const showing: Showing[] = [];
  const spent: HTMLElement[] = [];
  for (const left of earlier) {
    const opacity = left.copy.isConnected ? Number(getComputedStyle(left.copy).opacity || 1) : 0;
    // A copy a freeze stopped part way along stands moved by the pose it was frozen at.
    if (opacity > 0) showing.push({ ...left, opacity, shift: ownShift(left.copy) });
    else spent.push(left.copy);
  }
  // The copy a returning control hands over from: its most opaque, the latest where they tie.
  const source = new Map<string, Showing>();
  for (const left of showing) {
    const best = source.get(left.key);
    if (!best || left.opacity >= best.opacity) source.set(left.key, left);
  }
  const handed = new Set<HTMLElement>();
  const parts: DayEffectPart[] = [];
  for (const { key, element, at } of slots) {
    const was = before.get(key);
    const left = was ? undefined : source.get(key);
    if (left) {
      // A control coming back while its copy still fades out crossfades with that copy, from the
      // opacity and place the copy paints at, both on the cohort's spring (§7.3).
      handed.add(left.copy);
      const { x: sx, y: sy } = left.shift;
      const [from, to] = [middle(left.box), middle(at)];
      // Where the copy paints now: its box, moved by the pose it was frozen at.
      const [dx, dy] = [from.x + sx - to.x, from.y + sy - to.y];
      const moves = [dx, dy, sx, sy].some((value) => Math.abs(value) >= 0.5);
      const shift = (x: number, y: number): Keyframe =>
        moves ? { transform: `translate(${x}px, ${y}px)` } : {};
      parts.push({
        element,
        frames: [
          { ...shift(dx, dy), opacity: 0 },
          { opacity: 1, offset: HANDOFF },
          { ...shift(0, 0), opacity: 1 },
        ],
        live: true,
      });
      parts.push({
        element: left.copy,
        frames: [
          { ...shift(sx, sy), opacity: left.opacity },
          { opacity: 0, offset: HANDOFF },
          { ...shift(sx - dx, sy - dy), opacity: 0 },
        ],
      });
      continue;
    }
    if (!was) {
      parts.push({
        element,
        frames: [{ opacity: 0 }, { opacity: 1 }],
        live: true,
        duration: ARRIVES,
        easing: 'linear',
      });
      continue;
    }
    const [from, to] = [middle(was.box), middle(at)];
    const [dx, dy] = [from.x - to.x, from.y - to.y];
    const moves = Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5;
    const fades = was.opacity < 0.999;
    if (!moves && !fades) continue;
    const start: Keyframe = { transform: `translate(${dx}px, ${dy}px)` };
    const end: Keyframe = { transform: 'translate(0px, 0px)' };
    if (fades) {
      start.opacity = was.opacity;
      end.opacity = 1;
    }
    parts.push({ element, frames: [start, end], live: true });
  }
  for (const { copy, opacity } of showing) {
    if (handed.has(copy)) continue;
    parts.push({
      element: copy,
      frames: [{ opacity }, { opacity: 0 }],
      duration: LEAVES,
      easing: 'linear',
    });
  }
  const added: LeftControl[] = [];
  for (const { key, box, copy } of held) {
    if (live.has(key) || !copy) continue;
    added.push({ key, box, copy });
    parts.push({
      element: copy,
      frames: [{ opacity: Number(copy.style.opacity || 1) }, { opacity: 0 }],
      duration: LEAVES,
      easing: 'linear',
    });
  }
  return {
    parts,
    copies: [...showing, ...added].map(({ key, box, copy }) => ({ key, box, copy })),
    attach: () => {
      for (const copy of spent) copy.remove();
      for (const { copy } of added) root.append(copy);
    },
    retire: () => {
      for (const { copy } of earlier) copy.remove();
    },
  };
}
