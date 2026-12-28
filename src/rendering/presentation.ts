/**
 * View-independent event presentation for Calendar Card Pro.
 *
 * List, column and grid views all use these derived values so event content cannot drift.
 */

import * as AccentText from './accent-text';
import { entryAvatar } from './avatar';
import * as Leaves from './leaves';
import type { EventContentParts } from './leaves';
import * as TextScale from './text-scale';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as EventActions from '../interaction/event-actions';
import type { AvatarData } from '../todos/avatar';
import { sameName } from '../todos/names';
import { getNowString } from '../translations/dayjs';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as LabelNames from '../utils/label-names';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/**
 * Everything about a single event that is independent of the view rendering it.
 */
export interface EventPresentation {
  isEmptyDay: boolean;

  isPastEvent: boolean;

  /**
   * Whether the event is under way and the card marks it as "now": a timed event shorter than a
   * full day, between its start and its end, with `show_now_indicator` on. Drives the `event-now`
   * class, which colors the time row; the label itself travels in `contentParts.nowLabel`.
   */
  isNow: boolean;

  entityAccentColor: string;

  entityAccentBackgroundColor: string;

  /**
   * Custom properties the event element sets so its own text reads the calendar accent.
   *
   * Empty unless a governed color option holds the `accent` sentinel, and empty for an
   * empty-day row whatever the config says.
   */
  accentTextProperties: Readonly<Record<string, string>>;

  /**
   * Custom properties the event element sets so its text draws at its calendar's `text_scale`.
   *
   * Empty unless its block carries a scale other than 1, and always empty for an empty-day row,
   * which belongs to no calendar. See `text-scale.ts`.
   */
  textScaleProperties: Readonly<Record<string, string>>;

  /** Whether the event carries `TextScale.TEXT_SCALED_CLASS`: its scale is not 1. */
  textScaled: boolean;

  /**
   * Whether the event's calendar shows times at all: its `show_time`, or the card's. Unlike
   * `contentParts.shouldShowTime` it ignores the all-day time-row switches, which govern the
   * row an agenda draws and not the length Grid and Month write after a bar's title.
   */
  showsTime: boolean;

  /**
   * The title's own direction where it runs against the dashboard, undefined where it runs with
   * it or has no letter (`TextDirection.titleAgainstDashboard`). Read by the boxes that cut a
   * title to one line themselves: Month's lines, and the banners Grid and Month draw. Worked
   * out from the same reading of the dashboard's direction as the language mark, so those ask
   * `hass` no more than any other row.
   */
  titleDir: 'ltr' | 'rtl' | undefined;

  /**
   * Whose the event is (`LabelNames.eventOwners`), and the faces that lead its row. Where what the
   * row draws does not say it, `contentParts.hiddenLabelNames` does (`LabelNames.announce`).
   */
  owners: ReadonlyArray<LabelNames.EventOwner>;
  faces: ReadonlyArray<LabelNames.DrawnFace>;

  contentParts: EventContentParts;
}

/**
 * Whether an event, or an empty-day notice, is over and drawn as past.
 *
 * An all-day event is over the day after its last, or on its last day from its calendar's
 * `allday_expires_at` on (`EventUtils.allDayOverAt`).
 *
 * @param event - Event data, or an empty-day placeholder
 * @param config - Card configuration
 * @returns True once the event has ended, or the notice's date has
 */
export function isEventPast(event: Types.CalendarEventData, config: Types.Config): boolean {
  const isEmptyDay = Boolean(event._isEmptyDay);

  const now = new Date();
  const today = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));

  let isPastEvent = false;

  if (isEmptyDay) {
    // An empty-day placeholder is not an event and has no interval. `groupEventsByDay`
    // builds it with `start.date === end.date ===` the date it is drawn on, so the only
    // question it can answer is whether that displayed local date has already ended.
    //
    // 🚨 This branch exists so the placeholder never reaches the real all-day branch
    // below, and that is not tidiness. A real all-day event's `end.date` is EXCLUSIVE,
    // so that branch subtracts a day to find the last date the event occupies. Run a
    // placeholder through it and the subtraction names the day BEFORE the one on
    // screen — which makes `today > endDate` true for today's own notice and dims it
    // from the moment it appears. Deleting this branch and dropping the `!isEmptyDay`
    // guard is the obvious-looking simplification and it is the one thing here that is
    // immediately visible to every user.
    //
    // `parseAllDayDate` rather than `new Date(dateString)`: the latter reads the date
    // as UTC, which lands a day early for every user behind UTC. Both halves are
    // pinned in `tests/past-empty-day-opacity.dst.test.ts`.
    //
    // Derived at render time, like real-event dimming. A visible list or column card is
    // rendered at local midnight by the clock repaint (`_nextClockRepaint`), so a notice dims
    // then, with no update from Home Assistant; a hidden tab catches up when it is shown.
    // `tests/clock-repaint.dst.test.ts` pins it. Grid draws no notice.
    isPastEvent = event.start.date ? FormatUtils.parseAllDayDate(event.start.date) < today : false;
  } else {
    const isAllDayEvent = !event.start.dateTime;

    if (isAllDayEvent) {
      let endDate = event.end.date ? FormatUtils.parseAllDayDate(event.end.date) : null;

      if (endDate) {
        const adjustedEndDate = new Date(endDate);
        Zone.setDate(adjustedEndDate, Zone.date(adjustedEndDate) - 1);
        endDate = adjustedEndDate;
      }

      isPastEvent =
        endDate !== null && (today > endDate || now >= EventUtils.allDayOverAt(event, config));
    } else {
      const endDateTime = event.end.dateTime ? Zone.parse(event.end.dateTime) : null;
      isPastEvent = endDateTime !== null && now > endDateTime;
    }
  }

  return isPastEvent;
}

/** The options that decide an event's countdown and its time left. */
type CountdownKey =
  | 'show_countdown'
  | 'show_countdown_allday'
  | 'countdown_max_days'
  | 'countdown_exact_days'
  | 'show_time_left';

/** An event's countdown options, as `countdownSettings` resolves them. */
export type CountdownSettings = Readonly<Pick<Types.Config, CountdownKey>>;

/**
 * An event's countdown options: each its calendar's own where its block sets it, and the card's,
 * resolved for the view, where it does not. So a calendar's own value wins over its view block's,
 * which wins over the card's, as `show_time` does.
 *
 * 🚨 The one place these options are read for an event. Everything that draws a countdown, leaves
 * one out as a repeat, or schedules the repaint that moves one reads them here, so a calendar that
 * counts down on a card that does not still ticks, and one that does not on a card that does never
 * draws one. `tests/countdown-per-calendar.test.ts` fails on any other reader of these options in
 * `src/`. Month draws none whatever a calendar says, which its renderer decides, not this.
 *
 * @param event - Event data, carrying its calendar's block
 * @param config - Card configuration, resolved for the view
 * @returns The options that apply to the event
 */
export function countdownSettings(
  event: Types.CalendarEventData,
  config: Types.Config,
): CountdownSettings {
  const own = <K extends CountdownKey>(key: K): Types.EntityConfig[K] | undefined =>
    EventUtils.getEntitySetting(event._entityId, key, config, event);
  return {
    show_countdown: own('show_countdown') ?? config.show_countdown,
    show_countdown_allday: own('show_countdown_allday') ?? config.show_countdown_allday,
    countdown_max_days: own('countdown_max_days') ?? config.countdown_max_days,
    countdown_exact_days: own('countdown_exact_days') ?? config.countdown_exact_days,
    show_time_left: own('show_time_left') ?? config.show_time_left,
  };
}

/**
 * Whether the card or any calendar on it sets countdown options that pass a test: the card's own
 * options, then each calendar's block, as written. A caller about to resolve every event can skip
 * them all when nothing on the card could pass.
 *
 * @param config - Card configuration, resolved for the view
 * @param test - The question to ask of a set of options; a calendar's holds only what it sets
 * @returns True when the card's options or any calendar's pass
 */
export function anyCountdownSetting(
  config: Types.Config,
  test: (settings: Partial<CountdownSettings>) => boolean,
): boolean {
  return (
    test(config) ||
    (config.entities ?? []).some((entry) => typeof entry === 'object' && entry && test(entry))
  );
}

/**
 * Whether time left can be drawn in any layout the card has: the card's `show_time_left`, a view
 * block's, or a calendar's own. The card then loads the browser's words for durations in its own
 * language where Home Assistant's polyfill stands in for the browser's, as it does for
 * `show_duration`, which writes durations with the same words (`_loadIntlLocaleData`).
 *
 * @param config - Card configuration, before any view is resolved
 * @returns True where some event could show time left
 */
export function drawsTimeLeftAnywhere(config: Types.Config): boolean {
  return (
    ViewConfig.VIEWS.some(
      (view) =>
        ViewConfig.appliesToView('show_time_left', view) &&
        Boolean(ViewConfig.resolveEffectiveConfig(config, view).show_time_left),
    ) || anyCountdownSetting(config, (settings) => Boolean(settings.show_time_left))
  );
}

/**
 * What a row's countdown counts to and from: the whole event on List's row that speaks for all of
 * it (`Types.DayRow`), as on an unsplit row, and otherwise the row's own start and end.
 *
 * @param event - Event data
 * @returns The event, with the times to count
 */
function countedEvent(event: Types.CalendarEventData): Types.CalendarEventData {
  const row = event._dayOfEvent?.row;
  if (row !== 'start' && row !== 'running') return event;
  return {
    ...event,
    start: event._sourceStart ?? event.start,
    end: event._sourceEnd ?? event.end,
  };
}

/**
 * The countdown an event carries, or null for none: the one gate every view draws through.
 *
 * A finished event counts up instead, "13 days ago" for "in 13 days", under the same switches:
 * `show_countdown`, `show_countdown_allday`, `countdown_exact_days` and `countdown_max_days`
 * read the same either way, each as the event's calendar sets it (`countdownSettings`). An event
 * under way has neither; its place is time left's (`eventTimeLeft`). Nor has a later day of an
 * event List splits, whose row says which day it is and leaves the count to the event's first.
 *
 * @param event - Event data
 * @param config - Card configuration, resolved for the view
 * @param language - Language code
 * @returns The countdown or count-up text, or null
 */
export function eventCountdown(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
): string | null {
  if (event._isEmptyDay || event._dayOfEvent?.row === 'later') return null;

  const settings = countdownSettings(event, config);
  const counted = countedEvent(event);
  const isAllDayEvent = !counted.start.dateTime;
  if (!settings.show_countdown || (isAllDayEvent && !settings.show_countdown_allday)) {
    return null;
  }

  // An event a day or more long trades its bar for the day counter once it has started, so a
  // later day of a trip under way names its day rather than counting down to its own start. The
  // counter takes the countdown's place then, as the bar would have taken a row, and keeps it once
  // the event has ended, where a count-up would otherwise go. Decided here rather than where the
  // counter is drawn, so `repeatedCountdowns` passes such a row over instead of taking a countdown
  // nobody sees for the one above.
  if (
    config.show_progress_bar &&
    event._dayOfEvent &&
    EventUtils.eventHasStarted(event, new Date())
  ) {
    return null;
  }

  const options = {
    exactDays: Boolean(settings.countdown_exact_days),
    maxDays: settings.countdown_max_days,
  };
  return isEventPast(counted, config)
    ? FormatUtils.getCountUpString(counted, language, options)
    : FormatUtils.getCountdownString(counted, language, options);
}

/**
 * How long an event under way has left, "47 min left", or null for none: the event's calendar
 * has `show_time_left` off, its row is not under way, or its row names its day instead.
 *
 * It takes the countdown's place, which an event under way never has, so the two never meet: a
 * countdown before the event, time left while it runs, a count-up once it has ended. It counts to
 * the whole event's end on the row a progress bar would fill (`EventUtils.runningEventEnd`), so a
 * day of an event split across several reads what the whole event has left.
 *
 * As a countdown is, it is drawn on List's first row of an event it splits, which speaks for all of
 * it, and left out of the later ones (`countedEvent`).
 *
 * Gives way to the day counter, as the bar does: an event a day or longer that the counter counts
 * names its day there instead, "Day 2 of 3", once it has started.
 *
 * @param event - Event data
 * @param config - Card configuration, resolved for the view
 * @param language - Language code
 * @param now - The instant to read it at
 * @returns The text, or null
 */
export function eventTimeLeft(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  now: Date = new Date(),
): string | null {
  if (event._isEmptyDay || !countdownSettings(event, config).show_time_left) return null;
  if (event._dayOfEvent?.row === 'later') return null;
  if (config.show_progress_bar && event._dayOfEvent) return null;
  const end = EventUtils.runningEventEnd(countedEvent(event), now);
  return end ? FormatUtils.formatTimeLeft(end, now, language) : null;
}

/**
 * What the clock repaint asks of each event on screen (`_drawsMovingClockText`): whether its
 * countdown, count-up or time left changes within the next minute or so. Null where no event in
 * the view can draw any of them, so the repaint need not ask: the card's options and every
 * calendar's leave them off, or the view draws none, as Month does whatever a calendar says.
 *
 * A countdown to a start later today reads in minutes or hours, as a count-up from an end earlier
 * today does; one to or from another day reads in days, and moves only at midnight. Time left
 * moves while its event runs, unless the day counter has its place.
 *
 * @param config - Card configuration, resolved for the view
 * @param view - The view drawn
 * @returns The question to ask of an event at an instant, given the next local midnight and
 *   whether the day counter takes the event's place; or null
 */
export function movingCountdownWords(
  config: Types.Config,
  view: Types.EffectiveView,
):
  | ((event: Types.CalendarEventData, now: Date, midnight: number, dayCounted: boolean) => boolean)
  | null {
  const countdowns = ViewConfig.appliesToView('show_countdown', view);
  const timeLeft = ViewConfig.appliesToView('show_time_left', view);
  const drawsAny = anyCountdownSetting(
    config,
    (settings) =>
      (countdowns && Boolean(settings.show_countdown)) ||
      (timeLeft && Boolean(settings.show_time_left)),
  );
  if (!drawsAny) return null;

  // A finished event is drawn, and so counts up, only where past events are shown. The events
  // the repaint asks about are the loaded ones, which still hold those `show_past_events: false`
  // hides.
  const countsUp = config.show_past_events;

  return (event, now, midnight, dayCounted) => {
    const settings = countdownSettings(event, config);
    // Before the start-time test: a middle day of a timed event split across several reads as
    // all-day, and still has time left while its event runs.
    if (
      timeLeft &&
      settings.show_time_left &&
      !dayCounted &&
      EventUtils.runningEventEnd(event, now) !== null
    ) {
      return true;
    }
    if (!countdowns || !settings.show_countdown || !event.start?.dateTime) return false;
    const start = Zone.parse(event.start.dateTime).getTime();
    return (
      (start > now.getTime() && start < midnight) ||
      (countsUp && FormatUtils.countsUpTheClock(event, now))
    );
  };
}

/**
 * Which of a day's events leave their countdown out under `show_countdown: once_per_day`.
 *
 * A countdown is left out when its own calendar's setting is `once_per_day`
 * (`countdownSettings`) and it reads exactly as the nearest countdown above it on the same day,
 * whichever calendar that one belongs to, so a day of bins counts down once, and a day of finished
 * ones counts up once. Two kinds
 * are never left out. A countdown or count-up in clock units, to a start later today or from an
 * end earlier today ("in 5 hours", "5 hours ago"), can read alike for two different times, which
 * would make one come and go as the minutes round. And a countdown that differs stays: an event
 * already under way when the window opens is drawn on its first day but counts to its own
 * start, so that day can read "tomorrow" above "in 7 days".
 *
 * Rows without a countdown are passed over, so an all-day row with `show_countdown_allday`
 * off, or one beyond `countdown_max_days`, never takes the first one's place. Read from the
 * day's events as drawn, after compact limits and merged duplicates, so the first drawn
 * countdown is the one kept. List and column view call this; a grid's blocks sit side by side
 * and are fitted one by one, so the grid draws every countdown.
 *
 * @param events - The day's events, in drawn order
 * @param config - Card configuration, resolved for the view
 * @param language - Language code
 * @returns The indexes of the events whose countdown is left out
 */
export function repeatedCountdowns(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  language: string,
): ReadonlySet<number> {
  const repeated = new Set<number>();
  const oncePerDay = (settings: CountdownSettings): boolean =>
    settings.show_countdown === Constants.COUNTDOWN_ONCE_PER_DAY;
  // Each event's own, read once: whether any of them leaves out repeats decides whether to look.
  const settings = events.map((event) => countdownSettings(event, config));
  if (!settings.some(oncePerDay)) return repeated;

  const now = new Date();
  let above: string | null = null;
  events.forEach((event, index) => {
    const countdown = eventCountdown(event, config, language);
    if (countdown === null) return;

    const counted = countedEvent(event);
    const countsTheClock =
      (counted.start.dateTime !== undefined &&
        FormatUtils.getCalendarDayDiff(now, Zone.parse(counted.start.dateTime)) === 0) ||
      FormatUtils.countsUpTheClock(counted, now);
    if (countdown === above && !countsTheClock && oncePerDay(settings[index])) {
      repeated.add(index);
    }
    above = countdown;
  });
  return repeated;
}

/**
 * A presentation with its countdown, or its time left, left out.
 *
 * @param presentation - The event's presentation
 * @returns The same presentation, drawing neither
 */
export function withoutCountdown(presentation: EventPresentation): EventPresentation {
  return {
    ...presentation,
    contentParts: {
      ...presentation.contentParts,
      countdownStr: null,
      countUp: false,
      timeLeft: false,
    },
  };
}

/**
 * A presentation without its calendar's label, for an event drawn under a lane header that
 * already shows that label, drawn the same way (`lanes`). A merged row's labels stay: they say
 * which calendars hold it.
 *
 * @param presentation - The event's presentation
 * @param label - The label its lane's header shows, if it shows one alone, and how it draws it
 * @param labelType - The event's calendar's `label_type`
 * @returns The presentation, without its label where that is the header's
 */
export function withoutLaneLabel(
  presentation: EventPresentation,
  label: { readonly value: string; readonly type: Helpers.LabelType } | undefined,
  labelType: unknown,
  avatarProfile?: string,
  ownerId?: string,
  event?: Types.CalendarEventData,
): EventPresentation {
  // A lane one profile has heads itself with its avatar, which its rows then leave out; a row of
  // another profile in a lane it shares keeps its own (backlog item 821).
  if (avatarProfile !== undefined && presentation.contentParts.avatar !== undefined) {
    if (avatarProfile !== ownerId) return presentation;
    // The header's profile goes; another profile that holds the row too keeps its face.
    const contentParts = { ...presentation.contentParts };
    const [next, ...rest] = contentParts.moreAvatars ?? [];
    delete contentParts.avatar;
    delete contentParts.avatarSize;
    delete contentParts.moreAvatars;
    if (next !== undefined) {
      contentParts.avatar = next;
      if (rest.length > 0) contentParts.moreAvatars = rest;
    }
    const faces = (presentation.faces ?? []).filter(({ id }) => id !== avatarProfile);
    return renamed({ ...presentation, faces, contentParts }, event);
  }
  const own = presentation.contentParts.entityLabel;
  if (
    label === undefined ||
    own !== label.value ||
    Helpers.resolveLabelType(own, labelType) !== label.type
  ) {
    return presentation;
  }
  // A lone tag is drawn through the merged labels (`resolveMergedLabels`), so it goes from there too.
  const merged = presentation.contentParts.mergedLabels;
  const lone =
    merged?.length === 1 && merged[0].value === label.value && merged[0].type === label.type;
  return renamed(
    {
      ...presentation,
      contentParts: {
        ...presentation.contentParts,
        entityLabel: undefined,
        entityLabelAlt: '',
        ...(lone && { mergedLabels: undefined }),
      },
    },
    event,
  );
}

/** The labels a row draws, as its parts hold them: its run, else its calendar's one. */
function drawnLabels(
  parts: Pick<EventContentParts, 'mergedLabels' | 'entityLabel' | 'entityLabelAlt'>,
  event: Types.CalendarEventData,
): Types.ResolvedLabel[] {
  if (parts.mergedLabels) return parts.mergedLabels;
  if (parts.entityLabel === undefined) return [];
  return [
    {
      value: parts.entityLabel,
      type: event._matchedConfig?.label_type,
      alt: parts.entityLabelAlt,
      entityId: event._entityId,
    },
  ];
}

/**
 * The names a row says in text nothing shows (`EventContentParts.hiddenLabelNames`), its faces and
 * labels then read as decoration (`renderEventContent`).
 *
 * @param announcement - What the event is announced with
 * @returns The names, or undefined where what the row draws says them, or there are none
 */
function hiddenNames({ names, drawn }: LabelNames.Announcement): string[] | undefined {
  return drawn || names.length === 0 ? undefined : names;
}

/**
 * A presentation whose row lost its face or its label to its lane's header, with the names they
 * said said by the row again: a header is read once, and every event says whose it is.
 *
 * @param presentation - The presentation, its face or label already gone
 * @param event - The event
 * @returns The presentation, named
 */
function renamed(
  presentation: EventPresentation,
  event: Types.CalendarEventData | undefined,
): EventPresentation {
  if (event === undefined) return presentation;
  const { owners, faces, contentParts } = presentation;
  const said = LabelNames.announce(event, owners, drawnLabels(contentParts, event), faces);
  return {
    ...presentation,
    contentParts: { ...contentParts, hiddenLabelNames: hiddenNames(said) },
  };
}

/**
 * The names a line one line of text high says of whose it is, in text nothing shows: a Month
 * line's, a bar's or an all-day banner's. As a row's, but for what gives way to its title where it
 * is too narrow (`utils/month-line-fit.ts`): a face, a tag or a picture takes its name with it, so a
 * line that draws one says every name itself, at any width.
 *
 * @param event - The event
 * @param presentation - Its presentation
 * @returns The names, or undefined where its label of words says them, or there are none
 */
export function lineNames(
  event: Types.CalendarEventData,
  { owners, faces, contentParts }: Pick<EventPresentation, 'owners' | 'faces' | 'contentParts'>,
): string[] | undefined {
  if (!Leaves.givesWay(contentParts, event._matchedConfig)) return contentParts.hiddenLabelNames;
  const labels = drawnLabels(contentParts, event);
  const { names } = LabelNames.announce(event, owners, labels, faces);
  return names.length === 0 ? undefined : names;
}

/**
 * Whether an event is said to be a lane's owner's, so its lane's header need not describe it as
 * well.
 *
 * @param presentation - The event's presentation
 * @param lane - The lane's name
 * @returns True where one of its owners goes by that name
 */
export function ownedBy(presentation: Pick<EventPresentation, 'owners'>, lane: string): boolean {
  return presentation.owners.some((owner) => !owner.alone && sameName(owner.name, lane));
}

/** The faces ahead of a row's title, as its content holds them. */
type AvatarParts = Pick<EventContentParts, 'avatarSize' | 'moreAvatars'> & { avatar: AvatarData };

/**
 * The avatar ahead of an event: its profile's (`rendering/avatar.ts` › `entryAvatar`), as a part
 * to spread into the content, so a row without one carries no key at all.
 *
 * @param event - The event
 * @param config - Card configuration
 * @param language - The card's language
 * @param hass - Home Assistant
 * @returns The parts, and the profiles drawn; or nothing
 */
function avatarOf(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): (AvatarParts & { readonly faces: ReadonlyArray<LabelNames.DrawnFace> }) | undefined {
  if (event._isEmptyDay) return undefined;
  // A row several calendars hold draws each one's profile once, its own first, as its merged
  // labels name each calendar; each calendar's own `show_avatar` still decides.
  const entries = [
    event._matchedConfig,
    ...(event._mergedFrom ?? []).map((calendar) => calendar.config),
  ];
  const seen = new Set<string>();
  const drawn: Array<{ data: AvatarData; size?: string }> = [];
  const faces: LabelNames.DrawnFace[] = [];
  for (const entry of entries) {
    const owner = entry?._ownerId;
    if (owner !== undefined && seen.has(owner)) continue;
    const avatar = entryAvatar(entry, config, hass, language);
    // A profile is drawn once, by its first calendar here that draws its avatar: one that sets
    // `show_avatar: false` leaves the profile to its next calendar.
    if (avatar !== undefined) {
      drawn.push(avatar);
      if (owner !== undefined) {
        seen.add(owner);
        faces.push({ id: owner, name: avatar.data.name });
      }
    }
    if (event._mergedFrom === undefined || event._mergedFrom.length < 2) break;
  }
  const [first, ...more] = drawn;
  if (first === undefined) return undefined;
  return {
    avatar: first.data,
    ...(first.size !== undefined && { avatarSize: first.size }),
    ...(more.length > 0 && { moreAvatars: more.map((each) => each.data) }),
    faces,
  };
}

/**
 * The avatars an event's row draws ahead of its title, for a surface that names the event apart
 * from its row, as the search panel's results do (A43). Its own calendar's profile
 * first, then each other profile a merge drew it for, once; none while `show_labels: false` hides
 * the row's label run, as the row draws none then.
 *
 * @param event - The event
 * @param config - The configuration its row is drawn with
 * @param language - The card's language
 * @param hass - Home Assistant
 * @returns The avatars, or undefined where its row draws none
 */
export function eventAvatars(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): AvatarData[] | undefined {
  if (config.show_labels === false) return undefined;
  const drawn = avatarOf(event, config, language, hass);
  return drawn && [drawn.avatar, ...(drawn.moreAvatars ?? [])];
}

/**
 * Compute the view-independent presentation of a single event.
 *
 * @param event - Event data to describe
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param hass - Home Assistant instance, used for locale-aware time formatting
 * @returns The event's view-independent presentation
 */
export function buildEventPresentation(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): EventPresentation {
  const isEmptyDay = Boolean(event._isEmptyDay);

  const isPastEvent = isEventPast(event, config);

  const registryColors = EntityColors.entityColors();

  // A row that collapsed two or more distinct calendars can be given an accent of its own.
  // Applied here rather than inside `getEntityAccentColorWithOpacity` so it overrides the
  // resolved value whatever produced it — a per-calendar `accent_color`, the card default,
  // or the `home-assistant` sentinel — and so the background tint below inherits it by
  // reading the same source, as does the all-day badge further down.
  const mergedAccent =
    event._mergedFrom && event._mergedFrom.length > 1 ? config.duplicate_accent_color : undefined;

  const entityAccentColor =
    mergedAccent ||
    EventUtils.getEntityAccentColorWithOpacity(
      event._entityId,
      config,
      undefined,
      event,
      registryColors,
      hass,
    );

  const backgroundOpacity =
    config.event_background_opacity > 0 ? config.event_background_opacity : 0;
  const entityAccentBackgroundColor =
    backgroundOpacity > 0
      ? mergedAccent
        ? Helpers.convertToRGBA(mergedAccent, backgroundOpacity)
        : EventUtils.getEntityAccentColorWithOpacity(
            event._entityId,
            config,
            backgroundOpacity,
            event,
            registryColors,
            hass,
          )
      : ''; // Empty string for no background

  const showTime =
    EventUtils.getEntitySetting(event._entityId, 'show_time', config, event) ?? config.show_time;
  const isAllDayEvent = !event.start.dateTime;

  const isMultiDayAllDayEvent = FormatUtils.isMultiDayAllDayEvent(event);

  // Two separate switches, because the two cases carry different information and a user who
  // wants one gone often wants the other kept.
  //
  // A SINGLE-day all-day event's time row says only "All day", which is exactly what the
  // badge says, so it is pure repetition once a badge is on. A MULTI-day one says "All day,
  // until Monday, Jun 29" -- the end date, which nothing else on the row carries. That asymmetry is
  // why `show_single_allday_time` was scoped the way it was, and why hiding both under it
  // would have been wrong.
  //
  // It is also why a second key rather than a widened first one: an unqualified
  // "hide all-day times" would take the end date away from anyone who only wanted the
  // redundant line gone.
  //
  // Both keys read the SAME predicate from opposite sides, so no event can fall through
  // between them or be caught by both. A day of a split event is asked about its event: its row
  // names the event's end or which of its days it is, which nothing else on the row says, so
  // `show_multiday_allday_time` governs every day of an all-day one, and neither key the days of
  // a timed one, its all-day middle days included.
  const dayRow = event._dayOfEvent?.row;
  const hiddenAllDay =
    dayRow !== undefined
      ? event._sourceStart?.date !== undefined && !config.show_multiday_allday_time
      : isAllDayEvent &&
        !(isMultiDayAllDayEvent
          ? config.show_multiday_allday_time
          : config.show_single_allday_time);
  const shouldShowTime = showTime && !hiddenAllDay && !isEmptyDay;

  const eventTimeParts = FormatUtils.formatEventTimeParts(event, config, language, hass);

  // The countdown's place: a countdown before the event, time left while it runs, a count-up once
  // it has ended. An event is never in two of those at once, so the first that has text wins.
  const countdown = eventCountdown(event, config, language);
  const timeLeft = countdown === null ? eventTimeLeft(event, config, language) : null;
  const countdownStr = countdown ?? timeLeft;

  // The day counter: "Day 2 of 3" on a row of an event a day or more long, which is the progress
  // bar's form on such an event and comes with `show_progress_bar`. It goes in the place the
  // countdown and the bar take, drawn wherever the row has no countdown. The two hand the place
  // over in the order an event lives through them: the countdown has it until the event starts,
  // as it has today, and the counter from then on (`eventCountdown` gives way), where the bar
  // would have been. A row with no countdown to show before then, because it is off, out of range
  // or left out as a repeat, names its day too. `groupEventsByDay` stamps the day only in the
  // views that draw it. A split row whose time names the day already does not say it twice.
  const dayOfEvent = config.show_progress_bar && !isEmptyDay ? event._dayOfEvent : undefined;
  const dayCounter =
    dayOfEvent?.day != null && !(shouldShowTime && eventTimeParts.counter)
      ? FormatUtils.formatDayOfEvent(dayOfEvent.day, dayOfEvent.days, language)
      : null;

  const isRunning = EventUtils.isEventCurrentlyRunning(event);
  // Not gated on `isRunning`, which asks the row: `calculateEventProgress` asks the whole event,
  // and answers null for every row that has no bar. A middle day of a split timed event, which
  // reads as all-day and is never "running", belongs to an event a day or more long, so it
  // draws the day counter below rather than a bar.
  //
  // No row of an event the day counter counts draws a bar: over a long event a bar barely moves,
  // and the counter says how far along it is instead. Asked of the event, through the stamp,
  // rather than of whether this row draws the counter, because the clock repaint asks the same
  // question of the event (`_drawsMovingClockText`): a row naming no day that still drew a bar
  // would have a bar nothing repaints.
  const progressPercentage =
    config.show_progress_bar && !dayOfEvent ? EventUtils.calculateEventProgress(event) : null;

  // All-day events never run in this sense — `isEventCurrentlyRunning` answers false for
  // them — so a day full of all-day entries does not turn into a column of "Now" labels.
  //
  // Nor does an event a full day or longer, on any of its rows, whatever `show_progress_bar`
  // says: over a 45-day course "Now" is true on every day and says nothing, and its time would
  // stay green for weeks. Asked of the whole event (`countsDays` reads the source span), so a
  // split row of one is never marked either. Grid never draws the label, and its now line marks
  // the clock rather than the event.
  const nowLabel =
    isRunning && config.show_now_indicator && !isEmptyDay && !EventUtils.countsDays(event)
      ? getNowString(language)
      : null;

  // The badge draws the all-day label itself, so at the TIME position the time text keeps
  // only what follows it — empty for a single-day all-day event, the end-date phrase for a
  // multi-day one, and the day it is on a split one. A split middle segment of a timed event is
  // all-day for the day it occupies, so it qualifies; an unsplit timed multi-day event carries no
  // label and never does.
  //
  // At the TITLE position the time row is left exactly as it would be with no badge at all,
  // reading "All day" or "All day, until Monday, Jun 29". That is deliberate and it is what makes
  // the two positions compose rather than compete. The title pill says *that* the event is
  // all-day; the time row says *how long* it runs, which for a multi-day event is real
  // information the pill cannot carry. Where a user finds the single-day case redundant,
  // `show_single_allday_time: false` drops that row and only that row — and unlike the time
  // position, the pill survives it, because the pill is not in the row being dropped. That
  // combination is the Apple-Calendar look: a capsule title, no time line for a single-day
  // all-day event, and the "until" line still there for a multi-day one.
  const badgePosition = Helpers.resolveAlldayBadgePosition(config.allday_badge);
  const badgeStyle = Helpers.resolveAlldayBadgeStyle(config.allday_badge_style);
  const hasAllDayLabel = eventTimeParts.allDayLabel !== undefined;

  // What feeds the treatment. `accent` and a custom color differ only in WHICH color the
  // pill is handed, so both arrive as the pill's accent and every stylesheet rule works
  // unchanged — a custom color is the accent, overridden card-wide. Only `text` is a
  // different question, because the answer is not a color this side of the render: it is
  // whatever the pill is nested in, which differs per position. That one carries a flag, and
  // each leaf supplies the token for its own position.
  const badgeColor = Helpers.resolveAlldayBadgeColor(config.allday_badge_color);
  const badgeAccent = badgeColor.source === 'custom' ? badgeColor.color : entityAccentColor;
  const badgeInheritsText = badgeColor.source === 'text';

  const allDayBadge =
    badgePosition === 'time' && hasAllDayLabel
      ? {
          label: eventTimeParts.allDayLabel as string,
          lang: language,
          accent: badgeAccent,
          mode: badgeStyle,
          inheritsText: badgeInheritsText,
          ...(eventTimeParts.counter && { namesDay: true }),
        }
      : undefined;

  // The title pill needs no label of its own — it wraps the title — but it does need the
  // accent and the treatment, and it must not appear on an event that is not all-day. The
  // same `allDayLabel !== undefined` test decides both positions, so the two can never
  // disagree about which events qualify.
  //
  // `!isEmptyDay` is the one guard the two positions do NOT share, and leaving it out shipped
  // a pill around the empty-day notice. An empty day is a placeholder the card invents for a
  // day with nothing on it, not an event, and it carries a date-only start — so it looks
  // exactly like an all-day event to `allDayLabel` and qualified. The time position never
  // showed it because a badge is only PLACED inside the `shouldShowTime` branch and that
  // already excludes empty days; the title has no such branch to hide behind, so it needs the
  // test written out here.
  const titlePill =
    badgePosition === 'title' && hasAllDayLabel && !isEmptyDay
      ? { accent: badgeAccent, mode: badgeStyle, inheritsText: badgeInheritsText }
      : undefined;

  const eventTime = allDayBadge
    ? FormatUtils.timeTextWithDuration(eventTimeParts, language)
    : FormatUtils.joinEventTimeParts(eventTimeParts, language);
  // `show_location_allday` and `show_description_allday` decide these; see `shownRowText`.
  const { location: eventLocation, description: eventDescription } = shownRowText(event, config);

  // Read from the location the card is about to draw, not the raw event: this runs after
  // `groupEventsByDay` has applied `formatLocation`, and there is no raw copy left here.
  // That is the right text to read anyway — the icon should describe what the row says.
  const locationIcon = FormatUtils.resolveLocationIcon(
    eventLocation,
    EventUtils.getEntitySetting(event._entityId, 'location_icon', config, event),
  );

  const textScale = TextScale.textScaleOf(event, config);
  const dashboard = TextDirection.dashboardDirection(hass);

  // Left out here rather than hidden by CSS: the label's styling relies on :has().
  const labelsShown = config.show_labels !== false;
  const drawn = labelsShown ? avatarOf(event, config, language, hass) : undefined;
  const { faces = [], ...avatarParts } = drawn ?? {};
  const owners = LabelNames.eventOwners(event, config, hass);

  const contentParts: EventContentParts = {
    eventTime,
    eventTimeEnd: FormatUtils.droppableTimeEnd(eventTimeParts),
    eventTimeDuration: FormatUtils.durationSuffix(eventTimeParts),
    allDayBadge,
    titlePill,
    eventLocation,
    locationIcon,
    eventDescription,
    entityLabel: labelsShown
      ? EventUtils.resolveEntityLabel(event._entityId, config, event, hass)
      : undefined,
    entityLabelAlt: labelsShown
      ? EventUtils.resolveLabelAlt(event._entityId, config, event, hass)
      : undefined,
    mergedLabels: labelsShown ? EventUtils.resolveMergedLabels(event, config, hass) : undefined,
    // Hidden with the labels: `show_labels: false` takes the whole run ahead of a title away.
    ...avatarParts,
    shouldShowTime,
    countdownStr,
    dayCounter,
    countUp: countdown !== null && isEventPast(countedEvent(event), config),
    timeLeft: timeLeft !== null,
    progressPercentage,
    nowLabel,
    languageMark: TextDirection.markFor(language, dashboard),
  };
  contentParts.hiddenLabelNames = hiddenNames(
    labelsShown
      ? LabelNames.announce(event, owners, drawnLabels(contentParts, event), faces)
      : // Hiding a label never takes away what it says: its words, and the calendar an icon marks.
        {
          ...LabelNames.announce(
            event,
            owners,
            LabelNames.drawableLabels(event, config, hass),
            [],
            true,
          ),
          drawn: false,
        },
  );

  return {
    isEmptyDay,
    isPastEvent,
    isNow: nowLabel !== null,
    entityAccentColor,
    entityAccentBackgroundColor,
    accentTextProperties: AccentText.accentTextProperties(config, entityAccentColor, isEmptyDay),
    textScaleProperties: TextScale.textScaleProperties(config, textScale),
    textScaled: textScale !== 1,
    showsTime: showTime,
    titleDir: TextDirection.titleAgainstDashboard(event.summary ?? '', dashboard),
    owners,
    faces,
    contentParts,
  };
}

/**
 * The location and the description an event row shows, before any link is drawn in them.
 *
 * `show_location_allday` and `show_description_allday` take them off all-day rows. Unlike
 * `show_single_allday_time`, these two apply to multi-day all-day events as well: their
 * location and description are no less redundant than a single-day all-day event's, while the
 * time row may carry a real end date.
 *
 * They stop at the middle days of a SPLIT TIMED event, which the badge deliberately does
 * not. Those days are genuinely all-day -- `splitMultiDayEvent` rewrites them as
 * `start: { date }` because the event does occupy the whole of them -- so the badge marks
 * them, and that is right. The trade is not the same here. Dropping a row because the pill
 * beside it already says "all day" is removing a repetition; dropping the VENUE from day 2
 * of a 3-day conference is losing information the other two days still show, and the
 * result reads as a fault: present, absent, present. Nobody turning off all-day locations
 * is asking for that.
 *
 * A later day of an event List splits draws neither, whatever those options say: its row is the
 * title and which day it is, and the event's first row in view has the rest.
 *
 * @param event - The event as grouping hands it to the views
 * @param config - Card configuration
 * @returns The two texts, each empty where the row draws none
 */
export function shownRowText(
  event: Types.CalendarEventData,
  config: Types.Config,
): { location: string; description: string } {
  if (event._dayOfEvent?.row === 'later') return { location: '', description: '' };
  const suppressAllDayRows = !event.start.dateTime && !event._splitFromTimedEvent;
  return {
    location: suppressAllDayRows && !config.show_location_allday ? '' : event.location || '',
    description:
      suppressAllDayRows && !config.show_description_allday ? '' : event.description || '',
  };
}

/**
 * Whether event rows draw the web addresses in their location and description as links:
 * `open_links` is on, and an event has no tap or hold of its own, so a press on a link is never
 * also a press on its event.
 *
 * Read from the configuration alone, not from whether events are targets right now: while the
 * card is edited its events are no targets whatever their actions, and the preview should draw
 * what the dashboard will. Views the option does not reach (`VIEW_SCOPE`) never ask.
 *
 * @param config - Card configuration
 * @returns True to draw the links
 */
export function rowLinksOn(config: Types.Config): boolean {
  return (
    config.open_links === true &&
    EventActions.eventActionKind(config.event_tap_action) === 'none' &&
    EventActions.eventActionKind(config.event_hold_action) === 'none'
  );
}
