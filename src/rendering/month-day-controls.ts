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

/** The groups whose children are each a control of their own; the title's block is none. */
const GROUPS = '.toolbar-start, .toolbar-end, .toolbar-heading-end';
const TITLE_BLOCK = '.toolbar-identity';

/** A control as painted when the motion left it, with a copy to fade out should it go. */
export interface HeldControl {
  readonly key: string;
  readonly box: PaintBox;
  readonly opacity: number;
  /** The copy, not on the card until the control turns out to be gone. */
  readonly copy?: HTMLElement;
}

/** Where a control's middle stands. */
const middle = (box: PaintBox): { x: number; y: number } => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

/**
 * Each control the header draws, keyed by what it is and says, in the order drawn: two of the same
 * are told apart by their order. A control whose words change, the way back's among them, is
 * another control, which fades rather than slides.
 */
export function headerControls(card: HTMLElement): Map<string, HTMLElement> {
  const keyed = new Map<string, HTMLElement>();
  const seen = new Map<string, number>();
  for (const row of card.querySelectorAll<HTMLElement>('.card-toolbar')) {
    for (const child of row.children) {
      if (!(child instanceof HTMLElement) || child.matches(TITLE_BLOCK)) continue;
      const each = child.matches(GROUPS) ? [...child.children] : [child];
      for (const control of each) {
        if (!(control instanceof HTMLElement)) continue;
        const words = (control.textContent ?? '').replace(/\s+/g, ' ').trim();
        const name = `${control.className}|${words}`;
        const count = seen.get(name) ?? 0;
        seen.set(name, count + 1);
        keyed.set(`${name}#${count}`, control);
      }
    }
  }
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
      // The ink carries the opacity it painted with, so the copy itself paints whole.
      twin.style.opacity = '1';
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

/**
 * The header's part in a motion, against the controls the new end draws: each one held that is
 * still drawn slides there, each new one fades in, and each gone has its copy put on the card to
 * fade out. Copies an earlier motion put there fade out from where they stand. Reads every box
 * before writing anything.
 *
 * @returns The parts, and the copies it put on the card
 */
export function controlParts(
  held: ReadonlyArray<HeldControl>,
  card: HTMLElement,
  root: ShadowRoot,
  earlier: ReadonlyArray<HTMLElement> = [],
): { parts: DayEffectPart[]; copies: HTMLElement[] } {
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
  const fadesFrom = earlier
    .filter((copy) => copy.isConnected)
    .map((copy) => ({ copy, opacity: Number(getComputedStyle(copy).opacity || 1) }));
  const parts: DayEffectPart[] = [];
  for (const { copy, opacity } of fadesFrom) {
    if (opacity <= 0) continue;
    parts.push({
      element: copy,
      frames: [{ opacity }, { opacity: 0 }],
      duration: LEAVES,
      easing: 'linear',
    });
  }
  for (const { key, element, at } of slots) {
    const was = before.get(key);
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
  const copies: HTMLElement[] = [];
  for (const { key, copy } of held) {
    if (live.has(key) || !copy) continue;
    root.append(copy);
    copies.push(copy);
    parts.push({
      element: copy,
      frames: [{ opacity: Number(copy.style.opacity || 1) }, { opacity: 0 }],
      duration: LEAVES,
      easing: 'linear',
    });
  }
  return { parts, copies };
}
