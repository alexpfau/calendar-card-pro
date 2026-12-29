/**
 * What of Grid's days lies past the hours in view (backlog item 1051): a small count at either end of a
 * day, "1 earlier" and "2 later", which a press goes to, and the title of an event that began before
 * them, which stays at the top of what is seen of it.
 *
 * Where the hours scroll, both follow the scroll without a render. Where only the set hours are drawn,
 * as on a phone, the count says what they leave out, and a press opens the day.
 */

import { mdiArrowDown, mdiArrowUp } from '@mdi/js';
import { type TemplateResult, html } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { drawnScale } from './edge-fade';
import { stopCardGesture } from './toolbar';
import * as Localize from '../translations/localize';
import { computedPx } from '../utils/content-box';
import * as Grid from '../utils/grid';
import { resolveLineHeightPx } from '../utils/grid-detail-fit';
import { GRID_LEAD, type GridBand } from '../utils/grid-hours';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import { prefersReducedMotion } from '../utils/media';

/** How much of an event has to be in view to say which one it is: a line of its title, in pixels. */
const LINE = 16;

/** The same as a share of an event too short for a line. */
const PART = 0.6;

/** What a count covers at its end of the day, in pixels, and how narrow a day has room for its words. */
const MARK_ROOM = 26;
const WORDS_FROM = 84;

/**
 * Whether a block can clip its words without being what they scroll in, which the stylesheet asks alike:
 * Safari gets that right from 17 on. Before, they scroll away with their block.
 */
const CAN_STICK =
  typeof CSS !== 'undefined' &&
  CSS.supports?.('(overflow: clip) and (contain-intrinsic-size: 1px)') === true;

/** The room a block keeps over its title, in pixels. */
const BLOCK_TOP = 2;

/** One timed event of a day, as its counts go by it. */
export interface PastSpan {
  readonly startMin: number;
  readonly endMin: number;
}

/** What a day's counts are told from, on the element that holds them. */
interface PastHolder extends HTMLElement {
  calendarCardPast?: {
    readonly spans: ReadonlyArray<PastSpan>;
    /** The hours drawn, where they don't scroll through the whole day. */
    readonly band: GridBand | null;
    readonly language: string;
    readonly day: string;
    readonly open?: (button: HTMLElement) => void;
  };
}

type End = 'before' | 'after';

const ENDS: ReadonlyArray<End> = ['before', 'after'];

/** Scrolls the hours by hand: to a place, in pixels down the events area. */
export type GoTo = (top: number) => void;

/**
 * The counts at both ends of a day, or of one of its lanes, empty until they are counted.
 *
 * @param past - What they are told from
 * @param lane - The lane and how many there are, or undefined for the whole day
 * @returns The counts
 */
export function renderPast(
  past: NonNullable<PastHolder['calendarCardPast']>,
  lane?: { readonly index: number; readonly of: number },
): TemplateResult {
  return html`<div
    class="grid-past"
    style=${styleMap(lane ? { '--lane': String(lane.index), '--lanes': String(lane.of) } : {})}
    .calendarCardPast=${past}
  >
    ${ENDS.map(
      (end) =>
        html`<button
          class="grid-past-mark"
          type="button"
          data-end=${end}
          hidden
          @pointerdown=${stopCardGesture}
          .calendarCardDaySlot=${Activation.COVERED}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d=${end === 'before' ? mdiArrowUp : mdiArrowDown}></path>
          </svg>
          <span></span>
        </button>`,
    )}
  </div>`;
}

/** What it asks of the card. */
export interface GridPastHost {
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  /** Notes that a hand is on the hours, so where they go to is kept. */
  handled(): void;
}

/** A block of a day, as it lies on the hours. */
interface Block {
  readonly element: HTMLElement;
  readonly top: number;
  readonly bottom: number;
  /**
   * Where each line of what it says ends, from its top, and where its words have to end, read once it
   * first passes the edge.
   */
  words?: { readonly lines: ReadonlyArray<number>; readonly until: number };
  /** How much of that is shown, or undefined where all of it is. */
  shown?: number;
}

/** A day as last measured, in the pixels of what scrolls. */
interface DaySeen {
  readonly body: HTMLElement;
  readonly from: number;
  readonly perMinute: number;
  readonly blocks: Block[];
  /** Its counts, and how wide each has room to be. */
  readonly counts: ReadonlyArray<{ readonly holder: PastHolder; readonly width: number }>;
}

/** One card's. */
export class GridPast {
  constructor(private readonly _host: GridPastHost) {}

  private _area: HTMLElement | null = null;
  private _days: ReadonlyArray<DaySeen> = [];
  private _pinned = 0;

  /** Reads where the days and their events lie, and says what is past the hours in view. */
  measure(): void {
    const area = this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
    const bodies = [...(area?.querySelectorAll<HTMLElement>('.grid-day-body') ?? [])];
    if (!area || bodies.length === 0) {
      this.release();
      return;
    }
    const scrolls = area.querySelector('.grid-container.whole-day') !== null;
    this._listen(scrolls ? area : null);
    this._pinned = computedPx(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY));
    const scale = drawnScale(area);
    const known = new Map(this._days.flatMap(({ blocks }) => blocks.map((b) => [b.element, b])));
    this._days = bodies.map((body) => {
      const slot = Activation.daySlotOn(body);
      const height = body.offsetHeight;
      const minutes = slot?.kind === 'time' ? slot.endMin - slot.startMin : 0;
      const blocks = scrolls
        ? [...body.querySelectorAll<HTMLElement>('.grid-day-plane > .grid-event')].map(
            (element): Block => {
              const pct = Grid.blockSpanPct(element);
              const top = (pct.top / 100) * height;
              const was = known.get(element);
              known.delete(element);
              return {
                element,
                top,
                bottom: top + (pct.height / 100) * height,
                ...(was?.words && { words: was.words }),
                ...(was?.shown !== undefined && { shown: was.shown }),
              };
            },
          )
        : [];
      const from =
        (body.getBoundingClientRect().top - area.getBoundingClientRect().top) / scale -
        area.clientTop +
        area.scrollTop;
      const counts = [...body.querySelectorAll<PastHolder>(':scope > .grid-past')].map(
        (holder) => ({ holder, width: holder.clientWidth }),
      );
      return { body, from, perMinute: minutes > 0 ? height / minutes : 0, blocks, counts };
    });
    for (const left of known.values()) uncut(left);
    this.sync();
  }

  /** How far the area is scrolled, and how high it is, as last read. */
  private _at = { top: 0, height: 0 };

  /** Says what is past the hours in view, wherever they are scrolled to. */
  readonly sync = (): void => {
    const area = this._area;
    if (area) this._at = { top: area.scrollTop, height: area.clientHeight };
    this.again();
  };

  /** The same where they were last read, which has nothing laid out for it. */
  again(): void {
    const area = this._area;
    const top = this._at.top + this._pinned;
    const bottom = this._at.top + this._at.height;
    // Everything read before anything is written, or each day would have the browser lay it out anew.
    if (area) {
      for (const { blocks, from } of this._days) {
        for (const block of blocks) {
          if (crosses(block, top - from)) block.words ??= wordsOf(block);
        }
      }
    }
    for (const day of this._days) {
      if (area) for (const block of day.blocks) cut(block, top - day.from);
      this._count(day, area ? [top - day.from, bottom - day.from] : null);
    }
  }

  /**
   * Shows every event's words whole while they are fitted to their blocks.
   *
   * @param blocks - The blocks fitted
   */
  whole(blocks: Iterable<HTMLElement>): void {
    const fitted = new Set(blocks);
    for (const { blocks: own } of this._days) {
      for (const block of own) {
        if (!fitted.has(block.element)) continue;
        uncut(block);
        block.words = undefined;
      }
    }
  }

  /** Lets go of the page. */
  release(): void {
    for (const { blocks } of this._days) blocks.forEach(uncut);
    this._days = [];
    this._listen(null);
  }

  private _listen(area: HTMLElement | null): void {
    if (this._area === area) return;
    this._area?.removeEventListener('scroll', this.sync);
    this._area = area;
    area?.addEventListener('scroll', this.sync, { passive: true });
  }

  private _count(day: DaySeen, seen: readonly [number, number] | null): void {
    for (const { holder, width } of day.counts) {
      const past = holder.calendarCardPast;
      if (!past) continue;
      const { band } = past;
      const at = ({ startMin, endMin }: PastSpan) => {
        const start = startMin * day.perMinute;
        const end = Math.max(start + 1, endMin * day.perMinute);
        const needs = Math.min(LINE, (end - start) * PART);
        return { start, end, needs };
      };
      const isPast: Record<End, (span: PastSpan) => boolean> = {
        before: (span) => {
          if (band)
            return (
              !Grid.intersectsBand(span.startMin, span.endMin, band) && span.startMin < band.endMin
            );
          const { start, end, needs } = at(span);
          return seen !== null && start < seen[0] && end - seen[0] < needs;
        },
        after: (span) => {
          if (band)
            return (
              !Grid.intersectsBand(span.startMin, span.endMin, band) && span.startMin >= band.endMin
            );
          const { start, end, needs } = at(span);
          return seen !== null && end > seen[1] && seen[1] - start < needs;
        },
      };
      for (const button of holder.children as HTMLCollectionOf<HTMLButtonElement>) {
        const end = button.dataset.end as End;
        const out = past.spans.filter(isPast[end]);
        button.hidden = out.length === 0;
        if (out.length === 0) continue;
        const edge = seen?.[end === 'before' ? 0 : 1] ?? 0;
        const [from, until] =
          end === 'before' ? [edge, edge + MARK_ROOM] : [edge - MARK_ROOM, edge];
        // Beside a title it keeps to its end of the line, its number alone.
        const isOver =
          seen !== null &&
          past.spans.some((span) => {
            if (isPast[end](span)) return false;
            const { start, end: last } = at(span);
            return start < until && last > from && (end === 'before' || start > from - LINE);
          });
        const words = Localize.getTranslations(past.language)[
          end === 'before' ? 'countEarlier' : 'countLater'
        ].replace('{count}', () => String(out.length));
        const isShort = isOver || width < WORDS_FROM;
        this._told.set(button, { day, end, out });
        const told = `${isOver} ${isShort} ${words}, ${past.day}`;
        if (button.dataset.told === told) continue;
        button.dataset.told = told;
        button.toggleAttribute('data-beside', isOver);
        button.querySelector('span')!.textContent = isShort ? String(out.length) : words;
        button.setAttribute('aria-label', `${words}, ${past.day}`);
        button.onclick = this._pressed;
      }
    }
  }

  /** What each count stands for. */
  private readonly _told = new WeakMap<
    EventTarget,
    { readonly day: DaySeen; readonly end: End; readonly out: ReadonlyArray<PastSpan> }
  >();

  private readonly _pressed = (event: MouseEvent): void => {
    stopCardGesture(event);
    const button = event.currentTarget as HTMLButtonElement;
    const told = this._told.get(button);
    const past = (button.parentElement as PastHolder | null)?.calendarCardPast;
    if (!told || !past) return;
    if (past.band) past.open?.(button);
    else this._go(told.day, told.end, told.out);
  };

  /** Scrolls to what a count stands for: all of it, or as much as there is room for. */
  private _go(day: DaySeen, end: End, out: ReadonlyArray<PastSpan>): void {
    const area = this._area;
    if (!area) return;
    const first = day.from + Math.min(...out.map(({ startMin }) => startMin)) * day.perMinute;
    const last = day.from + Math.max(...out.map(({ endMin }) => endMin)) * day.perMinute;
    const under = first - this._pinned - GRID_LEAD;
    const top = end === 'before' ? under : Math.min(under, last - area.clientHeight + GRID_LEAD);
    this._host.handled();
    area.scrollTo({
      top: Math.max(0, top),
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    });
  }
}

/** Where each line of a block's words ends, from the top of the block's words. */
function linesOf(content: HTMLElement): number[] {
  const from = content.offsetTop;
  return [...content.children].flatMap((child) => {
    const row = child as HTMLElement;
    if (row.offsetHeight === 0) return [];
    const top = row.offsetTop - from;
    const end = top + row.offsetHeight;
    if (!row.classList.contains('summary-row')) return [end];
    const title = row.querySelector('.event-title');
    const line = title ? resolveLineHeightPx(getComputedStyle(title)) : NaN;
    if (!(line > 0)) return [end];
    const lines = Math.max(1, Math.round((end - top) / line));
    return Array.from({ length: lines }, (_, at) =>
      at === lines - 1 ? end : top + line * (at + 1),
    );
  });
}

const contentOf = ({ element }: Block): HTMLElement | null =>
  element.querySelector<HTMLElement>('.grid-event-disclosure > .event-content');

/** Whether a block began before the hours in view and goes on in them. */
const crosses = (block: Block, edge: number): boolean =>
  CAN_STICK && block.top + BLOCK_TOP < edge && block.bottom > edge;

/** Reads a block's words, of which one with room for one line alone, drawn in a way of its own, has none. */
function wordsOf(block: Block): NonNullable<Block['words']> {
  const content = contentOf(block);
  const holder = content?.parentElement;
  if (!content || !holder || block.element.dataset.gridTitleFit) return { lines: [], until: 0 };
  return {
    lines: linesOf(content),
    until: Math.min(block.bottom, block.top + holder.offsetTop + holder.offsetHeight),
  };
}

/** Shows a block's words where they are drawn, all of them. */
function uncut(block: Block): void {
  if (block.shown === undefined) return;
  block.shown = undefined;
  delete block.element.dataset.gridCut;
  contentOf(block)?.style.removeProperty('max-height');
}

/**
 * Keeps the words of a block that began before the hours in view at the top of what is seen of it, as
 * many lines as fit there, the title first.
 *
 * @param block - The block
 * @param edge - Where the hours in view begin, from the day's start
 */
function cut(block: Block, edge: number): void {
  const { words, element } = block;
  if (!words || !crosses(block, edge)) {
    uncut(block);
    return;
  }
  const room = words.until - edge - BLOCK_TOP;
  const shown = Math.max(0, ...words.lines.filter((line) => line <= room + 0.5));
  if (shown === block.shown) return;
  if (shown === 0) {
    uncut(block);
    return;
  }
  block.shown = shown;
  element.dataset.gridCut = '';
  contentOf(block)!.style.maxHeight = `${shown}px`;
}
