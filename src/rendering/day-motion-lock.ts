import type { MotionTicket } from './motion-ticket';
import { TIMING } from '../config/constants';

interface Press {
  readonly pointerId: number;
  readonly until: number;
  readonly timer: ReturnType<typeof setTimeout>;
}

/** Marks pointer gestures on the crossfading Day without masking their native hit targets. */
export class DayMotionLock {
  private _root?: ShadowRoot;
  private _ticket?: MotionTicket;
  private _press?: Press;
  private _owed?: Press;

  constructor(
    private readonly _current: () => MotionTicket | null,
    private readonly _regions: (id: number) => Iterable<DOMRectReadOnly>,
  ) {}

  /** Captures presses for the moving regions, not for the header's navigation. */
  lock(root: ShadowRoot, ticket: MotionTicket): void {
    if (this._current() !== ticket) return;
    this._ticket = ticket;
    if (this._root === root) return;
    this._detach();
    this._root = root;
    root.addEventListener('pointerdown', this._down, true);
    root.addEventListener('pointerup', this._up, true);
    root.addEventListener('pointercancel', this._up, true);
    root.addEventListener('click', this._click, true);
    root.addEventListener('contextmenu', this._click, true);
  }

  /** Stops marking new presses; a marked gesture still owes its derived click. */
  release(ticket: MotionTicket): void {
    if (this._ticket !== ticket) return;
    this._ticket = undefined;
    this._idle();
  }

  /** Whether the card's pointer handler may arm only a swipe for this press. */
  swipeOnly(pointerId: number): boolean {
    const press = this._press;
    return press !== undefined && press.pointerId === pointerId && performance.now() < press.until;
  }

  /** Disconnect, including any release listeners on the browser window. */
  clear(): void {
    this._ticket = undefined;
    this._dropPress();
    this._dropOwed();
    this._detach();
  }

  private readonly _down = (event: Event): void => {
    if (!(event instanceof PointerEvent)) return;
    const { pointerId, clientX, clientY } = event;
    if (this._press?.pointerId === pointerId) this._dropPress();
    if (this._owed?.pointerId === pointerId) this._dropOwed();
    const ticket = this._ticket;
    if (
      ticket &&
      this._current() === ticket &&
      [...this._regions(ticket.id)].some(
        ({ left, right, top, bottom }) =>
          left < right &&
          top < bottom &&
          clientX >= left &&
          clientX <= right &&
          clientY >= top &&
          clientY <= bottom,
      )
    ) {
      this._dropPress();
      this._press = this._bounded(pointerId, () => this._dropPress());
      window.addEventListener('pointerup', this._up, true);
      window.addEventListener('pointercancel', this._up, true);
    }
    this._idle();
  };

  private readonly _up = (event: Event): void => {
    if (!(event instanceof PointerEvent)) return;
    const { pointerId } = event;
    if (!this.swipeOnly(pointerId)) return;
    this._dropPress();
    this._dropOwed();
    this._owed = this._bounded(pointerId, () => this._dropOwed());
  };

  private readonly _click = (event: Event): void => {
    if (!(event instanceof MouseEvent)) return;
    if (event.type === 'click' && event.detail === 0) return;
    const id =
      typeof PointerEvent !== 'undefined' && event instanceof PointerEvent
        ? event.pointerId
        : undefined;
    if (id !== undefined && id < 0) return;
    if (
      id === undefined &&
      event.type === 'contextmenu' &&
      event.detail === 0 &&
      event.button !== 2
    )
      return;
    const now = performance.now();
    const matches = (record: Press | undefined): boolean =>
      record !== undefined && now < record.until && (id === undefined || record.pointerId === id);
    const press = (id !== undefined || event.type === 'contextmenu') && matches(this._press);
    const owed = matches(this._owed);
    if (!press && !owed) return;
    if (press) this._dropPress();
    if (owed) this._dropOwed();
    event.preventDefault();
    event.stopPropagation();
    this._idle();
  };

  private _bounded(pointerId: number, drop: () => void): Press {
    const until = performance.now() + TIMING.DERIVED_CLICK_WINDOW;
    const timer = setTimeout(() => {
      drop();
      this._idle();
    }, TIMING.DERIVED_CLICK_WINDOW);
    return { pointerId, until, timer };
  }

  private _dropPress(): void {
    if (!this._press) return;
    clearTimeout(this._press.timer);
    this._press = undefined;
    window.removeEventListener('pointerup', this._up, true);
    window.removeEventListener('pointercancel', this._up, true);
  }

  private _dropOwed(): void {
    clearTimeout(this._owed?.timer);
    this._owed = undefined;
  }

  private _idle(): void {
    if (!this._ticket && !this._press && !this._owed) this._detach();
  }

  private _detach(): void {
    this._root?.removeEventListener('pointerdown', this._down, true);
    this._root?.removeEventListener('pointerup', this._up, true);
    this._root?.removeEventListener('pointercancel', this._up, true);
    this._root?.removeEventListener('click', this._click, true);
    this._root?.removeEventListener('contextmenu', this._click, true);
    this._root = undefined;
  }
}
