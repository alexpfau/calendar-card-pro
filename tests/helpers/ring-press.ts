/**
 * Presses on a dense to-do line (a Month line, a Grid pill or a Grid marker) as a browser sends
 * them: `pointerdown`, which says what the pointer is, then `click`. happy-dom computes no layout,
 * so {@link layOutLine} places the line and its ring first: the line 120 px wide from x = 10 and
 * 20 px tall from y = 50, its ring 12 px wide from x = 12.
 */

/** Where a press lands: the ring's middle, or the title, well past the ring's hit area. */
export const ON_RING = { x: 18, y: 60 } as const;
export const ON_TITLE = { x: 80, y: 60 } as const;

/**
 * Places a line and its ring where a browser would.
 *
 * @param line - The line
 * @returns The line
 */
export function layOutLine(line: HTMLElement): HTMLElement {
  const box = new DOMRect(10, 50, 120, 20);
  line.getBoundingClientRect = () => box;
  const ring = line.querySelector<HTMLElement>('.todo-line-ring')!;
  const own = new DOMRect(12, 54, 12, 12);
  ring.getBoundingClientRect = () => own;
  return line;
}

/**
 * Presses a line: a pointer going down where it says, then the click it makes where it comes up.
 *
 * @param line - The line, laid out
 * @param pointerType - What presses: `mouse`, `touch` or `pen`
 * @param at - Where it goes down, in client coordinates
 * @param options - Where it comes up, by default where it went down, and its button, by default
 *   the main one
 */
export function pressLine(
  line: HTMLElement,
  pointerType: 'mouse' | 'touch' | 'pen',
  at: { x: number; y: number },
  { up = at, button = 0 }: { up?: { x: number; y: number }; button?: number } = {},
): void {
  const flags = { bubbles: true, composed: true };
  line.dispatchEvent(
    new PointerEvent('pointerdown', {
      ...flags,
      clientX: at.x,
      clientY: at.y,
      pointerType,
      button,
    }),
  );
  line.dispatchEvent(
    new MouseEvent('click', { ...flags, clientX: up.x, clientY: up.y, detail: 1 }),
  );
}
