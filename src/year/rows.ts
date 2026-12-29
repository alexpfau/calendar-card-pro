/**
 * The Planner as it scrolls: the months of four years under one another, the dates staying at their
 * top. It rests on whole months. A card that has the room shows twelve of them, and other years take the
 * height of that one as far as their trips let them. In less room fewer are in view, each as high as it
 * reads well.
 *
 * What is in view and where it goes is a track's (`track-form.ts`); each month is drawn as a year alone
 * draws it (`planner.ts`).
 */

import { type TemplateResult, html, nothing } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';

import type { ColumnsDraw, ColumnsHost } from './columns';
import type { MonthRange } from './columns-track';
import type { YearRead } from './events';
import { type PlannerHeights, plannerHeights } from './heights';
import { showIcons } from './icons';
import { Last } from './last';
import { YearLooks } from './looks';
import { type Look, measure } from './measure';
import { firstOf, monthNumber } from './months';
import { type PlacedMonth, placeMonth, rowsOf } from './place';
import { type MonthPlan, eventsOf } from './plan';
import {
  type PlannerDraw,
  plannerLines,
  renderBeside,
  renderDates,
  renderMonthHead,
  renderMonthRow,
  renderSays,
} from './planner';
import { type PlannerFit, fitPlanner, wantsIconLine } from './planner-fit';
import { Sideways } from './sideways';
import { TrackForm, numberOf } from './track-form';
import { type FadePins, fadeEdges } from '../rendering/edge-fade';
import { monthHeadingYear } from '../utils/paging';
import { getFirstDayOfWeek, getWeekendDays } from '../utils/week';
import * as Zone from '../utils/zone';

const YEAR = 12;

/** What it draws from besides what months side by side do. */
export interface RowsDraw extends ColumnsDraw {
  /** Whether calendars of a year have still to answer. */
  readonly pending: (turned: number) => boolean;
}

/** How tall every month is, for the room there is and what the years hold. */
interface Geometry {
  /** What it was worked out for: another room or text, and another year of today. */
  readonly room: string;
  /** The first month of the year that holds today. */
  readonly start: number;
  /** What each year had as it was, whose months keep their height while anything moves. */
  readonly years: ReadonlyMap<
    number,
    {
      readonly plan: unknown;
      /** What that was read from, where it was all there is. */
      readonly read: YearRead | undefined;
      readonly heights: PlannerHeights;
    }
  >;
  readonly home: PlannerHeights;
  readonly repeats: boolean;
  /** How much of them is in view under the dates, and whether that is a whole year. */
  readonly view: number;
  /** What twelve months take beyond that. */
  readonly cut: number;
  readonly holdsYear: boolean;
  readonly places: string;
}

const sum = (heights: ReadonlyArray<number>) => heights.reduce((total, each) => total + each, 0);

const NOTHING: PlacedMonth = { tints: [], bars: [], pills: [], marks: [], icons: [], names: [] };

/** One card's Planner that scrolls. */
export class YearRows extends TrackForm<ColumnsHost, ReadonlyArray<TemplateResult>> {
  constructor(host: ColumnsHost) {
    super(host, true);
  }

  private _look: Look | undefined;
  private _geometry: Geometry | undefined;
  private _made = 0;
  private readonly _fit = new Last<PlannerFit>();
  private readonly _placed = new Map<number, Last<PlacedMonth>>();
  /** Whether other months came into view as their heights were read, once the card had named them. */
  private _isRenamed = false;
  /** How far the months were scrolled as that was last heard. */
  private _at = 0;
  /** Where their days are, on a card too narrow for all 31. */
  private readonly _sideways = new Sideways(this._host, () => this.restSoon(), true);

  //---------------------------------------------------------------------------
  // HOW TALL THE MONTHS ARE
  //---------------------------------------------------------------------------

  /** What a year draws, or undefined before anything of it is here. */
  private _planOf(year: number): ReadonlyArray<MonthPlan> | undefined {
    const plan = this._host.plan(year);
    return plan.length > 0 ? plan : undefined;
  }

  /**
   * The heights to go by: those that were, while the months are on their way anywhere.
   *
   * @param draws - Whether the months are about to be drawn, when alone their events are looked at
   * @returns Them
   */
  private _geo(draws: boolean): Geometry {
    const look = this._look ?? this._guess();
    const { maxRows } = this._host.options();
    const start = this._startOf(0);
    const room = [...Object.values(look), maxRows, start].join();
    const was = this._geometry;
    if (was?.room === room) {
      if (!draws || this._rolls || this._track.moves) return was;
      const { span } = this._track;
      const isStill =
        span.every((year) => was.years.has(year)) &&
        [...was.years].every(([year, { plan }]) => plan === this._planOf(year));
      // Calendars without an event for it answered too: nothing takes another height for that.
      if (isStill) {
        const years = new Map(
          [...was.years].map(([year, own]) => [year, { ...own, read: this._host.read(year) }]),
        );
        return (this._geometry = { ...was, years });
      }
    }
    return (this._geometry = this._measured(look, maxRows, room, start));
  }

  /**
   * Whether a year's months have the heights they are to have: not while a calendar drawn in it is
   * asked, nor once it answered after they were measured, which they are only at rest.
   */
  private _isSure(year: number): boolean {
    const was = this._geometry?.years.get(year)?.read;
    const now = was && this._host.read(year);
    return now !== undefined && now.load === was!.load && now.version === was!.version;
  }

  private _measured(look: Look, maxRows: number, room: string, start: number): Geometry {
    const [from, to] = this._track.span;
    const plans = new Map(
      [0, ...Array.from({ length: to - from + 1 }, (_, at) => from + at)].map(
        (year) => [year, this._planOf(year)] as const,
      ),
    );
    const all = [...plans.values()].flatMap((plan) => plan ?? []);
    const repeats = all.some(({ days }) => days.some((day) => day.repeats.length > 0));
    const ask = {
      maxRows,
      scale: look.scale,
      iconLine: repeats && wantsIconLine(look),
      tinted: all.some(({ tints }) => tints.length > 0),
    };
    const rows = (plan: ReadonlyArray<MonthPlan> | undefined) =>
      plan?.map(({ runs }) => rowsOf(runs)) ?? new Array<number>(YEAR).fill(1);
    // The rows keep the room to be read in, since what doesn't fit is a scroll away: they grow where
    // the card is higher than twelve of them, and never shrink.
    const own = { ...ask, rows: rows(plans.get(0)) };
    const roomy = plannerHeights({ ...own, room: null });
    const free = look.room === null ? Infinity : look.room - roomy.dates;
    const holdsYear = sum(roomy.months) <= free;
    const home = holdsYear ? plannerHeights({ ...look, ...own }) : roomy;
    const view = Math.max(1, Math.min(sum(home.months), free));
    const years = new Map(
      [...plans].map(([year, plan]) => {
        const read = this._host.read(year);
        if (year === 0) return [year, { plan, read, heights: home }];
        const own = { ...ask, rows: rows(plan), as: home.size };
        const filled = holdsYear && plannerHeights({ ...own, room: view + home.dates });
        // One that has no room for twelve months, however few of their rows, draws them all.
        const heights = filled && !filled.scrolls ? filled : plannerHeights({ ...own, room: null });
        return [year, { plan, read, heights }];
      }),
    );
    const cut = Math.max(0, sum(roomy.months) - view);
    return {
      room,
      start,
      years,
      home,
      repeats,
      view,
      cut,
      holdsYear,
      places: String(++this._made),
    };
  }

  /** How tall a month is. */
  private _heightOf(month: number): number {
    const { years, home, start } = this._geometry!;
    const at = month - start;
    const own = years.get(Math.floor(at / YEAR))?.heights;
    // A year the track only just took in is as quiet as can be.
    return own ? own.months[((at % YEAR) + YEAR) % YEAR] : home.size.month;
  }

  protected _lay(draws = false): Geometry {
    const geometry = this._geo(draws);
    const { view, holdsYear, places, start, room } = geometry;
    /** How many months one way fit, from one on; no more than a year, so that its pages are years. */
    const fit = (from: number, by: -1 | 1) => {
      let left = view - this._heightOf(from);
      let count = 1;
      while (count < YEAR && left >= this._heightOf(from + by * count)) {
        left -= this._heightOf(from + by * count++);
      }
      return count;
    };
    this._track.lay({
      start,
      now: numberOf(new Date()),
      whole: (first) => fit(first, 1),
      upTo: (last) => last - fit(last, -1) + 1,
      // A year stands as a year where it fits, so what is picked is found in the one that holds it.
      lands: (month) => (holdsYear ? start + Math.floor((month - start) / YEAR) * YEAR : month),
      between: (from, to) => {
        let px = 0;
        for (let month = from; month < to; month++) px += this._heightOf(month);
        return px;
      },
      // Rows are lower than months side by side are wide: a thousand pixels pass sixteen.
      ahead: 18,
      byYear: false,
      waits: (month) => !this._isSure(Math.floor((month - start) / YEAR)),
      view,
      room,
      places,
    });
    return geometry;
  }

  /** What twelve months take beyond their room, in pixels. */
  get cut(): number {
    return this._geometry?.cut ?? 0;
  }

  /** What the months were last drawn in, which other forms of the year go by first. */
  get look(): Look | undefined {
    return this._look;
  }

  /** What a first draw goes by, before anything of it can be measured. */
  private _guess(): Look {
    const px = this._host.widthPx();
    return { ...this._host.look(), width: Math.max(0, (px ?? 0) - 32) };
  }

  /** Every date is a column, so the same ones are in sight in every month; undefined while anything moves. */
  get sight(): readonly [first: number, last: number] | undefined {
    return this._moves ? undefined : this._sideways.sight;
  }

  /** Whether the days scroll sideways. */
  get scrollsSideways(): boolean {
    return this._fit.last?.sideways !== undefined;
  }

  /** Turns a page, with today in view where that is on it, else the 1st. */
  override turn(by: -1 | 1, glides = true): void {
    const { first } = this;
    super.turn(by, glides);
    if (this.first !== first) this._sideways.bring(this.day);
  }

  /** @inheritDoc */
  override reach(day: Date, onName: boolean): boolean {
    if (!super.reach(day, onName)) return false;
    // A name is in sight however far the days are scrolled.
    if (!onName) this._sideways.bring(day, true);
    return true;
  }

  /** @inheritDoc */
  override goHome(): void {
    this._sideways.bring(new Date());
    super.goHome();
  }

  /** @inheritDoc */
  override show(day: Date): void {
    this._sideways.bring(day);
    super.show(day);
  }

  /** A higher screen leaves a card more room, which nothing of the card itself says. */
  private readonly _resized = (): void => this._host.requestUpdate();

  /** @inheritDoc */
  override leave(): void {
    super.leave();
    window.removeEventListener('resize', this._resized);
    this._sideways.leave();
    this._look = undefined;
  }

  /** The years leave memory, and what was worked out from them with them. */
  forget(): void {
    this._placed.clear();
    this._geometry = undefined;
  }

  /**
   * Hears which day has focus as the months are drawn.
   *
   * @param held - The day, or the 1st of a month whose name has it; undefined where focus is elsewhere
   */
  hold(held: { readonly at: number; readonly onName: boolean } | undefined): void {
    this._held = held && !held.onName ? new Date(held.at) : undefined;
  }

  //---------------------------------------------------------------------------
  // DRAWING
  //---------------------------------------------------------------------------

  /**
   * Draws the months.
   *
   * @param by - What it goes by
   * @returns What the card shows in place of its days
   */
  draw(by: RowsDraw): TemplateResult {
    const { loading, press } = by;
    const says = this._saysNow(by.says);
    const named = this._named;
    const { home, view, places, repeats } = this._lay(true);
    // What the toolbar was drawn with goes by the draw before this one.
    this._isRenamed = named !== this._named || this._saidSure === !this._track.isSure;
    this._saidSure = undefined;
    const look = this._look ?? this._guess();
    const language = this._host.language();
    const fit = this._fit.of([places, language], () =>
      fitPlanner(look, home, repeats, language, by.more),
    );
    const [begins, ends] = this._track.ends;
    const months = this._monthsNow([places, begins, ...fit.by].join(), by, (range) =>
      this._drawMonths(fit, by, range),
    );
    const { first, count } = this._track;
    // The last page has room under it where its months leave some, so that it rests on a whole one too.
    const lastPage = ends - this._track.lastPage + 1;
    const spare = view - sumOf(lastPage, (at) => this._heightOf(ends - at));
    const next = view - sumOf(count, (at) => this._heightOf(first + at));
    const classes = ['year-planner scrolls', next <= 0 && 'whole', fit.sideways && 'sideways'];
    return html`<div
      class=${classes.filter(Boolean).join(' ')}
      role="grid"
      aria-label=${this.heading.range}
      aria-busy=${loading ? 'true' : 'false'}
      aria-rowcount=${ends - begins + 2}
      style=${`${fit.style};height:${home.dates + view}px;${Object.entries(
        plannerLines(home, fit.sizes),
      )
        .map((line) => line.join(':'))
        .join(';')}`}
    >
      <div
        class="year-track"
        role="presentation"
        @scroll=${this._scrolled}
        @keydown=${press.key}
        @focusin=${press.focus}
        ${fadeEdges({ axis: 'y', before: 0, after: next, pins: this._pins, says: '.year-planner', follows: true, snaps: true })}
      >
        ${months}${
          spare > 0 ? html`<div role="presentation" style=${`height:${spare}px`}></div>` : nothing
        }
      </div>
      ${renderSays(says)}
    </div>`;
  }

  private get _named(): string {
    if (!this._geometry) return '';
    const { first, count, isSure } = this._track;
    return `${first} ${count} ${isSure}`;
  }

  /** The dates stay over the months. */
  private readonly _pins = (): FadePins => ({ top: this._geometry!.home.dates });

  /** The dates and the months, held as they were while anybody scrolls. */
  private _drawMonths(fit: PlannerFit, by: RowsDraw, [from, to]: MonthRange): TemplateResult[] {
    const { home } = this._geometry!;
    const { maxRows } = this._host.options();
    const language = this._host.language();
    const hass = this._host.hass();
    const config = this._host.config();
    const today = new Date();
    const now = numberOf(today);
    const [begins, ends] = this._track.ends;
    const { first, count } = this._track;
    const last = by.last && numberOf(by.last);
    const isDrawn = (at: number) => (at >= from && at <= to) || at === last;
    const track = Array.from({ length: ends - begins + 1 }, (_, at) => begins + at);

    const looks = new YearLooks(config, language, hass);
    const plans = new Map<number, MonthPlan>();
    for (const at of track.filter(isDrawn)) {
      const plan = this._planOf(this._yearOf(at))?.find((each) => monthNumber(each.month) === at);
      if (!plan) continue;
      plans.set(at, plan);
      for (const event of eventsOf(plan)) looks.of(event);
    }
    for (const at of [...this._placed.keys()]) if (!plans.has(at)) this._placed.delete(at);
    const words = fit.words(looks);
    const firstDay = getFirstDayOfWeek(config.first_day_of_week, hass?.locale);
    const weekend = getWeekendDays(hass);
    const { size } = home;

    const drawMonth = (render: typeof renderMonthRow) => (at: number) => {
      const year = this._yearOf(at);
      const height = this._heightOf(at);
      if (!isDrawn(at)) {
        // Its place alone: assistive technology hears of the months that are drawn.
        return html`<div
          class=${render === renderMonthHead ? 'year-head' : 'year-month'}
          aria-hidden="true"
          style=${`height:${height}px`}
        ></div>`;
      }
      const month = this._month(at);
      const plan = plans.get(at) ?? { month, runs: [], tints: [], days: [] };
      // As many rows as its height has: one that waits to grow draws no more until it does.
      const cap = this._geometry!.years.get(year)?.heights.rows ?? maxRows;
      const has = Math.max(1, Math.floor((height - size.month) / size.bars) + 1);
      const rows = rowsOf(plan.runs) > has ? Math.min(cap || Infinity, has) : cap;
      let placed = NOTHING;
      if (plans.has(at)) {
        const own = this._placed.get(at) ?? new Last<PlacedMonth>();
        this._placed.set(at, own);
        const from = [plan, rows, looks.said, ...fit.by];
        placed = own.of(from, () => placeMonth(plan, rows, fit.sizes, words));
      }
      const holds = by.holds(year)?.[at - this._startOf(year)];
      const starts = firstOf(month).getTime();
      const isStop =
        by.stop >= starts && by.stop < Zone.at(month.year, month.month + 1, 1).getTime();
      const waits = year !== 0 && by.pending(year);
      const loading = by.asks(year) ? by.waits : '';
      const under = waits
        ? '…'
        : at === first || month.month === 0
          ? monthHeadingYear(firstOf(month), language)
          : undefined;
      const { sure, tappable, press, separator, more } = by;
      const date = at === now ? Zone.date(today) : 0;
      return guard(
        [
          placed,
          height,
          under,
          looks.said,
          date,
          at < now,
          at === now ? looks.countOver(eventsOf(plan)) : 0,
          language,
          config,
          holds,
          sure,
          tappable,
          isStop ? by.stop : 0,
          firstDay,
          weekend.join(),
          press.month !== undefined,
          loading,
          at - begins,
          ...fit.by,
        ],
        () => {
          const draw: PlannerDraw = {
            plan: [plan],
            placed: [placed],
            heights: { ...home, rows, months: [height] },
            holds: holds && [holds],
            sizes: fit.sizes,
            isSideways: fit.sideways !== undefined,
            weekdays: fit.weekdays,
            looks,
            firstDay,
            weekend,
            today,
            language,
            separator,
            more,
            config,
            sure,
            tappable,
            press,
            stop: by.stop,
            loading,
          };
          return render(draw, 0, { row: at - begins + 2, under });
        },
      );
    };
    // Drawn here, not as they are rendered: held during a scroll, they stay what they were.
    const each = (render: typeof renderMonthRow) => {
      const drawn = track.map(drawMonth(render));
      return html`${repeat(
        track,
        (at) => at,
        (_, index) => drawn[index],
      )}`;
    };
    const { sideways } = fit;
    const isHere = now >= first && now < first + count;
    const months = each(renderMonthRow);
    return [
      renderDates(
        isHere ? Zone.date(today) : null,
        1,
        sideways ? this._sideways.fades() : undefined,
      ),
      sideways ? renderBeside(each(renderMonthHead), months, this._sideways) : months,
    ];
  }

  //---------------------------------------------------------------------------
  // AFTER IT IS DRAWN
  //---------------------------------------------------------------------------

  private readonly _scrolled = ({ currentTarget }: Event): void => {
    const { scrollTop } = currentTarget as HTMLElement;
    if (Math.abs(scrollTop - this._at) >= 1 && !this._track.glides) {
      this._rolls = true;
      this._host.scrolled();
    }
    this._at = scrollTop;
    this.restSoon();
  };

  /**
   * Reads what the months were drawn in, and has the track stand where it should.
   *
   * @param area - The card's events area
   * @returns Whether it stands there: not where it is drawn once more, in another size
   */
  updated(area: HTMLElement): boolean {
    const whole = area.querySelector<HTMLElement>('.year-planner.scrolls');
    const track = whole?.querySelector<HTMLElement>('.year-track');
    if (!whole || !track) return true;
    if (whole.offsetWidth <= 0) {
      this._track.land();
      return true;
    }
    showIcons(whole);
    window.addEventListener('resize', this._resized);
    const look = measure(area, whole, this._host.fills());
    const was = this._look;
    if (!was || (Object.keys(look) as Array<keyof Look>).some((key) => look[key] !== was[key])) {
      this._look = look;
      this._host.requestUpdate();
      return false;
    }
    this._track.place(track);
    this._sideways.place(whole, this._fit.last?.sideways, this._held);
    if (this._isRenamed) this._host.requestUpdate();
    this._isRenamed = false;
    // Where it was put is nobody's scroll.
    if (!this._track.glides) this._at = track.scrollTop;
    this._fillSoon();
    return true;
  }
}

const sumOf = (count: number, heightOf: (at: number) => number): number =>
  sum(Array.from({ length: count }, (_, at) => heightOf(at)));
