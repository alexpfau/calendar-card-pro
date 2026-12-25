/**
 * The toolbar's menus: a native `<dialog>` floating over the events beside the button that opens
 * it, placed, painted and closed by one controller. The calendar filter's uses it (`legend.ts`),
 * Only's choices among its rows, and on a narrow card the one the start of the action row folds its
 * last controls into and the one the collapsed view switcher lists its views in (`toolbar.ts`).
 *
 * Each is opened with `showModal()`. That reaches the browser's top layer, so `ha-card`'s
 * `overflow: hidden` cannot clip it, in every browser Home Assistant still serves; the popover API
 * would need a newer one. A modal dialog makes the rest of the page inert while it is open, so
 * every way it can end, a press outside, Escape, a scroll that moves its button, a resize, a row
 * picked, the card hiding or its button going, closes it through one path (`closeMenu`). Floating
 * over the events, it has to be opaque even where a theme's card background is not, so its surface
 * is painted when it opens and after every update while it is open (`paintMenu`).
 */

import { FADE } from './edge-fade';
import { type ViewportReading, inLayout, isPinched, readViewport } from './pinch-zoom';
import { checkFallback, setSurfaceColor, surfaceColor } from './surface';

/** What scrolls in each menu, inside its frame, where its rows are taller than the room. */
const ROWS =
  '.legend-menu-list, .custom-menu-list, .layout-menu-list, .choice-menu-list, .todo-menu-choices';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** Which menu a dialog is, so the card can close one without the other. */
export type MenuKind = 'legend' | 'overflow' | 'layout' | 'mode' | 'todos' | 'choice';

/**
 * What the controller needs of a menu besides its dialog: which menu it is, and the classes of
 * the two hidden stand-ins drawn inside it that its surface is painted from (`paintMenu`).
 */
export interface MenuParts {
  kind: MenuKind;
  /** The stand-in carrying the menu's own background. */
  surface: string;
  /** The stand-in carrying the theme's page color. */
  page: string;
  /**
   * Which edge of its button the menu lines up with: the inline start, as the toolbar's do, or the
   * inline end, as a field row's choice does, whose value sits at the row's end (`choice-menu.ts`).
   */
  align?: 'start' | 'end';
}

/**
 * Why a menu closed, which decides whether focus goes back to its button. `picked` is a row that
 * ran something, which may move focus itself, as the dialog an action opens does.
 */
export type CloseReason =
  'escape' | 'backdrop' | 'button' | 'picked' | 'scroll' | 'resize' | 'gone';

/** A rectangle, as `getBoundingClientRect` returns one. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where the menu goes, in viewport pixels. */
export interface MenuPlacement {
  left: number;
  top: number;
  /** Set when the menu is taller than the room on either side of its button. */
  maxHeight: number | undefined;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** Room kept between the menu and the viewport's edges, and between it and its button. */
const MENU_VIEWPORT_INSET = 8;
const MENU_GAP = 4;
/** The least room a menu on a pinch-zoomed page takes beside its button: a row and its padding. */
const MENU_MIN_ROOM = 56;

/**
 * The custom property the menu's opaque color is handed to the stylesheet in, which paints the
 * menu's background color in it, under any image the theme's card background draws. Named for
 * the legend, whose menu came first; every menu's background reads it.
 */
const MENU_SURFACE = '--calendar-card-legend-menu-surface';

/**
 * The custom property a menu's check reads its ink from first, set to the menu's text color where
 * the check's tinted ink would not hold 3:1 on the menu (`surface.ts` › `checkHolds`).
 */
const MENU_CHECK_FALLBACK = '--calendar-card-menu-check-fallback';

/**
 * The property a filter row's check reads its ink from first, set to the menu's text color where
 * its tint would not hold 3:1 on that row, whose press wash is its own color.
 */
const ROW_CHECK_FALLBACK = '--calendar-card-menu-row-check-fallback';

/** The filter's checks, where FILTER_MENU_CHECK draws checks rather than boxes (A41). */
const ROW_CHECKS = ':scope.checks .legend-menu-check';

/**
 * The property a filter profile's chevron reads its ink from first, set to the menu's text color
 * where the secondary text color would not hold 3:1 on the menu or under its press wash.
 */
const DISCLOSE_FALLBACK = '--calendar-card-menu-disclose-fallback';

/** The chevrons opening a profile's calendars and lists in the filter's menu (A23). */
const DISCLOSES = ':scope .legend-menu-disclose';

/** The profiles' names in the filter's menu, cut after two lines (identity-styles.ts). */
const PROFILE_NAMES = ':scope .legend-menu-name';

//-----------------------------------------------------------------------------
// PLACEMENT
//-----------------------------------------------------------------------------

/**
 * Where the menu goes beside its button.
 *
 * Its inline start lines up with the button's, because the button sits at the start of the
 * action row: the left edge in a left-to-right card, the right edge in a right-to-left one. A
 * menu aligned to the end lines its inline end up with the button's instead. It is then kept
 * inside the viewport, or while the page is pinch-zoomed inside the part of it in sight, which
 * starts at `left` and `top`. It opens below the button where it fits, else above where it
 * fits, else on the roomier side with a height that fits there, scrolling inside.
 *
 * @param anchor - The button's rectangle
 * @param menu - The menu's natural size
 * @param viewport - The viewport's size, or the part of it in sight and where that starts
 * @param rtl - Whether the card reads right to left
 * @param align - Which of the button's inline edges the menu lines up with
 * @returns The menu's position, and a maximum height when it needs one
 */
export function placeMenu(
  anchor: Rect,
  menu: { width: number; height: number },
  viewport: { width: number; height: number; left?: number; top?: number },
  rtl: boolean,
  align: 'start' | 'end' = 'start',
): MenuPlacement {
  const x0 = viewport.left ?? 0;
  const y0 = viewport.top ?? 0;
  const rightAligned = rtl !== (align === 'end');
  const inlineStart = rightAligned ? anchor.right - menu.width : anchor.left;
  const maxLeft =
    x0 + Math.max(MENU_VIEWPORT_INSET, viewport.width - MENU_VIEWPORT_INSET - menu.width);
  const left = Math.min(Math.max(inlineStart, x0 + MENU_VIEWPORT_INSET), maxLeft);

  const below = y0 + viewport.height - anchor.bottom - MENU_GAP - MENU_VIEWPORT_INSET;
  const above = anchor.top - MENU_GAP - MENU_VIEWPORT_INSET - y0;
  const placed = (top: number, maxHeight: number | undefined): MenuPlacement => {
    // While the page is pinch-zoomed its button can be panned out of sight above or below: the
    // menu stays in sight, at the edge nearest the button. Zoomed so far that neither side of the
    // button has room for a row, it takes all of what is in sight.
    if (viewport.top === undefined) return { left, top, maxHeight };
    if (maxHeight !== undefined && maxHeight < MENU_MIN_ROOM) {
      return {
        left,
        top: y0 + MENU_VIEWPORT_INSET,
        maxHeight: Math.max(0, viewport.height - 2 * MENU_VIEWPORT_INSET),
      };
    }
    const height = Math.min(maxHeight ?? menu.height, viewport.height - 2 * MENU_VIEWPORT_INSET);
    const lowest = y0 + viewport.height - MENU_VIEWPORT_INSET - height;
    const kept = Math.max(y0 + MENU_VIEWPORT_INSET, Math.min(top, lowest));
    return {
      left,
      top: kept,
      maxHeight: kept === top && height === (maxHeight ?? menu.height) ? maxHeight : height,
    };
  };
  if (menu.height <= below) return placed(anchor.bottom + MENU_GAP, undefined);
  if (menu.height <= above) return placed(anchor.top - MENU_GAP - menu.height, undefined);
  if (below >= above) return placed(anchor.bottom + MENU_GAP, Math.max(0, below));
  const height = Math.max(0, above);
  return placed(anchor.top - MENU_GAP - height, height);
}

//-----------------------------------------------------------------------------
// MENU CONTROLLER
//-----------------------------------------------------------------------------

interface OpenMenu {
  /** The button that opened it, which it is placed beside. */
  opener: HTMLElement;
  /** Whether a press opened it, which leaves focus on the menu itself. */
  pressed: boolean;
  /** Which menu it is, and where its stand-ins are. */
  parts: MenuParts;
  /** Why it is closing, once something asked it to. */
  reason: CloseReason | undefined;
  /** Where closing the dialog put focus back, once something closed it. */
  restored?: Element | null;
  /** Whether a press, rather than a key, picked the row that closed it. */
  pickPressed?: boolean;
  /** Where its button was when it was last placed beside it, in the viewport. */
  placedAt: { top: number; left: number };
  /** Whether the page was pinch-zoomed when it was last placed. */
  pinched: boolean;
  /** Removes every listener the open menu holds. */
  stop: () => void;
}

/** Menus open now, each with what it holds. */
const openMenus = new Map<HTMLDialogElement, OpenMenu>();

/**
 * How a menu opens (backlog item 556): growing out of the edge nearest its button, under the
 * button's middle, from 95% of its size over 150 ms on the popovers' opening curve. Opaque from its
 * first frame, so nothing under it shows through, unlike a fade. It closes at once.
 */
export const MENU_GROW_MS = 150;
export const MENU_GROW_FROM = 0.95;
export const MENU_GROW_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';

/**
 * How much a menu is drawn scaled now, by its grow while that plays, and 1 otherwise.
 *
 * @param dialog - The menu
 * @returns The scale
 */
function scaleOf(dialog: HTMLDialogElement): number {
  const matrix = /^matrix\(\s*([-\d.e]+)/.exec(getComputedStyle(dialog).transform);
  const scale = matrix ? Number(matrix[1]) : 1;
  return scale > 0 ? scale : 1;
}

/**
 * Grows a menu just placed out of its button (`MENU_GROW_MS`). Nothing where the system asks for
 * less motion, or where the browser cannot animate.
 *
 * @param dialog - The menu, placed
 * @param opener - Its button
 */
function grow(dialog: HTMLDialogElement, opener: HTMLElement): void {
  if (typeof dialog.animate !== 'function') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const box = dialog.getBoundingClientRect();
  const button = opener.getBoundingClientRect();
  const x = Math.min(Math.max(button.left + button.width / 2 - box.left, 0), box.width);
  const transformOrigin = `${x}px ${box.top < button.top ? box.height : 0}px`;
  dialog
    .animate(
      [
        { transform: `scale(${MENU_GROW_FROM})`, transformOrigin },
        { transform: 'scale(1)', transformOrigin },
      ],
      { duration: MENU_GROW_MS, easing: MENU_GROW_EASING },
    )
    .finished?.catch(() => undefined);
}

/**
 * The rectangle a menu is kept in: the window, or while the page is pinch-zoomed the part of it
 * in sight (`readViewport`). Without a window, the menu's own size, which keeps it where it is.
 *
 * @param view - The menu's window
 * @param menu - The menu's size
 * @param reading - The window's viewport, as read now
 * @returns Where to keep it
 */
function menuViewport(
  view: Window | null,
  menu: { width: number; height: number },
  reading: ViewportReading | undefined,
): { width: number; height: number; left?: number; top?: number } {
  if (!view) return { width: menu.width, height: menu.height };
  const sight = reading?.sight;
  if (!sight) return { width: view.innerWidth, height: view.innerHeight };
  return {
    left: sight.left,
    top: sight.top,
    width: sight.right - sight.left,
    height: sight.bottom - sight.top,
  };
}

/**
 * Places an open menu beside its button.
 *
 * The maximum height is cleared before the menu is measured, so a menu once squeezed grows
 * back where there is room again. Clearing it leaves nothing to scroll, which resets the
 * menu's scroll position, so that is put back afterwards: this runs after every update of the
 * card, a tick in the menu included, and must not throw a long list back to its top. It is
 * measured as laid out, free of its grow, which may still be playing then.
 *
 * @param dialog - The open menu
 * @param opener - Its button
 * @param align - Which of the button's inline edges the menu lines up with
 * @returns Where the button was, which the menu now sits beside
 */
function positionMenu(
  dialog: HTMLDialogElement,
  opener: HTMLElement,
  align: 'start' | 'end' = 'start',
): { top: number; left: number } {
  const rows = dialog.querySelector(ROWS);
  const scrollTop = rows?.scrollTop ?? 0;
  dialog.style.maxHeight = '';
  const drawn = dialog.getBoundingClientRect();
  const scale = scaleOf(dialog);
  const menu = { width: drawn.width / scale, height: drawn.height / scale };
  const view = dialog.ownerDocument.defaultView;
  const rtl = getComputedStyle(opener).direction === 'rtl';
  const reading = view ? readViewport(view) : undefined;
  const button = buttonBox(opener, reading);
  const placement = placeMenu(
    button,
    { width: menu.width, height: menu.height },
    menuViewport(view, menu, reading),
    rtl,
    align,
  );
  dialog.style.left = `${placement.left}px`;
  dialog.style.top = `${placement.top}px`;
  if (placement.maxHeight !== undefined) dialog.style.maxHeight = `${placement.maxHeight}px`;
  if (rows && scrollTop) rows.scrollTop = scrollTop;
  return { top: button.top, left: button.left };
}

/**
 * A menu's button where the menu is placed: in client coordinates at rest, and while the page is
 * pinch-zoomed in the layout viewport's, which a pan of the part in sight does not move, though
 * some browsers measure client coordinates from that part (`inLayout`).
 *
 * @param opener - The button
 * @param reading - Its window's viewport, as read now
 * @returns Its box
 */
function buttonBox(
  opener: HTMLElement,
  reading: ViewportReading | undefined,
): { left: number; right: number; top: number; bottom: number } {
  const button = opener.getBoundingClientRect();
  const origin = reading?.origin;
  if (!origin) return button;
  return inLayout(
    { left: button.left, right: button.right, top: button.top, bottom: button.bottom },
    origin,
  );
}

/**
 * Whether a button has moved in the viewport since its menu was placed beside it, by half a
 * pixel or more: in the layout viewport while the page is pinch-zoomed (`buttonBox`).
 *
 * @param opener - The button
 * @param placedAt - Where it was then
 * @returns True where the menu no longer sits beside it
 */
function moved(opener: HTMLElement, placedAt: { top: number; left: number }): boolean {
  const view = opener.ownerDocument.defaultView;
  const now = buttonBox(opener, view ? readViewport(view) : undefined);
  return Math.abs(now.top - placedAt.top) >= 0.5 || Math.abs(now.left - placedAt.left) >= 0.5;
}

/**
 * Paints an open menu opaque where its theme's card background is see-through, by handing the
 * stylesheet an opaque color for the menu's background color in a custom property
 * (`surfaceColor` in `surface.ts`). The menu's own background is never written, so a card-mod
 * rule that sets it wins as it would against the stylesheet, a see-through one included, and a
 * transition on it cannot be read halfway. Its colors are read off the two hidden stand-ins
 * drawn inside it, which this runs after every update while the menu is open.
 *
 * Where nothing has to be laid under it, the menu is handed its own color back, read off the
 * stand-in, rather than nothing. The stylesheet's fallback is the theme's card background, which
 * a theme may write as a background shorthand, `#1c1c1c no-repeat` say, and a shorthand is no
 * background color: the fallback would leave the menu transparent.
 *
 * @param dialog - The open menu
 * @param parts - Where its stand-ins are
 */
function paintMenu(dialog: HTMLDialogElement, parts: MenuParts): void {
  const own = dialog.querySelector(`:scope > .${parts.surface}`);
  const page = dialog.querySelector(`:scope > .${parts.page}`);
  const color = own && page ? surfaceColor(own, page, dialog) : undefined;
  setSurfaceColor(
    dialog,
    MENU_SURFACE,
    own && page ? (color ?? getComputedStyle(own).backgroundColor) : undefined,
  );
  // The check's tinted ink and a row's press wash, as the stylesheet hands them to the surface's
  // stand-in, against the surface just painted: the text color where it would not hold 3:1
  // (menu-look.ts).
  const menu = getComputedStyle(dialog);
  const stand = own ? getComputedStyle(own) : undefined;
  setSurfaceColor(
    dialog,
    MENU_CHECK_FALLBACK,
    stand
      ? checkFallback(dialog.ownerDocument, {
          check: stand.color,
          pressed: stand.outlineColor,
          surface: menu.backgroundColor,
          text: menu.color,
        })
      : undefined,
  );
  // The filter's checks, each tinted on its own and washed in its row's color: each tested on its
  // own row, its tint and its wash carried in two colors a check does not draw (styles.ts).
  for (const check of dialog.querySelectorAll<HTMLElement>(ROW_CHECKS)) {
    const row = getComputedStyle(check);
    setSurfaceColor(
      check,
      ROW_CHECK_FALLBACK,
      checkFallback(dialog.ownerDocument, {
        check: row.textDecorationColor,
        pressed: row.columnRuleColor,
        surface: menu.backgroundColor,
        text: menu.color,
      }),
    );
  }
  // A profile's chevron, tested as a check is: its ink and its press wash carried the same way
  // (identity-styles.ts).
  for (const disclose of dialog.querySelectorAll<HTMLElement>(DISCLOSES)) {
    const button = getComputedStyle(disclose);
    setSurfaceColor(
      disclose,
      DISCLOSE_FALLBACK,
      checkFallback(dialog.ownerDocument, {
        check: button.textDecorationColor,
        pressed: button.columnRuleColor,
        surface: menu.backgroundColor,
        text: menu.color,
      }),
    );
  }
  // A profile's name cut short shows in full as its row's tooltip, as a chip's does
  // (`markShortenedChips`): only layout says which are cut, and the menu has layout only while open.
  // A cut name also takes its own text's direction, so its ellipsis ends the name: in a
  // right-to-left menu a Latin name's ellipsis otherwise fell on its left and covered its first
  // letter. A name that fits is left as it is drawn.
  for (const name of dialog.querySelectorAll<HTMLElement>(PROFILE_NAMES)) {
    const row = name.closest('.legend-menu-row');
    if (!row) continue;
    // Measured as the menu draws it, before a direction of its own changes nothing but the ellipsis.
    if (name.scrollHeight > name.clientHeight + 0.5) {
      row.setAttribute('title', name.textContent?.trim() ?? '');
      name.setAttribute('dir', 'auto');
    } else {
      row.removeAttribute('title');
      name.removeAttribute('dir');
    }
  }
}

/**
 * Closes a menu, saying why. Nothing happens for one that is not open.
 *
 * @param dialog - The menu
 * @param reason - Why it closes
 * @param pressed - For a pick, whether a press made it rather than a key
 */
export function closeMenu(dialog: HTMLDialogElement, reason: CloseReason, pressed = false): void {
  const open = openMenus.get(dialog);
  if (!open) return;
  if (open.reason === undefined && reason === 'picked') open.pickPressed = pressed;
  open.reason ??= reason;
  if (dialog.open) {
    dialog.close();
    // Where closing put focus back, so a pick that moves it on can be told from one that did not.
    open.restored = activeIn(open.opener);
  } else {
    // Already closed, or removed from the page without closing: the close event will not
    // come, so finish here.
    finishClose(dialog);
  }
}

/**
 * Everything closing a menu does, whichever way it closed: listeners go, and the button says
 * the menu is closed.
 *
 * Focus is the browser's to return. Closing a modal dialog puts focus back where it was before
 * the dialog opened, the button, without scrolling, however the dialog closed. Focusing the
 * button here as well, after a close someone asked for, covers a browser that does not; after
 * a scroll, a resize or the button going away, nothing is asked of focus beyond what the browser
 * does. A row picked runs something that may move focus itself, as the dialog an action opens
 * does, and must not have it taken back once the close event arrives.
 *
 * A menu a press opened, and a press closed or a press picked from, gives focus to its button
 * too, saying it is not to ring (`focusVisible`); after a pick only where nothing has moved focus
 * since the menu closed. A key's pick from a menu a press opened is left alone, so the ring it
 * asks for stays. WebKit and Firefox on macOS do not focus a button a press lands on, so
 * the press that opened the menu focused the card, the nearest focusable element under it, and
 * closing the dialog put focus back there. The menu held focus itself, which in WebKit counts as
 * the keyboard's, so the whole card rang. The button is left first where focus is on it already,
 * as Chrome puts it back, since only a move carries the option. A browser that does not know the
 * option, Safari before 18.4, rings the button instead. Escape still focuses the button, ringed.
 *
 * @param dialog - The menu that closed
 */
function finishClose(dialog: HTMLDialogElement): void {
  const open = openMenus.get(dialog);
  if (!open) return;
  openMenus.delete(dialog);
  open.stop();
  // A button that stopped saying whether a menu is open, as the collapsed switcher's pill does
  // while it returns to the layout, is not made to say it again.
  if (open.opener.hasAttribute('aria-expanded')) open.opener.setAttribute('aria-expanded', 'false');

  // Escape is the dialog's own cancel and close, so it arrives with no reason recorded.
  const reason = open.reason ?? 'escape';
  const { opener } = open;
  if (!opener.isConnected) return;
  if (reason === 'escape' || (!open.pressed && (reason === 'backdrop' || reason === 'button'))) {
    opener.focus({ preventScroll: true });
    return;
  }
  const pressClose = reason === 'backdrop' || reason === 'button';
  const pressPick =
    reason === 'picked' &&
    open.pickPressed === true &&
    open.restored !== undefined &&
    activeIn(opener) === open.restored;
  if (!open.pressed || !(pressClose || pressPick)) return;
  if (activeIn(opener) === opener) opener.blur();
  opener.focus({ preventScroll: true, focusVisible: false });
}

/**
 * The element focus is on in the root a button is drawn in: the card's shadow root, or the page.
 *
 * @param button - The button
 * @returns The focused element there, or null
 */
function activeIn(button: HTMLElement): Element | null {
  return (button.getRootNode() as Document | ShadowRoot).activeElement;
}

/**
 * How far a page key scrolls a menu's rows: the next row not shown clear of the fades comes to the
 * far end of what shows between them, so none is passed over under a fade, however low the menu.
 *
 * @param rows - What scrolls
 * @param way - 1 down, -1 up
 * @returns How far, in CSS pixels
 */
function pageBy(rows: Element, way: 1 | -1): number {
  const box = rows.getBoundingClientRect();
  const fade = Math.min(FADE, box.height / 3);
  const [from, to] = [box.top + fade, box.bottom - fade];
  const each = [...rows.querySelectorAll('[class*="menu-row"]')].map((row) =>
    row.getBoundingClientRect(),
  );
  const next =
    way > 0
      ? each.find((row) => row.bottom > to + 1)
      : each.reverse().find((row) => row.top < from - 1);
  const by = !next ? 0 : way > 0 ? next.top - from : next.bottom - to;
  // A row taller than what shows between the fades: by all of that.
  return by * way > 0 ? by : way * (to - from);
}

/**
 * Opens a menu beside its button. Nothing happens for one already open or not on the page.
 *
 * The dialog gives focus to its first control, or to the one marked `autofocus`, which is where
 * a keyboard wants it. A press moves it on to the menu itself, which draws no ring, before
 * anything is painted: WebKit counts the dialog's own choice as keyboard focus, and rang the
 * first control after a press. Tab then reaches the first control.
 *
 * @param dialog - The menu
 * @param opener - The button that opens it
 * @param pressed - Whether a press opened it, rather than a key
 * @param parts - Which menu it is, and where its stand-ins are
 */
export function openMenu(
  dialog: HTMLDialogElement,
  opener: HTMLElement,
  pressed: boolean,
  parts: MenuParts,
): void {
  if (dialog.open || openMenus.has(dialog) || !dialog.isConnected) return;

  try {
    dialog.showModal();
  } catch {
    return;
  }
  // In the same task as showModal, so the menu is never painted where the browser first puts
  // it, in the middle of the viewport, nor see-through for a frame.
  const placedAt = positionMenu(dialog, opener, parts.align);
  paintMenu(dialog, parts);
  grow(dialog, opener);
  if (pressed) dialog.focus({ preventScroll: true });
  opener.setAttribute('aria-expanded', 'true');

  const view = dialog.ownerDocument.defaultView ?? window;
  // A scroll inside the menu is the menu's own. Any other closes it where it moved the button
  // away from it, and only there: a scroll elsewhere on the dashboard leaves the button where
  // it was, and the event for a scroll the menu was already placed after can arrive once it is
  // open, as Firefox's does a few milliseconds late.
  const onScroll = (ev: Event) => {
    if (ev.composedPath().includes(dialog)) return;
    const open = openMenus.get(dialog);
    if (open && !moved(opener, open.placedAt)) return;
    closeMenu(dialog, 'scroll');
  };
  const visual = view.visualViewport;
  // Safari reports a pinch as a resize of the window too; it moves the menu (`onViewport`).
  const onResize = () => {
    if (openMenus.get(dialog)?.pinched || isPinched(visual)) onViewport();
    else closeMenu(dialog, 'resize');
  };
  // While the page is pinch-zoomed, a pinch or a pan moves the part in sight, and the menu with
  // it, once more as the zoom ends. At rest the visual viewport moves only for an on-screen
  // keyboard, which leaves the menu as it was.
  const onViewport = () => {
    const open = openMenus.get(dialog);
    if (!open || (!open.pinched && !isPinched(visual))) return;
    open.placedAt = positionMenu(dialog, opener, parts.align);
    open.pinched = isPinched(visual);
  };
  const onClose = () => finishClose(dialog);
  // A press leaves focus on the menu, which does not scroll: its rows do, by the keys that scroll
  // a page, unless the menu's own keys took them (`moveInLayoutMenu`, `menuKeys`).
  const onKey = (ev: KeyboardEvent) => {
    const rows = dialog.querySelector(ROWS);
    if (ev.target !== dialog || ev.defaultPrevented || !rows) return;
    const by =
      { ArrowDown: 40, ArrowUp: -40, End: 1e6, Home: -1e6 }[ev.key] ??
      (ev.key === 'PageDown'
        ? pageBy(rows, 1)
        : ev.key === 'PageUp'
          ? pageBy(rows, -1)
          : undefined);
    if (by === undefined || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.preventDefault();
    rows.scrollTop += by;
  };
  // A scroll inside a shadow root never reaches the window, as a row of pills scrolled sideways
  // in the card's does, so each root the button is drawn in hears for it too.
  const roots: ShadowRoot[] = [];
  for (
    let root = opener.getRootNode();
    root instanceof ShadowRoot;
    root = root.host.getRootNode()
  ) {
    roots.push(root);
  }
  for (const root of roots) {
    root.addEventListener('scroll', onScroll, { capture: true, passive: true });
  }
  view.addEventListener('scroll', onScroll, { capture: true, passive: true });
  view.addEventListener('resize', onResize);
  visual?.addEventListener('resize', onViewport);
  visual?.addEventListener('scroll', onViewport);
  dialog.addEventListener('close', onClose);
  dialog.addEventListener('keydown', onKey);

  openMenus.set(dialog, {
    opener,
    pressed,
    parts,
    reason: undefined,
    placedAt,
    pinched: isPinched(visual),
    stop: () => {
      for (const root of roots) root.removeEventListener('scroll', onScroll, { capture: true });
      view.removeEventListener('scroll', onScroll, { capture: true });
      view.removeEventListener('resize', onResize);
      visual?.removeEventListener('resize', onViewport);
      visual?.removeEventListener('scroll', onViewport);
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('keydown', onKey);
    },
  });
}

/**
 * What a press on a menu's button does: closes the menu where it is open, and opens it where it
 * is not, unless the card is being edited. A click from Enter or Space counts no presses; one
 * from a mouse, a finger or a pen does, which decides where focus goes (`openMenu`).
 *
 * @param ev - The button's click
 * @param dialog - The menu it opens
 * @param inert - Whether the card is being edited, when the menu opens on nothing
 * @param parts - Which menu it is, and where its stand-ins are
 */
export function pressMenuButton(
  ev: MouseEvent,
  dialog: HTMLDialogElement,
  inert: boolean,
  parts: MenuParts,
): void {
  if (openMenus.has(dialog)) {
    closeMenu(dialog, 'button');
    return;
  }
  if (inert) return;
  openMenu(dialog, ev.currentTarget as HTMLElement, ev.detail > 0, parts);
}

/**
 * Closes a menu on a press outside it. A press on the backdrop arrives at the dialog itself,
 * outside its box. A press on the dialog's own padding arrives there too, inside it, and is
 * ignored.
 *
 * @param ev - A click on the dialog
 */
export function closeOnPressOutside(ev: MouseEvent): void {
  ev.stopPropagation();
  const dialog = ev.currentTarget as HTMLDialogElement;
  if (ev.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  const inside =
    ev.clientX >= box.left &&
    ev.clientX <= box.right &&
    ev.clientY >= box.top &&
    ev.clientY <= box.bottom;
  if (!inside) closeMenu(dialog, 'backdrop');
}

/**
 * Closes every menu open inside a card, or every one of a kind, without moving focus.
 *
 * For whatever is about to take a menu's place away: the card hiding, being edited or leaving
 * the page, a menu's button going, or the card changing width under it.
 *
 * @param root - The card's shadow root
 * @param kind - Only menus of this kind; every menu without one
 */
export function closeMenus(root: ParentNode, kind?: MenuKind): void {
  for (const [dialog, open] of [...openMenus]) {
    if (kind !== undefined && open.parts.kind !== kind) continue;
    if (!dialog.isConnected || root.contains(dialog)) closeMenu(dialog, 'gone');
  }
}

/**
 * Places every menu open inside a card beside its button again, and paints its surface again,
 * after the card has re-rendered. A menu whose button is gone closes.
 *
 * @param root - The card's shadow root
 */
export function repositionMenus(root: ParentNode): void {
  for (const [dialog, open] of [...openMenus]) {
    if (!dialog.isConnected || !open.opener.isConnected) {
      closeMenu(dialog, 'gone');
    } else if (root.contains(dialog)) {
      open.placedAt = positionMenu(dialog, open.opener, open.parts.align);
      open.pinched = isPinched(dialog.ownerDocument.defaultView?.visualViewport);
      paintMenu(dialog, open.parts);
    }
  }
}

/**
 * Whether a menu is open inside a card.
 *
 * @param root - The card's shadow root
 * @param kind - Only a menu of this kind; any menu without one
 * @returns True while one is open
 */
export function hasOpenMenu(root: ParentNode, kind?: MenuKind): boolean {
  return [...openMenus].some(
    ([dialog, open]) => (kind === undefined || open.parts.kind === kind) && root.contains(dialog),
  );
}
