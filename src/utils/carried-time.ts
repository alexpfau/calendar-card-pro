/**
 * When what a press in Grid holds starts, after its title: the stylesheet draws it
 * (`.grid-new-event[data-lifted]`), and what has no room for it gives way here.
 */

/** How large that is drawn, as a share of its own size. */
const CARRIED_SCALE = '--calendar-card-grid-carried-scale';

/**
 * Whether a title beside the time a press says has no room for a letter and its ellipsis. By boxes, as
 * one beside a label stands in its line as text does, which has no width of its own to read.
 *
 * @param title - The title
 * @returns Whether it is cut down to less
 */
function isCrowdedOut(title: HTMLElement): boolean {
  const line = title.parentElement!;
  const own = title.getBoundingClientRect();
  const around = line.getBoundingClientRect();
  const room = Math.min(own.right, around.right) - Math.max(own.left, around.left);
  const isCut = title.scrollWidth > title.clientWidth || own.width > room + 1;
  const letters = 1.5 * parseFloat(getComputedStyle(title).fontSize);
  const scale = line.offsetWidth > 0 ? around.width / line.offsetWidth : 1;
  return isCut && room < letters * scale;
}

/**
 * Draws the time a press says smaller where even alone it is wider than its line.
 *
 * @param line - What it stands on, alone
 * @param sized - What its size is written on
 * @param scale - The size it has, as a share of its own
 */
function fitCarriedTime(line: HTMLElement, sized: HTMLElement, scale: number): void {
  const room = line.clientWidth;
  const taken = line.scrollWidth;
  if (taken <= room) return;
  const { paddingInlineStart, paddingInlineEnd, fontSize } = getComputedStyle(line);
  const start = parseFloat(paddingInlineStart) || 0;
  const free = room - start - (parseFloat(paddingInlineEnd) || 0);
  // Half its size at the least, and large text down to one still read.
  const least = Math.min(0.5, 10 / parseFloat(fontSize)) || 0.5;
  const share = Math.max(least, Math.floor((100 * free) / (taken - start)) / 100);
  sized.style.setProperty(CARRIED_SCALE, String(scale * share));
}

/**
 * Marks the blocks a press holds whose fit left them no time row, for the stylesheet to draw when
 * they start after their titles. Once they are fitted, so the title was given the whole line; it
 * gives way to the time then, cut with its ellipsis.
 *
 * @param blocks - The blocks just fitted
 */
export function markUntimed(blocks: Iterable<HTMLElement>): void {
  const held = [...blocks].filter((block) => block.parentElement?.matches('[data-lifted]'));
  const untimed = held.map(
    (block) => !block.querySelector('.time-actual')?.getClientRects().length,
  );
  const late = held.filter((_, index) => untimed[index]);
  for (const block of late) {
    // The time takes the size the title was fitted at.
    const title = block.querySelector<HTMLElement>('.summary');
    block.style.setProperty(
      CARRIED_SCALE,
      title?.style.getPropertyValue('--calendar-card-grid-title-scale') || '1',
    );
    block.dataset.untimed = '';
  }
  // A title left no room for a letter and its ellipsis gives way whole.
  const alone = late.filter((block) => {
    const title = block.querySelector<HTMLElement>('.event-title');
    return title !== null && isCrowdedOut(title);
  });
  for (const block of alone) block.dataset.untimed = 'alone';
  for (const block of alone) {
    const line = block.querySelector<HTMLElement>('.summary-row');
    if (!line || line.scrollWidth <= line.clientWidth) continue;
    block.dataset.untimed = 'alone bare';
    fitCarriedTime(line, block, Number.parseFloat(block.style.getPropertyValue(CARRIED_SCALE)));
  }
}

/**
 * The same for a to-do's marker, whose time always stands after its title: too narrow for both, it
 * keeps its ring and the time, then the time alone, then that smaller.
 *
 * @param host - What it is drawn into
 */
export function fitCarriedTodo(host: HTMLElement): void {
  const marker = host.querySelector<HTMLElement>('.todo-grid-marker.grid-carried');
  const title = marker?.querySelector<HTMLElement>('.todo-grid-title');
  if (!marker || !title) return;
  marker.removeAttribute('data-untimed');
  marker.style.removeProperty(CARRIED_SCALE);
  if (!isCrowdedOut(title)) return;
  marker.dataset.untimed = 'alone';
  if (marker.scrollWidth <= marker.clientWidth) return;
  marker.dataset.untimed = 'alone bare';
  fitCarriedTime(marker, marker, 1);
}
