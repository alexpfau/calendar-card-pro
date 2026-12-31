import { nothing } from 'lit';

import type { MotionTicket } from './motion-ticket';

const PART = {
  month: '.month-week',
  side: '.month-day-list',
  band: '.month-weekdays',
  weekRow: '.week-row',
  numerals: '.week-day > .day',
  grid: '.grid-container',
  allday: '.grid-allday-row',
  facts: '.day-facts',
  title: '.toolbar-month-text',
} as const;

export type DayMotionPart = keyof typeof PART;
type Region = 'grid' | 'allday' | 'facts';
type Mark = 'gapHeld' | 'gapLocked';

let drawing: DayMotionHolds | undefined;

/** The current card's visual owner for this template part. */
export const dayHeld = (part: DayMotionPart) => drawing?.holder(part) ?? nothing;

/** The current card's interaction owner for this template part. */
export const dayLocked = (part: Region) => drawing?.locker(part) ?? nothing;

function drawWith<T>(holds: DayMotionHolds, run: () => T): T {
  const previous = drawing;
  drawing = holds;
  try {
    return run();
  } finally {
    drawing = previous;
  }
}

/** Keeps the template's visual owner and the already painted nodes in agreement. */
export class DayMotionHolds {
  private readonly _held = new Map<DayMotionPart, number>();
  private readonly _locked = new Map<DayMotionPart, number>();

  constructor(
    private readonly _root: () => ParentNode | undefined,
    private readonly _update: () => void,
  ) {}

  /** Exposes this card's state for the synchronous Lit draw, including its separate week row. */
  draw<T>(run: () => T): T {
    return drawWith(this, run);
  }

  /** The value a part binds to data-gap-held on every draw. */
  holder(part: DayMotionPart): number | undefined {
    return this._held.get(part);
  }

  /** The value a moving interaction region binds separately from its visual hold. */
  locker(part: Region): number | undefined {
    return this._locked.get(part);
  }

  /** Veils existing nodes now, and any replacement Lit renders before release. */
  hold(ticket: MotionTicket, parts: ReadonlyArray<DayMotionPart>): void {
    this._take('gapHeld', this._held, ticket.id, parts);
  }

  /** Lets the input guard recognize moving regions after their visuals have been unveiled. */
  lock(ticket: MotionTicket, regions: ReadonlyArray<Region>): void {
    this._take('gapLocked', this._locked, ticket.id, regions);
  }

  /** Takes over only the parts that are still held by the previous ticket. */
  transfer(from: MotionTicket, to: MotionTicket): void {
    const owned = (parts: ReadonlyMap<DayMotionPart, number>) =>
      [...parts].filter(([, id]) => id === from.id).map(([part]) => part);
    this._take('gapHeld', this._held, to.id, owned(this._held));
    this._take('gapLocked', this._locked, to.id, owned(this._locked));
  }

  /** Releases a part, or all parts of the ticket, without waiting for a render. */
  release(ticket: MotionTicket, part?: DayMotionPart): void {
    this._release(
      'gapHeld',
      this._held,
      (held, id) => id === ticket.id && (part === undefined || part === held),
    );
  }

  /** Retires the interaction lock separately from its visual pieces. */
  unlock(ticket: MotionTicket): void {
    this._release('gapLocked', this._locked, (_, id) => id === ticket.id);
  }

  /** Retires a hold whose ticket no longer owns the picture. */
  reconcile(current: MotionTicket | null): void {
    this._release('gapHeld', this._held, (_, id) => id !== current?.id);
    this._release('gapLocked', this._locked, (_, id) => id !== current?.id);
  }

  private _take(
    mark: Mark,
    owners: Map<DayMotionPart, number>,
    id: number,
    parts: ReadonlyArray<DayMotionPart>,
  ): void {
    let changed = false;
    for (const part of parts) {
      if (owners.get(part) === id) continue;
      owners.set(part, id);
      this._stamp(mark, part, id);
      changed = true;
    }
    if (changed) this._update();
  }

  private _release(
    mark: Mark,
    owners: Map<DayMotionPart, number>,
    matches: (part: DayMotionPart, id: number) => boolean,
  ): void {
    let changed = false;
    for (const [part, id] of owners) {
      if (!matches(part, id)) continue;
      owners.delete(part);
      this._stamp(mark, part, undefined, id);
      changed = true;
    }
    if (changed) this._update();
  }

  private _stamp(mark: Mark, part: DayMotionPart, id: number | undefined, previous?: number): void {
    for (const node of this._root()?.querySelectorAll<HTMLElement>(PART[part]) ?? []) {
      if (id !== undefined) node.dataset[mark] = String(id);
      else if (node.dataset[mark] === String(previous)) delete node.dataset[mark];
    }
  }
}
