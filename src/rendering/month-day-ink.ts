import { dayControlOn } from './activation';
import { type ApertureCopy, capturePaint } from './aperture-copy';
import { dateOf, numeralOf } from './day-numerals';
import { gridPaintPieces } from './grid-paint';
import {
  MONTH_FOOT,
  type MonthPaintPiece,
  type PaintBox,
  intersectPaint,
  monthPaintPieces,
  paintsVisibly,
} from './month-paint';
import { getLocalDateKey } from '../utils/format';

type Copy = NonNullable<ReturnType<typeof capturePaint>>;
type MonthPiece = 'band' | 'week' | 'above' | 'below' | 'pane' | 'anchorless';
type DayPiece = 'grid' | 'allDay' | 'facts' | 'week' | 'band';

interface Context {
  readonly card: HTMLElement;
  readonly area: HTMLElement;
  readonly port: PaintBox;
  readonly origin: PaintBox;
  readonly budget: ApertureCopy;
}

interface MonthInk {
  readonly copies: ReadonlyMap<MonthPiece, Copy>;
  readonly anchor?: MonthPaintPiece;
  readonly numeral?: HTMLElement;
  readonly weekMarks: ReadonlyArray<HTMLElement>;
}

type DaysIn = (element: HTMLElement, top: number, bottom: number) => Iterable<HTMLElement>;

const WEEK_MARKS = [
  '.month-narrow-marks:has(.month-narrow-mark)',
  '.month-bar',
  '.month-line',
  '.month-more',
  '.month-tint-name',
  '.month-tint-beside',
  '.todo-month-mark',
].join(', ');

function captureGroups<Part extends string>(
  { card, origin, budget }: Context,
  groups: ReadonlyMap<Part, ReadonlyArray<MonthPaintPiece>>,
): ReadonlyMap<Part, Copy> | undefined {
  const copies = new Map<Part, Copy>();
  for (const [part, pieces] of groups) {
    if (!pieces.length) continue;
    const copy = capturePaint(card, origin, pieces, budget);
    if (!copy) return undefined;
    copies.set(part, copy);
  }
  return budget.allowed ? copies : undefined;
}

const centerIn = (node: HTMLElement, clip: PaintBox): boolean => {
  const { left, right, top, bottom } = node.getBoundingClientRect();
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  return (
    right > left &&
    bottom > top &&
    x >= clip.left &&
    x <= clip.right &&
    y >= clip.top &&
    y <= clip.bottom
  );
};

function numeralFor(week: HTMLElement, key: string): HTMLElement | undefined {
  const cells = [...week.querySelectorAll<HTMLElement>(':scope > .month-day')];
  const index = cells.findIndex((cell) => {
    const time = dayControlOn(cell);
    return time !== undefined && getLocalDateKey(new Date(time)) === key;
  });
  const cell = cells[index];
  return cell && numeralOf(dateOf(cell));
}

/** The day's numeral in a Month week, where its middle is painted inside the week's clip. */
function anchorIn(part: MonthPaintPiece, key: string): HTMLElement | undefined {
  if (!part.element.matches('.month-week')) return;
  const numeral = numeralFor(part.element, key);
  return numeral && centerIn(numeral, part.clip) ? numeral : undefined;
}

/** What counts as painted: what the card shows, or what the ticket holds hidden for its copies. */
const showsFor =
  (held?: number) =>
  (node: HTMLElement): boolean =>
    (held !== undefined && !!node.closest(`[data-gap-held="${held}"]`)) || paintsVisibly(node);

/**
 * Where the Month paints the day's numeral in a week: what a motion turned around on its way into
 * Day must find standing where it left it. Tells a week as a capture does, so a week drawn but
 * clipped is none, as it was none when captured.
 */
export function monthAnchorsOf(
  { area, port }: Pick<Context, 'area' | 'port'>,
  key: string,
  daysIn: DaysIn,
  held?: number,
): PaintBox[] {
  const boxes: PaintBox[] = [];
  for (const part of monthPaintPieces(area, port, daysIn, showsFor(held)))
    if (anchorIn(part, key)) boxes.push(part.box);
  return boxes;
}

/**
 * Captures only visible Month ink, in groups that can move without dragging their siblings. Where
 * another copy `carries` the chosen week, its own is never cloned.
 */
export function captureMonthDayMonth(
  ctx: Context,
  key: string,
  daysIn: DaysIn,
  held?: number,
  carries = false,
): MonthInk | undefined {
  const { area, port, budget } = ctx;
  const pieces: MonthPaintPiece[] = [];
  let anchor: MonthPaintPiece | undefined;
  let numeral: HTMLElement | undefined;
  let band: MonthPaintPiece | undefined;
  for (const part of monthPaintPieces(area, port, daysIn, showsFor(held))) {
    if (!budget.visit()) return undefined;
    pieces.push(part);
    if (part.element.matches('.month-weekdays')) band = part;
    const candidate = anchorIn(part, key);
    if (candidate) {
      anchor = part;
      numeral = candidate;
    }
  }
  const groups = new Map<MonthPiece, MonthPaintPiece[]>();
  for (const part of pieces) {
    // On Back the current Day supplies the copy. The destination band stays native.
    if (held !== undefined && part === band) continue;
    // Nor is the foot held: it stands where it is drawn, and a copy would paint it twice.
    if (held !== undefined && part.element.matches(MONTH_FOOT)) continue;
    const kind: MonthPiece =
      part === band
        ? 'band'
        : part === anchor
          ? 'week'
          : part.element.closest('.month-beside:not(.month-under) > .month-side')
            ? 'pane'
            : !anchor
              ? 'anchorless'
              : part.element.matches('.month-week') && part.box.top < anchor.box.top
                ? 'above'
                : 'below';
    const clip =
      kind === 'above' && band
        ? intersectPaint(part.clip, {
            left: port.left,
            right: port.right,
            top: band.box.bottom,
            bottom: port.bottom,
          })
        : part.clip;
    if (!clip || (carries && kind === 'week')) continue;
    const values = groups.get(kind);
    const visible = clip === part.clip ? part : { ...part, clip };
    if (values) values.push(visible);
    else groups.set(kind, [visible]);
  }
  // Where the carried week is all that shows, the carrier alone moves; nothing is left to copy.
  if (!groups.size)
    return carries && anchor ? { copies: new Map(), anchor, numeral, weekMarks: [] } : undefined;
  const copies = captureGroups(ctx, groups);
  if (!copies) return undefined;
  const week = anchor && copies.get('week')?.copies.get(anchor.element);
  return {
    copies,
    anchor,
    numeral,
    weekMarks: [...(week?.querySelectorAll<HTMLElement>(WEEK_MARKS) ?? [])],
  };
}

function piece(element: HTMLElement | null | undefined, port: PaintBox): MonthPaintPiece[] {
  if (!element) return [];
  const box = element.getBoundingClientRect();
  const clip = intersectPaint(port, box);
  return clip ? [{ element, box, clip }] : [];
}

/** Captures the Day scrollport and the separately painted band, facts, and week row. */
export function captureMonthDayGrid(
  ctx: Context,
  grid: HTMLElement,
  band?: HTMLElement,
): ReadonlyMap<DayPiece, Copy> | undefined {
  const { card, port, budget } = ctx;
  const ink = gridPaintPieces(grid, port, budget);
  if (!ink?.hours.length) return undefined;
  const outer = card.getBoundingClientRect();
  const week = card.querySelector<HTMLElement>('.week-row');
  const groups = new Map<DayPiece, ReadonlyArray<MonthPaintPiece>>([
    ['grid', ink.hours],
    ['allDay', ink.allDay],
    ['facts', piece(card.querySelector<HTMLElement>('.day-facts'), outer)],
    ['week', piece(week, outer)],
    ['band', piece(band, outer)],
  ]);
  return captureGroups(ctx, groups);
}
