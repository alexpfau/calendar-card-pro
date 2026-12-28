/**
 * The height a card has by itself, on the card: what it answers a Sections dashboard, whether that gave
 * it a slot, and the height it draws at elsewhere (`utils/default-height.ts` has the rule).
 *
 * A dashboard asks once and lays the card out by the answer. So the card goes by what it last answered
 * and not by what it would say now: while a desktop window is dragged across a phone's width, the two
 * part until the dashboard has asked again, which the card has it do.
 */

import type * as Types from '../config/types';
import { type Around, defaultHeight, withDefaultHeight } from '../utils/default-height';
import { isPhone } from '../utils/media';
import * as Sections from '../utils/sections';

/** What it asks of the card. */
export interface DefaultHeightHost {
  /** The configuration as its author wrote it, in the form the views read. */
  authoredCard(): Types.Config;
  /** Whether the card is the one opened full size, which fills the screen. */
  inFullSize(): boolean;
  isConnected(): boolean;
  /** How Home Assistant lays the card out: `grid`, `panel` or nothing. */
  layout(): string | undefined;
  /** Has the dashboard ask for the card's rows again. */
  rowsChanged(): void;
  requestUpdate(): void;
  /** Whether Year's own lines keep it from going on. */
  yearStops(): boolean;
}

export class DefaultHeightController {
  constructor(private readonly _host: DefaultHeightHost) {}

  /** What the card last answered the dashboard, until it is configured again. */
  private _asked?: Sections.CardGridOptions;
  /** Whether it was a phone when that was last looked at, while the height goes by it. */
  private _phone?: boolean;

  /** Answers the dashboard. */
  answer(): Sections.CardGridOptions {
    const was = this._asked;
    this._asked = this._now;
    // Its slot came or went with the answer.
    if (was && was.rows !== this._asked.rows) this._host.requestUpdate();
    return this._asked;
  }

  private get _now(): Sections.CardGridOptions {
    return Sections.cardGridOptions(this._host.authoredCard(), this._around());
  }

  private _around(phone = isPhone()): Around {
    return { phone, yearStops: this._host.yearStops() };
  }

  /** Whether the card fills a slot of its own on a Sections dashboard. */
  get holdsSlot(): boolean {
    const { _host: host } = this;
    return Sections.holdsSlot(host.layout(), host.authoredCard(), this._asked ?? this._now);
  }

  /** What {@link drawn} goes by beside the configuration, as one word. */
  get place(): string {
    const layout = this._host.inFullSize() ? 'grid' : this._host.layout();
    return layout === 'grid' ? layout : `${layout === 'panel'} ${isPhone()}`;
  }

  /**
   * The configuration the card draws from, with the height it has by itself where no dashboard's slot
   * and no line of its author's gives it one.
   *
   * @param config - Merged configuration, with this device's picks
   * @returns The configuration, the one it was given where there is no such height
   */
  drawn(config: Types.Config): Types.Config {
    const host = this._host;
    if (host.inFullSize() || host.layout() === 'grid') return config;
    return withDefaultHeight(config, host.authoredCard(), {
      ...this._around(),
      panel: host.layout() === 'panel',
    });
  }

  /** The card is configured anew: the dashboard asks again. */
  configured(): void {
    this._asked = undefined;
    this.watch();
  }

  /** Hears the window become a phone's or stop being one, on a card whose height goes by that. */
  watch(): void {
    this.release();
    const host = this._host;
    if (!host.isConnected() || host.inFullSize()) return;
    const height = (phone: boolean) =>
      defaultHeight(host.authoredCard(), this._around(phone))?.rows;
    if (height(true) === height(false)) return;
    this._phone = isPhone();
    window.addEventListener('resize', this._resized);
  }

  /** The card leaves the page. */
  release(): void {
    if (this._phone === undefined) return;
    this._phone = undefined;
    window.removeEventListener('resize', this._resized);
  }

  private readonly _resized = (): void => {
    const phone = isPhone();
    if (phone === this._phone) return;
    this._phone = phone;
    if (this._host.layout() === 'grid') this._host.rowsChanged();
    this._host.requestUpdate();
  };
}
