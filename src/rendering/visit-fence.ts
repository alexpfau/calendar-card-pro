import type { HistoryVisit } from '../interaction/day-history';

export type VisitIntent = (visit: HistoryVisit) => void;

/** Settles only the newest history batch for a card at the next presentation boundary. */
export class VisitFence {
  private _pending: { source: HistoryVisit; target: HistoryVisit; run: VisitIntent[] } | undefined;
  private _frame: number | undefined;
  private _timeout: ReturnType<typeof setTimeout> | undefined;

  stage(visit: HistoryVisit, run: VisitIntent): void {
    if (this._pending?.target === visit) this._pending.run.push(run);
    else this._pending = { source: this._pending?.source ?? visit, target: visit, run: [run] };
    if (this._frame !== undefined) return;
    const finish = () => {
      const pending = this._pending;
      this.clear();
      if (!pending) return;
      const { source, target } = pending;
      const hop = { began: source.began, before: source.before, after: target.after };
      pending.run.forEach((next) => next(hop));
    };
    this._frame = requestAnimationFrame(finish);
    // Route state must still reconcile when a hidden page receives no frames.
    this._timeout = setTimeout(finish, document.hidden ? 0 : 120);
  }

  clear(): void {
    if (this._frame !== undefined) cancelAnimationFrame(this._frame);
    clearTimeout(this._timeout);
    this._frame = undefined;
    this._pending = undefined;
  }
}
