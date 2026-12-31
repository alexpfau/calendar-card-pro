import { computedPx } from '../utils/content-box';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';

export const DEV_READING_TRACE = true;

interface Placement {
  key: string | null;
  startMin?: number;
  from?: number;
  perMinute?: number;
  pinned?: number;
  clientHeight?: number;
  scrollHeight?: number;
  minute?: number | null;
  follows?: boolean;
  wanted?: number;
  top?: number;
  result: number | 'not-hours' | 'held' | 'unlaid';
}

interface Write {
  at: number;
  before: number;
  asked: number;
  result: number;
  stack?: string;
}

interface Frame {
  at: number;
  hour: string | null;
  scrollTop: number | null;
  scrollHeight: number | null;
  clientHeight: number | null;
  pinned: number;
  head: number;
  events: number;
  loading: boolean;
  writes: Write[];
  placements: Array<Placement & { at: number }>;
}

interface DebugReading {
  reading: true;
  frames?: Frame[];
}

interface Trace {
  root: ParentNode;
  start: number;
  landing: number | null;
  frames: Frame[];
  writes: Frame['writes'];
  placements: Frame['placements'];
  stop: () => void;
}

let active: Trace | undefined;

/** Starts the opt-in browser trace before the route or scroll area changes. */
export function readingPressed(root: ParentNode | undefined): void {
  const debug = (globalThis as { calendarCardProDebug?: Partial<DebugReading> })
    .calendarCardProDebug;
  if (!root || debug?.reading !== true) return;
  active?.stop();
  const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
  if (!desc?.get || !desc.set || !desc.configurable) return;
  const get = desc.get;
  const set = desc.set;
  const frames: Frame[] = [];
  debug.frames = frames;
  let raf: number;
  let guard: ReturnType<typeof setTimeout>;
  const stop = (): void => {
    if (active !== trace) return;
    cancelAnimationFrame(raf);
    clearTimeout(guard);
    if (Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')?.set === write) {
      Object.defineProperty(Element.prototype, 'scrollTop', desc);
    }
    active = undefined;
  };
  const trace: Trace = {
    root,
    start: performance.now(),
    landing: null,
    frames,
    writes: [],
    placements: [],
    stop,
  };
  function write(this: Element, value: number): void {
    if (
      active !== trace ||
      !this.classList.contains('content-container') ||
      this.getRootNode() !== root
    ) {
      set.call(this, value);
      return;
    }
    const before: number = get.call(this);
    set.call(this, value);
    trace.writes.push({
      at: performance.now() - trace.start,
      before,
      asked: value,
      result: get.call(this),
      stack: new Error().stack,
    });
  }
  Object.defineProperty(Element.prototype, 'scrollTop', { ...desc, set: write });
  active = trace;
  const frame = (now: number): void => {
    const area = root.querySelector<HTMLElement>('.content-container');
    const pinned = computedPx(area?.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY) ?? '');
    const edge = (area?.getBoundingClientRect().top ?? 0) + pinned;
    const labels = area?.querySelectorAll<HTMLElement>('.grid-axis-label') ?? [];
    let hour: HTMLElement | null = null;
    let latest = -Infinity;
    let earliest = Infinity;
    let next: HTMLElement | null = null;
    for (const label of labels) {
      const box = label.getBoundingClientRect();
      if (box.height <= 0) continue;
      const y = box.top + box.height / 2;
      if (y <= edge + 1 && y > latest) {
        hour = label;
        latest = y;
      }
      if (y < earliest) {
        earliest = y;
        next = label;
      }
    }
    frames.push({
      at: now - trace.start,
      hour: (hour ?? next)?.textContent?.trim() || null,
      scrollTop: area?.scrollTop ?? null,
      scrollHeight: area?.scrollHeight ?? null,
      clientHeight: area?.clientHeight ?? null,
      pinned,
      head: area?.querySelector('.grid-head')?.getBoundingClientRect().height ?? 0,
      events: area?.querySelectorAll('.grid-event').length ?? 0,
      loading: !!area?.querySelector('.day-loads'),
      writes: trace.writes.splice(0),
      placements: trace.placements.splice(0),
    });
    if (now - (trace.landing ?? Infinity) >= 2000 || now - trace.start >= 20000) stop();
    else raf = requestAnimationFrame(frame);
  };
  guard = setTimeout(stop, 20000);
  raf = requestAnimationFrame(frame);
}

/** Records the first committed endpoint so the trace includes its next two seconds. */
export function readingLanded(root: ParentNode | undefined): void {
  if (active && active.root === root) active.landing ??= performance.now();
}

/** Whether this card has an active trace; callers avoid collecting inputs otherwise. */
export function recordingReading(root: ParentNode | undefined): boolean {
  return active !== undefined && active.root === root;
}

/** Associates a placement with the next painted frame. */
export function readingPlaced(root: ParentNode | undefined, placement: Placement): void {
  if (active && active.root === root) {
    active.placements.push({ ...placement, at: performance.now() - active.start });
  }
}

/** Releases the temporary scroll observer when the traced card disconnects. */
export function stopReadingTrace(root: ParentNode | undefined): void {
  if (active && active.root === root) active.stop();
}
