/** The week over a single day (`slid-card.ts`), and a finger on it. */
import { FRAME, type Mounted, touch } from './slid-card';

/** How wide a week is where nothing is laid out, and how far a finger goes before it has the week. */
export const WIDTH = 100;
const SLOP = 8;

export const rootOf = ({ card }: Mounted): ShadowRoot => card.shadowRoot;
export const weekRow = (card: Mounted) => rootOf(card).querySelector<HTMLElement>('.week-row')!;

/** The date open, as the row itself has it. */
export const openIn = (card: Mounted) =>
  weekRow(card).querySelector<HTMLElement>(':scope > [aria-pressed="true"]')?.dataset.day;

/**
 * A finger on the week, which takes it so many widths of a week on.
 *
 * @param card - The card
 * @param by - How many, back below 0
 * @param options - Over how many frames, and whether it lifts there
 * @returns Lifts it
 */
export const pull = async (card: Mounted, by: number, { frames = 6, lifts = true } = {}) => {
  const sign = card.card.style.direction === 'rtl' ? 1 : -1;
  const on = weekRow(card);
  touch(on, 'touchstart', [200, 20]);
  const way = sign * (by * WIDTH + Math.sign(by) * SLOP);
  for (let frame = 1; frame <= frames; frame += 1) {
    await card.settle(FRAME);
    touch(on, 'touchmove', [200 + (way * frame) / frames, 20]);
  }
  const lift = () => touch(on, 'touchend', [200 + way, 20]);
  if (lifts) lift();
  return lift;
};
