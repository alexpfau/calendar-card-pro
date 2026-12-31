/**
 * Calendar Card Pro Constants
 */

//-----------------------------------------------------------------------------
// CORE APPLICATION INFORMATION
//-----------------------------------------------------------------------------

export const VERSION = {
  /** Replaced during build with the version from package.json. */
  CURRENT: 'vPLACEHOLDER',
};

//-----------------------------------------------------------------------------
// CORE CONFIGURATION
//-----------------------------------------------------------------------------

/**
 * The top-level keys Home Assistant takes on every card, as its frontend's `LovelaceCardConfig`
 * declares them. Its card wrapper reads them, never the card: `visibility` hides the whole card,
 * `grid_options` sizes it, `disabled` turns it off. So at the top level none of them is a
 * misplaced option of this card, even where a calendar takes an option of the same name.
 */
export const HA_CARD_KEYS: ReadonlySet<string> = new Set([
  'type',
  'index',
  'view_index',
  'view_layout',
  'layout_options',
  'grid_options',
  'visibility',
  'disabled',
]);

export const CACHE = {
  DEFAULT_DATA_REFRESH_MINUTES: 30,

  /**
   * With `refresh_on_navigate` on, a card that appears refetches in the background — but
   * not when its data is younger than this. Reloading the page twice in a row, or a
   * dashboard re-laying its cards out, is not a reason to ask every calendar again.
   */
  NAVIGATION_REFETCH_MIN_AGE_SECONDS: 5,

  EMPTY_RESULTS_CACHE_DURATION_SECONDS: 15, // 15 seconds

  /**
   * Oldest cached data the card will still draw while it fetches, and the longest a
   * calendar that keeps failing goes on showing its last loaded events.
   */
  MAX_STALE_HOURS: 24,

  /**
   * First retry after a calendar failed to load. Each further failure doubles it, up to
   * `refresh_interval`, so a blip recovers in a minute and a calendar that stays broken
   * settles at the normal cadence.
   */
  RETRY_INITIAL_SECONDS: 60,

  EVENT_CACHE_KEY_PREFIX: 'cache_data_',

  /**
   * Each to-do list's last snapshot, for a card with lists to draw on its first frame
   * (`src/todos/cache.ts`). Not a prefix of `EVENT_CACHE_KEY_PREFIX`, whose keys a calendar write
   * walks (`expireStoredCalendars`).
   */
  TODO_CACHE_KEY_PREFIX: 'cache_todos_',
};

export const LOGGING = {
  /** 0 = ERROR, 1 = WARN, 2 = INFO, 3 = DEBUG */
  CURRENT_LOG_LEVEL: 3,

  PREFIX: '📅 Calendar Card Pro',
};

//-----------------------------------------------------------------------------
// UI BEHAVIOR & INTERACTIONS
//-----------------------------------------------------------------------------

/**
 * The card action that opens Home Assistant's new-event dialog: a value of `tap_action`,
 * `hold_action` and `day_tap_action`. Here rather than beside the action handler, which tests
 * replace wholesale.
 */
export const ADD_EVENT_ACTION = 'add-event';

/**
 * The card action that brings the card back to its configuration on this device, as the
 * toolbar's reset button does: a value of `tap_action` and `hold_action`.
 */
export const RESET_ACTION = 'reset';

/**
 * The card action that goes back to the page before this one, as Home Assistant's own back
 * arrow does (`interaction/back.ts`): a value of `tap_action` and `hold_action`, and of a
 * toolbar button's.
 */
export const BACK_ACTION = 'back';

/**
 * The card action that opens the card full size in an overlay (`rendering/overlay.ts`), in the
 * layout and options its `overlay:` block names: a value of `tap_action` and `hold_action`, and
 * of a toolbar button's.
 */
export const OVERLAY_ACTION = 'overlay';

/**
 * The two values of `day_tap_action` alone: `open-day` opens the pressed day inside the card
 * (`rendering/opened-day.ts`), `day-panel` in the Day Panel. Neither is an action of a card, an
 * event or a button.
 */
export const OPEN_DAY_ACTION = 'open-day';
export const DAY_PANEL_ACTION = 'day-panel';

/**
 * The actions the card runs itself rather than handing to Home Assistant, in the order the
 * editor offers them. None is about one event, so on an event they are nothing
 * (`eventActionKind`). `back` comes last: the five before it act on the card, and it acts on the
 * page, as the Home Assistant actions after it in the dropdown do.
 */
export const CARD_ACTION_VALUES = [
  'expand',
  'refresh',
  ADD_EVENT_ACTION,
  RESET_ACTION,
  OVERLAY_ACTION,
  BACK_ACTION,
] as const;

/** The event action that opens the tapped event's dialog: a value of `event_tap_action` and `event_hold_action`. */
export const EVENT_DETAILS_ACTION = 'details';

/**
 * The `filter_duplicates` value that matches copies on title, start and end alone, leaving the
 * location out: `true` compares all four. For a holiday that regional calendars each carry
 * under their own region's location.
 */
export const DUPLICATES_IGNORE_LOCATION = 'ignore_location';

/**
 * The `filter_duplicates` value that matches copies as `ignore_location` does and then lists
 * every copy's location on the row kept, in `entities` order, rather than the first one's
 * alone. For one event two calendars carry at two places, such as a meeting held in two rooms.
 */
export const DUPLICATES_MERGE_LOCATIONS = 'merge_locations';

/** What `filter_duplicates: merge_locations` puts between the locations it lists. */
export const MERGED_LOCATION_SEPARATOR = ' · ';

/**
 * The `show_countdown` value that leaves out a countdown repeating the one above it on the same
 * day, in list and column view: `true` shows every countdown. For a sparse calendar where
 * several events share a date, such as a day the paper and the plastic bins both go out.
 */
export const COUNTDOWN_ONCE_PER_DAY = 'once_per_day';

export const TIMING = {
  HOLD_THRESHOLD: 500,

  /** How soon after a press another on the same spot is still its double tap, in milliseconds. */
  DOUBLE_PRESS: 500,

  /**
   * How long after a pointer gesture ends the `click` it owes is still expected.
   *
   * Browsers dispatch that click straight after the pointer-up, so the window only bounds a
   * gesture no click follows. Generous, because a wall tablet can be slow to get to the
   * click, and an activation by assistive technology of the very event a pointer gesture
   * just ended on, this soon after it, is not a thing a person does. A click on any other
   * event is never held back; see `_derivedClick` in the card.
   */
  DERIVED_CLICK_WINDOW: 1000,

  /**
   * How long a message of the card's stands (`utils/notice-time.ts`): one with a button, for reading
   * it and reaching the button, and one without, by its length. The shortest is Home Assistant's own
   * time for a notification, which takes no shorter one.
   */
  NOTICE_WITH_BUTTON: 8000,
  NOTICE_SHORTEST: 4000,
  NOTICE_LONGEST: 8000,
  NOTICE_PER_LETTER: 70,

  HOLD_INDICATOR_TRANSITION: 200,

  HOLD_INDICATOR_FADEOUT: 300,

  /** How long the days take to spring back once a swipe's finger lifts or is canceled. */
  SWIPE_SPRING_BACK: 180,

  /** How long new content takes to arrive once it is drawn. */
  SWIPE_ARRIVAL: 220,

  /** How long a day takes to open out of what was pressed, and the view behind to come back. */
  STEP: 260,

  /** How long a month's weeks take to part around a day, or to close again (`gap-motion.ts`). */
  GAP: 340,
  /** How long what they part from, or close over, takes to come or go. */
  GAP_FADE: 200,
  /** How long they wait for the card to draw what comes next before they give up. */
  GAP_LOST: 1500,
  MOTION_ENDPOINT: 120,
  MONTH_DAY_TRAVEL: 410,
  MONTH_DAY_STAGGER: 16,
  MONTH_DAY_SPRING:
    'linear(0, .054, .172, .308, .44, .557, .656, .736, .801, .851, .89, .919, .941, .958, .971, .98, .987, .992, .995, .998, 1)',
  MONTH_DAY_FALLBACK: 'cubic-bezier(0.25, 0.3, 0.15, 1)',
  LAND_GUARD: 1000,

  /** A frame of the browser's at 60 a second: how far in a motion is as its second frame shows. */
  FRAME: 16,

  /** Half the longest a motion waits for its first frame before it plays without one. */
  FIRST_FRAME_WAIT: 500,

  VISIBILITY_REFRESH_THRESHOLD: 300000, // 5 minutes

  /**
   * How long one calendar may take to answer before it counts as failed.
   *
   * `hass.callApi` has no timeout of its own, and a request that never settles used to
   * pin the shared in-flight entry for good: every later refresh joined it, so the card
   * silently stopped refreshing until the page was reloaded.
   */
  CALENDAR_FETCH_TIMEOUT: 30000,

  /**
   * How much of `CALENDAR_FETCH_TIMEOUT` is kept for the REST request a load makes after a
   * calendar's live subscription stayed silent, so the two together stay within it.
   */
  CALENDAR_REST_RESERVE: 5000,

  /**
   * How long a load waits before the line naming the calendars it waits for shows: the delay of
   * `.calendar-waiting`'s animation, which reveals it (backlog item 837).
   */
  WAITING_NOTICE_DELAY: 2000,

  /** Shortest delay the refresh timer is armed with, so it can never spin. */
  REFRESH_MIN_DELAY: 1000,

  /**
   * Shortest time the refresh button, or the corner spinner where there is no button, turns
   * after someone asks for a refresh: one turn of the button's icon, which the stylesheet
   * declares as `ccp-spin 1s`. On a fast network the load itself ends within a frame or two,
   * which would leave the press with nothing to show for it.
   */
  REFRESH_MIN_TURN: 1000,

  /**
   * How long a refresh someone asked for shows how it ended, a check or an alert, before the
   * button or the corner is itself again. Presses do nothing until then.
   */
  REFRESH_CONFIRMATION: 1500,

  /**
   * How long the reset button shows its check after a press that did its work, before it hides,
   * there being nothing left to undo. A little shorter than refresh's, since a reset shows its
   * outcome on the card itself as well: the days, the layout and the calendars come back.
   */
  RESET_CONFIRMATION: 1000,

  /**
   * How long the home button shows a filled house after a press that brought the card back,
   * as long as reset shows its check.
   */
  HOME_CONFIRMATION: 1000,

  /** How long dates that changed by themselves are kept from a screen reader. */
  DATES_UNSAID: 1000,

  /** How long after its last scroll the list beside a month counts as at rest. */
  READING_SETTLED: 200,

  /** How long the heading's month slides in once a reader moved into another month. */
  MONTH_SLIDE: 200,

  /**
   * How long an event a search result paged the card to is ringed in the theme's primary color,
   * long enough to find it among the others; the stylesheet fades the ring out over its end.
   */
  SEARCH_RING: 2000,

  /**
   * How long the reset button takes to fade out after its check, still showing the check. The
   * stylesheet's fade lasts as long; only then does the button take its U-turn back, unseen.
   */
  RESET_FADE: 200,

  /**
   * The longest a card waits before it draws for the first time (`scheduleUpdate`) for what its
   * configuration needs and the card does not hold: `todos.js` for a card with to-do lists, and its
   * language's file for a card in any language but English. One hold and one timeout for both, so
   * the card appears once, in its language, its to-dos from the cache with its events, rather than
   * drawing in English and growing as each part lands. Every file is in well before this on any
   * load measured; a load slower than this draws without it, as before, the part following.
   */
  FIRST_PAINT_HOLD: 1500,

  /**
   * The longest a draw put off to the next frame waits for one (`_drawInNextFrame`), since a hidden
   * tab gets none.
   */
  FRAME_WAIT: 250,

  /**
   * Trailing delay, in milliseconds, between the last width measurement and acting on it.
   *
   * Home Assistant's sections grid lays a card out at its unconstrained width for at
   * least one frame before applying the section's own constraint: a card that settles
   * at 464px is measured at 500px first. Acting on that first measurement lets a card
   * enter column view above the threshold and then keep it via the hysteresis band all
   * the way down to its settled width, rendering columns narrower than
   * `min_day_width` — the exact outcome the threshold exists to prevent.
   *
   * Waiting for the measurements to stop means the band is only ever earned by a width
   * the layout has actually committed to. 100ms is long enough to outlast the transient
   * and short enough to be imperceptible against Home Assistant's own load.
   */
  WIDTH_SETTLE_DELAY: 100,

  /**
   * How long after the last press on − or + in the mode menu the days asked for are loaded, in
   * milliseconds, so a few quick presses ask for their last number once.
   */
  COUNT_LOAD_DELAY: 250,

  /**
   * How often the grid view repaints its now line, in milliseconds.
   *
   * A minute, because that is the resolution the line is drawn at — anything finer
   * repaints for a position that has not moved. It is deliberately not aligned to the
   * wall-clock minute: the line slides continuously, so being up to a minute stale is
   * invisible where the arithmetic to align it would not be.
   */
  NOW_LINE_INTERVAL: 60_000,
  /**
   * How often a countdown or progress bar on screen is repainted with nothing else changing.
   *
   * A minute, the resolution both are read at. They used to move with every unrelated `hass`
   * update, which the card no longer renders for.
   */
  CLOCK_TICK_INTERVAL: 60_000,
  /** Longest wait for the next event boundary before the timer re-arms (24 hours). */
  NOW_BOUNDARY_MAX_DELAY: 86_400_000,
};

export const UI = {
  /**
   * Pointer travel that still counts as a tap rather than a scroll or drag.
   */
  POINTER_MOVE_TOLERANCE: 8,

  /**
   * The slot, in minutes, a new event added in a grid's time area starts on and a drawn one
   * snaps to: a tap opens at the quarter hour under the finger, and a drag draws in quarters.
   * On the clock, from midnight, whatever the band's own start.
   */
  ADD_SLOT_MINUTES: 15,

  /**
   * How far past the card's edges, or over the to-do sidebar beside its days, in CSS pixels, an event
   * drawn or dragged in a grid is still let go on the calendar, so that a drop at its first or last hour that slips over the edge counts: half
   * a target's size for a finger or a pen (`DROP_SLIP_TOUCH`), and half of that for a mouse, whose
   * point is on screen. Further out, letting go changes nothing.
   */
  DROP_SLIP: 12,
  DROP_SLIP_TOUCH: 24,

  /**
   * Horizontal travel, in CSS pixels, from which a touch or pen gesture that lifts pages the
   * card. Far past the tap tolerance above and the 16dp Android gives a pager before it
   * starts to drag, so only a deliberate swipe pages.
   */
  SWIPE_MIN_DISTANCE: 48,

  /**
   * How many times its vertical travel a swipe's horizontal travel must be to page, about 34°
   * either side of horizontal: tighter than the 45° split a browser decides scrolling by, and
   * loose enough for the arc a thumb draws.
   */
  SWIPE_MIN_SLOPE_RATIO: 1.5,

  /**
   * Travel, in CSS pixels, after which a stroke on weeks that turn both ways keeps to the axis it
   * took: past a finger's first jitter, short of the nudge a reader notices.
   */
  SWIPE_AXIS_LOCK: 12,

  /**
   * Distance from the viewport's left and right edges, in CSS pixels, inside which a press
   * starts no swipe. Those edges belong to the host: the back and forward swipes of Safari and
   * of Android, and the edge gestures the Home Assistant app for iOS adds.
   */
  SWIPE_EDGE_GUARD: 20,

  /**
   * Furthest the days follow a swipe's finger, in CSS pixels. They follow with resistance,
   * a hint at the page to come rather than a drag of the page itself.
   */
  SWIPE_NUDGE_MAX: 40,

  /** How far, in CSS pixels, a page a swipe asked for slides in from. */
  SWIPE_ARRIVAL_OFFSET: 32,

  /**
   * How far, in CSS pixels, a page the arrows, home or the date picker asked for slides in from:
   * less than a swipe's, which follows a finger that traveled that far.
   */
  STEP_ARRIVAL_OFFSET: 20,

  /**
   * How often the card draws before the browser gets a frame. A card settling its measurements takes
   * a handful; past this it is asking for its next draw in every one, which would never end.
   */
  DRAWS_PER_FRAME: 25,

  /**
   * The opacity a page or a layout arriving starts at: readable from its first frame, never a
   * blank card for one.
   */
  ARRIVAL_OPACITY: 0.25,

  /**
   * How large a day begins as it opens, and the view behind as the day closes: smaller for a step into
   * the card, larger for one back out of it. The view passes the edge it is cut at, never a day.
   */
  STEP_INTO_SCALE: 0.8,
  STEP_OUT_SCALE: 1.08,

  /** Half of what the name of a day takes of its line at most, as that step finds its middle. */
  STEP_WORDS: 100,

  /**
   * Card width, in CSS pixels, from which the view switcher names its entries in words rather than
   * pictograms, with no command beside it in the action row: 3px more than "Agenda", "Grid",
   * "Month" and "Year" need in English, from the switcher's padding, its segments' and the row's inset and
   * gaps, which `stylesheet.test.ts` reconciles. German needs 348px, Italian 367px and Slovak 388px.
   * Measured in Roboto at the segment's 14px medium, in English, so the switcher shows its words
   * wherever they fit there: a language whose words do not fit draws them once, finds the row
   * overflowing and keeps the pictograms until the card is wider (`_syncToolbarLabelFit`), all
   * before anything is painted.
   */
  TOOLBAR_SWITCHER_LABEL_MIN_WIDTH: 316,

  /**
   * Each entry's word in English, in CSS pixels at the segment's font, rounded up, and the padding
   * on either side of a segment drawn as words, the stylesheet's. A switcher offering fewer entries
   * shows its words from a narrower card by the segments it leaves out
   * (`utils/toolbar-fold.ts` › `switcherLabelWidth`).
   */
  TOOLBAR_SWITCHER_WORD_WIDTH: { agenda: 49, time_grid: 26, month: 41, year: 29 },
  TOOLBAR_SWITCHER_SEGMENT_PADDING: 14,

  /**
   * "To-do" in English at the segment's font, for a card with to-do lists whose switcher offers it
   * beside the layouts; added to the words' width as a layout's word is
   * (`utils/toolbar-fold.ts` › `switcherLabelWidth`). It measures 35.5px, and the longest,
   * Vietnamese "Việc cần làm", 80.5px, which the live fit handles (`_syncToolbarLabelFit`).
   */
  TOOLBAR_SWITCHER_TODOS_WORD_WIDTH: 36,

  /**
   * The collapsed switcher with the To-dos segment beside its layout pill on one track, at most:
   * a phone card keeps To-dos one tap away (spec §8.2).
   */
  TOOLBAR_SWITCHER_SPLIT_WIDTH: 90,

  /**
   * The width of each command in the action row, the folded filter, add, reset or refresh, all
   * icons; and the gap between two controls. Both are the stylesheet's, so the width the
   * switcher's words need is worked out exactly beside them.
   */
  TOOLBAR_COMMAND_WIDTH: 36,
  TOOLBAR_COMMAND_GAP: 8,

  /**
   * The view switcher drawn as pictograms: each view a segment this wide, on a track padded this
   * much all round. Both are the stylesheet's, so the room the switcher leaves the rest of the
   * action row is worked out exactly (`utils/toolbar-fold.ts`).
   */
  TOOLBAR_SWITCHER_SEGMENT_WIDTH: 34,
  TOOLBAR_SWITCHER_TRACK_PADDING: 3,

  /**
   * How far the action row's content stands in from the card's own edges, both sides together,
   * in each view: Home Assistant's 1px card border on either side, the card's inline padding, and
   * the row's own start padding, which stands for the title's margin. List pads the card 8px at
   * its start and 16px at its end, and the row 8px more; column, grid and month pad the card
   * 16px on both sides and drop the row's. The four come to the same width because each lines
   * the toolbar up with the days, and are kept apart so a view that changes its padding changes
   * one entry. A theme with another border width moves the row by the difference, which the card
   * notices once it has drawn the row (`_syncStartFoldFit`).
   */
  TOOLBAR_ROW_INSET: { list: 34, column: 34, grid: 34, month: 34 },

  /**
   * The space between two lanes' columns in list view, in CSS pixels (`lanes`). The renderer
   * writes it as the lanes' gap and the fit counts it (`listLaneThresholdPx`), so the room a fit
   * reserves is the room drawn.
   */
  LANE_GAP: 12,

  /**
   * The width of the track at the start of column view's rows that names each lane, in CSS
   * pixels (`lanes`): a picture over a short name. The renderer writes it as the track's width and
   * the fit reserves it with a gap after it (`dayColumnViewOverheadPx`).
   */
  LANE_TRACK: 72,

  /**
   * The one wide line (`utils/wide-line.ts`): the narrowest calendar a layout draws its wide
   * form at, first drawn or resized, in CSS pixels. Month's default `min_day_width` stands on it, seven
   * days of 80px and the card's inset, which `wide-line.test.ts` reconciles.
   */
  WIDE_LINE_HOLD: 594,

  /**
   * How much wider than that a calendar drawn narrow must grow before it draws its wide form
   * again, in CSS pixels. The card's width is the dashboard's, but a layout's two forms differ in
   * height, and the page's scroll bar coming or going with that height takes up to about 17px of
   * the card's width. The band is wider than that, so a card resting at the line keeps one form.
   */
  WIDE_LINE_BAND: 28,

  /**
   * The least an hour of the time grid takes while a fixed height compresses its hours, as a CSS
   * length (`renderGridGroupedEvents`): an hour-long event keeps a line of title at the card's
   * default sizes. A smaller `hour_height` is kept, since it was asked for; below the floor the
   * axis scrolls.
   */
  GRID_MIN_HOUR_HEIGHT: '24px',

  /**
   * How many events a narrow month day's capsule draws a segment for, at most. The capsule grows
   * by a 6px segment per event up to six, 36px, then holds that width while its segments narrow
   * (`.month-narrow-marks` in `styles/month.ts`), so at this many each segment is one CSS pixel, still at
   * least a device pixel on any screen. Past it the day's later events draw nothing rather than a
   * sliver a screen cannot show; the day's cell still names its full count (`monthCellName`).
   */
  MONTH_NARROW_MARKS: 36,

  /**
   * The rows a month asks a Sections dashboard for while none of its four height keys sets a
   * height or a maximum (`Sections.cardGridOptions`): ten, 632px at Home Assistant's default 56px
   * row and 8px gap, and twelve, 760px, where the configuration asks for a toolbar
   * (`Config.asksForToolbar`). The toolbar's two rows take about 89px, a title beside it about 17px
   * more, so two rows more keep the lines a card without one has: at the default text sizes a wide
   * day holds four lines either way, three events and "+N more", and a narrow month's day list
   * three events at least, also where the toolbar's buttons wrap onto a second line.
   */
  MONTH_SECTIONS_ROWS: { plain: 10, toolbar: 12 },

  /**
   * A month card's height where nothing sets one (`month → card_height: auto`) and no Sections
   * slot sizes it, the whole card's border box, its title and toolbar included, in either form:
   * the Sections slot's own height (`MONTH_SECTIONS_ROWS`), so a month in a stack or on a masonry
   * dashboard is as tall as on a Sections one. In pixels, because Home Assistant sets its root
   * font to 14px, which a length in `rem` would be read against (`MonthRender.monthCardStyle`).
   */
  MONTH_CARD_HEIGHT: { plain: '632px', toolbar: '760px' },

  /**
   * The rows any other card nobody gave a height asks a Sections dashboard for, and the height it
   * takes by itself where a dashboard has no rows: the same 632px (`utils/default-height.ts`).
   */
  CARD_SECTIONS_ROWS: 10,
  CARD_HEIGHT: '632px',

  /**
   * What Home Assistant keeps of the screen's height around a card that is as tall as it can be,
   * in CSS pixels: its header, 56px, and 16px of padding (`utils/events-room.ts`). A Sections
   * dashboard starts its sections 16px lower.
   */
  SCREEN_CHROME: 72,
  SECTIONS_SCREEN_CHROME: 88,

  /**
   * The events area a form that scrolls inside the card needs, in CSS pixels: to be drawn, and to
   * stay once it is.
   */
  EVENTS_ROOM_ENTER: 320,
  EVENTS_ROOM_STAY: 304,

  /**
   * The events area Full Month needs in a height a host sets, in CSS pixels, to be drawn and to stay
   * once it is: the weekday names and six weeks of a date and two lines. Below it the month opens as
   * its Day List, whose six weeks need less and whose list, or the Day Panel, says the rest.
   */
  MONTH_ROOM_ENTER: 420,
  MONTH_ROOM_STAY: 404,

  /**
   * The events area Day Cards need in a height a host sets, in CSS pixels, to be drawn and to stay
   * once they are: a day's header and one whole event. From there one or two days show as many events
   * as List does; below, List shows more.
   */
  DAY_CARDS_ROOM_ENTER: 160,
  DAY_CARDS_ROOM_STAY: 144,

  /**
   * The same from three days across, which say more side by side than a list's two rows even where
   * each has room for little more than its date and the title of its first event.
   */
  DAY_CARDS_WIDE_ROOM_ENTER: 120,
  DAY_CARDS_WIDE_ROOM_STAY: 104,

  /**
   * The events area a month that scrolls needs in a height the card was given, in CSS pixels: the
   * weekday names and two weeks beside a day's name and two rows.
   */
  SCROLL_ROOM_ENTER: 144,
  SCROLL_ROOM_STAY: 128,

  /** A row of a day's list, in CSS pixels, until a list drawn has said how tall its last line is. */
  MONTH_LIST_ROW: 32,

  /**
   * How much wider than its chips need the card must be before a folded legend draws them
   * again. Layout widths are fractional and `clientWidth` is not, so without a margin a card
   * resting exactly at the threshold could be judged to fit and then not.
   */
  LEGEND_UNFOLD_MARGIN: 2,

  /**
   * The heading row's gap either side of chips that all fit, and of every other control in it
   * (`.card-toolbar.toolbar-heading`).
   */
  LEGEND_ROW_GAP: 8,

  /**
   * The gap either side of chips that scroll: from the title's block to the strip, and from the
   * strip's fade to the arrows (`.toolbar-heading.chips-scroll`). The header's next spacing step
   * above the row's own gap, so the strip reads as a part of its own.
   */
  LEGEND_STRIP_GAP: 16,

  /**
   * The room the strip keeps at its end for a focus ring, where chips that fit give it back with
   * a negative margin (`.toolbar-legend.scrolls`).
   */
  LEGEND_STRIP_GUTTER: 4,

  SEPARATOR_SPACING: {
    WEEK: 1,
    MONTH: 1.5,
  },

  HOLD_INDICATOR_OPACITY: 0.2,

  HOLD_INDICATOR: {
    TOUCH_SIZE: 100,
    POINTER_SIZE: 50,
  },
};

/**
 * Tuning for `scroll_long_titles` — the opt-in horizontal auto-scroll of overflowing
 * event titles. Read by the measurement step in calendar-card-pro.ts; the keyframes and
 * the pause/reduced-motion behavior live in the stylesheet.
 */
export const TITLE_SCROLL = {
  /** Overflow past which a title scrolls, in CSS pixels. Below it the title never moves. */
  MIN_OVERFLOW_PX: 1,

  /**
   * Perceived travel speed, in CSS pixels per second, over the part of the cycle actually
   * moving, except short trips that use the minimum forward duration.
   */
  SPEED_PX_PER_S: 45,

  START_PAUSE_S: 0.6,
  MIN_FORWARD_S: 2.8,
  END_PAUSE_S: 0.6,
  RETURN_SPEED_PX_PER_S: 360,
  MIN_RETURN_S: 0.2,
  MAX_RETURN_S: 0.6,

  /**
   * Legacy fallback's fraction spent moving rather than paused. Must match the
   * calendar-card-title-scroll keyframes in styles.ts: 15%->85% is 70% travel, the
   * remaining 30% split evenly as holds at the start and the end.
   */
  TRAVEL_FRACTION: 0.7,

  /**
   * Shortest legacy fallback cycle, in seconds.
   *
   * It also bounds how often the marquee's reset is seen. The cycle travels the overflow
   * once and then restarts, so the floor is what stops a title that overflows by a few
   * pixels from snapping back several times a second.
   */
  MIN_DURATION_S: 4,
};

/**
 * Common country names removed when `remove_location_country` is true.
 */
export const COUNTRY_NAMES: string[] = [
  'Germany',
  'Deutschland',
  'United States',
  'USA',
  'United States of America',
  'United Kingdom',
  'Great Britain',
  'France',
  'Italy',
  'Italia',
  'Spain',
  'España',
  'Netherlands',
  'Nederland',
  'Austria',
  'Österreich',
  'Switzerland',
  'Schweiz',
];

/**
 * Sent by a card on the page once Home Assistant marked it a preview, or took the mark away, up to
 * the shadow root it sits in: a stack may mark its cards only after it put them in place, which
 * changes no node, and the editor previews only on a card that knows it is one
 * (`rendering/editor/views/scope-preview.ts`).
 */
export const PREVIEW_CHANGED_EVENT = 'calendar-card-pro-preview-changed';
