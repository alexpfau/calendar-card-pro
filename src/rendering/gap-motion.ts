/**
 * Opens a day out of a month as a gap: the weeks above the pressed one leave upward, those below
 * downward, and the pressed week goes where the week over the day stands. The way back closes it.
 *
 * What moves is copies, one group for each side, made and started before the card works out what
 * comes next. Only `transform` and `opacity` change, which the browser moves without the card.
 */

import * as Activation from './activation';
import * as Dates from '../utils/dates';
import { fromFirstFrame, staysStill } from '../utils/switch-motion';

/** How long the weeks take, in milliseconds. */
const PARTING = 340;

/** Fast at once, slow to arrive. */
const EASING = 'cubic-bezier(0.25, 0.1, 0.1, 1)';

/** How long what is under the weeks takes to come or go. */
const FADE = 200;

/** What the copies are drawn in: as large as the card, in a root of its own, so nothing of the card finds them. */
const LAYER = `position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;margin:0`;

/** Takes what a copy's surroundings draw themselves off them; they are there for the styles alone. */
const SHELL = `position:absolute;display:block;box-sizing:border-box;margin:0;padding:0;border:0;min-width:0;min-height:0;max-width:none;max-height:none;overflow:visible;background:none;box-shadow:none;backdrop-filter:none;mask:none;-webkit-mask:none;transform:none;transition:none;animation:none;opacity:1;outline:none`;

/** What a gap asks of the card. */
export interface GapHost {
  renderRoot(): HTMLElement | DocumentFragment;
}

/** One group of copies that move together. */
interface Group {
  readonly mover: HTMLElement;
  /** What the copies stand in, by what the originals stand in. */
  readonly shells: Map<Element, HTMLElement>;
}

/** The weeks of a month as they stand around one of them. */
interface Weeks {
  readonly head: HTMLElement | null;
  readonly above: HTMLElement[];
  readonly own: HTMLElement;
  readonly below: HTMLElement[];
  /** Where the weeks show: under the weekday names, down to the end of what scrolls. */
  readonly port: DOMRect;
}

const meets = (a: DOMRect, b: DOMRect) =>
  a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5 && a.right > b.left && a.left < b.right;

/** The part of a box inside another one. */
function within(a: DOMRect, b: DOMRect): DOMRect {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  return new DOMRect(
    left,
    top,
    Math.max(0, Math.min(a.right, b.right) - left),
    Math.max(0, Math.min(a.bottom, b.bottom) - top),
  );
}

/** The middle of a week's numbers on the screen, in a month or in the week over a day. */
function numberTop(week: HTMLElement, inMonth: boolean): number {
  const number = week.querySelector(inMonth ? '.month-date .day, .month-date' : '.week-day > .day');
  const box = (number ?? week).getBoundingClientRect();
  return (box.top + box.bottom) / 2;
}

/** One card's gap: at most one at a time. */
export class GapMotion {
  constructor(private readonly _host: GapHost) {}

  private _layer: HTMLElement | null = null;
  private _root: ShadowRoot | null = null;
  private _motions: Animation[] = [];
  private _opens = false;
  /** The copy of the pressed week. */
  private _own: HTMLElement | null = null;
  /** Where its numbers stand on the screen: at the end of the way in, or in the row on the way back. */
  private _ownTop = 0;
  private _from = 0;

  /** Resolves once the copies are on their way, which the next draw waits for. */
  held: Promise<void> | null = null;

  private get _card(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('ha-card');
  }

  private get _area(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.content-container');
  }

  private get _row(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.week-row');
  }

  /** The weeks on the screen around the one a day is in, or null where the month shows no such week. */
  private _weeksAround(day: Date): Weeks | null {
    const area = this._area;
    if (!area) return null;
    const weeks = [...area.querySelectorAll<HTMLElement>('.month-week')];
    const at = Dates.startOfDay(day).getTime();
    const own = weeks.find((week) =>
      [...week.querySelectorAll<HTMLElement>(Activation.DAYS_NAMED)].some((each) => {
        const drawn = Activation.dayControlOn(each) ?? Activation.dayNamedBy(each);
        return drawn !== undefined && Dates.startOfDay(new Date(drawn)).getTime() === at;
      }),
    );
    if (!own) return null;
    const head = area.querySelector<HTMLElement>('.month-weekdays');
    const track = own.closest('.month-track');
    let port = area.getBoundingClientRect();
    if (track) port = within(port, track.getBoundingClientRect());
    const under = head?.getBoundingClientRect().bottom ?? port.top;
    if (under > port.top)
      port = new DOMRect(port.left, under, port.width, Math.max(0, port.bottom - under));
    const seen = weeks.filter((week) => meets(week.getBoundingClientRect(), port));
    const at_ = seen.indexOf(own);
    return at_ < 0
      ? null
      : { head, above: seen.slice(0, at_), own, below: seen.slice(at_ + 1), port };
  }

  /** What stands beside or under the weeks: the Day List and what else a small month has. */
  private get _rest(): { under: HTMLElement[]; beside: HTMLElement[] } {
    const area = this._area!;
    const lists = [...area.querySelectorAll<HTMLElement>('.month-side, .month-day-list')].filter(
      (each) => !each.parentElement!.closest('.month-side, .month-day-list'),
    );
    const weeks = area.querySelector('.month-container')?.getBoundingClientRect();
    const under = lists.filter((each) => {
      const box = each.getBoundingClientRect();
      return weeks && box.left < weeks.right - 1 && box.right > weeks.left + 1;
    });
    return { under, beside: lists.filter((each) => !under.includes(each)) };
  }

  /**
   * Starts it before the card draws what comes next.
   *
   * @param into - Whether the day opens
   * @param day - The day
   * @returns Whether there is a gap to open or close here
   */
  start(into: boolean, day: Date): boolean {
    this.end();
    const area = this._area;
    const card = this._card;
    const sheets = (this._host.renderRoot() as ShadowRoot).adoptedStyleSheets;
    if (!area || !card || !sheets?.length || document.hidden || staysStill(area)) return false;
    if (into ? !this._weeksAround(day) : !this._row) return false;
    this._layer = document.createElement('div');
    this._layer.className = 'gap-copies';
    this._layer.setAttribute('aria-hidden', 'true');
    this._layer.style.cssText = LAYER;
    this._root = this._layer.attachShadow({ mode: 'open' });
    this._root.adoptedStyleSheets = [...sheets];
    this._opens = into;
    if (into) this._part(day);
    else this._fadeDay();
    card.append(this._layer);
    this._from = performance.now();
    // The browser needs one frame to take the copies over; from there they move without the page.
    this.held = new Promise((resolve) => {
      const go = () => {
        clearTimeout(late);
        this.held = null;
        resolve();
      };
      const late = setTimeout(go, 100);
      requestAnimationFrame(() => setTimeout(go));
    });
    return true;
  }

  /** Has the month come apart around a day's week. */
  private _part(day: Date): void {
    const weeks = this._weeksAround(day)!;
    const { head, above, own, below, port } = weeks;
    const box = own.getBoundingClientRect();
    const up = port.top - box.top;
    const down = port.bottom - box.bottom;
    const { under, beside } = this._rest;
    const pane = this._pane(port);
    if (beside.length) this._fade(this._group(beside), 1, 0, FADE);
    if (above.length) this._slide(this._group(above, pane), 0, up);
    if (below.length || under.length) this._slide(this._group([...below, ...under], pane), 0, down);
    const { mover } = this._group([own], this._pane(this._area!.getBoundingClientRect()));
    this._slide({ mover }, 0, up);
    if (head) this._fade(this._group([head]), 1, 0, FADE);
    // It goes once the week over the day is there to take its place.
    this._own = mover.firstElementChild as HTMLElement;
    this._ownTop = numberTop(own, true) + up;
    // The month itself is under its copies, and goes with the first frame of them.
    this._motions.push(this._area!.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1e5 }));
  }

  /** Has the day go, before the month is there. */
  private _fadeDay(): void {
    const area = this._area!;
    this._ownTop = numberTop(this._row!, false);
    this._fade(this._group([area]), 1, 0, FADE);
    this._fade(this._group([this._row!]), 1, 0, FADE * 0.6);
    this._motions.push(area.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1e5 }));
  }

  /**
   * Goes on once the card has drawn what it led to, before a frame paints that.
   *
   * @param day - The day opened, or the one the month comes back around
   * @returns Whether it had anything to go on with
   */
  goOn(day: Date): boolean {
    const area = this._area;
    if (!this._layer || !area) return false;
    const last = this._motions[this._motions.length - 1];
    if (this._opens) {
      last.cancel();
      const left = Math.max(0, PARTING - (performance.now() - this._from));
      const comes = area.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: FADE + 40,
        easing: 'ease-out',
        fill: 'backwards',
      });
      fromFirstFrame(comes);
      this._motions.push(comes);
      const row = this._row;
      const own = this._own!;
      const delay = row ? left * 0.5 : 0;
      const options = { duration: FADE, delay, fill: 'both' } as const;
      const gives = [
        own.animate([{ opacity: 1 }, { opacity: 0 }], { ...options, easing: 'ease-in' }),
      ];
      if (row) {
        gives.push(
          row.animate([{ opacity: 0 }, { opacity: 1 }], { ...options, fill: 'backwards' }),
        );
        const by = numberTop(row, false) - this._ownTop;
        const inner = own.firstElementChild as HTMLElement;
        const land = [{ transform: 'none' }, { transform: `translateY(${by}px)` }];
        gives.push(
          inner.animate(land, { duration: Math.max(left, 1), easing: EASING, fill: 'both' }),
        );
      }
      for (const each of gives) fromFirstFrame(each);
      this._motions.push(...gives);
    } else if (!this._close(day)) {
      last.cancel();
      const comes = area.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: FADE + 40,
        fill: 'backwards',
      });
      fromFirstFrame(comes);
      this._motions.push(comes);
    }
    const { _layer: layer, _motions: motions } = this;
    void Promise.allSettled(
      motions.filter((each) => each !== last).map((each) => each.finished),
    ).then(() => {
      if (this._layer === layer) this.end();
    });
    return true;
  }

  /** Has the month close around a day's week. */
  private _close(day: Date): boolean {
    const weeks = this._weeksAround(day);
    if (!weeks) return false;
    const { head, above, own, below, port } = weeks;
    const box = own.getBoundingClientRect();
    const up = port.top - box.top;
    const down = port.bottom - box.bottom;
    const { under, beside } = this._rest;
    const from = this._motions.length;
    const pane = this._pane(port);
    if (beside.length) this._fade(this._group(beside), 0, 1, PARTING);
    if (above.length) this._slide(this._group(above, pane), up, 0);
    if (below.length || under.length) this._slide(this._group([...below, ...under], pane), down, 0);
    const group = this._group([own], this._pane(this._area!.getBoundingClientRect()));
    this._slide(group, this._ownTop - numberTop(own, true), 0);
    this._fade(group, 0, 1, FADE * 0.6);
    if (head) this._fade(this._group([head]), 0, 1, FADE, FADE * 0.4);
    for (const each of this._motions.slice(from)) fromFirstFrame(each);
    return true;
  }

  /** Takes it all away, wherever it is. */
  end(): void {
    for (const each of this._motions) each.cancel();
    this._motions = [];
    this._own = null;
    this._layer?.remove();
    this._layer = this._root = null;
  }

  /** Whether one is under way. */
  get runs(): boolean {
    return this._layer !== null;
  }

  private _slide({ mover }: Pick<Group, 'mover'>, from: number, to: number): void {
    this._motions.push(
      mover.animate(
        [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }],
        { duration: PARTING, easing: EASING, fill: 'both' },
      ),
    );
  }

  private _fade(group: Group, from: number, to: number, duration: number, delay = 0): void {
    this._motions.push(
      group.mover.animate([{ opacity: from }, { opacity: to }], { duration, delay, fill: 'both' }),
    );
  }

  /** A window the weeks are seen through, which stands still. */
  private _pane(port: DOMRect): HTMLElement {
    const pane = document.createElement('div');
    const card = this._card!;
    const on = card.getBoundingClientRect();
    pane.style.cssText = `position:absolute;overflow:hidden;left:${port.left - on.left - card.clientLeft}px;top:${port.top - on.top - card.clientTop}px;width:${port.width}px;height:${port.height}px`;
    this._root!.append(pane);
    return pane;
  }

  /**
   * Copies parts of the card, each where it stands, in bare copies of what it stands in, so the
   * card's styles read it as they do the original.
   *
   * @param parts - The parts
   * @param pane - What it is seen through, or the whole card
   * @returns The group
   */
  private _group(parts: ReadonlyArray<HTMLElement>, pane?: HTMLElement): Group {
    const card = this._card!;
    const mover = document.createElement('div');
    const at = card.getBoundingClientRect();
    const inside = { left: at.left + card.clientLeft, top: at.top + card.clientTop };
    const left = pane ? parseFloat(pane.style.left) : 0;
    const top = pane ? parseFloat(pane.style.top) : 0;
    mover.style.cssText = `position:absolute;left:${-left}px;top:${-top}px;width:${card.clientWidth}px;height:${card.clientHeight}px;will-change:transform,opacity`;
    const shells = new Map<Element, HTMLElement>();
    const scrolls: Array<() => void> = [];
    const put = (node: HTMLElement, box: DOMRect, parent: { left: number; top: number }) => {
      node.style.cssText += `;left:${box.left - parent.left}px;top:${box.top - parent.top}px;width:${box.width}px;height:${box.height}px;right:auto;bottom:auto`;
    };
    const shellOf = (element: Element): HTMLElement => {
      const known = shells.get(element);
      if (known) return known;
      const shell = element.cloneNode(false) as HTMLElement;
      shell.removeAttribute('id');
      shell.removeAttribute('tabindex');
      shell.style.cssText += `;${SHELL}`;
      const box = element.getBoundingClientRect();
      if (element === card) {
        put(shell, box, inside);
        mover.append(shell);
      } else {
        const parent = element.parentElement!;
        put(shell, box, parent.getBoundingClientRect());
        shellOf(parent).append(shell);
      }
      shells.set(element, shell);
      return shell;
    };
    for (const part of parts) {
      const copy = part.cloneNode(true) as HTMLElement;
      copy.style.cssText += ';position:absolute;margin:0;box-sizing:border-box';
      if (pane) copy.style.backgroundColor = getComputedStyle(card).backgroundColor;
      const parent = part.parentElement!;
      put(copy, part.getBoundingClientRect(), parent.getBoundingClientRect());
      shellOf(parent).append(copy);
      // A week scrolls nothing of its own; a list beside it does, and the hours of a day.
      const all = part.matches('.month-week, .month-weekdays')
        ? []
        : [part, ...part.querySelectorAll<HTMLElement>('*')];
      const copies = all.length ? [copy, ...copy.querySelectorAll<HTMLElement>('*')] : [];
      all.forEach(({ scrollTop, scrollLeft }, at) => {
        if (scrollTop || scrollLeft) scrolls.push(() => copies[at].scrollTo(scrollLeft, scrollTop));
      });
    }
    (pane ?? this._root!).append(mover);
    if (scrolls.length) requestAnimationFrame(() => scrolls.forEach((each) => each()));
    return { mover, shells };
  }
}
