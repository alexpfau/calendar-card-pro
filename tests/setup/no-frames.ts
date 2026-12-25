/**
 * Gives the page no frame, as a test has none. happy-dom reads the document's time off the clock,
 * which a test's fake timers hold still: a card drawn often without the clock moving would pass for
 * one that draws without end (`CalendarCardPro._drawsWithoutEnd`). A test of that says which frame
 * it is.
 */
if (typeof document !== 'undefined' && document.timeline) {
  Object.defineProperty(document.timeline, 'currentTime', { value: null, configurable: true });
}
