/**
 * The card's side of a search: the year-wide load behind it, the rows the search panel finds
 * among, and the source the panel reads while it is open (`SearchSource`).
 *
 * The load asks every calendar once, as the panel opens, and is kept in memory (`wide-events.ts`).
 * Later openings reuse it while it still describes the calendars and until the day moves on; a
 * calendar that failed is asked again at the next opening. A write or a live change while the panel
 * is open loads the year again at once (`calendarsChanged`), the term and the result the keyboard is
 * on kept. Typing asks nothing: every term is matched against what is in memory.
 *
 * Until a calendar answers, its rows are the events the card already holds. Every event goes
 * through the card's own matching (`processEvents`) and grouping (`groupEventsByDay`), in the view
 * on screen and as it draws it (`drawnIn`), so a search finds exactly the events the card would
 * draw on some page of that view, in the words it would draw them in, and the calendars the
 * filter hides stay hidden, as do the entries their visibility conditions hide. Beyond the words
 * drawn, it finds every word the event popover shows (`EventDetails.displayText`): a location or a
 * description the card or a calendar leaves out of the rows is found too, though not marked; a
 * private entry's own words are found nowhere. Those calendars
 * are still loaded, as the card loads them, so one their conditions show again is found at once.
 */

import * as EventDetails from './event-details';
import { WideEvents } from './wide-events';
import * as Constants from '../config/constants';
import * as Profiles from '../config/profiles';
import * as Types from '../config/types';
import type { SearchPanelHandle, SearchSource } from '../rendering/search-panel';
import type { AvatarData } from '../todos/avatar';
import type { TodoSearch } from '../todos/kit';
import { intlGeneration } from '../translations/intl-locales';
import * as EventAge from '../utils/event-age';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import { stripHtmlTags } from '../utils/format';
import { calendarsThenOwners, eventOwners } from '../utils/label-names';
import * as Logger from '../utils/logger';
import * as Paging from '../utils/paging';
import { isPrivate } from '../utils/private-events';
import * as Search from '../utils/search';
import * as Visibility from '../utils/visibility';
import * as Zone from '../utils/zone';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** What a search reads from the card, read again each time it is needed. */
export interface SearchHost {
  /** Home Assistant, which the load asks and whose locale the rows are written for. */
  hass: Types.Hass | undefined;
  /** The card's configuration: its calendars, and how fetched events are matched to them. */
  config: Types.Config;
  /** The configuration as it applies to the view on screen, which says what each row draws. */
  viewConfig: Types.Config;
  /** The view on screen, which a pick pages in, so the search finds what it draws. */
  view: Types.EffectiveView;
  /** The card's language. */
  language: string;
  /** The calendars the filter hides on this device. */
  hidden: ReadonlySet<string>;
  /** What the entries' visibility conditions hide now, which a search never finds. */
  visibility: Visibility.EntryVerdicts;
  /** The events the card holds now, matched to its calendars. */
  held: ReadonlyArray<Types.CalendarEventData>;
  /** Home Assistant's word for today, or undefined where it has none. */
  today: string | undefined;
  /** Changes when the results used to paint a calendar color change. */
  templateVersion?: number;
  /**
   * An event's calendar color as the card draws it, for use outside the card: a merged row's
   * accent where the card sets one.
   */
  colorOf(event: Types.CalendarEventData): string;
  /**
   * The avatars an event's row draws ahead of its title, a merged row's stacked (A43); undefined
   * where it draws none.
   */
  peopleOf?(event: Types.CalendarEventData): readonly AvatarData[] | undefined;
  /**
   * What `peopleOf` draws from, the same object while every profile's name, color and avatar stay:
   * a person's new picture in Home Assistant is a new one, so the rows draw it (backlog item 850).
   */
  faces?: unknown;
  /** A calendar's name where it could not be loaded. */
  failedNameOf(entityId: string): string;
  /**
   * Whether the card holds to-do lists alone, where a search finds the to-dos alone and loads no
   * calendar (backlog item 530). A card with calendars searches events and to-dos in either body
   * (backlog item 673).
   */
  todosOnly?: boolean;
  /** The to-dos it finds, once `todos.js` is loaded on a card with lists (`searchTodos`). */
  todos?(): TodoSearch | undefined;
}

/** What a search tells the card. */
export interface SearchEvents {
  /**
   * A result was picked: reveal its row and ring it.
   *
   * @param row - The result
   */
  picked(row: Search.SearchRow): void;
  /** The panel has closed, and focus has gone back where it was. */
  gone(): void;
}

//-----------------------------------------------------------------------------
// SESSION
//-----------------------------------------------------------------------------

/** The to-dos of a card that has none, or whose `todos.js` is not here: one empty list, kept. */
const NO_TODOS: ReadonlyArray<Search.SearchRow> = [];

/**
 * Rows with an id each. A calendar listed twice, with two blocks that both take an event, draws
 * that event twice, and the search lists both copies; the panel tells its results apart by id,
 * so a copy after the first gets its place among the copies added to its id.
 *
 * @param rows - The rows, in the order the panel draws them
 * @returns The same rows
 */
function withOwnIds(rows: Search.SearchRow[]): Search.SearchRow[] {
  const copies = new Map<string, number>();
  for (const row of rows) {
    const copy = copies.get(row.id) ?? 0;
    copies.set(row.id, copy + 1);
    if (copy > 0) row.id = `${row.id}#${copy}`;
  }
  return rows;
}

/** One card's search: its year-wide load, and the panel open on it, if any. */
export class SearchSession implements SearchSource {
  private readonly _load = new WideEvents(() => this._panel?.changed());
  private _panel: SearchPanelHandle | null = null;
  private _rows?: { key: unknown[]; rows: Search.SearchRow[] };
  /** The to-dos the panel last read (`todosChanged`). */
  private _todoRows?: ReadonlyArray<Search.SearchRow>;

  /** When the first result still to come is over, on a card that sets a time for it (`timePassed`). */
  private _until?: number;
  private _untilTimer?: ReturnType<typeof setTimeout>;

  /** The faces the events' rows were last described with (`facesChanged`). */
  private _faces?: unknown;

  /**
   * @param _host - Reads what the search needs of the card
   * @param _events - Tells the card about a pick, and the panel closing
   */
  constructor(
    private readonly _host: () => SearchHost,
    private readonly _events: SearchEvents,
  ) {}

  /** Whether a search panel is open on this card. */
  get isOpen(): boolean {
    return this._panel !== null;
  }

  /**
   * Readies the year-wide load as the panel opens: keeps the one in memory while it can still be
   * trusted, asking again only the calendars that failed, and starts a new one otherwise.
   *
   * @param now - The current moment, in epoch milliseconds
   */
  prepare(now: number = Date.now()): void {
    const host = this._host();
    const hass = host.hass;
    if (!hass || host.todosOnly) return;

    const load = this._load;
    const ask = { hass, config: host.config, window: Search.searchWindow(new Date(now)) };
    if (!load.isCurrent(ask, now)) load.load(ask, now);
    else if (load.failed.size > 0 && load.pending.size === 0) load.ask([...load.failed], ask, now);
  }

  /**
   * The words `Intl` writes have changed, as when Home Assistant's polyfill has just learned the
   * card's language: an open panel reads its results again, dated in the new words.
   */
  wordsChanged(): void {
    this._panel?.changed();
  }

  /**
   * A visibility condition or calendar filter changed: an open panel reads its results again,
   * without the entries it now hides and with those it now shows, the term kept.
   */
  visibilityChanged(): void {
    this._panel?.changed();
  }

  /** Read an open panel's rows again after a template updates their colors. */
  colorsChanged(): void {
    this._panel?.changed();
  }

  /**
   * A calendar the card shows was written to, or its events changed live. While the panel is
   * open and that leaves the year in memory out of date, the year is loaded again, once, and the
   * panel told; the term and the result the keyboard is on are the panel's, and stay. Closed, the
   * next opening decides (`prepare`).
   *
   * @param now - The current moment, in epoch milliseconds
   */
  calendarsChanged(now: number = Date.now()): void {
    const load = this._load;
    if (!this._panel || !load.window) return;
    const { hass, config, todosOnly } = this._host();
    if (!hass || todosOnly) return;
    const ask = { hass, config, window: Search.searchWindow(new Date(now)) };
    if (load.isCurrent(ask, now)) return;
    Logger.debug('Search: a calendar changed while the panel is open; loading the year again');
    load.load(ask, now);
    this._panel.changed();
  }

  /**
   * The to-dos may have changed, as the card asks after each of its updates: an open panel reads
   * its results again where what it finds of them really changed, which `todos.js` says by handing
   * over new rows, so a redraw never announces the count anew.
   */
  todosChanged(): void {
    const panel = this._panel;
    const rows = this._host().todos?.()?.rows ?? NO_TODOS;
    if (panel && this._todoRows && rows !== this._todoRows) panel.changed();
  }

  /**
   * After the card updates: while the panel is open, it reads its results again where a profile's
   * name, color or avatar changed since its events' rows were described, so a person's new picture
   * reaches the results on screen, the term kept (backlog item 850).
   */
  facesChanged(): void {
    const faces = this._host().faces;
    if (this._panel && this._faces !== undefined && faces !== this._faces) {
      this._faces = faces;
      this._panel.changed();
    }
  }

  /**
   * On a card with an `allday_expires_at`, an open panel puts what is over by now among what is past
   * as its time comes, with nothing asked for and the term and the result the keyboard is on kept
   * (backlog item 1035). A timer calls it, and the card after each of its updates, since a timer
   * comes late to a page that slept.
   *
   * @param now - The current moment, in epoch milliseconds
   */
  timePassed(now: number = Date.now()): void {
    if (this._until === undefined || now < this._until) return;
    this._until = undefined;
    this._panel?.changed();
  }

  private _awaitNext(host: SearchHost, rows: ReadonlyArray<Search.SearchRow>, now: number): void {
    clearTimeout(this._untilTimer);
    this._until = undefined;
    if (!this._panel || !EventUtils.retiresAllDay(host.config)) return;
    const ends = rows.flatMap(({ todo, end }) => (!todo && end > now ? [end] : []));
    if (ends.length === 0) return;
    const until = ends.reduce((first, end) => Math.min(first, end));
    this._until = until;
    const wait = (): void => {
      // Never longer than a timer can hold.
      const delay = Math.min(until - Date.now(), Constants.TIMING.NOW_BOUNDARY_MAX_DELAY);
      this._untilTimer = setTimeout(() => {
        this.timePassed();
        if (this._until === until) wait();
      }, delay);
    };
    wait();
  }

  /** Closes the panel open on this card, if one is. */
  close(): void {
    this._panel?.close();
  }

  //---------------------------------------------------------------------------
  // WHAT THE PANEL READS
  //---------------------------------------------------------------------------

  get loading(): boolean {
    const host = this._host();
    if (host.todos?.()?.loading) return true;
    return !host.todosOnly && this._load.pending.size > 0;
  }

  get failed(): ReadonlyArray<string> {
    const host = this._host();
    if (host.todosOnly) return [];
    return [...this._load.failed]
      .filter((id) => !host.visibility.calendars.has(id))
      .map((id) => host.failedNameOf(id));
  }

  find(term: string): Search.SearchResults {
    const host = this._host();
    const now = Date.now();
    const todos = (this._todoRows = host.todos?.()?.rows ?? NO_TODOS);
    const rows = host.todosOnly ? todos : this._rowsFor(host, now);
    this._awaitNext(host, rows, now);
    return Search.findRows(
      todos.length > 0 && !host.todosOnly ? [...rows, ...todos] : rows,
      term,
      host.language,
      now,
    );
  }

  attach(panel: SearchPanelHandle): () => void {
    this._panel = panel;
    return () => {
      if (this._panel === panel) {
        this._panel = null;
        clearTimeout(this._untilTimer);
        this._until = undefined;
      }
      this._events.gone();
    };
  }

  pick(id: string): void {
    const row = this._row(id);
    if (row) this._events.picked(row);
  }

  /**
   * A result by its row's id.
   *
   * @param id - The row's id
   * @returns The row, where the last search drew it
   */
  private _row(id: string): Search.SearchRow | undefined {
    return [...(this._rows?.rows ?? []), ...(this._todoRows ?? [])].find(
      (candidate) => candidate.id === id,
    );
  }

  //---------------------------------------------------------------------------
  // ROWS
  //---------------------------------------------------------------------------

  /**
   * Every event the search can find, described as the card draws it: held events for the
   * calendars still to answer, the load's for those that have, none for those that failed,
   * matched to the card's calendars, the hidden ones and hidden entries left out, grouped as the
   * view on screen
   * groups them over the whole window, and only those it draws. Built again only when one of
   * those changes.
   *
   * @param host - What the card holds now
   * @param now - The current moment, in epoch milliseconds
   * @returns The rows
   */
  private _rowsFor(host: SearchHost, now: number): Search.SearchRow[] {
    const load = this._load;
    const today = FormatUtils.getLocalDateKey(new Date(now));
    const key: unknown[] = [
      host.held,
      load.version,
      host.config,
      host.viewConfig,
      host.view,
      host.language,
      host.hidden,
      host.visibility,
      host.today,
      host.hass?.locale,
      host.templateVersion,
      host.faces,
      today,
      // The months and days the rows are dated with come from `Intl`, which can learn the card's
      // language while the page is open (`intl-locale-data.ts`).
      intlGeneration(),
      // And from the zone the card draws in.
      Zone.key(),
    ];
    const memo = this._rows;
    if (memo && memo.key.every((part, index) => part === key[index])) return memo.rows;

    const loaded = (entityId: string | undefined): boolean =>
      load.answered.has(entityId ?? '') || load.failed.has(entityId ?? '');
    const answered = [...load.answered.values()].flat();
    const events = [
      ...host.held.filter((event) => !loaded(event._entityId)),
      ...(answered.length > 0 ? EventUtils.processEvents(answered, host.config) : []),
    ].filter(
      (event) =>
        !Profiles.entryFiltered(event._matchedConfig, host.hidden, event._entityId) &&
        !Visibility.entryHidden(event, host.visibility),
    );

    let rows: Search.SearchRow[] = [];
    if (events.length > 0) {
      const window = load.window ?? Search.searchWindow(new Date(now));
      const grouping = Search.searchGroupingConfig(host.viewConfig, window, host.view);
      const days = Search.drawnIn(
        EventUtils.groupEventsByDay(events, grouping, true, host.language, host.view, host.hass),
        grouping,
        host.view,
      );
      const describe = this._describer(host, today);
      rows = withOwnIds(Search.occurrencesIn(days).map(describe));
    }

    this._rows = { key, rows };
    this._faces = host.faces;
    return rows;
  }

  /**
   * Describes events as the panel draws them, reading each calendar's color, name and month
   * heading once.
   *
   * @param host - What the card holds now
   * @param today - Today's date, `YYYY-MM-DD`
   * @returns The describer
   */
  private _describer(
    host: SearchHost,
    today: string,
  ): (occurrence: Search.Occurrence) => Search.SearchRow {
    const language = host.language;
    const colors = new Map<unknown, string>();
    const months = new Map<string, string>();
    const cached = <K, V>(cache: Map<K, V>, key: K, make: () => V): V => {
      if (!cache.has(key)) cache.set(key, make());
      return cache.get(key)!;
    };

    return ({ event, drawnDay, startPoint, endPoint, start, end }) => {
      const entityId = event._entityId ?? '';
      const startDay = FormatUtils.getLocalDateKey(start);
      const day = FormatUtils.getLocalDateKey(new Date(drawnDay));
      const title = event.summary ?? '';
      const location = event.location ?? '';
      const merged = event._mergedFrom && event._mergedFrom.length > 1 ? event._mergedFrom : null;
      // What the popover shows of a location and a description, whatever the rows draw of them.
      // A private entry's event shows Private there, which is no word of its own to find.
      const shown = isPrivate(event) ? null : EventDetails.displayText(event, language);
      // The years of its markers: its details show the first in a row of its own, not in the three.
      const { markers } = EventAge.splitNotes((event._source ?? event).description ?? '');
      const people = host.peopleOf?.(event);
      return {
        id: JSON.stringify([
          entityId,
          start.getTime(),
          end.getTime(),
          title,
          event._source?.uid ?? null,
          event._source?.recurrence_id ?? null,
          Search.drawnAs(event),
        ]),
        entityId,
        title,
        location,
        ...(event._privateTitle && { privateTitle: true }),
        folded: {
          title: Search.foldText(title, language),
          location: Search.foldText(location, language),
          unmarked: shown
            ? Search.foldText(
                `${shown.location}\n${stripHtmlTags(shown.description)}\n${markers.map(EventAge.digitsOf).join('\n')}`,
                language,
              ).text
            : '',
        },
        start: start.getTime(),
        end: endPoint.date
          ? EventUtils.allDayOverAt(
              { ...event, start: startPoint, end: endPoint },
              host.viewConfig,
            ).getTime()
          : end.getTime(),
        day,
        monthKey: startDay.slice(0, 7),
        month: cached(months, startDay.slice(0, 7), () => Paging.monthHeading(start, language)),
        dayText:
          startDay === today
            ? (host.today ?? Paging.todayWord(language))
            : Paging.dayName(start, language),
        // The whole event's, so not a day's: neither which day it is nor a part of its length.
        timeText: FormatUtils.formatEventTime(
          {
            ...event,
            start: startPoint,
            end: endPoint,
            _isMultiDaySegment: false,
            _dayOfEvent: undefined,
          },
          host.viewConfig,
          language,
          host.hass,
        ),
        color: merged
          ? host.colorOf(event)
          : cached(colors, event._matchedConfig ?? entityId, () => host.colorOf(event)),
        calendar: calendarsThenOwners(eventOwners(event, host.config, host.hass)).join(', '),
        ...(people !== undefined && people.length > 0 && { people }),
        target: Search.ringTargetOf(event),
      };
    };
  }
}
