/**
 * v7.3's configuration reader, frozen: what every card up to version 7 draws. Generated from the
 * commit below by scripts/v7-oracle/freeze.mjs, which its README explains. Never edit it.
 *
 * @commit 1192c1f017f58bd1347d446e69151be013a33f14
 * @entry a0f67f63a08792992e9ef2d0ac2b247cb935b5cbc02d95930db7e0da5be32700
 * @body f0e51a8435fe1a5986507d6b08024f519c7d6924cbed66946f21f87c2c8e20b9
 * @esbuild 0.28.2
 */
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/config/constants.ts
var constants_exports = {};
__export(constants_exports, {
  ADD_EVENT_ACTION: () => ADD_EVENT_ACTION,
  BACK_ACTION: () => BACK_ACTION,
  CACHE: () => CACHE,
  CARD_ACTION_VALUES: () => CARD_ACTION_VALUES,
  COUNTDOWN_ONCE_PER_DAY: () => COUNTDOWN_ONCE_PER_DAY,
  COUNTRY_NAMES: () => COUNTRY_NAMES,
  DUPLICATES_IGNORE_LOCATION: () => DUPLICATES_IGNORE_LOCATION,
  DUPLICATES_MERGE_LOCATIONS: () => DUPLICATES_MERGE_LOCATIONS,
  EVENT_DETAILS_ACTION: () => EVENT_DETAILS_ACTION,
  HA_CARD_KEYS: () => HA_CARD_KEYS,
  LOGGING: () => LOGGING,
  MERGED_LOCATION_SEPARATOR: () => MERGED_LOCATION_SEPARATOR,
  OVERLAY_ACTION: () => OVERLAY_ACTION,
  PREVIEW_CHANGED_EVENT: () => PREVIEW_CHANGED_EVENT,
  RESET_ACTION: () => RESET_ACTION,
  TIMING: () => TIMING,
  TITLE_SCROLL: () => TITLE_SCROLL,
  UI: () => UI,
  VERSION: () => VERSION
});
var VERSION = {
  /** Replaced during build with the version from package.json. */
  CURRENT: "vPLACEHOLDER"
};
var HA_CARD_KEYS = /* @__PURE__ */ new Set([
  "type",
  "index",
  "view_index",
  "view_layout",
  "layout_options",
  "grid_options",
  "visibility",
  "disabled"
]);
var CACHE = {
  DEFAULT_DATA_REFRESH_MINUTES: 30,
  /**
   * With `refresh_on_navigate` on, a card that appears refetches in the background — but
   * not when its data is younger than this. Reloading the page twice in a row, or a
   * dashboard re-laying its cards out, is not a reason to ask every calendar again.
   */
  NAVIGATION_REFETCH_MIN_AGE_SECONDS: 5,
  EMPTY_RESULTS_CACHE_DURATION_SECONDS: 15,
  // 15 seconds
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
  EVENT_CACHE_KEY_PREFIX: "cache_data_",
  /**
   * Each to-do list's last snapshot, for a card with lists to draw on its first frame
   * (`src/todos/cache.ts`). Not a prefix of `EVENT_CACHE_KEY_PREFIX`, whose keys a calendar write
   * walks (`expireStoredCalendars`).
   */
  TODO_CACHE_KEY_PREFIX: "cache_todos_"
};
var LOGGING = {
  /** 0 = ERROR, 1 = WARN, 2 = INFO, 3 = DEBUG */
  CURRENT_LOG_LEVEL: 3,
  PREFIX: "📅 Calendar Card Pro"
};
var ADD_EVENT_ACTION = "add-event";
var RESET_ACTION = "reset";
var BACK_ACTION = "back";
var OVERLAY_ACTION = "overlay";
var CARD_ACTION_VALUES = [
  "expand",
  "refresh",
  ADD_EVENT_ACTION,
  RESET_ACTION,
  OVERLAY_ACTION,
  BACK_ACTION
];
var EVENT_DETAILS_ACTION = "details";
var DUPLICATES_IGNORE_LOCATION = "ignore_location";
var DUPLICATES_MERGE_LOCATIONS = "merge_locations";
var MERGED_LOCATION_SEPARATOR = " · ";
var COUNTDOWN_ONCE_PER_DAY = "once_per_day";
var TIMING = {
  HOLD_THRESHOLD: 500,
  /**
   * How long after a pointer gesture ends the `click` it owes is still expected.
   *
   * Browsers dispatch that click straight after the pointer-up, so the window only bounds a
   * gesture no click follows. Generous, because a wall tablet can be slow to get to the
   * click, and an activation by assistive technology of the very event a pointer gesture
   * just ended on, this soon after it, is not a thing a person does. A click on any other
   * event is never held back; see `_derivedClick` in the card.
   */
  DERIVED_CLICK_WINDOW: 1e3,
  /**
   * How long Home Assistant shows the notification a drag's move leaves, with its Undo. Longer
   * than its own default of three seconds, which is short for reading the time and reaching the
   * button.
   */
  MOVE_UNDO_TOAST: 8e3,
  HOLD_INDICATOR_TRANSITION: 200,
  HOLD_INDICATOR_FADEOUT: 300,
  /** How long the days take to spring back once a swipe's finger lifts or is canceled. */
  SWIPE_SPRING_BACK: 180,
  /** How long new content takes to arrive once it is drawn. */
  SWIPE_ARRIVAL: 220,
  VISIBILITY_REFRESH_THRESHOLD: 3e5,
  // 5 minutes
  /**
   * How long one calendar may take to answer before it counts as failed.
   *
   * `hass.callApi` has no timeout of its own, and a request that never settles used to
   * pin the shared in-flight entry for good: every later refresh joined it, so the card
   * silently stopped refreshing until the page was reloaded.
   */
  CALENDAR_FETCH_TIMEOUT: 3e4,
  /**
   * How much of `CALENDAR_FETCH_TIMEOUT` is kept for the REST request a load makes after a
   * calendar's live subscription stayed silent, so the two together stay within it.
   */
  CALENDAR_REST_RESERVE: 5e3,
  /**
   * How long a load waits before the line naming the calendars it waits for shows: the delay of
   * `.calendar-waiting`'s animation, which reveals it (backlog item 837).
   */
  WAITING_NOTICE_DELAY: 2e3,
  /** Shortest delay the refresh timer is armed with, so it can never spin. */
  REFRESH_MIN_DELAY: 1e3,
  /**
   * Shortest time the refresh button, or the corner spinner where there is no button, turns
   * after someone asks for a refresh: one turn of the button's icon, which the stylesheet
   * declares as `ccp-spin 1s`. On a fast network the load itself ends within a frame or two,
   * which would leave the press with nothing to show for it.
   */
  REFRESH_MIN_TURN: 1e3,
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
  RESET_CONFIRMATION: 1e3,
  /**
   * How long the home button shows a filled house after a press that brought the card back,
   * as long as reset shows its check.
   */
  HOME_CONFIRMATION: 1e3,
  /**
   * How long an event a search result paged the card to is ringed in the theme's primary color,
   * long enough to find it among the others; the stylesheet fades the ring out over its end.
   */
  SEARCH_RING: 2e3,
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
   * How often the grid view repaints its now line, in milliseconds.
   *
   * A minute, because that is the resolution the line is drawn at — anything finer
   * repaints for a position that has not moved. It is deliberately not aligned to the
   * wall-clock minute: the line slides continuously, so being up to a minute stale is
   * invisible where the arithmetic to align it would not be.
   */
  NOW_LINE_INTERVAL: 6e4,
  /**
   * How often a countdown or progress bar on screen is repainted with nothing else changing.
   *
   * A minute, the resolution both are read at. They used to move with every unrelated `hass`
   * update, which the card no longer renders for.
   */
  CLOCK_TICK_INTERVAL: 6e4,
  /** Longest wait for the next event boundary before the timer re-arms (24 hours). */
  NOW_BOUNDARY_MAX_DELAY: 864e5
};
var UI = {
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
   * The opacity a page or a layout arriving starts at: readable from its first frame, never a
   * blank card for one.
   */
  ARRIVAL_OPACITY: 0.25,
  /**
   * Card width, in CSS pixels, from which the view switcher names its views in words rather than
   * pictograms, with no command beside it in the action row. "List", "Columns" and "Grid" need a
   * card of 242px, and the switcher showed them in words from 248px; German needs 274px, Italian
   * 300px and Lithuanian 330px. Month adds its segment, its word and the segment's padding, 69px
   * in English (`TOOLBAR_SWITCHER_WORD_WIDTH`, `TOOLBAR_SWITCHER_SEGMENT_PADDING`), so all four
   * take 248px and that, and need 311px; German 343px, Italian 363px and Lithuanian 401px.
   * Measured in Roboto at the segment's 14px medium, from the switcher's padding, its segments' and
   * the row's inset and gaps, which `stylesheet.test.ts` reconciles. Measured in English, so the
   * switcher shows its words wherever they fit there: a language whose words do not fit draws them
   * once, finds the row overflowing and keeps the pictograms until the card is wider
   * (`_syncToolbarLabelFit`), all before anything is painted.
   */
  TOOLBAR_SWITCHER_LABEL_MIN_WIDTH: 317,
  /**
   * Each view's word in English, in CSS pixels at the segment's font, rounded up, and the padding
   * on either side of a segment drawn as words, the stylesheet's. A switcher offering fewer views
   * shows its words from a narrower card by the segments it leaves out
   * (`utils/toolbar-fold.ts` › `switcherLabelWidth`).
   */
  TOOLBAR_SWITCHER_WORD_WIDTH: { list: 23, column: 56, grid: 26, month: 41 },
  TOOLBAR_SWITCHER_SEGMENT_PADDING: 14,
  /**
   * "To-dos" in English at the segment's font, for a card with to-do lists whose switcher offers
   * them beside the layouts; added to the words' width as a layout's word is
   * (`utils/toolbar-fold.ts` › `switcherLabelWidth`). Measured in Roboto Medium 14 in Chromium
   * 151 at 43.32px, rounded up as the layouts' words are; the same measurement gives 23, 56, 26
   * and 41 for those. German "Aufgaben" measures 60.42px, Italian "Attività" 44.78px and
   * Lithuanian "Užduotys" 57.72px, which the live fit handles (`_syncToolbarLabelFit`).
   */
  TOOLBAR_SWITCHER_TODOS_WORD_WIDTH: 44,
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
   * The gutter a narrow month keeps before its first day for the week numbers, in CSS pixels,
   * the stylesheet's (`--calendar-card-month-week-gutter`), which `stylesheet.test.ts`
   * reconciles. A wide month sets its numbers in the first day's corner and keeps none.
   */
  MONTH_WEEK_GUTTER: 22,
  /**
   * How much wider than `month → min_day_width` a narrow month's days must grow, in CSS pixels,
   * before it draws its wide form again (`MonthDay.monthNarrowAt`). The card's width is the
   * dashboard's, but a narrow month is far shorter than a wide one, and the page's scroll bar
   * coming or going with that height takes up to about 17px of the card's width, under 3px of a
   * day's. Four keeps a card resting at the threshold from switching back and forth.
   */
  MONTH_NARROW_HYSTERESIS: 4,
  /**
   * The least an hour of the time grid takes while a fixed height compresses its hours, as a CSS
   * length (`renderGridGroupedEvents`): an hour-long event keeps a line of title at the card's
   * default sizes. A smaller `hour_height` is kept, since it was asked for; below the floor the
   * axis scrolls.
   */
  GRID_MIN_HOUR_HEIGHT: "24px",
  /**
   * How many events a narrow month day's capsule draws a segment for, at most. The capsule grows
   * by a 6px segment per event up to six, 36px, then holds that width while its segments narrow
   * (`.month-narrow-marks` in `styles.ts`), so at this many each segment is one CSS pixel, still at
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
  MONTH_CARD_HEIGHT: { plain: "632px", toolbar: "760px" },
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
  /**
   * How far a scrolling strip fades out on a side with more chips beyond it, as its stylesheet
   * draws it. A mask over the strip's ends, so its minimum charges it nothing (`stripMinimum`).
   */
  LEGEND_STRIP_FADE: 16,
  SEPARATOR_SPACING: {
    WEEK: 1,
    MONTH: 1.5
  },
  HOLD_INDICATOR_OPACITY: 0.2,
  HOLD_INDICATOR: {
    TOUCH_SIZE: 100,
    POINTER_SIZE: 50
  }
};
var TITLE_SCROLL = {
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
  MIN_DURATION_S: 4
};
var COUNTRY_NAMES = [
  "Germany",
  "Deutschland",
  "United States",
  "USA",
  "United States of America",
  "United Kingdom",
  "Great Britain",
  "France",
  "Italy",
  "Italia",
  "Spain",
  "España",
  "Netherlands",
  "Nederland",
  "Austria",
  "Österreich",
  "Switzerland",
  "Schweiz"
];
var PREVIEW_CHANGED_EVENT = "calendar-card-pro-preview-changed";

// src/todos/colors.ts
var PALETTE = [
  "purple",
  "pink",
  "teal",
  "deep-orange",
  "indigo",
  "cyan",
  "brown",
  "blue-grey"
];
var THEME = {
  primary: "#03a9f4",
  accent: "#ff9800",
  red: "#f44336",
  pink: "#e91e63",
  purple: "#926bc7",
  "deep-purple": "#6e41ab",
  indigo: "#3f51b5",
  blue: "#2196f3",
  "light-blue": "#03a9f4",
  cyan: "#00bcd4",
  teal: "#009688",
  green: "#4caf50",
  "light-green": "#8bc34a",
  lime: "#cddc39",
  yellow: "#ffeb3b",
  amber: "#ffc107",
  orange: "#ff9800",
  "deep-orange": "#ff6f22",
  brown: "#795548",
  "light-grey": "#bdbdbd",
  grey: "#9e9e9e",
  "dark-grey": "#606060",
  "blue-grey": "#607d8b",
  black: "#000000",
  white: "#ffffff"
};
var CLOSE = 0.1;
function parseColor(value) {
  const text4 = value.trim().toLowerCase();
  const token = /^var\(\s*--([a-z-]+?)-color\s*(?:,[^)]*)?\)$/.exec(text4)?.[1] ?? text4;
  const hex = THEME[token] ?? (text4.startsWith("#") ? text4 : "");
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(hex);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/.exec(hex);
  if (short) return [1, 2, 3].map((i) => parseInt(short[i] + short[i], 16) / 255);
  if (long) return [1, 2, 3].map((i) => parseInt(long[i], 16) / 255);
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(text4);
  if (rgb) return [1, 2, 3].map((i) => Math.min(255, Number(rgb[i])) / 255);
  return null;
}
function oklab([r, g, b]) {
  const linear = (c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}
function distance(a, b) {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
function opaque(color) {
  const text4 = color.trim().toLowerCase();
  const hex = /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/.exec(text4)?.[0];
  if (hex) return hex.length === 5 ? hex.endsWith("f") : hex.endsWith("ff");
  const alpha = /^rgba?\(([^)]*)\)$/.exec(text4)?.[1].trim().split(/[\s,/]+/)[3];
  if (alpha === void 0) return true;
  return parseFloat(alpha) / (alpha.endsWith("%") ? 100 : 1) >= 1;
}
function textMix(color) {
  const parts = /^color-mix\(\s*in\s+srgb\s*,\s*(?:(.+\))\s*|(.+?)\s+)(\d+(?:\.\d+)?)%\s*,\s*var\(\s*--primary-text-color\s*\)\s*\)$/i.exec(
    color.trim()
  );
  return parts ? { source: parts[1] ?? parts[2], keep: Number(parts[3]) } : void 0;
}
function calendarColors(config) {
  const text4 = (value) => typeof value === "string" ? value : "";
  const card = text4(config.accent_color);
  return (config.entities ?? []).map((entry) => {
    const own = typeof entry === "object" && entry !== null ? entry : {};
    return text4(own.accent_color) || text4(own.color) || card || "var(--primary-color)";
  });
}
function listColorTokens(written2, calendarColors2) {
  return paletteIndices(written2, calendarColors2).map(
    (index) => index < 0 ? void 0 : PALETTE[index]
  );
}
function paletteIndices(written2, calendarColors2) {
  const taken = calendarColors2.map(parseColor).filter((rgb) => rgb !== null);
  const shade = (index) => parseColor(THEME[PALETTE[index]]);
  const nearest = (index) => Math.min(Infinity, ...taken.map((rgb) => distance(rgb, shade(index))));
  const mixed = (color) => /^var\(\s*--([a-z-]+)-color\s*\)$/i.exec(textMix(color)?.source ?? "")?.[1]?.toLowerCase();
  const same2 = (color, index) => {
    if (!opaque(color)) return false;
    const rgb = parseColor(color);
    const entry = parseColor(THEME[PALETTE[index]]);
    return rgb ? rgb.every((channel, at2) => channel === entry[at2]) : mixed(color) === PALETTE[index];
  };
  const had = new Set(
    PALETTE.flatMap(
      (_, index) => written2.some((color) => color !== void 0 && same2(color, index)) ? [index] : []
    )
  );
  let next = 0;
  return written2.map((color) => {
    if (color) return -1;
    const free = had.size < PALETTE.length;
    let chosen = -1;
    let best = -1;
    for (let step = 0; step < PALETTE.length; step += 1) {
      const index = (next + step) % PALETTE.length;
      if (free && had.has(index)) continue;
      const near = nearest(index);
      if (near >= CLOSE) {
        chosen = index;
        break;
      }
      if (near > best) {
        best = near;
        chosen = index;
      }
    }
    had.add(chosen);
    next = (chosen + 1) % PALETTE.length;
    return chosen;
  });
}

// src/config/profile-colors.ts
var DEFAULT_ACCENT_COLOR = "var(--primary-color, #03a9f4)";
var FOLLOW_HOME_ASSISTANT = "home-assistant";
var SWATCH_TOKENS = [
  "red",
  "pink",
  "purple",
  "deep-purple",
  "indigo",
  "blue",
  "light-blue",
  "cyan",
  "teal",
  "green",
  "light-green",
  "lime",
  "yellow",
  "amber",
  "orange",
  "deep-orange",
  "brown",
  "grey",
  "blue-grey"
];
function swatchValue(token) {
  return `var(--${token}-color)`;
}
var AUTOMATIC_SKIPS = /* @__PURE__ */ new Set([
  "grey",
  "blue-grey",
  "yellow",
  "lime",
  "amber"
]);
var TAKEN = 0.02;
function mostDistinctSwatch(used, avoid = /* @__PURE__ */ new Set()) {
  const taken = used.map(parseColor).filter((rgb) => rgb !== null);
  let best = "";
  let farthest = -1;
  for (const token of SWATCH_TOKENS) {
    if (AUTOMATIC_SKIPS.has(token) || avoid.has(token)) continue;
    const own = parseColor(swatchValue(token));
    if (own === null) continue;
    const nearest = Math.min(Infinity, ...taken.map((rgb) => distance(rgb, own)));
    if (nearest > farthest) {
      farthest = nearest;
      best = token;
    }
  }
  if (farthest < TAKEN && avoid.size > 0) return mostDistinctSwatch(used);
  return swatchValue(best);
}
var LIST_PALETTE = new Set(PALETTE);
var text = (value) => typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
function automaticProfileColors(profiles, cardAccent, shared) {
  const card = text(cardAccent) ?? DEFAULT_ACCENT_COLOR;
  const follows = card === FOLLOW_HOME_ASSISTANT;
  const calendars = [card, ...text(shared) === void 0 ? [] : [text(shared)]];
  const lists = [];
  for (const profile of profiles) {
    if (profile.color !== void 0) (profile.calendars ? calendars : lists).push(profile.color);
    calendars.push(...profile.calendarColors);
    lists.push(...profile.listColors);
  }
  const found = /* @__PURE__ */ new Map();
  let first = !follows && !profiles.some((profile) => profile.calendars && profile.color === card);
  const order = [
    ...profiles.filter((profile) => profile.calendars),
    ...profiles.filter((profile) => !profile.calendars)
  ];
  for (const profile of order) {
    if (profile.color !== void 0) continue;
    let color;
    if (profile.first !== void 0) color = profile.first;
    else if (follows && profile.calendars) color = FOLLOW_HOME_ASSISTANT;
    else if (first && profile.calendars) {
      color = card;
      first = false;
    } else if (profile.calendars) color = mostDistinctSwatch(calendars, LIST_PALETTE);
    else color = mostDistinctSwatch([...calendars, ...lists]);
    found.set(profile.id, color);
    (profile.calendars ? calendars : lists).push(color);
  }
  return new Map(
    profiles.flatMap(
      (profile) => found.has(profile.id) ? [[profile.id, found.get(profile.id)]] : []
    )
  );
}

// src/todos/id.ts
var TODO_ID = /^todo\.[a-z0-9_]+$/;
var CALENDAR_ID = /^calendar\.[a-z0-9_]+$/;
function isTodoListId(value) {
  return typeof value === "string" && TODO_ID.test(value);
}

// src/todos/label-parts.ts
function isTagPart(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) && typeof value.tag === "string" && value.tag.trim() !== "";
}
function readLabel(value) {
  if (typeof value === "string") return value === "" ? void 0 : value;
  if (!Array.isArray(value)) return void 0;
  return value.filter(
    (part) => typeof part === "string" && part !== "" || isTagPart(part)
  );
}

// src/utils/word-match.ts
var SELECTOR = "[\\uFE00-\\uFE0F\\u{E0100}-\\u{E01EF}]";
var WORD_CHAR = `(?:(?!${SELECTOR})[\\p{L}\\p{M}\\p{N}])`;
var BEFORE_WORD = `(?:^|[^\\p{L}\\p{M}\\p{N}]|${SELECTOR})`;
var TOKEN = /\\(?:[pPu]\{[^}]*\}|k<[^>]*>|[\s\S])|\[(?:\\[\s\S]|[^\\\]])*\]|[^\\[()|]\uFE0F?|[\s\S]/gu;
var LITERAL_MARK = /^(?:\\[^\p{L}\p{M}\p{N}]|[^\p{L}\p{M}\p{N}\\.*+?^$()[\]{}|]\uFE0F?)$/u;
function filterMatchOf(value) {
  return value === "whole_words" || value === "start" ? value : "anywhere";
}
function alternativesOf(pattern) {
  const alternatives = [[]];
  let depth = 0;
  for (const token of pattern.match(TOKEN) ?? []) {
    if (token === "(") depth++;
    else if (token === "[" || token === ")" && --depth < 0) return [[pattern]];
    if (token === "|" && depth === 0) alternatives.push([]);
    else alternatives[alternatives.length - 1].push(token);
  }
  return alternatives;
}
function wordPattern(pattern, match) {
  const mode = filterMatchOf(match);
  if (mode === "anywhere") return new RegExp(pattern, "i");
  const lead = mode === "start" ? "^\\s*" : BEFORE_WORD;
  const tail = `(?!${WORD_CHAR})`;
  const parts = alternativesOf(pattern).map((tokens) => {
    const [first = "", next = ""] = tokens;
    return {
      text: `(?:${tokens.join("")})`,
      lead: mode === "start" || !LITERAL_MARK.test(first) || /^[?*+{]/.test(next),
      tail: !LITERAL_MARK.test(tokens[tokens.length - 1] ?? "")
    };
  });
  if (parts.every((part) => part.lead && part.tail)) {
    return new RegExp(`${lead}(?:${pattern})${tail}`, "iu");
  }
  const sharedTail = parts.every((part) => part.tail);
  const runs = [];
  for (const part of parts) {
    const before = part.lead ? lead : "";
    if (runs[runs.length - 1]?.before !== before) runs.push({ before, texts: [] });
    runs[runs.length - 1].texts.push(part.tail && !sharedTail ? part.text + tail : part.text);
  }
  const source = runs.map((run) => `${run.before}(?:${run.texts.join("|")})`).join("|");
  return new RegExp(`(?:${source})${sharedTail ? tail : ""}`, "iu");
}

// src/config/profiles.ts
var PROFILE_PREFIX = "profile:";
var PROFILE_ID = /^[a-z][a-z0-9_]*$/;
var PERSON_ID = /^person\.[a-z0-9_]+$/;
var CALENDAR_ENTITY = /^[a-z_]+\.[^\s]+$/;
var LABEL_TYPES = ["none", "text", "icon", "image", "tag"];
var NOT_ON_A_CALENDAR = /* @__PURE__ */ new Set([
  "lane",
  "visibility",
  "show_in_legend",
  "hidden_by_default",
  "accent_color",
  "belongs_to",
  "link_calendar",
  "_ownerId",
  "_lookFrom",
  "_visibility"
]);
var text2 = (value) => typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
var isBlock = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function labelOf(value) {
  return readLabel(value);
}
function conditionsOf(value) {
  if (value === void 0 || value === null) return void 0;
  const list = Array.isArray(value) ? value : [value];
  return list.length === 0 ? void 0 : list;
}
function slugId(value) {
  const folded = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (folded === "") return "profile";
  return /^[a-z]/.test(folded) ? folded : `profile_${folded}`;
}
function objectIdOf(entity) {
  const dot = entity.indexOf(".");
  return slugId(dot < 0 ? entity : entity.slice(dot + 1));
}
function firstChildOf(item) {
  for (const key of ["calendars", "todo_lists"]) {
    const children = item[key];
    if (key === "todo_lists" && typeof children === "string") return text2(children);
    if (!Array.isArray(children)) continue;
    for (const child of children) {
      const entity = typeof child === "string" ? child : isBlock(child) ? child.entity : void 0;
      if (text2(entity) !== void 0) return text2(entity);
    }
  }
  return void 0;
}
function profileIds(items, reserved = []) {
  const used = new Set(reserved);
  const ids = items.map(() => void 0);
  items.forEach((item, index) => {
    if (!isBlock(item)) return;
    const id = text2(item.id);
    if (id !== void 0 && PROFILE_ID.test(id) && !used.has(id)) {
      used.add(id);
      ids[index] = id;
    }
  });
  items.forEach((item, index) => {
    if (!isBlock(item) || ids[index] !== void 0) return;
    const name = text2(item.name);
    const child = firstChildOf(item);
    const base = name !== void 0 ? slugId(name) : child ? objectIdOf(child) : "profile";
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(id);
    ids[index] = id;
  });
  return ids;
}
function readProfiles(value, size = text2) {
  if (!Array.isArray(value)) return [];
  const ids = profileIds(value);
  const seenLists = /* @__PURE__ */ new Set();
  const out = [];
  value.forEach((item, index) => {
    if (!isBlock(item)) return;
    const id = ids[index];
    const calendars = (Array.isArray(item.calendars) ? item.calendars : []).map(
      (child) => typeof child === "string" ? { entity: child.trim() } : isBlock(child) && text2(child.entity) !== void 0 ? { ...child, entity: text2(child.entity) } : void 0
    ).filter(
      (child) => child !== void 0 && CALENDAR_ENTITY.test(child.entity)
    );
    const lists = [];
    const written2 = typeof item.todo_lists === "string" ? [item.todo_lists] : Array.isArray(item.todo_lists) ? item.todo_lists : [];
    for (const child of written2) {
      const block = typeof child === "string" ? { entity: child.trim() } : isBlock(child) && text2(child.entity) !== void 0 ? { ...child, entity: text2(child.entity) } : void 0;
      if (block === void 0 || !isTodoListId(block.entity) || seenLists.has(block.entity)) {
        continue;
      }
      seenLists.add(block.entity);
      lists.push(block);
    }
    const person = text2(item.person);
    const avatar = typeof item.avatar === "string" ? item.avatar.trim() : void 0;
    const lane = item.lane === false ? false : text2(item.lane) !== void 0 ? text2(item.lane) : void 0;
    out.push({
      profile: {
        id,
        idWritten: text2(item.id) === id,
        ...text2(item.name) !== void 0 && { name: text2(item.name) },
        ...person !== void 0 && PERSON_ID.test(person) && { person },
        ...text2(item.color) !== void 0 && { color: text2(item.color) },
        ...avatar !== void 0 && avatar !== "" && { avatar },
        ...size(item.avatar_size) !== void 0 && { avatar_size: size(item.avatar_size) },
        ...lane !== void 0 && { lane },
        ...conditionsOf(item.visibility) !== void 0 && {
          visibility: conditionsOf(item.visibility)
        },
        ...typeof item.show_in_legend === "boolean" && { show_in_legend: item.show_in_legend },
        ...typeof item.hidden_by_default === "boolean" && {
          hidden_by_default: item.hidden_by_default
        },
        calendars: [...new Set(calendars.map((child) => child.entity))],
        lists: lists.map((child) => child.entity),
        ...text2(item._source) !== void 0 && { _source: text2(item._source) }
      },
      calendars,
      lists
    });
  });
  return out;
}
function profileKey(id) {
  return PROFILE_PREFIX + id;
}
function isProfileUnit(key) {
  return key.startsWith(PROFILE_PREFIX);
}
function profileLane(profile, byId) {
  const seen = /* @__PURE__ */ new Set();
  let at2 = profile;
  for (; ; ) {
    seen.add(at2.id);
    const lane = at2.lane;
    if (lane === void 0 || lane === false) {
      return { key: profileKey(at2.id), lists: !(at2 === profile && lane === false) };
    }
    const next = byId.get(lane);
    if (next === void 0) return { key: lane, lists: true };
    if (seen.has(next.id)) return { key: profileKey(at2.id), lists: true };
    at2 = next;
  }
}
function compilesAs(words, match) {
  try {
    wordPattern(words, match);
    return true;
  } catch {
    return false;
  }
}
function ruleColors(child) {
  if (child.private === true || !Array.isArray(child.rules)) return [];
  return child.rules.map(
    (rule) => isBlock(rule) && typeof rule.words === "string" && rule.words.trim() !== "" && compilesAs(rule.words, rule.match) ? text2(rule.color) : void 0
  );
}
function profileColors(read2, cardAccent, shared) {
  const own = (child) => text2(child.color);
  const automatic = automaticProfileColors(
    read2.map(({ profile, calendars, lists }) => ({
      id: profile.id,
      ...profile.color !== void 0 && { color: profile.color },
      // A Full-Size profile none of whose calendars its block names still holds them on the card.
      calendars: calendars.length > 0 || profile._source !== void 0,
      // A calendar's rules write colors its events draw in too, which a profile keeps clear of.
      calendarColors: calendars.flatMap((child) => [own(child), ...ruleColors(child)]).filter((color) => color !== void 0),
      listColors: lists.map(own).filter((color) => color !== void 0),
      ...(calendars[0] ?? lists[0]) !== void 0 && own(calendars[0] ?? lists[0]) !== void 0 && { first: own(calendars[0] ?? lists[0]) }
    })),
    cardAccent,
    shared
  );
  return new Map(
    read2.map(({ profile }) => [profile.id, profile.color ?? automatic.get(profile.id)])
  );
}
function flattenProfiles(value, cardAccent, size = text2, shared) {
  const written2 = readProfiles(value, size);
  const colors = profileColors(written2, cardAccent, shared);
  const card = text2(cardAccent) ?? DEFAULT_ACCENT_COLOR;
  const read2 = written2.map((each) => ({
    ...each,
    profile: { ...each.profile, color: colors.get(each.profile.id) }
  }));
  const byId = new Map(read2.map(({ profile }) => [profile.id, profile]));
  const entities = [];
  const todoLists = [];
  const lists = {};
  const firstSource = {};
  for (const { profile, calendars, lists: children } of read2) {
    const lane = profileLane(profile, byId);
    const first = profile.calendars[0] ?? profile._source ?? profile.lists[0];
    if (first !== void 0) firstSource[profile.id] = first;
    for (const child of calendars) {
      const entry = {};
      for (const [key, each] of Object.entries(child)) {
        if (!NOT_ON_A_CALENDAR.has(key) && key !== "color" && key !== "event_color") {
          entry[key] = each;
        }
      }
      Object.assign(entry, {
        // The card's own accent is what a calendar writing none draws already: left unwritten, so
        // a card's first profile, which takes it, draws its events exactly as before (A22).
        accent_color: text2(child.color) ?? (profile.color === card ? void 0 : profile.color),
        color: text2(child.event_color),
        lane: lane.key,
        show_in_legend: profile.show_in_legend,
        hidden_by_default: profile.hidden_by_default,
        // A Full-Size calendar's own conditions hold beside its profile's (`migrate.ts` ›
        // `overlayProfiles`); a card's own YAML never writes them.
        visibility: Array.isArray(child._visibility) ? [...profile.visibility ?? [], ...child._visibility] : profile.visibility,
        show_avatar: typeof child.show_avatar === "boolean" ? child.show_avatar : void 0,
        _ownerId: profile.id
      });
      entities.push(entry);
    }
    for (const child of children) {
      const own = text2(child.color);
      const color = own ?? profile.color;
      const label = labelOf(child.label);
      const labelType = LABEL_TYPES.includes(child.label_type) ? child.label_type : void 0;
      const iconColor = text2(child.label_icon_color);
      const scale = typeof child.text_scale === "number" && child.text_scale > 0 && child.text_scale !== 1 ? child.text_scale : void 0;
      todoLists.push({
        entity: child.entity,
        ...text2(child.name) !== void 0 && { name: text2(child.name) },
        // `home-assistant` follows the registry color of the profile's first source, which only
        // the look can say (`look.entity`).
        ...own !== void 0 && own !== "home-assistant" && { color: own },
        ...label !== void 0 && { label },
        ...labelType !== void 0 && { label_type: labelType },
        ...iconColor !== void 0 && { label_icon_color: iconColor },
        ...typeof child.show_in_calendar === "boolean" && {
          show_in_calendar: child.show_in_calendar
        },
        ...typeof child.hide_when_empty === "boolean" && {
          hide_when_empty: child.hide_when_empty
        },
        ...lane.lists && { lane: lane.key },
        ...profile.visibility !== void 0 && { visibility: profile.visibility },
        ...scale !== void 0 && { text_scale: scale },
        ...typeof child.show_avatar === "boolean" && { show_avatar: child.show_avatar }
      });
      lists[child.entity] = {
        owner: profile.id,
        look: {
          entity: first ?? child.entity,
          ...label !== void 0 && label.length > 0 && { label },
          ...labelType !== void 0 && { label_type: labelType },
          ...iconColor !== void 0 && { label_icon_color: iconColor },
          ...color !== void 0 && { accent_color: color },
          ...scale !== void 0 && { text_scale: scale }
        }
      };
    }
  }
  return {
    entities,
    todo_lists: todoLists,
    projection: { profiles: read2.map(({ profile }) => profile), lists, firstSource }
  };
}
function filterUnit(entry) {
  if (typeof entry === "string") return entry;
  if (entry === null || typeof entry !== "object") return "";
  const block = entry;
  if (typeof block._ownerId === "string") return profileKey(block._ownerId);
  return typeof block.entity === "string" ? block.entity : "";
}
function filterUnits(entities) {
  if (!Array.isArray(entities)) return [];
  const units = /* @__PURE__ */ new Map();
  for (const entry of entities) {
    const key = filterUnit(entry);
    if (key === "") continue;
    let unit = units.get(key);
    if (!unit) {
      unit = {
        ...isProfileUnit(key) && { profile: key.slice(PROFILE_PREFIX.length) },
        ids: [],
        entries: []
      };
      units.set(key, unit);
    }
    unit.entries.push(entry);
    const id = typeof entry === "string" ? entry : entry.entity;
    if (typeof id === "string" && !unit.ids.includes(id)) unit.ids.push(id);
  }
  return [...units].map(([key, { profile, ids, entries }]) => ({
    key,
    ...profile === void 0 ? {} : { profile },
    entityIds: ids,
    entries
  }));
}
function unitFlag(entities, unitKey, flag) {
  if (!Array.isArray(entities)) return void 0;
  for (const entry of entities) {
    if (entry === null || typeof entry !== "object") continue;
    if (filterUnit(entry) !== unitKey) continue;
    const value = entry[flag];
    if (typeof value === "boolean") return value;
  }
  return void 0;
}
function listedUnits(entities) {
  return filterUnits(entities).map((unit) => unit.key).filter((key) => unitFlag(entities, key, "show_in_legend") !== false);
}
function listsByFlag(config, flag) {
  const projection = config._profiles;
  if (projection === void 0) return [];
  const byId = new Map(projection.profiles.map((profile) => [profile.id, profile]));
  return Object.entries(projection.lists).filter(([, { owner }]) => {
    const profile = byId.get(owner);
    return flag === "left_out" ? profile?.show_in_legend === false : profile?.show_in_legend !== false && profile?.hidden_by_default === true;
  }).map(([list]) => list);
}

// src/todos/avatar.ts
var CLUSTER = /\p{Regional_Indicator}{2}|\r\n|[\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2\u0D4E\u{110BD}\u{110CD}\u{111C2}\u{111C3}\u{113D1}\u{1193F}\u{11941}\u{11A84}-\u{11A89}\u{11D46}\u{11F02}]*[\s\S](?:\u200D\p{Extended_Pictographic}|[\p{M}\u0E33\u0EB3\uFF9E\uFF9F\u200C\u200D\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}])*/gu;
function jamoKind(character) {
  const code = character.codePointAt(0) ?? 0;
  if (code >= 4352 && code <= 4447 || code >= 43360 && code <= 43388) return "L";
  if (code >= 4448 && code <= 4519 || code >= 55216 && code <= 55238) return "V";
  if (code >= 4520 && code <= 4607 || code >= 55243 && code <= 55291) return "T";
  if (code >= 44032 && code <= 55203) return (code - 44032) % 28 === 0 ? "LV" : "LVT";
  return void 0;
}
function joinJamo(split) {
  const joined = [];
  for (const each of split) {
    const last = joined[joined.length - 1];
    const before = last === void 0 ? void 0 : jamoKind(Array.from(last).pop() ?? "");
    const after = jamoKind(each);
    const joins = after !== void 0 && (before === "L" && after !== "T" || (before === "V" || before === "LV") && (after === "V" || after === "T") || (before === "T" || before === "LVT") && after === "T");
    if (joins) joined[joined.length - 1] = last + each;
    else joined.push(each);
  }
  return joined;
}
var Segmenter = Intl.Segmenter;
var GRAPHEMES = Segmenter ? new Segmenter(void 0, { granularity: "grapheme" }) : null;
var MARK_FIRST = /^\p{M}/u;
var JOINS_NEXT = /(?:[\u094D\u09CD\u0ACD\u0B4D\u0C4D\u0D4D\u1039\u17D2\u1A60\u1B44\u1BAB\uA9C0\u{10A3F}\u{11133}\u{113D0}\u{1193E}\u{11F42}][\p{M}\u200D]*|\u0DCA\u200D)$/u;
var LETTER_FIRST = /^\p{L}/u;
function graphemes(text4) {
  const split = GRAPHEMES ? Array.from(GRAPHEMES.segment(text4), (each) => each.segment) : joinJamo(text4.match(CLUSTER) ?? []);
  const joined = [];
  for (const each of split) {
    const last = joined[joined.length - 1];
    if (last !== void 0 && (MARK_FIRST.test(each) || JOINS_NEXT.test(last) && LETTER_FIRST.test(each))) {
      joined[joined.length - 1] = last + each;
    } else joined.push(each);
  }
  return joined;
}

// src/utils/zone.ts
var engine;
function wall(date2) {
  return engine.fields(date2.getTime());
}
function year(date2) {
  return engine ? wall(date2).year : date2.getFullYear();
}
function month(date2) {
  return engine ? wall(date2).month : date2.getMonth();
}
function date(date2) {
  return engine ? wall(date2).date : date2.getDate();
}
function day(date2) {
  return engine ? wall(date2).day : date2.getDay();
}
var FIELD_DEFAULTS = [1970, 0, 1, 0, 0, 0, 0];
function at(year2, month2, ...rest) {
  if (!engine) return new Date(year2, month2, ...rest);
  const fields = [...FIELD_DEFAULTS];
  [year2, month2, ...rest].forEach((value, i) => fields[i] = Number(value));
  return new Date(
    engine.instant(
      Date.UTC(fields[0], fields[1], fields[2], fields[3], fields[4], fields[5], fields[6])
    )
  );
}

// src/utils/dates.ts
function startOfDay(date2) {
  return at(year(date2), month(date2), date(date2));
}
function addDays(date2, days) {
  return at(year(date2), month(date2), date(date2) + days);
}
function getLocalDateKey(date2) {
  return `${year(date2)}-${String(month(date2) + 1).padStart(2, "0")}-${String(date(date2)).padStart(2, "0")}`;
}

// src/utils/logger.ts
function warn() {
}

// src/utils/start-date.ts
var MAX_OPERATORS = 8;
var WEEKDAYS = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6
};
var ANCHOR_TODAY = "today";
var ANCHOR_START_OF_WEEK = "start_of_week";
var ANCHOR_URL = "url";
var URL_DATE_PARAM = "date";
var URL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
function forwardToWeekday(date2, weekday) {
  const delta = (weekday - day(date2) + 7) % 7;
  return addDays(date2, delta);
}
function backwardToWeekday(date2, weekday) {
  const delta = (day(date2) - weekday + 7) % 7;
  return addDays(date2, -delta);
}
function startOfWeek(date2, firstDayOfWeek) {
  return backwardToWeekday(date2, (firstDayOfWeek % 7 + 7) % 7);
}
function tokenize(input) {
  const tokens = [];
  let current = "";
  for (const char of input) {
    if (char === "+" || char === "-") {
      tokens.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  tokens.push(current);
  return tokens;
}
function isUrlAnchored(input) {
  if (typeof input !== "string") return false;
  const normalized = input.replace(/\s+/g, "").toLowerCase();
  return normalized !== "" && tokenize(normalized)[0] === ANCHOR_URL;
}
function resolveUrlStartDate(value, search) {
  const raw = new URLSearchParams(search).get(URL_DATE_PARAM);
  if (raw === null || raw === "") return { startDate: value };
  const match = URL_DATE_PATTERN.exec(raw);
  const [year2, month2, day2] = match ? match.slice(1).map(Number) : [0, 0, 0];
  const date2 = at(year2, month2 - 1, day2, 12);
  if (!match || year(date2) !== year2 || month(date2) !== month2 - 1 || date(date2) !== day2) {
    return { startDate: value, invalid: raw };
  }
  const parsed = parseStartDateExpression(value, 1, date2);
  if (parsed.kind !== "ok" || isNaN(parsed.date.getTime())) return { startDate: value };
  return { startDate: getLocalDateKey(parsed.date) };
}
function parseStartDateExpression(input, firstDayOfWeek, now) {
  const normalized = String(input).replace(/\s+/g, "").toLowerCase();
  if (normalized === "") return { kind: "nomatch" };
  const tokens = tokenize(normalized);
  const anchor = tokens[0];
  const operators = tokens.slice(1);
  let cursor;
  if (anchor === ANCHOR_TODAY) {
    cursor = startOfDay(now);
  } else if (anchor === ANCHOR_START_OF_WEEK) {
    cursor = startOfWeek(now, firstDayOfWeek);
  } else if (anchor in WEEKDAYS) {
    cursor = forwardToWeekday(startOfDay(now), WEEKDAYS[anchor]);
  } else if (anchor === "" || anchor === ANCHOR_URL) {
    cursor = startOfDay(now);
  } else {
    return { kind: "nomatch" };
  }
  if (operators.length > MAX_OPERATORS) {
    return {
      kind: "error",
      message: `too many operators (maximum ${MAX_OPERATORS})`
    };
  }
  for (const operator of operators) {
    const sign = operator[0] === "-" ? -1 : 1;
    const operand = operator.slice(1);
    if (operand === "") {
      return { kind: "error", message: `dangling "${operator[0]}" with no value` };
    }
    if (operand in WEEKDAYS) {
      const weekday = WEEKDAYS[operand];
      cursor = sign > 0 ? forwardToWeekday(cursor, weekday) : backwardToWeekday(cursor, weekday);
      continue;
    }
    const weeksMatch = operand.match(/^(\d+)w$/);
    if (weeksMatch) {
      cursor = addDays(cursor, sign * parseInt(weeksMatch[1], 10) * 7);
      continue;
    }
    const daysMatch = operand.match(/^(\d+)$/);
    if (daysMatch) {
      cursor = addDays(cursor, sign * parseInt(daysMatch[1], 10));
      continue;
    }
    return { kind: "error", message: `unrecognized operand "${operand}"` };
  }
  return { kind: "ok", date: cursor };
}

// src/utils/helpers.ts
var GLYPH_CHAR = /[\u2000-\u3300]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF]/;
var PROSE_CHAR = /[\s\p{L}]/u;
function isGlyphLabel(label) {
  return GLYPH_CHAR.test(label) && !PROSE_CHAR.test(label);
}
function isLabelType(value) {
  return value === "none" || value === "icon" || value === "image" || value === "text" || value === "tag";
}
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}
var HOUR_CYCLE_PROBE = at(2e3, 0, 1, 13, 0, 0);
function isConfigBlock(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}
function memoizeByIdentity(fn) {
  const results = /* @__PURE__ */ new WeakMap();
  return (object, key) => {
    let byKey = results.get(object);
    if (!byKey) results.set(object, byKey = /* @__PURE__ */ new Map());
    if (!byKey.has(key)) byKey.set(key, fn(object, key));
    return byKey.get(key);
  };
}

// src/config/migrate.ts
var PROFILES_CONFIG_VERSION = 7;
var OWN_LANE = "\0";
var LANE_REFERENCE = "\0reference";
var ENTITY_ID = /^[a-z_]+\.[^\s]+$/;
var text3 = (value) => typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
var isBlock2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var clone = (value) => value === void 0 ? value : JSON.parse(JSON.stringify(value));
var same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
var partsOf = (label) => typeof label === "string" ? label === "" ? [] : [label] : Array.isArray(label) ? label.filter((part) => typeof part === "string" && part !== "") : [];
var conditions = (value) => value === void 0 || value === null ? void 0 : Array.isArray(value) ? value.length ? value : void 0 : [value];
function bound(list, entity) {
  const one = (condition) => {
    if (!isBlock2(condition)) return condition;
    const out = { ...condition };
    const type = "condition" in condition ? condition.condition : "state";
    if ((type === "state" || type === "numeric_state") && text3(condition.entity) === void 0 && condition.entity_id === void 0) {
      out.entity = entity;
    }
    if (Array.isArray(condition.conditions)) out.conditions = condition.conditions.map(one);
    else if (isBlock2(condition.conditions)) out.conditions = one(condition.conditions);
    return out;
  };
  return list?.map(one);
}
var scaleOf = (value) => {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) && number > 0 && number !== 1 ? number : void 0;
};
var PICTURE = /^(\/|https?:\/\/|data:image\/)/i;
var PERSON = /^person\.[a-z0-9_]+$/;
var ICON = /^[a-z][a-z0-9-]*:[a-z0-9-]+$/;
var EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
function isOneEmoji(part) {
  if (!EMOJI.test(part)) return false;
  return graphemes(part).length === 1;
}
function avatarKind(part, type) {
  if (type === "text" || type === "none" || type === "tag") return void 0;
  if (PICTURE.test(part) || PERSON.test(part)) return type === "icon" ? void 0 : "picture";
  if (type === "image") return void 0;
  if (ICON.test(part) || part === "home-assistant") return "glyph";
  return isGlyphLabel(part) && isOneEmoji(part) ? "glyph" : void 0;
}
var ENTRY_PROFILE_KEYS = ["lane", "visibility", "show_in_legend", "hidden_by_default"];
var ENTRY_RENAMED = ["accent_color", "color"];
var ENTRY_STRUCTURE = ["entity", "belongs_to", "_ownerId", "_lookFrom"];
var LABEL_KEYS = ["label", "label_type", "label_icon_color", "label_image_size"];
var LIST_HANDLED = [
  "entity",
  "color",
  "lane",
  "visibility",
  "link_calendar",
  "belongs_to",
  "label",
  "label_type",
  "label_icon_color"
];
var NEW_KEYS = /* @__PURE__ */ new Set([
  "show_avatar",
  "event_color",
  "avatar",
  "avatar_size",
  "calendars",
  "todo_lists",
  "person",
  "text_scale_list"
]);
var NEW_LIST_KEYS = /* @__PURE__ */ new Set([...NEW_KEYS, "text_scale"]);
function shapeOf(raw) {
  const version = raw.config_version;
  if (Number.isInteger(version) && version > PROFILES_CONFIG_VERSION) return "future";
  const old = raw.entities !== void 0 || raw.todo_lists !== void 0;
  const flat = Array.isArray(raw.identities) && raw.identities.some(isBlock2);
  const nested = Array.isArray(raw.profiles) || version === PROFILES_CONFIG_VERSION;
  if (nested) return old || flat ? "mixed" : "current";
  if (flat) return "flat";
  return old ? "old" : "current";
}
function migrate(raw) {
  return migrateWith(raw, [], true);
}
function migrateWith(raw, reserved, colors) {
  const shape = shapeOf(raw);
  const empty = { splits: [], dropped: [], successors: {} };
  if (shape === "future") return { config: raw, receipt: { kind: "future", ...empty } };
  if (shape === "current") {
    return raw.config_version === PROFILES_CONFIG_VERSION ? { config: raw, receipt: { kind: "current", ...empty } } : {
      config: { ...raw, config_version: PROFILES_CONFIG_VERSION },
      receipt: { kind: "stamped", ...empty }
    };
  }
  const dropped = [];
  const splits = [];
  const successors = {};
  const cardAccent = text3(raw.accent_color);
  const skipped = (item, why) => {
    const written2 = typeof item === "string" ? item : isBlock2(item) ? item.entity : void 0;
    dropped.push({
      source: typeof written2 === "string" ? written2 : JSON.stringify(written2 ?? item) ?? "",
      key: "entity",
      why
    });
  };
  const entries = [];
  for (const entry of Array.isArray(raw.entities) ? raw.entities : []) {
    const block = typeof entry === "string" ? text3(entry) && { entity: entry.trim() } : isBlock2(entry) && text3(entry.entity) ? { ...entry, entity: text3(entry.entity) } : void 0;
    if (block && ENTITY_ID.test(block.entity)) entries.push(block);
    else skipped(entry, "an entry naming no entity");
  }
  const listsWritten = typeof raw.todo_lists === "string" ? [raw.todo_lists] : Array.isArray(raw.todo_lists) ? raw.todo_lists : [];
  const lists = [];
  for (const item of listsWritten) {
    const block = typeof item === "string" ? { entity: item.trim() } : isBlock2(item) && text3(item.entity) ? { ...item, entity: text3(item.entity) } : void 0;
    if (!block || !isTodoListId(block.entity)) {
      skipped(item, "a list naming no to-do list");
      continue;
    }
    if (lists.some((list) => list.entity === block.entity)) {
      for (const key of Object.keys(block))
        if (key !== "entity")
          dropped.push({ source: block.entity, key, why: "a repeated list: only the first drew" });
      continue;
    }
    lists.push(block);
  }
  for (let at2 = entries.length - 1; at2 >= 0; at2--) {
    const entry = entries[at2];
    if (!lists.some((list) => list.entity === entry.entity)) continue;
    entries.splice(at2, 1);
    dropped.push({ source: entry.entity, key: "entity", why: "a list named among the calendars" });
  }
  const kept = Array.isArray(raw.profiles) ? raw.profiles.filter(isBlock2).map((each) => clone(each)) : [];
  const flat = /* @__PURE__ */ new Map();
  if (Array.isArray(raw.identities)) {
    for (const item of raw.identities) {
      const id = isBlock2(item) ? text3(item.id) : void 0;
      if (id && PROFILE_ID.test(id) && !flat.has(id)) flat.set(id, { ...item, id });
    }
  }
  const owner = (block) => {
    const id = text3(block.belongs_to);
    return id !== void 0 && flat.has(id) ? id : void 0;
  };
  for (const source of [...entries, ...lists]) {
    if (source.belongs_to !== void 0 && !owner(source)) {
      dropped.push({
        source: source.entity,
        key: "belongs_to",
        why: "names no identity on the card"
      });
    }
  }
  const keptIds = profileIds(kept, reserved).filter((id) => !!id);
  const laneNames = [...entries, ...lists].map((source) => text3(source.lane)).filter(
    (lane) => lane !== void 0 && PROFILE_ID.test(lane) && !entries.some((entry) => entry.entity === lane && !text3(entry.lane))
  );
  const used = /* @__PURE__ */ new Set([...reserved, ...keptIds, ...laneNames]);
  const aliasOf = /* @__PURE__ */ new Map();
  for (const id of flat.keys()) if (!used.has(id)) used.add(id);
  const mint = (base) => {
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(id);
    return id;
  };
  for (const id of flat.keys()) if (keptIds.includes(id)) aliasOf.set(id, mint(id));
  for (const [id, identity] of flat) {
    if (aliasOf.has(id)) flat.set(id, { ...identity, id: aliasOf.get(id) });
  }
  const units = [];
  const unitOf = /* @__PURE__ */ new Map();
  const unit = (key, init) => {
    let found = unitOf.get(key);
    if (!found) {
      found = { key, ...init, sources: [] };
      unitOf.set(key, found);
      units.push(found);
    }
    return found;
  };
  for (const entry of entries) {
    const id = owner(entry);
    const target = id ? unit(`identity:${id}`, { kind: "written", flat: flat.get(id) }) : unit(entry.entity, { kind: "calendar", calendar: entry.entity });
    target.sources.push({ kind: "entry", block: entry });
  }
  const firstEntryOf = (calendar) => entries.find((entry) => entry.entity === calendar);
  for (const list of lists) {
    const id = owner(list);
    const link = text3(list.link_calendar);
    const linked = link && firstEntryOf(link) ? link : void 0;
    if (list.link_calendar !== void 0 && !linked) {
      dropped.push({
        source: list.entity,
        key: "link_calendar",
        why: "names a calendar the card does not show"
      });
    }
    let target;
    if (id) target = unit(`identity:${id}`, { kind: "written", flat: flat.get(id) });
    else if (linked) {
      const owners = [
        ...new Set(entries.filter((entry) => entry.entity === linked).map((each) => owner(each)))
      ];
      target = owners.length === 1 && owners[0] !== void 0 ? unit(`identity:${owners[0]}`, { kind: "written", flat: flat.get(owners[0]) }) : unitOf.get(linked) ?? unit(list.entity, { kind: "list" });
    } else target = unit(list.entity, { kind: "list" });
    target.sources.push({
      kind: "list",
      block: list,
      linked,
      firstEntry: linked ? firstEntryOf(linked) : void 0
    });
  }
  units.sort((a, b) => Number(a.kind === "list") - Number(b.kind === "list"));
  const laneKeyOf = (entry) => text3(entry.lane) ?? entry.entity;
  const ownLanes = new Set(entries.filter((entry) => !text3(entry.lane)).map((each) => each.entity));
  const laneOf = (key) => ownLanes.has(key) ? `${OWN_LANE}${key}` : key;
  const resolve = (source) => {
    const block = source.block;
    if (source.kind === "entry") {
      return {
        color: text3(block.accent_color),
        lane: laneOf(text3(block.lane) ?? block.entity),
        visibility: bound(conditions(block.visibility), block.entity)
      };
    }
    const first = source.firstEntry;
    let visibility = bound(conditions(block.visibility), block.entity);
    if (!visibility && source.linked) {
      const each = entries.filter((entry) => entry.entity === source.linked).map((entry) => bound(conditions(entry.visibility), entry.entity));
      visibility = each.some((one) => one === void 0) ? void 0 : each.every((one) => same(one, each[0])) ? each[0] : [
        {
          condition: "or",
          conditions: each.map((one) => ({ condition: "and", conditions: one }))
        }
      ];
    }
    const written2 = text3(block.lane);
    let lane;
    if (written2) {
      const calendar = firstEntryOf(written2);
      lane = entries.some((entry) => laneKeyOf(entry) === written2) ? laneOf(written2) : calendar ? laneOf(laneKeyOf(calendar)) : CALENDAR_ID.test(written2) ? void 0 : laneOf(written2);
    } else if (first) lane = laneOf(laneKeyOf(first));
    const color = text3(block.color) ?? (first ? text3(first.accent_color) : void 0) ?? (first && cardAccent === "home-assistant" ? "home-assistant" : void 0);
    return { color, lane: lane ?? false, visibility };
  };
  const out = [];
  for (const [key, identity] of flat) {
    if (!unitOf.has(`identity:${key}`)) {
      out.push(writtenProfile(identity));
      successors[`identity:${key}`] = [profileKey(identity.id)];
    }
  }
  for (const each of units) {
    const sources = each.sources;
    const look = each.kind === "written" && hasLook(each.flat);
    const flagOf = (key) => sources.filter((source) => source.kind === "entry").map((source) => source.block[key]).find((value) => typeof value === "boolean");
    const flags = {
      show_in_legend: each.kind === "written" ? bool(each.flat.show_in_legend) : flagOf("show_in_legend"),
      hidden_by_default: each.kind === "written" ? bool(each.flat.hidden_by_default) : flagOf("hidden_by_default")
    };
    for (const source of sources) {
      if (source.kind !== "entry" || each.kind === "written") continue;
      for (const key of ["show_in_legend", "hidden_by_default"]) {
        const value = source.block[key];
        if (typeof value === "boolean" && value !== flags[key]) {
          dropped.push({
            source: source.block.entity,
            key,
            why: "a later entry’s switch: the first decided"
          });
        }
      }
    }
    const pieces = [];
    const sigOf = (source) => {
      const resolved = resolve(source);
      return look ? { lane: false, visibility: resolved.visibility } : { ...resolved, color: resolved.color };
    };
    const fits = (piece, sig) => same(piece.sig.lane, sig.lane) && same(piece.sig.visibility, sig.visibility) && (look || piece.sig.color === void 0 || sig.color !== void 0);
    for (const source of sources) {
      const sig = sigOf(source);
      let piece;
      if (source.kind === "entry") {
        const last = pieces[pieces.length - 1];
        piece = last && last.entries > 0 && fits(last, sig) ? last : void 0;
      } else {
        const head = source.firstEntry ? pieces.find((one) => one.sources.some((s) => s.block === source.firstEntry)) : pieces.find((one) => fits(one, sig));
        const leftOut = each.kind !== "written" && flags.show_in_legend === false;
        piece = head && fits(head, sig) && !leftOut ? head : void 0;
      }
      if (!piece) {
        piece = { sources: [], sig, entries: 0 };
        pieces.push(piece);
      }
      piece.sources.push(source);
      if (source.kind === "entry") piece.entries++;
    }
    const ids2 = [];
    pieces.forEach((piece, n) => {
      const profile = buildProfile(each, piece, n, flags, look, mint, dropped, resolve);
      ids2.push(profile.id);
      out.push(profile);
      for (const source of piece.sources) {
        if (source.kind === "list")
          successors[source.block.entity] ??= [profileKey(profile.id)];
      }
    });
    successors[each.key] = ids2.map((id) => profileKey(id));
    if (pieces.length > 1) {
      const by = ["color", "lane", "visibility"].filter(
        (key) => key === "color" ? pieces.some((piece) => piece.sig.color === void 0) && pieces.some((piece) => piece.sig.color !== void 0) : pieces.some((piece) => !same(piece.sig[key], pieces[0].sig[key]))
      );
      if (flags.show_in_legend === false && pieces.some((piece) => piece.entries === 0)) {
        by.push("show_in_legend");
      }
      splits.push({ unit: each.key, into: ids2, by });
    }
  }
  const ids = /* @__PURE__ */ new Set([
    ...keptIds,
    ...out.map((profile) => text3(profile.id)).filter((id) => !!id)
  ]);
  for (const profile of out) {
    const lane = profile.lane;
    const reference = profile[LANE_REFERENCE] === true;
    delete profile[LANE_REFERENCE];
    if (typeof lane === "string" && !reference && !lane.startsWith(OWN_LANE) && ids.has(lane)) {
      profile.lane = `${lane} (lane)`;
    }
  }
  const holds = (profile, calendar) => (profile.calendars ?? []).some(
    (child) => (typeof child === "string" ? child : child.entity) === calendar
  );
  const ownerOf = /* @__PURE__ */ new Map();
  for (const profile of out) {
    const lane = profile.lane;
    if (typeof lane !== "string" || !lane.startsWith(OWN_LANE)) continue;
    const calendar = lane.slice(OWN_LANE.length);
    if (!ownerOf.has(calendar) && holds(profile, calendar)) ownerOf.set(calendar, profile);
  }
  for (const profile of out) {
    const lane = profile.lane;
    if (typeof lane !== "string" || !lane.startsWith(OWN_LANE)) continue;
    const calendar = lane.slice(OWN_LANE.length);
    const owner2 = ownerOf.get(calendar) ?? out.find((each) => holds(each, calendar));
    if (owner2 === void 0 || owner2 === profile) delete profile.lane;
    else profile.lane = owner2.id;
  }
  const config = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!["entities", "todo_lists", "identities", "profiles", "config_version"].includes(key)) {
      config[key] = clone(value);
    }
  }
  config.config_version = PROFILES_CONFIG_VERSION;
  if (isBlock2(config.overlay) && Array.isArray(config.overlay.entities)) {
    config.overlay.entities = config.overlay.entities.map((item) => {
      if (!isBlock2(item) || item.show_avatar === void 0) return item;
      const rest = { ...item };
      delete rest.show_avatar;
      dropped.push({
        source: text3(item.entity) ?? "",
        key: "show_avatar",
        why: "a key the profile shape would read"
      });
      return rest;
    });
  }
  config.profiles = [...kept, ...out];
  const automatic = colors ? giveColors(raw, entries, lists, [...kept, ...out], cardAccent) : [];
  const before = lists.map((list) => list.entity);
  const after = out.flatMap(
    (profile) => (profile.todo_lists ?? []).map(
      (list) => typeof list === "string" ? list : list.entity
    )
  );
  return {
    config,
    receipt: {
      kind: "upgraded",
      splits,
      dropped,
      successors,
      ...automatic.length > 0 && { automatic },
      ...!same(before, after) && { listOrder: { before, after } }
    }
  };
}
var bool = (value) => typeof value === "boolean" ? value : void 0;
function hasLook(identity) {
  return identity.kind === "person" || text3(identity.color) !== void 0 || identity.label !== void 0;
}
function writtenProfile(identity) {
  const profile = { id: identity.id };
  if (text3(identity.name)) profile.name = text3(identity.name);
  const person = text3(identity.person);
  if (person && PERSON.test(person)) profile.person = person;
  if (text3(identity.color)) profile.color = text3(identity.color);
  else if (hasLook(identity)) profile.color = paletteOf(identity.id);
  const label = identity.label;
  if (label === "none" || identity.label_type === "none") profile.avatar = "none";
  else if (typeof label === "string" && label !== "") profile.avatar = label;
  if (text3(identity.label_image_size) || typeof identity.label_image_size === "number") {
    profile.avatar_size = identity.label_image_size;
  }
  if (typeof identity.show_in_legend === "boolean")
    profile.show_in_legend = identity.show_in_legend;
  if (typeof identity.hidden_by_default === "boolean") {
    profile.hidden_by_default = identity.hidden_by_default;
  }
  if (!profile.name && !profile.person) profile.name = identity.id;
  return profile;
}
function paletteOf(id) {
  const palette = [
    "red",
    "pink",
    "purple",
    "deep-purple",
    "indigo",
    "blue",
    "light-blue",
    "cyan",
    "teal",
    "green",
    "light-green",
    "amber",
    "orange",
    "deep-orange",
    "brown",
    "blue-grey"
  ];
  let hash = 0;
  for (const character of id) hash = hash * 31 + character.codePointAt(0) >>> 0;
  return `var(--${palette[hash % palette.length]}-color)`;
}
function drawnLabel(source) {
  const block = source.block;
  const pick = (from, iconColor) => ({
    parts: partsOf(from.label),
    ...from.label_type !== void 0 && { label_type: from.label_type },
    ...text3(iconColor ?? from.label_icon_color) && {
      label_icon_color: text3(iconColor ?? from.label_icon_color)
    },
    ...source.kind === "entry" && from.label_image_size !== void 0 && { label_image_size: from.label_image_size },
    ...Array.isArray(from.label) && { list: true }
  });
  if (source.kind === "entry") return pick(block);
  if (block.label !== void 0) return pick(block);
  const first = source.firstEntry;
  if (block.label_type !== void 0 || !first || first.label === void 0) return { parts: [] };
  return {
    parts: partsOf(first.label),
    ...first.label_type !== void 0 && { label_type: first.label_type },
    ...text3(block.label_icon_color ?? first.label_icon_color) && {
      label_icon_color: text3(block.label_icon_color ?? first.label_icon_color)
    },
    ...Array.isArray(first.label) && { list: true }
  };
}
function writeLabel(child, label, sizes) {
  const parts = label.parts;
  if (parts.length === 0) return;
  child.label = parts.length === 1 && !label.list ? parts[0] : parts;
  if (label.label_type !== void 0) child.label_type = label.label_type;
  if (label.label_icon_color !== void 0) child.label_icon_color = label.label_icon_color;
  if (sizes && label.label_image_size !== void 0)
    child.label_image_size = label.label_image_size;
}
function buildProfile(each, piece, n, flags, look, mint, dropped, resolve) {
  const sources = piece.sources;
  const entries = sources.filter((source) => source.kind === "entry");
  const lists = sources.filter((source) => source.kind === "list");
  let profile;
  if (each.kind === "written") {
    const written2 = writtenProfile(each.flat);
    if (n === 0) profile = written2;
    else {
      const { id, name, ...rest } = written2;
      profile = { id: mint(id), name: `${name ?? id} · ${n + 1}`, ...rest };
      if (look) {
        profile.lane = id;
        profile[LANE_REFERENCE] = true;
      }
    }
  } else {
    profile = { id: mint(objectIdOf(sources[0].block.entity)) };
    if (n > 0) {
      const list = entries.length === 0 ? lists[0] : void 0;
      const base = text3(each.sources[0].block.name);
      const lane = typeof piece.sig.lane === "string" && !piece.sig.lane.startsWith(OWN_LANE);
      const name = list ? text3(list.block.name) : lane ? piece.sig.lane : base ? `${base} · ${n + 1}` : void 0;
      if (name) profile.name = name;
    }
    if (flags.show_in_legend !== void 0) profile.show_in_legend = flags.show_in_legend;
    if (flags.hidden_by_default !== void 0) profile.hidden_by_default = flags.hidden_by_default;
    if (entries.length === 0 && lists.some((list) => list.linked)) {
      delete profile.show_in_legend;
      if (flags.show_in_legend === false) delete profile.hidden_by_default;
    }
  }
  const resolved = sources.map(resolve);
  const sig = piece.sig;
  if (!look) {
    if (sig.color !== void 0) profile.color = sig.color;
    profile.lane = sig.lane;
  }
  if (sig.visibility !== void 0) profile.visibility = clone(sig.visibility);
  const labels = look ? [] : sources.map(drawnLabel);
  const first = labels[0];
  const sized = labels.filter((_, at2) => sources[at2].kind === "entry");
  const shape = ({ label_image_size: _, ...rest }) => rest;
  const agreed = first !== void 0 && labels.every((label) => same(shape(label), shape(first))) && sized.every((label) => same(label.label_image_size, sized[0].label_image_size)) && first.parts.length === 1 && !first.list ? avatarKind(first.parts[0], first.label_type) : void 0;
  const childLabels = agreed === void 0;
  if (agreed !== void 0) {
    profile.avatar = first.parts[0];
    const size = sized[0]?.label_image_size;
    if (agreed === "picture" && size !== void 0) profile.avatar_size = size;
  }
  const lookOwn = (() => {
    if (!look) return void 0;
    const flat = each.flat;
    const label = flat.label;
    const scalar = typeof label === "string" ? avatarKind(label, flat.label_type) : void 0;
    if (label === void 0 || scalar !== void 0) {
      return text3(flat.label_icon_color) ? { label_icon_color: text3(flat.label_icon_color) } : void 0;
    }
    if (label === "none" || flat.label_type === "none") return void 0;
    return {
      label: clone(label),
      ...flat.label_type !== void 0 && { label_type: flat.label_type },
      ...text3(flat.label_icon_color) && { label_icon_color: text3(flat.label_icon_color) },
      ...flat.label_image_size !== void 0 && { label_image_size: flat.label_image_size }
    };
  })();
  const lookDrewAvatar = (() => {
    if (!look) return false;
    const flat = each.flat;
    const label = flat.label;
    if (label === void 0) return text3(flat.person) !== void 0;
    return typeof label === "string" && avatarKind(label, flat.label_type) !== void 0;
  })();
  const carry = (from, to, handled, fresh) => {
    for (const key of Object.keys(from)) {
      if (handled.includes(key)) continue;
      if (fresh.has(key)) {
        dropped.push({
          source: from.entity,
          key,
          why: "a key the profile shape would read"
        });
        continue;
      }
      to[key] = clone(from[key]);
    }
  };
  const calendars = entries.map((source, index) => {
    const block = source.block;
    const child = { entity: block.entity };
    if (!look && resolved[sources.indexOf(source)].color !== profile.color) {
      child.color = resolved[sources.indexOf(source)].color;
    }
    if (text3(block.color)) child.event_color = text3(block.color);
    if (look) {
      for (const key of [
        "label",
        "label_type",
        "label_icon_color",
        "label_image_size",
        "accent_color",
        "lane"
      ])
        if (block[key] !== void 0)
          dropped.push({
            source: block.entity,
            key,
            why: "rested under a v7.2 identity with a look"
          });
      if (lookOwn !== void 0) Object.assign(child, clone(lookOwn));
      if (!lookDrewAvatar) child.show_avatar = false;
    } else {
      if (childLabels) {
        writeLabel(child, labels[sources.indexOf(source)], true);
        for (const key of LABEL_KEYS)
          if (block[key] !== void 0) child[key] ??= clone(block[key]);
        child.show_avatar = false;
      } else if (block.label_icon_color !== void 0) {
        child.label_icon_color = clone(block.label_icon_color);
      }
    }
    carry(
      block,
      child,
      [...ENTRY_PROFILE_KEYS, ...ENTRY_RENAMED, ...ENTRY_STRUCTURE, ...LABEL_KEYS],
      NEW_KEYS
    );
    void index;
    return Object.keys(child).length === 1 ? block.entity : child;
  });
  const todoLists = lists.map((source) => {
    const block = source.block;
    const child = { entity: block.entity };
    if (text3(block.name)) child.name = text3(block.name);
    const color = resolved[sources.indexOf(source)].color;
    if (!look && color !== profile.color && color !== void 0) child.color = color;
    const scale = source.firstEntry ? scaleOf(source.firstEntry.text_scale) : void 0;
    if (scale !== void 0) child.text_scale = scale;
    if (!look) {
      if (childLabels) writeLabel(child, labels[sources.indexOf(source)], false);
      if (childLabels) child.show_avatar = false;
    } else {
      if (lookOwn?.label !== void 0) {
        const own = clone(lookOwn);
        delete own.label_image_size;
        Object.assign(child, own);
      }
      if (!lookDrewAvatar) child.show_avatar = false;
    }
    carry(block, child, LIST_HANDLED, NEW_LIST_KEYS);
    return Object.keys(child).length === 1 ? block.entity : child;
  });
  if (calendars.length) profile.calendars = calendars;
  if (todoLists.length) profile.todo_lists = todoLists;
  return profile;
}
function overlayProfiles(profiles, entities) {
  const blocks = profiles.filter(isBlock2);
  const resolved = profileIds(blocks);
  const firstOf = (profile) => {
    const [child] = Array.isArray(profile.calendars) ? profile.calendars : [];
    return text3(typeof child === "string" ? child : isBlock2(child) ? child.entity : void 0);
  };
  const tree = blocks.map((profile, at2) => ({
    ...profile,
    id: resolved[at2],
    calendars: [],
    ...firstOf(profile) !== void 0 && { _source: firstOf(profile) }
  }));
  const holder = (entity) => blocks.findIndex(
    (profile) => Array.isArray(profile.calendars) && profile.calendars.some(
      (child) => text3(typeof child === "string" ? child : isBlock2(child) ? child.entity : void 0) === entity
    )
  );
  const loose = [];
  for (const item of Array.isArray(entities) ? entities : []) {
    const block = typeof item === "string" ? { entity: item } : isBlock2(item) ? item : void 0;
    const entity = block ? text3(block.entity) : void 0;
    if (!block || !entity) continue;
    const at2 = holder(entity);
    if (at2 < 0) {
      loose.push(item);
      continue;
    }
    const child = { entity, show_avatar: bool(block.show_avatar) ?? false };
    for (const [key, value] of Object.entries(block)) {
      if ([...ENTRY_PROFILE_KEYS, ...ENTRY_STRUCTURE, "show_avatar"].includes(key)) continue;
      if (key === "accent_color") child.color = clone(value);
      else if (key === "color") child.event_color = clone(value);
      else child[key] = clone(value);
    }
    const own = bound(conditions(block.visibility), entity);
    if (own !== void 0) child._visibility = own;
    tree[at2].calendars.push(child);
  }
  const ids = tree.map((profile) => text3(profile.id)).filter((id) => !!id);
  const extra = loose.length ? migrateWith({ entities: loose }, ids, false).config.profiles : [];
  const written2 = /* @__PURE__ */ new Map();
  for (const item of loose) {
    const block = typeof item === "string" ? { entity: item } : isBlock2(item) ? item : void 0;
    const entity = block ? text3(block.entity) : void 0;
    if (block && entity)
      written2.set(entity, [...written2.get(entity) ?? [], bool(block.show_avatar)]);
  }
  for (const profile of extra) {
    if (!Array.isArray(profile.calendars)) continue;
    profile.calendars = profile.calendars.map((child) => {
      const block = typeof child === "string" ? { entity: child } : child;
      const entity = isBlock2(block) ? text3(block.entity) : void 0;
      const shown = entity === void 0 ? void 0 : written2.get(entity)?.shift();
      return shown === void 0 || !isBlock2(block) ? child : { ...block, show_avatar: shown };
    });
  }
  return [...tree, ...extra];
}
function giveColors(raw, entries, lists, tree, cardAccent) {
  const first = (calendar) => typeof calendar === "string" ? entries.find((entry) => entry.entity === calendar) : void 0;
  const oldOwn = lists.map((list) => {
    const linked = first(text3(list.link_calendar));
    return text3(list.color) ?? (linked ? text3(linked.accent_color) ?? (cardAccent === "home-assistant" ? cardAccent : void 0) : void 0);
  });
  const was = listColorTokens(
    oldOwn,
    calendarColors({ accent_color: raw.accent_color, entities: entries })
  );
  const drew = new Map(
    lists.flatMap(
      (list, at2) => was[at2] === void 0 ? [] : [[list.entity, `var(--${was[at2]}-color)`]]
    )
  );
  const childrenOf = (profile) => typeof profile.todo_lists === "string" ? [profile.todo_lists] : Array.isArray(profile.todo_lists) ? profile.todo_lists : void 0;
  const blockOf2 = (child) => typeof child === "string" ? { entity: child } : isBlock2(child) ? child : void 0;
  const listsOf = (profile) => (childrenOf(profile) ?? []).flatMap((child) => {
    const block = blockOf2(child);
    return block === void 0 ? [] : [block];
  });
  for (const profile of tree) {
    for (const child of listsOf(profile)) {
      if (text3(child.color) ?? text3(profile.color)) drew.delete(child.entity);
    }
  }
  for (const profile of tree) {
    const children = childrenOf(profile);
    children?.forEach((child, index) => {
      const block = blockOf2(child);
      const color = block && drew.get(block.entity);
      if (!block || color === void 0) return;
      children[index] = { ...block, color };
      profile.todo_lists = children;
    });
  }
  for (const profile of tree) {
    if (text3(profile.color) !== void 0) continue;
    if (Array.isArray(profile.calendars) && profile.calendars.length > 0) continue;
    const color = text3(listsOf(profile)[0]?.color);
    if (color !== void 0) profile.color = color;
  }
  const read2 = readProfiles(tree);
  const resolved = profileColors(read2, raw.accent_color, raw.duplicate_accent_color);
  const automatic = [];
  read2.forEach(({ profile }, at2) => {
    if (profile.color !== void 0) return;
    const color = resolved.get(profile.id);
    tree[at2].color = color;
    automatic.push({ id: profile.id, color });
  });
  for (const profile of tree) {
    const children = childrenOf(profile);
    children?.forEach((child, index) => {
      if (!isBlock2(child)) return;
      const block = child;
      if (text3(block.color) === void 0 || text3(block.color) !== text3(profile.color)) return;
      const rest = { ...block };
      delete rest.color;
      children[index] = Object.keys(rest).length === 1 ? rest.entity : rest;
    });
  }
  return automatic;
}

// src/config/minute-step.ts
var MINUTE_STEPS = [1, 5, 10, 15, 30];
var DEFAULT_MINUTE_STEP = 5;
function toMinuteStep(value, fallback = DEFAULT_MINUTE_STEP) {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
  return MINUTE_STEPS.includes(parsed) ? parsed : fallback;
}

// src/config/views.ts
var ORDERED = ["list", "column", "grid", "month"];
var VIEWS = ORDERED;

// src/todos/sidebar-width.ts
var SIDEBAR_MIN_WIDTH = 180;
var SIDEBAR_MAX_WIDTH = 440;
function fixedSidebarWidth(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.floor(value))) : void 0;
}

// src/utils/visibility.ts
function normalizeVisibility(value) {
  if (value === void 0 || value === null) return void 0;
  if (Array.isArray(value)) {
    return value.length > 0 ? value : void 0;
  }
  return [value];
}

// src/config/todo-config.ts
var NO_TODOS = Object.freeze({
  kind: "none",
  lists: [],
  onCalendarDays: false,
  startsOnTodos: false,
  returnLayout: "list",
  reachable: false,
  sidebar: "auto",
  sidebarMode: "lists"
});
function todoListIds(value) {
  const ids = [];
  for (const item of typeof value === "string" ? [value] : Array.isArray(value) ? value : []) {
    const id = isConfigBlock(item) ? item.entity : item;
    if (isTodoListId(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}
function listsOnCalendarDays(value) {
  const seen = /* @__PURE__ */ new Set();
  for (const item of typeof value === "string" ? [value] : Array.isArray(value) ? value : []) {
    const id = isConfigBlock(item) ? item.entity : item;
    if (!isTodoListId(id) || seen.has(id)) continue;
    seen.add(id);
    if (!isConfigBlock(item) || item.show_in_calendar !== false) return true;
  }
  return false;
}
function calendarDayScale(value, entities, resolved = false) {
  const seen = /* @__PURE__ */ new Set();
  let largest = 0;
  for (const item of typeof value === "string" ? [value] : Array.isArray(value) ? value : []) {
    const id = isConfigBlock(item) ? item.entity : item;
    if (!isTodoListId(id) || seen.has(id)) continue;
    seen.add(id);
    if (isConfigBlock(item) && item.show_in_calendar === false) continue;
    const written2 = isConfigBlock(item) ? item[resolved ? "linked" : "link_calendar"] : void 0;
    const link = resolved ? isConfigBlock(written2) && typeof written2.entity === "string" ? written2.entity : "" : typeof written2 === "string" ? written2.trim() : "";
    const entry = CALENDAR_ID.test(link) ? (entities ?? []).find((each) => (typeof each === "string" ? each : each?.entity) === link) : void 0;
    const look = isConfigBlock(item) && isConfigBlock(item.look) ? item.look : void 0;
    const scale = [look?.text_scale, isConfigBlock(item) ? item.text_scale : void 0].find(
      (each) => typeof each === "number" && Number.isFinite(each) && each > 0
    ) ?? (typeof entry === "object" ? entry?.text_scale : void 0);
    largest = Math.max(
      largest,
      typeof scale === "number" && Number.isFinite(scale) && scale > 0 ? scale : 1
    );
  }
  return largest || 1;
}
function resolveTodoSetup(raw, merged, frame) {
  if (frame) return frame.todos?.setup ?? NO_TODOS;
  const lists = todoListIds(merged.todo_lists);
  if (lists.length === 0) return NO_TODOS;
  const kind = merged.entities?.length ? "mixed" : "todo-only";
  const written2 = isConfigBlock(raw.toolbar) ? raw.toolbar.view_switcher_layouts : void 0;
  const rawSwitcher = Array.isArray(written2) ? written2 : void 0;
  const todos = isConfigBlock(merged.todos) ? merged.todos : {};
  const view = merged.view;
  const fullSizeOnly = viewFullSizeOnly(merged);
  const startsOnTodos = kind === "mixed" && view === "todos" && !fullSizeOnly;
  const layout = (value) => VIEWS.includes(value);
  return {
    kind,
    lists,
    onCalendarDays: listsOnCalendarDays(merged.todo_lists),
    startsOnTodos,
    returnLayout: layout(view) ? view : view === "todos" && rawSwitcher?.find(layout) || "list",
    rawSwitcher,
    reachable: kind === "todo-only" || !fullSizeOnly && (startsOnTodos || !rawSwitcher || rawSwitcher.includes("todos")),
    sidebar: todos.sidebar === "open" || todos.sidebar === "closed" ? todos.sidebar : "auto",
    sidebarMode: todos.sidebar_mode === "today" ? "today" : "lists",
    sidebarWidth: fixedSidebarWidth(todos.sidebar_width)
  };
}
function viewFullSizeOnly(merged) {
  return isConfigBlock(merged.todos) && merged.todos.view_in === "full_size";
}
function fullSizeReachable(merged, setup) {
  return setup.reachable || setup.kind === "mixed" && viewFullSizeOnly(merged);
}
function filterableIds(calendars, setup) {
  if (setup.lists.length === 0) return [...calendars];
  const lists = new Set(setup.lists);
  return [...calendars.filter((id) => !lists.has(id)), ...setup.lists];
}

// src/config/config.ts
var PICKER_CALENDAR_KEY = "_ccp_picker_calendar";
var DEFAULT_CONFIG = {
  config_version: void 0,
  entities: [],
  view: "list",
  start_date: void 0,
  days_to_show: 3,
  compact_days_to_show: void 0,
  compact_events_to_show: void 0,
  compact_events_complete_days: false,
  event_order: "earliest_first",
  skip_first_events: void 0,
  show_empty_days: false,
  show_empty_today: false,
  hide_when_empty: false,
  empty_day_text: void 0,
  filter_duplicates: false,
  duplicate_accent_color: void 0,
  split_multiday_events: false,
  multiday_banners: true,
  lanes: false,
  // List's: a lane's column holds a full row of text, and at 112px a time range such as
  // "12:00 - 13:30" keeps to one line beside its clock, where at 96px nearly every one broke in
  // two on a phone. Grid has a default of its own, 40px (`TIME_GRID_DEFAULT_OVERRIDES`).
  min_lane_width: 112,
  lanes_fallback: "scroll",
  // Drawn only on a card with to-do lists, where a list shows on calendar days.
  day_line: "auto",
  event_type: "all",
  language: void 0,
  title: void 0,
  title_font_size: void 0,
  title_color: void 0,
  background_color: "var(--ha-card-background)",
  // The theme's primary color, so a calendar nobody colored and the today tile, and through it
  // the week-number pills and the week separators, take a custom theme's accent instead of a
  // fixed blue. The
  // fallback is the card's former default, for a host that defines no --primary-color. Kept
  // as literals rather than a shared constant: check:docs reads these defaults as source text.
  accent_color: "var(--primary-color, #03a9f4)",
  vertical_line_width: "2px",
  day_spacing: "10px",
  // Zero keeps a day's events together in one block, the card's own look. A length here
  // separates every event of a day from the next, in list and column view.
  event_gap: "0px",
  event_spacing: "4px",
  additional_card_spacing: "0px",
  height: "auto",
  max_height: "none",
  // The whole card's, title and toolbar included; `auto` is each layout's own height.
  card_height: "auto",
  card_max_height: "none",
  // A List card's while it is compact; unset, each takes the card's own above.
  compact_card_height: void 0,
  compact_card_max_height: void 0,
  first_day_of_week: "system",
  show_week_numbers: null,
  show_current_week_number: true,
  week_number_font_size: "12px",
  // Unset, the pill is drawn as today's tile is, in the stylesheet: a wash of
  // today_indicator_color with its number in a deeper shade. A recipe with browser tiers
  // cannot live in a default string. See `.week-number` in styles.ts.
  week_number_color: void 0,
  // Inherit from the tile's ink, or a shade of a set background
  week_number_background_color: void 0,
  // Inherit from the tile's wash
  // Unset, a layout drawing lanes draws a quiet rule between days (`ViewConfig.daySeparatorRule`).
  day_separator_width: void 0,
  day_separator_color: "var(--secondary-text-color)",
  week_separator_width: "0px",
  week_separator_color: void 0,
  // Inherit from week_number_background_color
  month_separator_width: "0px",
  month_separator_color: "var(--primary-text-color)",
  month_separator_label: false,
  month_separator_label_color: void 0,
  // Inherit from month_separator_color
  month_separator_label_font_size: "12px",
  // The card's rule between parts of one whole, as Month's cells and Grid's hour lines.
  lane_separator_width: "1px",
  lane_separator_color: "color-mix(in srgb, var(--divider-color) 75%, transparent)",
  today_indicator: "tile",
  today_indicator_position: "15% 50%",
  today_indicator_color: "var(--primary-color, #03a9f4)",
  today_indicator_size: "6px",
  date_vertical_alignment: "middle",
  weekday_font_size: "14px",
  weekday_color: "var(--primary-text-color)",
  day_font_size: "26px",
  day_color: "var(--primary-text-color)",
  show_month: true,
  month_font_size: "12px",
  month_color: "var(--primary-text-color)",
  secondary_calendar: void 0,
  // No second date
  weekend_weekday_color: void 0,
  // Inherit from weekday_color
  weekend_day_color: void 0,
  // Inherit from day_color
  weekend_month_color: void 0,
  // Inherit from month_color
  today_weekday_color: void 0,
  // Inherit from weekday_color or weekend_weekday_color
  today_day_color: void 0,
  // Inherit from day_color or weekend_day_color
  today_month_color: void 0,
  // Inherit from month_color or weekend_month_color,
  today_date_scale: 1,
  today_date_font_weight: "default",
  past_date_scale: 1,
  past_date_font_weight: "default",
  past_date_opacity: 100,
  event_background_opacity: 0,
  past_event_opacity: 60,
  show_past_events: false,
  show_countdown: false,
  show_countdown_allday: true,
  countdown_exact_days: false,
  // No limit: every upcoming event counts down, as before the option existed.
  countdown_max_days: void 0,
  show_time_left: false,
  show_progress_bar: false,
  show_now_indicator: true,
  // The card's color for "now": a running event's time in list and column view, and Grid's now
  // indicator. Emerald, to sit with the card's own colors rather than with the theme's error red;
  // a view block's own now_color sets it for that view alone. Every view draws it mixed toward
  // the theme's text color (the now ink, `.event-now` in the stylesheet), never raw.
  now_color: "#34d399",
  progress_bar_color: "var(--secondary-text-color)",
  // Three quarters of the time text: every bar carries the time font size, so `em` follows
  // it in both placements, whatever font size `time_font_size` holds.
  progress_bar_height: "0.75em",
  // Deliberately absent: each progress-bar placement supplies its own width fallback.
  progress_bar_width: void 0,
  // Top alignment keeps icons level with the first line when text wraps.
  event_icon_vertical_alignment: "top",
  event_font_size: "14px",
  event_color: "var(--primary-text-color)",
  empty_day_color: "var(--primary-text-color)",
  show_time: true,
  show_labels: true,
  time_position: "below",
  show_single_allday_time: true,
  show_multiday_allday_time: true,
  allday_badge: "off",
  allday_badge_style: "subtle",
  allday_badge_color: "accent",
  time_24h: "system",
  time_two_digit_hours: false,
  show_end_time: true,
  show_duration: false,
  time_font_size: "12px",
  time_color: "var(--secondary-text-color)",
  time_icon_size: "14px",
  time_max_lines: 0,
  show_location: true,
  show_location_allday: true,
  remove_location_country: false,
  location_font_size: "12px",
  location_color: "var(--secondary-text-color)",
  location_icon_size: "14px",
  location_max_lines: 0,
  show_description: false,
  show_description_allday: true,
  title_max_lines: 0,
  scroll_long_titles: false,
  description_max_lines: 0,
  description_font_size: "12px",
  description_color: "var(--secondary-text-color)",
  description_icon_size: "14px",
  // The weather entity every layout draws from; each layout's `weather:` says how, off until it
  // does (`resolveViewWeather`).
  weather_entity: void 0,
  // Weather. `color` is deliberately absent so each placement can use its own fallback;
  // adding a default would be written to YAML by the editor and become indistinguishable
  // from a user choice.
  weather: {
    entity: void 0,
    position: "date",
    date: {
      show_conditions: true,
      show_high_temp: true,
      show_low_temp: false,
      show_uv_index: false,
      uv_index_threshold: 0,
      icon_size: "14px",
      font_size: "12px"
    },
    event: {
      show_conditions: true,
      show_temp: true,
      show_uv_index: false,
      uv_index_threshold: 0,
      daily_forecast_fallback: true,
      own_line: false,
      max_lines: 0,
      icon_size: "14px",
      font_size: "12px"
    }
  },
  tap_action: { action: "none" },
  hold_action: { action: "none" },
  day_tap_action: { action: "none" },
  // A tap on an event opens it, in every layout: a month's weeks show little more than each title,
  // and nowhere else does one event open. `none` turns it off, leaving the tap to `tap_action`.
  event_tap_action: { action: EVENT_DETAILS_ACTION },
  event_hold_action: { action: "none" },
  open_links: false,
  allow_event_edit: true,
  allow_event_delete: true,
  // Five minutes, as `minute-step.ts` › `DEFAULT_MINUTE_STEP`: written out, since `check:docs` reads
  // this table as text.
  minute_step: 5,
  hover_highlight: true,
  press_animation: true,
  // The toolbar ships hidden; shown, it draws what anyone looking at a calendar needs: every
  // control on except `reset`, which is for a screen several people share, and `overlay`. Elsewhere
  // a layout picked on the switcher is a preference, which a lit reset button would keep presenting
  // as something to undo. v5 is the first release with a toolbar, so these are its first defaults.
  // `search`, the first control added after it, is on as well, by the maintainer's choice: it
  // comes with date navigation, which it needs to open a match's day, so a toolbar that pages
  // gains a magnifier on update, and `search: false` takes it off again. `overlay`, added in v6.1,
  // ships off, so no toolbar gains its button on update.
  toolbar: {
    show: false,
    navigation: true,
    add_event: true,
    view_switcher: true,
    view_switcher_layouts: ["list", "column", "grid", "month"],
    reset: false,
    refresh: true,
    search: true,
    overlay: false,
    legend: "menu",
    size: "normal",
    buttons: []
  },
  overlay: void 0,
  refresh_interval: CACHE.DEFAULT_DATA_REFRESH_MINUTES,
  refresh_on_navigate: true,
  list: void 0,
  column: void 0,
  time_grid: void 0,
  month: void 0
};
function toValidNumber(value, minimum = 0) {
  const parsed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isFinite(parsed) || parsed < minimum) {
    return void 0;
  }
  return parsed;
}
function toValidPercentage(value) {
  const parsed = toValidNumber(value);
  return parsed !== void 0 && parsed <= 100 ? parsed : void 0;
}
var NAMED_FONT_WEIGHTS = {
  light: "var(--ha-font-weight-light, 300)",
  regular: "var(--ha-font-weight-normal, 400)",
  normal: "var(--ha-font-weight-normal, 400)",
  medium: "var(--ha-font-weight-medium, 500)",
  bold: "var(--ha-font-weight-bold, 700)"
};
function toFontWeightCss(value) {
  const word = typeof value === "string" ? value.trim().toLowerCase() : value;
  if (word === "default") return "";
  if (typeof word === "string" && Object.prototype.hasOwnProperty.call(NAMED_FONT_WEIGHTS, word)) {
    return NAMED_FONT_WEIGHTS[word];
  }
  const number = toValidNumber(word, 1);
  return number !== void 0 && number <= 1e3 ? String(number) : void 0;
}
function validatePastEventOpacity(value, path = "past_event_opacity") {
  if (value === void 0 || value === null || typeof value === "string" && value.trim() === "" || toValidPercentage(value) !== void 0) {
    return;
  }
  warn(`Ignoring "${path}": expected a finite percentage from 0 to 100.`);
}
var DEPRECATED_CONFIG_MAP = {
  max_events_to_show: "compact_events_to_show",
  vertical_line_color: "accent_color",
  horizontal_line_width: "day_separator_width",
  horizontal_line_color: "day_separator_color",
  row_spacing: "day_spacing"
};
var WHOLE_OPTIONS = /* @__PURE__ */ new Set([
  "event_tap_action",
  "event_hold_action",
  "day_tap_action"
]);
function mergeConfig(defaults, overrides) {
  const merged = { ...defaults };
  for (const [key, value] of Object.entries(overrides)) {
    const fallback = defaults[key];
    merged[key] = !WHOLE_OPTIONS.has(key) && isConfigBlock(value) && isConfigBlock(fallback) ? mergeConfig(fallback, value) : value;
  }
  return merged;
}
var TOOLBAR_LEGEND_VALUES = [
  false,
  "menu",
  "chips"
];
var TOOLBAR_SIZE_VALUES = ["normal", "large"];
function resolveToolbar(config) {
  const defaults = DEFAULT_CONFIG.toolbar;
  const block = isConfigBlock(config.toolbar) ? config.toolbar : {};
  const read2 = (key) => typeof block[key] === "boolean" ? block[key] : defaults[key];
  const switcherViews = resolveSwitcherViews(
    block.view_switcher_layouts,
    defaults.view_switcher_layouts
  );
  const legend = TOOLBAR_LEGEND_VALUES.includes(block.legend) ? block.legend : defaults.legend;
  const size = TOOLBAR_SIZE_VALUES.includes(block.size) ? block.size : defaults.size;
  return {
    show: read2("show"),
    navigation: read2("navigation"),
    addEvent: read2("add_event"),
    viewSwitcher: read2("view_switcher"),
    switcherViews,
    reset: read2("reset"),
    refresh: read2("refresh"),
    search: read2("search"),
    overlay: read2("overlay"),
    legend,
    size,
    buttons: Array.isArray(block.buttons) ? block.buttons.filter(isToolbarButton) : [],
    // On unless written off; its default lives in `todos/config.ts` › TODO_DEFAULTS.
    todos: block.todos !== false
  };
}
function resolveSwitcherViews(value, fallback) {
  const named = Array.isArray(value) ? value : fallback;
  return VIEWS.filter((view) => named.includes(view));
}
function switcherOffers(config) {
  const toolbar = resolveToolbar(config);
  if (!toolbar.show || !toolbar.viewSwitcher) return [];
  const offered = VIEWS.filter(
    (view) => view === config.view || toolbar.switcherViews.includes(view)
  );
  return offered.length >= 2 ? offered : [];
}
function switcherEntries(config, setup = NO_TODOS) {
  if (setup.kind === "todo-only") return [];
  if (setup.kind !== "mixed" || !setup.reachable) return switcherOffers(config);
  const toolbar = resolveToolbar(config);
  if (!toolbar.show || !toolbar.viewSwitcher) return [];
  return [
    ...VIEWS.filter((view) => view === config.view || toolbar.switcherViews.includes(view)),
    "todos"
  ];
}
function isToolbarButton(entry) {
  if (!isConfigBlock(entry)) return false;
  const { icon, name, entity, tap_action: action } = entry;
  const absent = (value) => value === void 0 || value === null;
  return typeof icon === "string" && icon.trim() !== "" && (absent(name) || typeof name === "string") && (absent(entity) || typeof entity === "string") && (absent(action) || isConfigBlock(action));
}
function normalizeNumericOptions(config) {
  config.days_to_show = toValidNumber(config.days_to_show, 1) ?? DEFAULT_CONFIG.days_to_show;
  config.refresh_interval = toValidNumber(config.refresh_interval, 1) ?? DEFAULT_CONFIG.refresh_interval;
  config.event_background_opacity = toValidNumber(config.event_background_opacity, 0) ?? DEFAULT_CONFIG.event_background_opacity;
  validatePastEventOpacity(config.past_event_opacity);
  config.past_event_opacity = toValidPercentage(config.past_event_opacity) ?? DEFAULT_CONFIG.past_event_opacity;
  config.today_date_scale = toValidNumber(config.today_date_scale, Number.MIN_VALUE) ?? 1;
  config.past_date_scale = toValidNumber(config.past_date_scale, Number.MIN_VALUE) ?? 1;
  config.past_date_opacity = toValidPercentage(config.past_date_opacity) ?? 100;
  config.min_lane_width = toValidNumber(config.min_lane_width, Number.MIN_VALUE) ?? DEFAULT_CONFIG.min_lane_width;
  config.minute_step = toMinuteStep(config.minute_step, DEFAULT_CONFIG.minute_step);
  if (toFontWeightCss(config.today_date_font_weight) === void 0) {
    config.today_date_font_weight = "default";
  }
  if (toFontWeightCss(config.past_date_font_weight) === void 0) {
    config.past_date_font_weight = "default";
  }
  config.compact_days_to_show = toValidNumber(config.compact_days_to_show, 1);
  config.compact_events_to_show = toValidNumber(config.compact_events_to_show, 0);
  config.countdown_max_days = toValidNumber(config.countdown_max_days, 0);
  config.skip_first_events = toValidNumber(config.skip_first_events, 0);
  return config;
}
function coercePixelLength(key, value) {
  return coercePixelLengthAgainst(valueAtPath(DEFAULT_CONFIG, key), value, key);
}
function valueAtPath(source, path) {
  let value = source;
  for (const step of path.split(".")) {
    value = isPlainObject(value) ? value[step] : void 0;
  }
  return value;
}
function coercePixelLengthAgainst(shippedDefault, value, key) {
  const lengthValued = isLengthValued(shippedDefault, key);
  if (value === null || value === void 0) {
    return lengthValued ? shippedDefault : value;
  }
  const validate = key === void 0 ? void 0 : foldValidator(key);
  if (validate !== void 0) {
    return validate(value) ?? shippedDefault;
  }
  const bare = bareNumber(value);
  if (bare === void 0) {
    return value;
  }
  return lengthValued ? `${bare}px` : value;
}
var LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE = /* @__PURE__ */ new Set([
  "today_indicator_size",
  "time_icon_size",
  "location_icon_size",
  "description_icon_size",
  "weather.date.icon_size",
  "weather.event.icon_size"
]);
var FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE = /* @__PURE__ */ new Set([
  "title_font_size",
  "week_number_font_size",
  "month_separator_label_font_size",
  "weekday_font_size",
  "day_font_size",
  "month_font_size",
  "event_font_size",
  "time_font_size",
  "location_font_size",
  "description_font_size",
  "weather.date.font_size",
  "weather.event.font_size",
  "cell_event_font_size",
  "cell_time_font_size"
]);
var BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE = /* @__PURE__ */ new Set([
  "vertical_line_width"
]);
var CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE = /* @__PURE__ */ new Set([
  "card_height",
  "card_max_height",
  "narrow_card_height",
  "narrow_card_max_height",
  "compact_card_height",
  "compact_card_max_height"
]);
var BAR_WIDTH_KEYWORDS = {
  thin: "1px",
  medium: "3px",
  thick: "5px",
  none: "0px"
};
var FOLDED_OPTIONS = [
  ...LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE,
  ...FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE,
  ...BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE,
  ...CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE
];
function foldValidator(key) {
  if (LENGTH_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)) {
    return toValidSize;
  }
  if (BAR_WIDTH_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)) {
    return toValidBarWidth;
  }
  if (CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key)) {
    return key.endsWith("_max_height") ? toValidCardMaxHeight : toValidCardHeight;
  }
  return FONT_SIZE_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key) ? toValidFontSize : void 0;
}
var LENGTH_UNIT = "(?:px|cm|mm|q|in|pt|pc|r?em|r?ex|r?cap|r?ch|r?ic|r?lh|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))";
var SIZE = new RegExp(`^\\+?(?:\\d*\\.)?\\d+(?:e[+-]?\\d+)?${LENGTH_UNIT}$`, "i");
var SPACE_BEFORE_UNIT = new RegExp(`(\\d)\\s+(${LENGTH_UNIT})(?![a-z])`, "gi");
var SPACE_BEFORE_FONT_SIZE_UNIT = new RegExp(`(\\d)\\s+(${LENGTH_UNIT}|%)(?![a-z])`, "gi");
var PERCENTAGE = /^\+?(?:\d*\.)?\d+(?:e[+-]?\d+)?%$/i;
var FONT_SIZE_KEYWORD = /^(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|larger|smaller|math|inherit|initial|unset|revert|revert-layer)$/i;
var SIZE_FUNCTION = /^[a-z][a-z-]*\([\s\S]*\)$/i;
var DECLARATION_END = /[\s;]+$/;
var IMPORTANT_FLAG = /!\s*important$/i;
function browserAccepts(property, value) {
  return typeof CSS === "undefined" || typeof CSS.supports !== "function" || CSS.supports(property, value);
}
function toValidSize(value) {
  return withDeclarationSyntax(value, sizeOf);
}
function toValidFontSize(value) {
  return withDeclarationSyntax(value, fontSizeOf);
}
function toValidBarWidth(value) {
  const keyword = typeof value === "string" ? BAR_WIDTH_KEYWORDS[value.trim().toLowerCase()] : void 0;
  return keyword ?? toValidSize(value);
}
function toValidRowHeight(value) {
  return toValidSize(value)?.replace(/ !important$/, "");
}
function isKeyword(value, keyword) {
  return typeof value === "string" && value.replace(DECLARATION_END, "").trim().toLowerCase() === keyword;
}
function toValidCardHeight(value) {
  return isKeyword(value, "auto") ? "auto" : toValidRowHeight(value);
}
function toValidCardMaxHeight(value) {
  return isKeyword(value, "none") ? "none" : toValidRowHeight(value);
}
function withDeclarationSyntax(value, judge) {
  if (typeof value !== "string") {
    return judge(value);
  }
  const written2 = value.replace(DECLARATION_END, "").trim();
  if (!IMPORTANT_FLAG.test(written2)) {
    return judge(written2);
  }
  const size = judge(written2.replace(IMPORTANT_FLAG, "").replace(DECLARATION_END, "").trim());
  return size === void 0 ? void 0 : `${size} !important`;
}
function sizeOf(written2) {
  const bare = bareNumber(written2);
  const text4 = bare !== void 0 ? `${bare}px` : typeof written2 === "string" ? written2.replace(SPACE_BEFORE_UNIT, "$1$2") : "";
  if (SIZE.test(text4)) {
    return text4;
  }
  return SIZE_FUNCTION.test(text4) && !text4.includes("%") && browserAccepts("border-top-width", text4) ? text4 : void 0;
}
function fontSizeOf(written2) {
  const bare = bareNumber(written2);
  const text4 = bare !== void 0 ? `${bare}px` : typeof written2 === "string" ? written2.replace(SPACE_BEFORE_FONT_SIZE_UNIT, "$1$2") : "";
  if (SIZE.test(text4) || PERCENTAGE.test(text4) || FONT_SIZE_KEYWORD.test(text4)) {
    return text4;
  }
  return SIZE_FUNCTION.test(text4) && browserAccepts("font-size", text4) ? text4 : void 0;
}
var LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT = /* @__PURE__ */ new Set([
  "title_font_size",
  // Unset by default, so a layout drawing lanes can tell a rule nobody set from one set to 0.
  "day_separator_width",
  "progress_bar_width",
  "progress_bar_height",
  "height",
  "max_height",
  "axis_width"
]);
function isLengthValued(shippedDefault, key) {
  return isPixelLengthDefault(shippedDefault) || key !== void 0 && LENGTH_OPTIONS_WITHOUT_PIXEL_DEFAULT.has(key);
}
function isPixelLengthDefault(shippedDefault) {
  return typeof shippedDefault === "string" && /^-?\d+(?:\.\d+)?px$/.test(shippedDefault);
}
function bareNumber(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? `${value}` : void 0;
  }
  if (typeof value !== "string") {
    return void 0;
  }
  const trimmed = value.trim();
  return /^-?\d+(?:\.\d+)?$/.test(trimmed) ? trimmed : void 0;
}
function normalizeLengthOptions(config) {
  coerceLengthsAgainst(
    config,
    DEFAULT_CONFIG
  );
  return config;
}
function coerceLengthsAgainst(target, defaults, parent) {
  let changed = false;
  for (const key of Object.keys(target)) {
    const value = target[key];
    const shipped = defaults[key];
    const path = parent === void 0 ? key : `${parent}.${key}`;
    if (isPlainObject(value) && isPlainObject(shipped)) {
      const rebuilt = { ...value };
      if (coerceLengthsAgainst(rebuilt, shipped, path)) {
        target[key] = rebuilt;
        changed = true;
      }
      continue;
    }
    const coerced = coercePixelLengthAgainst(shipped, value, path);
    if (coerced !== value) {
      target[key] = coerced;
      changed = true;
    }
  }
  return changed;
}
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizeRules(value) {
  if (!Array.isArray(value)) return void 0;
  const rules = [];
  for (const item of value) {
    if (!isPlainObject(item)) continue;
    const { words, match, label, color } = item;
    if (typeof words !== "string" || words.trim() === "") continue;
    const mode = filterMatchOf(match);
    rules.push({
      words,
      ...mode !== "anywhere" && { match: mode },
      // An empty list is a label too: it draws none, so a rule can take the calendar's away.
      ...(typeof label === "string" && label.trim() !== "" || Array.isArray(label)) && {
        label
      },
      ...typeof color === "string" && color.trim() !== "" && { color: color.trim() }
    });
  }
  return rules.length > 0 ? rules : void 0;
}
function normalizeEntities(entities) {
  if (!Array.isArray(entities)) {
    return [];
  }
  return entities.map((item) => {
    if (typeof item === "string") {
      return {
        entity: item,
        color: void 0,
        accent_color: void 0,
        label_icon_color: void 0
      };
    }
    if (item && typeof item === "object" && item.entity) {
      return {
        entity: item.entity,
        // Trimmed, and blank or not a string at all is no name: a name that would draw as
        // nothing must not stand in for the one Home Assistant holds.
        name: typeof item.name === "string" && item.name.trim() !== "" ? item.name.trim() : void 0,
        // Only a boolean decides: anything else is unset, so the first block that does set it
        // wins (`configuredShowInLegend`).
        show_in_legend: typeof item.show_in_legend === "boolean" ? item.show_in_legend : void 0,
        // The same: only a boolean decides (`configuredHiddenByDefault`).
        hidden_by_default: typeof item.hidden_by_default === "boolean" ? item.hidden_by_default : void 0,
        // Trimmed, and blank or not a string is no lane: the entry draws into its calendar's.
        lane: typeof item.lane === "string" && item.lane.trim() !== "" ? item.lane.trim() : void 0,
        // The editor's legacy reading only (`rendering/editor/legacy-identities.ts`).
        belongs_to: typeof item.belongs_to === "string" && item.belongs_to.trim() !== "" ? item.belongs_to.trim() : void 0,
        // Stamped by `config/profiles.ts` › `flattenProfiles`, which wrote these entries.
        show_avatar: typeof item.show_avatar === "boolean" ? item.show_avatar : void 0,
        _ownerId: typeof item._ownerId === "string" ? item._ownerId : void 0,
        _lookFrom: typeof item._lookFrom === "string" ? item._lookFrom : void 0,
        label: item.label,
        // Unknown label types fall back to the legacy value-label behavior.
        label_type: isLabelType(item.label_type) ? item.label_type : void 0,
        color: item.color || void 0,
        accent_color: item.accent_color || void 0,
        label_icon_color: item.label_icon_color || void 0,
        // A length a picture can be drawn at, as a row's height is: a bare number is pixels,
        // and a percentage, a keyword or a negative size draws the picture as tall as the text,
        // as an unset size does, rather than at its own natural size.
        label_image_size: toValidRowHeight(item.label_image_size),
        // A number above 0, or a string that reads as one; anything else draws at the card's
        // size, as an unset scale does.
        text_scale: toValidNumber(item.text_scale, Number.MIN_VALUE),
        show_time: item.show_time,
        show_location: item.show_location,
        location_icon: item.location_icon || void 0,
        show_description: item.show_description,
        // A countdown setting the card would not read is no setting, so the card's applies, as
        // an unset one does: `show_countdown` takes a boolean or `once_per_day`, a limit a
        // number of days from 0, and each switch a boolean.
        show_countdown: typeof item.show_countdown === "boolean" || item.show_countdown === COUNTDOWN_ONCE_PER_DAY ? item.show_countdown : void 0,
        show_countdown_allday: typeof item.show_countdown_allday === "boolean" ? item.show_countdown_allday : void 0,
        countdown_max_days: toValidNumber(item.countdown_max_days, 0),
        countdown_exact_days: typeof item.countdown_exact_days === "boolean" ? item.countdown_exact_days : void 0,
        show_time_left: typeof item.show_time_left === "boolean" ? item.show_time_left : void 0,
        // Only a boolean decides; anything else follows the card, as an unset value does.
        show_weather: typeof item.show_weather === "boolean" ? item.show_weather : void 0,
        compact_events_to_show: toValidNumber(item.compact_events_to_show, 0),
        blocklist: item.blocklist,
        allowlist: item.allowlist,
        filter_field: item.filter_field,
        filter_match: item.filter_match,
        replace_field: item.replace_field,
        replace_pattern: item.replace_pattern,
        replace_with: item.replace_with,
        year_field: item.year_field,
        year_pattern: item.year_pattern,
        split_multiday_events: item.split_multiday_events,
        multiday_banners: item.multiday_banners,
        event_type: item.event_type,
        days_of_week: item.days_of_week,
        allday_expires_at: item.allday_expires_at,
        // Kept as written, a number included: `resolveStartWindow` reports what it cannot read.
        starts_after: item.starts_after,
        starts_before: item.starts_before,
        visibility: normalizeVisibility(item.visibility),
        // Only `true` makes an entry private; anything else shows its events as usual.
        private: item.private === true ? true : void 0,
        rules: normalizeRules(item.rules),
        // Stamps `events.ts` › `entryForTitle` puts on its copies; never read from YAML.
        _matchedRule: void 0,
        _baseEntry: void 0
      };
    }
    return null;
  }).filter(Boolean);
}
function readProfileConfig(raw) {
  if (Object.prototype.hasOwnProperty.call(raw, "_profiles")) {
    const rest = { ...raw };
    for (const key of ["entities", "todo_lists", "_profiles"]) delete rest[key];
    raw = rest;
  }
  const migration = migrate(raw);
  const flat = flattenProfiles(
    migration.config.profiles,
    migration.config.accent_color,
    toValidRowHeight,
    migration.config.duplicate_accent_color
  );
  return {
    config: { ...migration.config, entities: flat.entities, todo_lists: flat.todo_lists },
    profiles: flat.projection,
    migration
  };
}
function applyProfiles(config, profiles) {
  Object.assign(config, { _profiles: profiles });
}

// src/config/day-line.ts
var LINE_VIEWS = /* @__PURE__ */ new Set([
  "list",
  "column"
]);
var TINTED_LINE_GAP = "4px";
function dayLineValue(value) {
  return value === "auto" || value === true || value === false ? value : void 0;
}
function blockOf(raw, view) {
  const block = raw[view];
  return isConfigBlock(block) ? block : void 0;
}
function written(raw, view, key) {
  const own = blockOf(raw, view)?.[key];
  return own !== void 0 && own !== null || raw[key] !== void 0 && raw[key] !== null;
}
function writtenDayLine(raw, view) {
  return dayLineValue(blockOf(raw, view)?.day_line) ?? dayLineValue(raw.day_line) ?? "auto";
}
function drawsDayLine(raw, view, setup) {
  if (!LINE_VIEWS.has(view) || setup.kind === "none") return false;
  const value = writtenDayLine(raw, view);
  return value === "auto" ? setup.onCalendarDays : value;
}
function withDayLine(config, raw, view) {
  const list = view === "list";
  return {
    ...config,
    _dayLine: { anchorToday: list && !written(raw, view, "today_indicator_position") }
  };
}
function rootDefaults(raw, merged, setup = resolveTodoSetup(raw, merged)) {
  if (setup.kind === "none") return {};
  const unwritten = (key) => raw[key] === void 0 || raw[key] === null;
  const list = drawsDayLine(raw, "list", setup);
  return {
    ...list && unwritten("date_vertical_alignment") ? { date_vertical_alignment: "top" } : {},
    ...(list || drawsDayLine(raw, "column", setup)) && Number(merged.event_background_opacity) > 0 && unwritten("event_gap") ? { event_gap: TINTED_LINE_GAP } : {}
  };
}

// src/utils/entity-colors.ts
var ACCENT_TEXT_SENTINEL = "accent";

// src/utils/weather-position.ts
function readsWeatherAsBefore(config) {
  const weather = config?.weather;
  return weather !== null && typeof weather === "object" && !Array.isArray(weather) && !RESOLVED.has(weather) && !!weather.entity;
}
var RESOLVED = /* @__PURE__ */ new WeakSet();
function markResolvedWeather(weather) {
  RESOLVED.add(weather);
  return weather;
}
function weatherEntityOf(config) {
  if (readsWeatherAsBefore(config)) return config.weather.entity;
  const entity = config?.weather_entity;
  return typeof entity === "string" && entity.trim() !== "" ? entity : void 0;
}
function monthWeatherPosition(position) {
  if (position === "event" || position === "both") return "event";
  return "none";
}

// src/config/view.ts
var COLUMN_OVERRIDE_KEYS = [
  // The one override that reaches the load. Every view draws a prefix of a single load as
  // long as the longest view the card can show, so switching still never refetches; see
  // `loadedDaysToShow`.
  "days_to_show",
  "show_empty_days",
  // Read beside `show_empty_days`, and inert whenever that resolves on, so each view has to
  // be able to answer it for itself: column and grid ship empty days on, list ships them off.
  "show_empty_today",
  "empty_day_text",
  // Paired with `empty_day_text` deliberately. `VIEW_SCOPE` gives both the identical
  // `{list, column}` scope, so a column user overriding the placeholder's text and not its
  // color was an accident of sequence rather than a decision — the text key was added here
  // and the color key, written at the same time for the same feature, was not.
  "empty_day_color",
  "split_multiday_events",
  // Render-side filters; neither changes the Home Assistant request or cache key.
  "show_past_events",
  "filter_duplicates",
  "duplicate_accent_color",
  // Each layout may draw lanes or not: List as columns, Columns as rows, Grid as slices. Month
  // draws none (`MONTH_IGNORED_SHARED_KEYS`).
  "lanes",
  // The day line through a day's items, which List and Columns draw on a card with to-do lists;
  // Grid ignores it (`VIEW_SCOPE`), and Month draws none (`MONTH_IGNORED_SHARED_KEYS`).
  "day_line",
  "vertical_line_width",
  "event_spacing",
  "event_gap",
  "day_spacing",
  "additional_card_spacing",
  "height",
  "max_height",
  // The whole card's, which every layout reads, Month included, so a card that switches layouts
  // can keep one height while each layout may still set its own.
  "card_height",
  "card_max_height",
  "today_indicator",
  "today_indicator_size",
  "today_indicator_color",
  "weekday_font_size",
  "day_font_size",
  "show_month",
  "month_font_size",
  // Each view sets them on its own, as the sizes above: a wall grid can enlarge today while the
  // list a phone falls back to does not.
  "today_date_scale",
  "today_date_font_weight",
  "past_date_scale",
  "past_date_font_weight",
  "past_date_opacity",
  "event_background_opacity",
  "past_event_opacity",
  "event_color",
  "event_font_size",
  "show_countdown",
  "show_countdown_allday",
  "countdown_exact_days",
  "countdown_max_days",
  "show_time_left",
  "show_progress_bar",
  "show_now_indicator",
  "now_color",
  "progress_bar_color",
  "progress_bar_height",
  "progress_bar_width",
  "event_icon_vertical_alignment",
  "show_time",
  "show_labels",
  // Each view sets it on its own: a list row is usually wide enough for the time beside the
  // title, and a column near the default `min_day_width` almost never is.
  "time_position",
  "show_single_allday_time",
  "show_multiday_allday_time",
  "allday_badge",
  "allday_badge_style",
  "allday_badge_color",
  "time_two_digit_hours",
  "show_end_time",
  "show_duration",
  "time_color",
  "time_font_size",
  "time_icon_size",
  "time_max_lines",
  "show_location",
  "show_location_allday",
  "remove_location_country",
  "location_color",
  "location_font_size",
  "location_icon_size",
  "location_max_lines",
  "show_description",
  "show_description_allday",
  "title_max_lines",
  "scroll_long_titles",
  "description_max_lines",
  "description_color",
  "description_font_size",
  "description_icon_size",
  "show_week_numbers",
  "show_current_week_number",
  "week_number_font_size",
  "week_number_color",
  "week_number_background_color",
  "day_separator_width",
  "day_separator_color",
  "week_separator_width",
  "week_separator_color",
  "month_separator_width",
  "month_separator_color",
  // The line between two lanes, in List and Columns; Grid's slices draw none
  // (`VIEW_SCOPE`), and Month no lanes at all.
  "lane_separator_width",
  "lane_separator_color"
];
var COLUMN_ONLY_KEYS = [
  "day_header_gap",
  "day_header_separator_width",
  "day_header_separator_color",
  "min_day_width",
  "min_days_to_show",
  "min_days_fallback"
];
var TIME_GRID_OVERRIDE_KEYS = [
  ...COLUMN_OVERRIDE_KEYS,
  "multiday_banners",
  // How narrow a day's slice may be. Columns' lanes are rows, which no width decides.
  "min_lane_width"
];
var TIME_GRID_ONLY_KEYS = [
  "day_header_gap",
  "day_header_separator_width",
  "day_header_separator_color",
  "min_day_width",
  "min_days_to_show",
  "min_days_fallback",
  "start_time",
  "end_time",
  "slot_minutes",
  "weekend_background_color",
  "today_background_color",
  "hour_height",
  "show_now_line",
  "max_simultaneous_events",
  "overlap_layout",
  "allday_band_max_rows",
  "axis_width",
  "show_axis_labels",
  "axis_label_minutes",
  "hour_line_width",
  "hour_line_color",
  "allday_band_line_width",
  "allday_band_line_color"
];
var LIST_OVERRIDE_KEYS = [
  ...COLUMN_OVERRIDE_KEYS,
  "compact_days_to_show",
  "compact_events_to_show",
  "compact_events_complete_days",
  "compact_card_height",
  "compact_card_max_height",
  "event_order",
  "skip_first_events",
  "date_vertical_alignment",
  "today_indicator_position",
  "month_separator_label",
  "month_separator_label_color",
  "month_separator_label_font_size",
  // How narrow a lane's column may be, and what the list does once they no longer fit.
  "min_lane_width",
  "lanes_fallback"
];
var LIST_ONLY_KEYS = [];
var MONTH_IGNORED_SHARED_KEYS = [
  "height",
  "max_height",
  "days_to_show",
  "show_empty_days",
  "show_empty_today",
  "empty_day_text",
  "empty_day_color",
  "split_multiday_events",
  "show_multiday_allday_time",
  "day_spacing",
  "day_separator_width",
  "day_separator_color",
  "week_separator_width",
  "week_separator_color",
  "month_separator_width",
  "month_separator_color",
  "week_number_background_color",
  "today_date_scale",
  "past_date_scale",
  "today_indicator_size",
  "time_position",
  "time_icon_size",
  // A day a few lines tall, with no room to divide among lanes, and so no line between them.
  "lanes",
  "lane_separator_width",
  "lane_separator_color",
  // Its days' lines are pills in a cell or rows a day at a time, with no items to run a line through.
  "day_line",
  // Pinned (`MONTH_PINNED`): the description, the countdown, the progress bar, the all-day
  // badge, the line limits and the icons' alignment.
  "show_description",
  "show_description_allday",
  "description_font_size",
  "description_color",
  "description_icon_size",
  "description_max_lines",
  "show_countdown",
  "show_countdown_allday",
  "countdown_max_days",
  "countdown_exact_days",
  "show_time_left",
  "show_progress_bar",
  "progress_bar_color",
  "progress_bar_height",
  "progress_bar_width",
  "allday_badge",
  "allday_badge_style",
  "allday_badge_color",
  "title_max_lines",
  "time_max_lines",
  "location_max_lines",
  "event_icon_vertical_alignment"
];
var MONTH_PINNED = {
  show_description: false,
  show_description_allday: true,
  description_font_size: "12px",
  description_color: "var(--secondary-text-color)",
  description_icon_size: "14px",
  description_max_lines: 0,
  show_countdown: false,
  show_countdown_allday: true,
  countdown_max_days: void 0,
  countdown_exact_days: false,
  show_time_left: false,
  show_progress_bar: false,
  progress_bar_color: "var(--secondary-text-color)",
  progress_bar_height: "0.75em",
  progress_bar_width: void 0,
  allday_badge: "off",
  allday_badge_style: "subtle",
  allday_badge_color: "accent",
  title_max_lines: 0,
  time_max_lines: 0,
  location_max_lines: 0,
  event_icon_vertical_alignment: "top"
};
function withoutKeys(keys, excluded) {
  const left = new Set(excluded);
  return keys.filter((key) => !left.has(key));
}
var MONTH_OVERRIDE_KEYS = [
  ...withoutKeys(COLUMN_OVERRIDE_KEYS, MONTH_IGNORED_SHARED_KEYS),
  "multiday_banners"
];
var MONTH_ONLY_KEYS = [
  "narrow_card_height",
  "narrow_card_max_height",
  "min_day_width",
  "start",
  "weeks",
  "weekend_background_color",
  "today_background_color",
  "cell_event_font_size",
  "cell_time_font_size"
];
var COLUMN_DEFAULTS = {
  day_header_gap: "8px",
  day_header_separator_width: "0px",
  day_header_separator_color: "color-mix(in srgb, var(--primary-text-color) 18%, transparent)",
  // Chosen so three default columns fit inside a 500px Home Assistant section after
  // card padding, gutters and half the hysteresis band are included.
  min_day_width: 140,
  // Preserves the wholesale fallback unless a user explicitly opts into cramping.
  // Deliberately written bare rather than cast to `Types.ColumnMinDaysFallback`:
  // the surrounding `as const` already narrows it to the literal, so the cast bought
  // nothing, and `check:docs` reconciles this table by reading the source text --
  // an inline assertion there reads as a default of "'list' as Types..." and fails.
  min_days_fallback: "list"
};
var TIME_GRID_DEFAULTS = {
  day_header_gap: "8px",
  day_header_separator_width: "1px",
  day_header_separator_color: "color-mix(in srgb, var(--primary-text-color) 18%, transparent)",
  // A grid column carries positioned blocks rather than a full text list, so it can be
  // narrower than column view's 140px default. The width threshold also reserves the
  // time axis and the extra gap between that axis and the first day.
  min_day_width: 100,
  // A one-column grid is a useful day view with a now line, so grid sheds columns down to
  // one by default, with or without the date navigation. Column view sheds to one too, but only
  // where the card pages (`COLUMN_MIN_DAYS_DEFAULT`).
  min_days_to_show: 1,
  // Preserves the wholesale fallback unless a user explicitly opts into cramping.
  min_days_fallback: "list",
  start_time: "07:00",
  end_time: "22:00",
  slot_minutes: 60,
  weekend_background_color: "color-mix(in srgb, var(--primary-text-color) 4%, transparent)",
  today_background_color: "transparent",
  hour_height: "48px",
  show_now_line: true,
  max_simultaneous_events: 3,
  overlap_layout: "cascade",
  allday_band_max_rows: 3,
  axis_width: "max-content",
  show_axis_labels: true,
  axis_label_minutes: 60,
  hour_line_width: "1px",
  hour_line_color: "color-mix(in srgb, var(--divider-color) 75%, transparent)",
  allday_band_line_width: "2px",
  allday_band_line_color: "color-mix(in srgb, var(--divider-color) 75%, transparent)"
};
function normalizeColumnValue(key, value) {
  const fallback = COLUMN_DEFAULTS[key];
  if (typeof fallback === "number") {
    const parsed = typeof value === "number" ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
  if (key === "min_days_fallback") {
    return value === "cramp" || value === "list" ? value : fallback;
  }
  return String(coercePixelLengthAgainst(fallback, value, key));
}
function resolveColumnOption(config, key) {
  const overrides = blockValues(config, "column");
  if (overrides && hasOverride(overrides, key)) {
    return normalizeColumnValue(
      key,
      overrides[key]
    );
  }
  return COLUMN_DEFAULTS[key];
}
var AXIS_WIDTH_PX = /^(\d+(?:\.\d+)?)px$/i;
function normalizeAxisWidth(value) {
  const fallback = TIME_GRID_DEFAULTS.axis_width;
  const coerced = String(coercePixelLengthAgainst(fallback, value, "axis_width"));
  if (coerced === "max-content" || AXIS_WIDTH_PX.test(coerced)) {
    return { value: coerced, usedFallback: false };
  }
  return { value: fallback, usedFallback: true };
}
function normalizeTimeGridValue(key, value) {
  const fallback = TIME_GRID_DEFAULTS[key];
  if (key === "min_days_fallback") {
    return value === "cramp" || value === "list" ? value : fallback;
  }
  if (key === "overlap_layout") {
    return value === "cascade" || value === "columns" ? value : fallback;
  }
  if (typeof fallback === "boolean") {
    return typeof value === "boolean" ? value : fallback;
  }
  if (typeof fallback === "number") {
    const parsed = typeof value === "number" ? value : Number.parseFloat(String(value));
    if (key === "slot_minutes") {
      return [15, 20, 30, 60].includes(parsed) ? parsed : fallback;
    }
    if (key === "axis_label_minutes") {
      return [30, 60, 120, 180].includes(parsed) ? parsed : fallback;
    }
    if (key === "allday_band_max_rows" || key === "max_simultaneous_events") {
      return Number.isFinite(parsed) && parsed > 0 ? Math.max(1, Math.floor(parsed)) : fallback;
    }
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
  if (key === "start_time" || key === "end_time") {
    return typeof value === "string" || typeof value === "number" ? String(value) : "";
  }
  if (key === "weekend_background_color" || key === "today_background_color") {
    return typeof value === "string" ? value : fallback;
  }
  if (key === "axis_width") {
    return normalizeAxisWidth(value).value;
  }
  return String(coercePixelLengthAgainst(fallback, value, key));
}
function resolveTimeGridOption(config, key) {
  const overrides = blockValues(config, "grid");
  if (overrides && hasOverride(overrides, key)) {
    return normalizeTimeGridValue(
      key,
      overrides[key]
    );
  }
  return TIME_GRID_DEFAULTS[key];
}
var MONTH_ROWS = 6;
var MONTH_DAYS = MONTH_ROWS * 7;
var MONTH_DEFAULTS = {
  min_day_width: 80,
  start: "month",
  weeks: MONTH_ROWS,
  weekend_background_color: TIME_GRID_DEFAULTS.weekend_background_color,
  today_background_color: TIME_GRID_DEFAULTS.today_background_color,
  cell_event_font_size: "12px",
  cell_time_font_size: "10px"
};
function normalizeMonthValue(key, value) {
  const fallback = MONTH_DEFAULTS[key];
  if (key === "start") {
    return value === "week" ? "week" : "month";
  }
  if (key === "weeks") {
    const parsed = typeof value === "number" ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed) ? Math.min(MONTH_ROWS, Math.max(1, Math.round(parsed))) : MONTH_DEFAULTS.weeks;
  }
  if (typeof fallback === "number") {
    const parsed = typeof value === "number" ? value : Number.parseFloat(String(value));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
  if (key === "cell_event_font_size" || key === "cell_time_font_size") {
    return toValidFontSize(value) ?? fallback;
  }
  if (key === "weekend_background_color" || key === "today_background_color") {
    return typeof value === "string" ? value : fallback;
  }
  return String(coercePixelLengthAgainst(fallback, value, key));
}
function resolveMonthOption(config, key) {
  const overrides = blockValues(config, "month");
  if (overrides && hasOverride(overrides, key)) {
    return normalizeMonthValue(
      key,
      overrides[key]
    );
  }
  return MONTH_DEFAULTS[key];
}
function resolveCardSize(config, view, form = "wide") {
  const wide = {
    height: toValidCardHeight(resolveViewOption(config, "card_height", view)) ?? "auto",
    max: toValidCardMaxHeight(resolveViewOption(config, "card_max_height", view)) ?? "none"
  };
  if (view !== "month" || form === "wide") return wide;
  const overrides = blockValues(config, "month");
  const own = (key, valid) => overrides && hasOverride(overrides, key) ? valid(overrides[key]) : void 0;
  return {
    height: own("narrow_card_height", toValidCardHeight) ?? wide.height,
    max: own("narrow_card_max_height", toValidCardMaxHeight) ?? wide.max
  };
}
function resolveCompactCardSize(config) {
  const card = resolveCardSize(config, "list");
  const list = resolveEffectiveConfig(config, "list");
  const own = (key, valid) => valid(list[key]) ?? valid(config[key]);
  return {
    height: own("compact_card_height", toValidCardHeight) ?? card.height,
    max: own("compact_card_max_height", toValidCardMaxHeight) ?? card.max
  };
}
var ABSOLUTE_FONT_SIZE_PX = /* @__PURE__ */ new Map([
  ["xx-small", 16 * 3 / 5],
  ["x-small", 16 * 3 / 4],
  ["small", 16 * 8 / 9],
  ["medium", 16],
  ["large", 16 * 6 / 5],
  ["x-large", 16 * 3 / 2],
  ["xx-large", 16 * 2],
  ["xxx-large", 16 * 3]
]);
var RELATIVE_FONT_SIZE_STEP = /* @__PURE__ */ new Map([
  ["larger", 1.2],
  ["smaller", 1 / 1.2],
  ["math", 1],
  ["inherit", 1],
  ["unset", 1],
  ["revert", 1],
  ["revert-layer", 1]
]);
var KEYWORD_IN_VALUE = /* @__PURE__ */ new RegExp(
  `(^|[^\\w-])(${[...ABSOLUTE_FONT_SIZE_PX.keys(), ...RELATIVE_FONT_SIZE_STEP.keys(), "initial"].join("|")})(?![\\w-])`,
  "gi"
);
var RENDERED_KEYWORD_PX = /* @__PURE__ */ new Map([
  ["xx-small", 9],
  ["x-small", 10],
  ["small", 13],
  ["medium", 16],
  ["initial", 16],
  ["large", 18],
  ["x-large", 24],
  ["xx-large", 32],
  ["xxx-large", 48]
]);
var RENDERED_KEYWORD_IN_VALUE = /* @__PURE__ */ new RegExp(
  `(^|[^\\w-])(${[...RENDERED_KEYWORD_PX.keys()].join("|")})(?![\\w-])`,
  "gi"
);
var SCALED_UNITS = /* @__PURE__ */ new Set([
  "px",
  "cm",
  "mm",
  "q",
  "in",
  "pt",
  "pc",
  "rem",
  "rex",
  "rch",
  "rcap",
  "ric",
  "rlh",
  ...["vw", "vh", "vi", "vb", "vmin", "vmax"].flatMap((unit) => [
    unit,
    `s${unit}`,
    `l${unit}`,
    `d${unit}`
  ]),
  "cqw",
  "cqh",
  "cqi",
  "cqb",
  "cqmin",
  "cqmax"
]);
function hasOverride(overrides, key) {
  return Object.prototype.hasOwnProperty.call(overrides, key) && !inheritsInView(key, overrides[key]);
}
function inheritsInView(key, value) {
  if (value === void 0) return true;
  if (key === "past_event_opacity" || key === "past_date_opacity") {
    return toValidPercentage(value) === void 0;
  }
  if (key === "today_date_scale" || key === "past_date_scale" || key === "min_lane_width") {
    return toValidNumber(value, Number.MIN_VALUE) === void 0;
  }
  if (key === "today_date_font_weight" || key === "past_date_font_weight") {
    return toFontWeightCss(value) === void 0;
  }
  if (key === "countdown_max_days") return toValidNumber(value, 0) === void 0;
  if (key === "now_color") return typeof value !== "string" || value.trim() === "";
  return false;
}
var COLUMN_DEFAULT_OVERRIDES = {
  show_empty_days: true,
  split_multiday_events: true
};
var TIME_GRID_DEFAULT_OVERRIDES = {
  day_separator_width: "1px",
  day_separator_color: "color-mix(in srgb, var(--divider-color) 75%, transparent)",
  day_spacing: "1px",
  description_color: ACCENT_TEXT_SENTINEL,
  event_background_opacity: 20,
  event_color: ACCENT_TEXT_SENTINEL,
  event_font_size: "12px",
  location_color: ACCENT_TEXT_SENTINEL,
  progress_bar_color: ACCENT_TEXT_SENTINEL,
  time_color: ACCENT_TEXT_SENTINEL,
  progress_bar_width: "100%",
  show_empty_days: true,
  show_location: false,
  show_past_events: true,
  // A day's slice of the hours carries positioned blocks rather than a full text list, so it can
  // be far narrower than a list's lane: four lanes keep seven days on a 1,207px card.
  min_lane_width: 40
};
var MONTH_DEFAULT_OVERRIDES = {
  day_font_size: "16px",
  weekday_font_size: "16px",
  week_number_font_size: "13.5px",
  month_font_size: "16px",
  vertical_line_width: "3px",
  event_gap: "6px",
  show_past_events: true
};
var VIEW_BLOCKS = {
  list: {
    blockKey: "list",
    overrideKeys: LIST_OVERRIDE_KEYS,
    onlyKeys: LIST_ONLY_KEYS,
    onlyDefaults: {},
    // Empty by definition, not by omission. A divergent default is a view disagreeing
    // with the shipped card-level value, and the card-level values *are* list's — every
    // `DEFAULT_CONFIG` entry was written for the only view that existed when it landed.
    defaultOverrides: {}
  },
  column: {
    blockKey: "column",
    overrideKeys: COLUMN_OVERRIDE_KEYS,
    onlyKeys: COLUMN_ONLY_KEYS,
    onlyDefaults: COLUMN_DEFAULTS,
    defaultOverrides: COLUMN_DEFAULT_OVERRIDES
  },
  grid: {
    blockKey: "time_grid",
    overrideKeys: TIME_GRID_OVERRIDE_KEYS,
    onlyKeys: TIME_GRID_ONLY_KEYS,
    onlyDefaults: TIME_GRID_DEFAULTS,
    defaultOverrides: TIME_GRID_DEFAULT_OVERRIDES
  },
  month: {
    blockKey: "month",
    overrideKeys: MONTH_OVERRIDE_KEYS,
    onlyKeys: MONTH_ONLY_KEYS,
    onlyDefaults: MONTH_DEFAULTS,
    defaultOverrides: MONTH_DEFAULT_OVERRIDES,
    pinned: MONTH_PINNED
  }
};
var OVERRIDE_BLOCK_BY_VIEW = Object.fromEntries(
  Object.entries(VIEW_BLOCKS).map(([view, block]) => [view, block.blockKey])
);
var BLOCK_ONLY_KEYS = new Set(
  Object.values(VIEW_BLOCKS).flatMap((block) => block.onlyKeys)
);
function blockValues(config, view) {
  const block = VIEW_BLOCKS[view];
  if (!block) {
    return void 0;
  }
  const values = config[block.blockKey];
  return values && typeof values === "object" ? values : void 0;
}
function resolveViewOption(config, key, effectiveView) {
  return resolveEffectiveConfig(config, effectiveView)[key];
}
function resolveEffectiveConfig(config, effectiveView) {
  return effectiveConfigs(config, effectiveView);
}
function viewLayer(block, overrides, own = {}) {
  const layer = { ...block.defaultOverrides };
  if (overrides) {
    for (const key of block.overrideKeys) {
      const typedKey = key;
      if (hasOverride(overrides, typedKey)) {
        layer[key] = coercePixelLength(key, overrides[typedKey]);
      }
    }
  }
  Object.assign(layer, own);
  if (block.pinned) Object.assign(layer, block.pinned);
  return layer;
}
function computeEffectiveConfig(config, effectiveView) {
  const block = VIEW_BLOCKS[effectiveView];
  if (!block) {
    return config;
  }
  const weather = resolveViewWeather(config, effectiveView);
  const applied = viewLayer(
    block,
    blockValues(config, effectiveView),
    weather !== config.weather ? { weather } : {}
  );
  return Object.keys(applied).length === 0 ? config : normalizeNumericOptions({ ...config, ...applied });
}
var effectiveConfigs = memoizeByIdentity(computeEffectiveConfig);
var LAYOUT_WEATHER_BASE = {
  date: DEFAULT_CONFIG.weather?.date,
  event: DEFAULT_CONFIG.weather?.event,
  position: "none"
};
var viewWeathers = /* @__PURE__ */ new WeakMap();
function resolveViewWeather(config, view) {
  if (readsWeatherAsBefore(config)) return config.weather;
  const entity = weatherEntityOf(config);
  if (entity === void 0) return config.weather;
  const own = blockValues(config, view)?.weather;
  return remembered(
    config,
    view,
    [config.weather, own, entity],
    () => markResolvedWeather(layoutWeatherOf(own, view, entity))
  );
}
function layoutWeatherOf(own, view, entity) {
  const written2 = isConfigBlock(own) ? { ...own } : {};
  delete written2.entity;
  const presentation = mergeConfig(
    LAYOUT_WEATHER_BASE,
    written2
  );
  const positionWritten = presentation.position;
  const stated = typeof positionWritten === "string" && positionWritten !== "" ? presentation.position : "none";
  const position = view === "month" ? monthWeatherPosition(stated) : stated;
  return normalizeLengthOptions({
    weather: { ...presentation, position, entity }
  }).weather;
}
function drawnViewWeather(config, view) {
  const weather = resolveViewWeather(config, view);
  if (view !== "month" || !readsWeatherAsBefore(config)) return weather;
  return remembered(config, "month-drawn", [weather], () => ({ ...weather, position: "none" }));
}
function remembered(config, key, inputs, resolve) {
  const known = viewWeathers.get(config)?.get(key);
  if (known && known.inputs.every((input, index) => input === inputs[index])) {
    return known.weather;
  }
  const weather = resolve();
  const byKey = viewWeathers.get(config) ?? /* @__PURE__ */ new Map();
  byKey.set(key, { inputs, weather });
  viewWeathers.set(config, byKey);
  return weather;
}
function validateView(config) {
  const view = config.view;
  if (VIEWS.includes(view)) {
    return;
  }
  const expected = VIEWS.map((name) => `"${name}"`).join(" or ");
  warn(
    `Ignoring "view: ${JSON.stringify(view)}": not a recognized view. Expected ${expected}. Falling back to "list".`
  );
  config.view = "list";
}
var GRID_AXIS_PADDING_START_PX = 4;
var GRID_AXIS_PADDING_END_PX = 8;
var GRID_AXIS_PADDING_PX = GRID_AXIS_PADDING_START_PX + GRID_AXIS_PADDING_END_PX;
function sanitizeGutter(value) {
  return value.trim().startsWith("-") ? DEFAULT_CONFIG.day_spacing : value;
}
function parsePixelLength(value, fallback) {
  const match = AXIS_WIDTH_PX.exec(value.trim());
  return match ? Number.parseFloat(match[1]) : fallback;
}
function parsePx(value, fallback) {
  return parsePixelLength(sanitizeGutter(value), fallback);
}
var DEFAULT_DAY_GAP_PX = parsePx(DEFAULT_CONFIG.day_spacing, 10);
var GRID_AXIS_BASE_FONT_PX = parsePixelLength(DEFAULT_CONFIG.time_font_size, 12);
var LANE_DATE_COLUMN_ROOM_PX = 16 + Math.max(0, 8 - (UI.LANE_GAP - 1) / 2) + UI.LANE_GAP;
var LIST_DAY_FONT_PX = parsePixelLength(DEFAULT_CONFIG.day_font_size, 26);
var LANE_EVENT_FONT_PX = parsePixelLength(DEFAULT_CONFIG.event_font_size, 14);
var LANE_RULE_WIDTH_PX = parsePixelLength(DEFAULT_CONFIG.lane_separator_width, 1);
var LANE_BAR_WIDTH_PX = parsePixelLength(DEFAULT_CONFIG.vertical_line_width, 2);
function monthStartsAtWeek(config) {
  return resolveMonthOption(config, "start") === "week";
}
function monthWeekRows(config) {
  return monthStartsAtWeek(config) ? resolveMonthOption(config, "weeks") : MONTH_ROWS;
}

// src/interaction/event-action-kind.ts
function eventActionKind(action) {
  const name = action?.action;
  if (typeof name !== "string" || name === "" || name === "none") return "none";
  if (name === EVENT_DETAILS_ACTION) return "details";
  if (CARD_ACTION_VALUES.includes(name)) return "none";
  return "forward";
}

// src/interaction/day-actions.ts
function dayActionKind(action) {
  if (action?.action === ADD_EVENT_ACTION) return "add";
  return eventActionKind(action) === "forward" ? "forward" : "none";
}

// src/config/overlay.ts
var OVERLAY_ASSUMES = {
  day_tap_action: { action: ADD_EVENT_ACTION }
};
var OVERLAY_DEFAULTS = {
  view: "grid",
  days_to_show: 7,
  toolbar: {
    show: true,
    navigation: true,
    view_switcher: true,
    view_switcher_layouts: [...VIEWS]
  }
};
var SIZE_OPTIONS = [
  "height",
  "max_height",
  "card_height",
  "card_max_height",
  "narrow_card_height",
  "narrow_card_max_height",
  "compact_card_height",
  "compact_card_max_height"
];
var COMPACT_OPTIONS = [
  "compact_days_to_show",
  "compact_events_to_show",
  "compact_events_complete_days"
];
var DAY_COUNT_OPTIONS = ["days_to_show"];
var PRESS_ACTIONS = {
  event_tap_action: (action) => eventActionKind(action) !== "none",
  event_hold_action: (action) => eventActionKind(action) !== "none",
  day_tap_action: (action) => dayActionKind(action) !== "none"
};
function pressActionReaches(option, value) {
  if (!hasOwn(PRESS_ACTIONS, option)) return void 0;
  return PRESS_ACTIONS[option](value ?? null);
}
var LAYOUT_BLOCK_KEYS = Object.values(VIEW_BLOCKS).map(
  (block) => block.blockKey
);
function withoutOptions(config, options) {
  const copy = { ...config };
  for (const option of options) delete copy[option];
  for (const blockKey of LAYOUT_BLOCK_KEYS) {
    const block = copy[blockKey];
    if (!isConfigBlock(block)) continue;
    const kept = { ...block };
    for (const option of options) delete kept[option];
    copy[blockKey] = kept;
  }
  return copy;
}
function opensOverlay(action) {
  return isConfigBlock(action) && action.action === OVERLAY_ACTION;
}
function withoutOverlayAction(config) {
  for (const key of ["tap_action", "hold_action"]) {
    if (opensOverlay(config[key])) config[key] = { action: "none" };
  }
  const toolbar = config.toolbar;
  if (!isConfigBlock(toolbar)) return;
  config.toolbar = {
    ...toolbar,
    overlay: false,
    ...Array.isArray(toolbar.buttons) && {
      buttons: toolbar.buttons.filter(
        (button) => !(isConfigBlock(button) && opensOverlay(button.tap_action))
      )
    }
  };
}
function overlayConfig(raw) {
  const base = withoutOptions(raw, [
    ...SIZE_OPTIONS,
    ...COMPACT_OPTIONS,
    ...DAY_COUNT_OPTIONS
  ]);
  delete base.overlay;
  for (const key of HA_CARD_KEYS) delete base[key];
  for (const key of Object.keys(PRESS_ACTIONS)) {
    if (pressActionReaches(key, base[key]) === false) delete base[key];
  }
  const own = isConfigBlock(raw.overlay) ? withoutOptions(raw.overlay, SIZE_OPTIONS) : {};
  delete own.size;
  delete own.identities;
  delete own.profiles;
  if (Array.isArray(base.profiles)) {
    delete base.entities;
    delete base.todo_lists;
    delete own.todo_lists;
    base.profiles = keptColors(base.profiles, base, own);
    if (own.entities !== void 0) {
      base.profiles = overlayProfiles(base.profiles, own.entities);
      delete own.entities;
    }
  }
  const merged = mergeConfig(
    mergeConfig(mergeConfig(OVERLAY_ASSUMES, base), OVERLAY_DEFAULTS),
    own
  );
  delete merged.overlay;
  withoutOverlayAction(merged);
  return merged;
}
function keptColors(profiles, card, full) {
  const text4 = (value) => typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
  const blocks = profiles.filter(isConfigBlock);
  const read2 = readProfiles(blocks);
  const colors = profileColors(read2, card.accent_color, card.duplicate_accent_color);
  const accent = text4(card.accent_color) ?? DEFAULT_ACCENT_COLOR;
  const fullAccent = Object.prototype.hasOwnProperty.call(full, "accent_color") ? text4(full.accent_color) ?? DEFAULT_ACCENT_COLOR : accent;
  return blocks.map((block, at2) => {
    const color = colors.get(read2[at2].profile.id);
    if (color === void 0) return block;
    const own = color === accent && color !== "home-assistant" ? fullAccent : color;
    return { ...block, id: read2[at2].profile.id, color: own };
  });
}
function overlaySize(config) {
  const size = isConfigBlock(config.overlay) ? config.overlay.size : void 0;
  return size === "screen" ? "screen" : "panel";
}

// src/utils/month-day.ts
var rowsConfigs = [
  /* @__PURE__ */ new WeakMap(),
  /* @__PURE__ */ new WeakMap()
];
function monthRowsConfig(config, oneLine = false) {
  const cache = rowsConfigs[oneLine ? 1 : 0];
  const known = cache.get(config);
  if (known) return known;
  const rows = oneLine ? {
    ...config,
    time_position: "title",
    // Scrolling keeps a title to one line already, and wins over the limit.
    title_max_lines: config.scroll_long_titles ? config.title_max_lines : 1,
    time_max_lines: 1,
    location_max_lines: 1,
    description_max_lines: 1,
    weather: {
      ...config.weather,
      event: { ...config.weather?.event, max_lines: 1 }
    }
  } : { ...config, time_position: "title" };
  cache.set(config, rows);
  cache.set(rows, rows);
  return rows;
}

// src/utils/view-choice.ts
var VIEW_CHOICE_STORAGE_KEY = "calendar_card_pro_view_choice";
var STORAGE_VERSION = 1;
var MAX_VIEW_CHOICES = 50;
function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => item === void 0 ? "null" : canonicalJson(item)).join(",")}]`;
  }
  if (isConfigBlock(value)) {
    const members = Object.keys(value).filter((key) => value[key] !== void 0).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${members.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
function configFingerprint(config) {
  const text4 = canonicalJson(config);
  return `${hashString(text4)}${text4.length.toString(36)}`;
}
function deviceStorage() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
function isView(value) {
  return VIEWS.some((view) => view === value);
}
function hiddenIds(value) {
  if (!Array.isArray(value)) return void 0;
  return [...new Set(value.filter((id) => typeof id === "string" && id !== ""))];
}
function readText(storage) {
  if (!storage) return void 0;
  try {
    return storage.getItem(VIEW_CHOICE_STORAGE_KEY);
  } catch {
    return void 0;
  }
}
function parseAll(text4) {
  if (text4 === null || text4 === void 0) return {};
  let parsed;
  try {
    parsed = JSON.parse(text4);
  } catch {
    return {};
  }
  if (!isConfigBlock(parsed) || parsed.version !== STORAGE_VERSION) return {};
  if (!isConfigBlock(parsed.choices)) return {};
  const valid = {};
  for (const [fingerprint2, entry] of Object.entries(parsed.choices)) {
    if (!isConfigBlock(entry) || typeof entry.at !== "number") continue;
    const view = isView(entry.view) ? entry.view : void 0;
    const hidden = hiddenIds(entry.hidden);
    const only = typeof entry.only === "string" && entry.only !== "" ? entry.only : void 0;
    if (view === void 0 && hidden === void 0 && only === void 0) continue;
    valid[fingerprint2] = {
      ...view !== void 0 ? { view } : {},
      ...hidden !== void 0 ? { hidden } : {},
      ...only !== void 0 ? { only } : {},
      at: entry.at
    };
  }
  return valid;
}
function readAll(storage) {
  return parseAll(readText(storage));
}
function writeAll(storage, choices) {
  if (!storage) return false;
  const kept = Object.entries(choices).sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_VIEW_CHOICES);
  try {
    if (kept.length === 0) {
      storage.removeItem(VIEW_CHOICE_STORAGE_KEY);
      return true;
    }
    const payload = { version: STORAGE_VERSION, choices: Object.fromEntries(kept) };
    storage.setItem(VIEW_CHOICE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
function updateChoice(fingerprint2, patch, storage, now) {
  const choices = readAll(storage);
  const previous = choices[fingerprint2];
  const next = { ...previous, ...patch, at: now };
  if (next.view === void 0) delete next.view;
  if (next.hidden === void 0) delete next.hidden;
  if (next.only === void 0) delete next.only;
  if (next.view === void 0 && next.hidden === void 0 && next.only === void 0) {
    if (!previous) return storage !== null;
    delete choices[fingerprint2];
  } else {
    choices[fingerprint2] = next;
  }
  return writeAll(storage, choices);
}
function readViewChoice(fingerprint2, storage = deviceStorage()) {
  return readAll(storage)[fingerprint2]?.view;
}
function writeViewChoice(fingerprint2, view, storage = deviceStorage(), now = Date.now()) {
  updateChoice(fingerprint2, { view }, storage, now);
}
function readHiddenCalendars(fingerprint2, storage = deviceStorage(), start = []) {
  return readAll(storage)[fingerprint2]?.hidden ?? [...start];
}
function writeHiddenCalendars(fingerprint2, hidden, storage = deviceStorage(), now = Date.now()) {
  return updateChoice(fingerprint2, { hidden: hiddenIds(hidden) }, storage, now);
}
function readOnlyChoice(fingerprint2, storage = deviceStorage()) {
  return readAll(storage)[fingerprint2]?.only;
}
function writeOnlyChoice(fingerprint2, only, storage = deviceStorage(), now = Date.now()) {
  return updateChoice(fingerprint2, { only }, storage, now);
}
function forgetChoice(fingerprint2, storage = deviceStorage()) {
  const choices = readAll(storage);
  if (!Object.prototype.hasOwnProperty.call(choices, fingerprint2)) return storage !== null;
  delete choices[fingerprint2];
  return writeAll(storage, choices);
}
function importChoice(from, to, successors, storage = deviceStorage(), now = Date.now()) {
  if (from === to) return false;
  const choices = readAll(storage);
  const old = choices[from];
  if (old === void 0) return false;
  delete choices[from];
  if (Object.prototype.hasOwnProperty.call(choices, to)) {
    writeAll(storage, choices);
    return false;
  }
  const next = { at: now };
  if (old.view !== void 0) next.view = old.view;
  if (old.hidden !== void 0) {
    next.hidden = [...new Set(old.hidden.flatMap((key) => [...successors[key] ?? [], key]))];
  }
  if (old.only !== void 0) {
    const after = successors[old.only];
    const only = after === void 0 ? old.only : after.length === 1 ? after[0] : void 0;
    if (only !== void 0) next.only = only;
  }
  if (next.view === void 0 && next.hidden === void 0 && next.only === void 0) {
    writeAll(storage, choices);
    return false;
  }
  choices[to] = next;
  return writeAll(storage, choices);
}

// src/utils/todo-choice.ts
var TODO_CHOICE_STORAGE_KEY = "calendar_card_pro_todo_choice";
var WIDTH_STORAGE_KEY = "calendar_card_pro_sidebar_width";
var MAX_TODO_CHOICES = 50;
var EAGER = {
  surface: (value) => value === "calendar" || value === "todos",
  sidebarOpen: (value) => typeof value === "boolean",
  hiddenLists: (value) => Array.isArray(value) && value.every((id) => typeof id === "string")
};
function readEntries(storage, storageKey) {
  try {
    const text4 = storage?.getItem(storageKey);
    if (text4 === null) return {};
    const parsed = JSON.parse(text4);
    return parsed.version === 1 && typeof parsed.choices === "object" && parsed.choices ? parsed.choices : void 0;
  } catch {
    return void 0;
  }
}
function readTodoChoice(fingerprint2, storage = deviceStorage(), members = EAGER) {
  const entry = readEntries(storage, TODO_CHOICE_STORAGE_KEY)?.[fingerprint2] ?? {};
  return Object.fromEntries(
    Object.entries(entry).filter(([key, value]) => members[key]?.(value))
  );
}
function writeTodoChoice(fingerprint2, patch, storage = deviceStorage(), now = Date.now()) {
  return writeChoice(fingerprint2, patch, storage, now, TODO_CHOICE_STORAGE_KEY);
}
function importTodoChoice(from, to, successors, storage = deviceStorage(), now = Date.now()) {
  const carry = (fromKey, toKey, storageKey, map) => {
    if (fromKey === toKey) return;
    const entries = readEntries(storage, storageKey);
    const old = entries?.[fromKey];
    if (!entries || !old) return;
    writeChoice(fromKey, null, storage, now, storageKey);
    if (Object.prototype.hasOwnProperty.call(entries, toKey)) return;
    const entry = { ...old };
    delete entry.at;
    if (map && Array.isArray(old.hiddenLists)) {
      entry.hiddenLists = [
        ...new Set(
          old.hiddenLists.filter((id) => typeof id === "string").flatMap((id) => [...successors[id] ?? [], id])
        )
      ];
    }
    writeChoice(toKey, entry, storage, now, storageKey);
  };
  carry(from.fingerprint, to.fingerprint, TODO_CHOICE_STORAGE_KEY, true);
  if (from.widthKey !== void 0 && to.widthKey !== void 0) {
    carry(from.widthKey, to.widthKey, WIDTH_STORAGE_KEY, false);
  }
}
function readSidebarWidth(key, storage = deviceStorage()) {
  const width = readEntries(storage, WIDTH_STORAGE_KEY)?.[key]?.sidebarWidth;
  return typeof width === "number" && fixedSidebarWidth(width) === width ? width : void 0;
}
function writeSidebarWidth(key, width, storage = deviceStorage()) {
  return writeChoice(key, { sidebarWidth: width }, storage, Date.now(), WIDTH_STORAGE_KEY);
}
function writeChoice(fingerprint2, patch, storage, now, storageKey) {
  const entries = readEntries(storage, storageKey);
  if (!entries || !storage) return false;
  const entry = { ...entries[fingerprint2], ...patch, at: now };
  for (const key of Object.keys(entry)) if (entry[key] === void 0) delete entry[key];
  if (patch && Object.keys(entry).length > 1) entries[fingerprint2] = entry;
  else delete entries[fingerprint2];
  const kept = Object.entries(entries).sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_TODO_CHOICES);
  try {
    if (kept.length === 0) storage.removeItem(storageKey);
    else {
      storage.setItem(
        storageKey,
        JSON.stringify({ version: 1, choices: Object.fromEntries(kept) })
      );
    }
    return true;
  } catch {
    return false;
  }
}

// reader-entry.mjs
var LAYOUTS = VIEWS;
var has = (block, key) => Object.prototype.hasOwnProperty.call(block, key);
var ANSWERED_ELSEWHERE = /* @__PURE__ */ new Set([
  ...VIEWS.map((view) => VIEW_BLOCKS[view].blockKey),
  "config_version",
  "view",
  "overlay",
  "entities",
  "profiles",
  "_profiles",
  "identities",
  "todo_lists",
  "todos",
  "toolbar",
  "weather",
  "weather_entity",
  PICKER_CALENDAR_KEY,
  ...Object.keys(DEPRECATED_CONFIG_MAP)
]);
var OPTIONS = Object.fromEntries(
  VIEWS.map((view) => {
    const { overrideKeys, onlyKeys, pinned } = VIEW_BLOCKS[view];
    const keys = [...overrideKeys, ...onlyKeys, ...Object.keys(pinned ?? {})];
    return [view, [...new Set(keys)].filter((key) => !["weather", "start", "weeks"].includes(key))];
  })
);
var DAY_LIST_OPTIONS = OPTIONS.month.filter(
  (option) => !VIEW_BLOCKS.month.onlyKeys.includes(option)
);
var DEFAULTS = DEFAULT_CONFIG;
var validNumber = toValidNumber;
var LAYOUT_DEFAULTS = Object.fromEntries(
  VIEWS.map((view) => [view, { ...VIEW_BLOCKS[view].defaultOverrides }])
);
function configure(config, frame, search = "") {
  const read2 = readProfileConfig(config);
  const raw = read2.config;
  const merged = mergeConfig(DEFAULT_CONFIG, raw);
  if (isUrlAnchored(merged.start_date)) {
    merged.start_date = resolveUrlStartDate(merged.start_date, search).startDate;
  }
  merged.entities = normalizeEntities(merged.entities);
  applyProfiles(merged, read2.profiles);
  const todos = resolveTodoSetup(raw, merged, frame);
  if (frame?.todos && !VIEWS.includes(merged.view)) merged.view = "grid";
  if (todos.kind !== "none" && merged.view === "todos") merged.view = todos.returnLayout;
  normalizeNumericOptions(merged);
  Object.assign(merged, rootDefaults(raw, merged, todos));
  if (todos.kind === "mixed" && todos.onCalendarDays) {
    merged._todoDays = {
      dayLine: {
        list: drawsDayLine(raw, "list", todos),
        column: drawsDayLine(raw, "column", todos)
      },
      scale: frame?.todos?.lists ? calendarDayScale(frame.todos.lists, merged.entities, true) : calendarDayScale(merged.todo_lists, merged.entities)
    };
  }
  normalizeLengthOptions(merged);
  validateView(merged);
  return { merged, todos, raw, migration: read2.migration };
}
function fullSize({ merged, todos, raw }) {
  const config = overlayConfig(raw);
  if (todos.kind === "none") return { config, frame: { hidden: [] } };
  const own = isConfigBlock(raw.overlay) && isConfigBlock(raw.overlay.toolbar);
  const written2 = own ? raw.overlay.toolbar.view_switcher_layouts : void 0;
  const authored = Array.isArray(written2) ? written2 : void 0;
  if ("todos" in raw) config.todos = raw.todos;
  else delete config.todos;
  const reachable = todos.kind === "todo-only" || (authored ? authored.includes("todos") : fullSizeReachable(merged, todos));
  const setup = { ...todos, startsOnTodos: false, rawSwitcher: authored, reachable };
  return { config, frame: { hidden: [], todos: { setup, surface: "calendar", hiddenLists: [] } } };
}
function drawnWeather(merged, view) {
  const weather = drawnViewWeather(merged, view);
  if (!weather?.entity) return "none";
  const position = weather.position || "date";
  return position === "none" ? "none" : { ...weather, position };
}
function layoutOptions(merged, raw, todos, view) {
  const effective = resolveEffectiveConfig(merged, view);
  const only = {
    column: resolveColumnOption,
    grid: resolveTimeGridOption,
    month: resolveMonthOption
  }[view];
  const options = {};
  for (const key of OPTIONS[view]) {
    options[key] = VIEW_BLOCKS[view].onlyKeys.includes(key) ? only(merged, key) : effective[key];
  }
  if (view === "month") {
    const narrow = resolveCardSize(merged, "month", "narrow");
    options.narrow_card_height = narrow.height;
    options.narrow_card_max_height = narrow.max;
  }
  if (view === "list") {
    const compact = resolveCompactCardSize(merged);
    options.compact_card_height = compact.height;
    options.compact_card_max_height = compact.max;
  }
  if (view === "list" || view === "column") {
    options["day line drawn"] = drawsDayLine(raw, view, todos);
    options["today indicator anchored"] = options["day line drawn"] && withDayLine(merged, raw, view)._dayLine.anchorToday === true;
  }
  return options;
}
function surface({ merged, todos, raw }) {
  const toolbar = resolveToolbar(merged);
  const { switcherViews, ...controls } = toolbar;
  const todoSettings = todos.kind !== "none" && isConfigBlock(merged.todos) ? { ...merged.todos } : {};
  delete todoSettings.view_in;
  const startsOnTodos = todos.kind === "todo-only" || todos.startsOnTodos;
  const options = Object.fromEntries(
    VIEWS.map((view) => [view, layoutOptions(merged, raw, todos, view)])
  );
  const weather = Object.fromEntries(VIEWS.map((view) => [view, drawnWeather(merged, view)]));
  const month2 = resolveEffectiveConfig(merged, "month");
  const dayList = monthRowsConfig(
    weather.month === "none" ? month2 : { ...month2, weather: weather.month },
    true
  );
  options.dayList = Object.fromEntries(DAY_LIST_OPTIONS.map((option) => [option, dayList[option]]));
  return {
    kind: todos.kind,
    start: startsOnTodos ? "todos" : merged.view,
    back: merged.view,
    offers: [
      ...VIEWS.filter((view) => view === merged.view || switcherViews.includes(view)),
      ...todos.kind !== "none" && todos.reachable ? ["todos"] : []
    ],
    switcher: [...switcherEntries(merged, todos)],
    month: {
      start: resolveMonthOption(merged, "start"),
      // Read only while the month starts at a week.
      weeks: monthStartsAtWeek(merged) ? monthWeekRows(merged) : null,
      // What it would read then, which a count written without `start: week` waits as.
      count: resolveMonthOption(merged, "weeks")
    },
    options,
    weather: { ...weather, dayList: weather.month === "none" ? "none" : dayList.weather },
    card: Object.fromEntries(
      Object.entries(merged).filter(
        ([key]) => !ANSWERED_ELSEWHERE.has(key) && !VIEWS.some((v) => OPTIONS[v].includes(key))
      )
    ),
    toolbar: controls,
    sidebar: {
      opens: todos.sidebar,
      mode: todos.sidebarMode,
      width: todos.sidebarWidth,
      listsOnDays: todos.onCalendarDays
    },
    // The to-do surfaces take these from the lines for the whole card, whatever a layout says.
    todoText: todos.kind === "none" ? {} : { event_font_size: merged.event_font_size, time_font_size: merged.time_font_size },
    sources: {
      profiles: merged._profiles?.profiles,
      entities: merged.entities,
      todo_lists: merged.todo_lists,
      todos: todoSettings
    }
  };
}
function opensFullSize({ merged, raw }) {
  const toolbar = resolveToolbar(merged);
  const actions = [
    raw.tap_action,
    raw.hold_action,
    ...toolbar.show ? toolbar.buttons.map((button) => button.tap_action) : []
  ];
  const { OVERLAY_ACTION: OVERLAY_ACTION2 } = constants_exports;
  return toolbar.show && toolbar.overlay || actions.some((action) => isConfigBlock(action) && action.action === OVERLAY_ACTION2) || dayActionKind(raw.day_tap_action) === OVERLAY_ACTION2 || [raw.event_tap_action, raw.event_hold_action].some(
    (action) => eventActionKind(action) === OVERLAY_ACTION2
  );
}
function read(raw, { search = "" } = {}) {
  if (shapeOf(raw) === "future") return { newer: true };
  const card = configure(raw, void 0, search);
  const { config, frame } = fullSize(card);
  const newer = shapeOf(config) === "future";
  return {
    card: surface(card),
    full: newer ? { newer: true } : surface(configure(config, frame, search)),
    size: overlaySize(card.raw),
    opensFullSize: opensFullSize(card)
  };
}
var migrate2 = (raw) => migrate(raw);
var fingerprint = (config) => configFingerprint(config);
function sourceOf(raw, where, view, key) {
  const card = configure(raw);
  const of = where === "card" ? card : configure(...Object.values(fullSize(card)));
  const block = VIEW_BLOCKS[view];
  if (block.pinned && has(block.pinned, key)) return "fixed";
  const own = of.raw[block.blockKey];
  const rooted = has(of.raw, key) && of.raw[key] !== void 0;
  if (isConfigBlock(own) && has(own, key) && !inheritsInView(key, own[key])) {
    return own[key] === null || own[key] === "" ? "blockReset" : "block";
  }
  if (has(block.defaultOverrides, key)) return rooted ? "layoutDefaultOverRoot" : "layoutDefault";
  if (rooted) return "root";
  return has(rootDefaults(of.raw, of.merged, of.todos), key) ? "dayLine" : "builtIn";
}
function remembers({ merged, todos }) {
  const toolbar = resolveToolbar(merged);
  const out = new Set(listsByFlag(merged, "left_out"));
  const filtered = filterableIds(listedUnits(merged.entities), todos);
  const legend = toolbar.show && toolbar.legend !== false && filtered.some((key) => !out.has(key));
  const profiles = merged._profiles?.profiles ?? [];
  const plainLists = todos.kind === "todo-only" && profiles.every((profile) => profile.lists.length === 1 && profile.person === void 0);
  return {
    view: switcherEntries(merged, todos).length > 0,
    legend,
    only: legend && todos.lists.length > 0 && profiles.length > 1 && !plainLists,
    todos: todos.kind !== "none"
  };
}
var TODO_MEMBERS = [
  "surface",
  "sidebarOpen",
  "sidebarMode",
  "sidebarList",
  "hiddenLists",
  "destination",
  "listSorts",
  "add"
];
function remember(raw, storage, { path = "/", preview = false } = {}) {
  if (preview) return {};
  const card = configure(raw);
  const { merged, migration } = card;
  const reads = remembers(card);
  const from = fingerprint(raw);
  const to = fingerprint(migration.config);
  const widthKey = (key) => JSON.stringify([path, key]);
  if (migration.config !== raw) {
    const { successors } = migration.receipt;
    if (reads.view || reads.legend) importChoice(from, to, successors, storage);
    if (reads.todos) {
      importTodoChoice(
        { fingerprint: from, widthKey: widthKey(from) },
        { fingerprint: to, widthKey: widthKey(to) },
        successors,
        storage
      );
    }
  }
  const memory = {};
  if (reads.view) {
    const view = readViewChoice(to, storage);
    if (view !== merged.view && switcherOffers(merged).includes(view)) memory.view = view;
  }
  if (reads.legend) {
    const none = [" none"];
    const hidden = readHiddenCalendars(to, storage, none);
    if (hidden[0] !== none[0]) memory.hidden = [...hidden].sort();
  }
  if (reads.only) {
    const only = readOnlyChoice(to, storage);
    if (only !== void 0) memory.only = only;
  }
  if (reads.todos) {
    const any = Object.fromEntries(TODO_MEMBERS.map((key) => [key, () => true]));
    const todo = readTodoChoice(to, storage, any);
    if (Array.isArray(todo.hiddenLists)) todo.hiddenLists = [...todo.hiddenLists].sort();
    if (Object.keys(todo).length > 0) memory.todos = todo;
    const width = readSidebarWidth(widthKey(to), storage);
    if (width !== void 0) memory.sidebarWidth = width;
  }
  return memory;
}
function forget(raw, storage, { path = "/" } = {}) {
  const card = configure(raw);
  const key = fingerprint(card.migration.config);
  forgetChoice(key, storage);
  if (card.todos.kind === "none") return;
  writeTodoChoice(key, null, storage);
  writeSidebarWidth(JSON.stringify([path, key]), void 0, storage);
}
function store(key, { view, hidden, only, todos, widths = {} }, storage) {
  if (view !== void 0) writeViewChoice(key, view, storage);
  if (hidden !== void 0) writeHiddenCalendars(key, hidden, storage);
  if (only !== void 0) writeOnlyChoice(key, only, storage);
  if (todos !== void 0) writeTodoChoice(key, todos, storage);
  for (const [path, width] of Object.entries(widths)) {
    writeSidebarWidth(JSON.stringify([path, key]), width, storage);
  }
}
function filterKeys(config) {
  const { merged, todos } = configure(config);
  return {
    calendars: listedUnits(merged.entities),
    lists: [...todos.lists]
  };
}
export {
  DEFAULTS,
  LAYOUTS,
  LAYOUT_DEFAULTS,
  OPTIONS,
  configure,
  filterKeys,
  fingerprint,
  forget,
  fullSize,
  migrate2 as migrate,
  read,
  remember,
  remembers,
  sourceOf,
  store,
  surface,
  validNumber
};
