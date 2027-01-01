/**
 * The names the card and its dialogs share. The dialogs come in a file of their own
 * (`src/dialogs/index.ts`), so the card opens them by element name and never by class.
 *
 * Constants alone: both files carry a copy. The production build drops `-dev`, as it does for the
 * card.
 */

export const EVENT_POPOVER_TAG = 'calendar-card-pro-dev-event-popover';
export const DAY_PANEL_TAG = 'calendar-card-pro-dev-day';
export const SEARCH_PANEL_TAG = 'calendar-card-pro-dev-search';
export const DATE_PICKER_TAG = 'calendar-card-pro-dev-date-picker';
export const TIME_PICKER_TAG = 'calendar-card-pro-dev-time-picker';
export const OVERLAY_TAG = 'calendar-card-pro-dev-overlay';

/** The card's message (`notice.ts`): in the dialogs' file, and no dialog. */
export const NOTICE_TAG = 'calendar-card-pro-dev-notice';

/**
 * The attribute the overlay's card carries on itself, for its stylesheet: its foot keeps clear of
 * the device's home indicator rather than the overlay padding it away, and a narrow month's list
 * that scrolls runs under it.
 */
export const IN_OVERLAY_ATTRIBUTE = 'in-overlay';
