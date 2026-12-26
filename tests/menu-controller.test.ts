/**
 * The controller every toolbar menu shares (`rendering/menu.ts`), asked directly what a card
 * only ever asks it of one menu at a time: which menus a call reaches.
 *
 * A modal menu makes the rest of the page inert, so nobody can open a second menu while the
 * first is open, and no card test can hold two open at once. The kinds are still the contract
 * the card's `willUpdate` relies on, closing the legend's menu without reaching the one the
 * action row folds its controls into and the other way round, so they are pinned here, where two
 * can be opened by hand.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakePinch } from './helpers/visual-viewport';
import * as Menu from '../src/rendering/menu';

const LEGEND: Menu.MenuParts = {
  kind: 'legend',
  surface: 'legend-menu-surface',
  page: 'legend-menu-page',
};
const OVERFLOW: Menu.MenuParts = {
  kind: 'overflow',
  surface: 'custom-menu-surface',
  page: 'custom-menu-page',
};

/**
 * A menu and the button that opens it, inside a root standing in for a card's shadow root.
 *
 * @param root - Where both go
 * @param parts - Which menu it is
 * @returns The button and its menu
 */
function addMenu(root: HTMLElement, parts: Menu.MenuParts) {
  const opener = document.createElement('button');
  const dialog = document.createElement('dialog');
  opener.addEventListener('click', (ev) => Menu.pressMenuButton(ev, dialog, false, parts));
  root.append(opener, dialog);
  return { opener, dialog };
}

/** Lets a dialog's close event arrive, which is where a menu finishes closing. */
const closeEvents = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  Menu.closeMenus(document.body);
  await closeEvents();
  document.body.innerHTML = '';
});

describe('the menus a card holds', () => {
  it('closes the menus of one kind without reaching the other, and every menu without one', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const legend = addMenu(root, LEGEND);
    const overflow = addMenu(root, OVERFLOW);
    const open = () => [legend.dialog.open, overflow.dialog.open];
    const held = () => [Menu.hasOpenMenu(root, 'legend'), Menu.hasOpenMenu(root, 'overflow')];

    legend.opener.click();
    overflow.opener.click();
    expect(open()).toEqual([true, true]);
    expect(held()).toEqual([true, true]);

    Menu.closeMenus(root, 'legend');
    await closeEvents();
    expect(open()).toEqual([false, true]);
    expect(held()).toEqual([false, true]);

    legend.opener.click();
    Menu.closeMenus(root, 'overflow');
    await closeEvents();
    expect(open()).toEqual([true, false]);
    expect(held()).toEqual([true, false]);

    overflow.opener.click();
    Menu.closeMenus(root);
    await closeEvents();
    expect(open()).toEqual([false, false]);
    expect(Menu.hasOpenMenu(root)).toBe(false);
  });

  it("leaves another card's menus open", async () => {
    const mine = document.createElement('div');
    const theirs = document.createElement('div');
    document.body.append(mine, theirs);
    const ours = addMenu(mine, OVERFLOW);
    const other = addMenu(theirs, OVERFLOW);

    ours.opener.click();
    other.opener.click();
    Menu.closeMenus(mine);
    await closeEvents();

    expect([ours.dialog.open, other.dialog.open]).toEqual([false, true]);
    expect([Menu.hasOpenMenu(mine), Menu.hasOpenMenu(theirs)]).toEqual([false, true]);
  });
});

/**
 * A scroll closes a menu only where it moved the button away from it. Any scroll on the page
 * closed it before, so one elsewhere on the dashboard did, and so did the event for a scroll the
 * menu was already placed after, which Firefox delivers a few milliseconds after it opened.
 */
describe('a scroll while a menu is open', () => {
  /** A menu whose button stands where `at` says, which a test moves by changing it. */
  function placedMenu() {
    const root = document.createElement('div');
    document.body.append(root);
    const menu = addMenu(root, LEGEND);
    const at = { top: 100, left: 20 };
    menu.opener.getBoundingClientRect = () =>
      ({ ...at, right: at.left + 36, bottom: at.top + 36, width: 36, height: 36 }) as DOMRect;
    menu.opener.click();
    return { ...menu, root, at };
  }

  const scroll = (target: EventTarget = window) => target.dispatchEvent(new Event('scroll'));

  it('stays open under a scroll that leaves its button where it was', async () => {
    const { dialog } = placedMenu();
    const other = document.createElement('div');
    document.body.append(other);

    scroll();
    scroll(other);
    await closeEvents();
    expect(dialog.open).toBe(true);
  });

  it('closes under a scroll that moves its button, down or across', async () => {
    for (const move of [{ top: 70 }, { left: 21 }]) {
      const { dialog, opener, at } = placedMenu();
      Object.assign(at, move);

      scroll();
      await closeEvents();
      expect(dialog.open).toBe(false);
      expect(opener.getAttribute('aria-expanded')).toBe('false');
      document.body.innerHTML = '';
    }
  });

  it('ignores a move of less than half a pixel', async () => {
    const { dialog, at } = placedMenu();
    at.top += 0.4;

    scroll();
    await closeEvents();
    expect(dialog.open).toBe(true);
  });

  it('hears a scroll inside the shadow root its button is drawn in, which never reaches the window', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const rail = document.createElement('div');
    shadow.append(rail);
    const { opener, dialog } = addMenu(rail as HTMLElement, LEGEND);
    const at = { top: 100, left: 20 };
    opener.getBoundingClientRect = () =>
      ({ ...at, right: at.left + 36, bottom: at.top + 36, width: 36, height: 36 }) as DOMRect;
    opener.click();
    // A row of pills scrolled sideways: its scroll is not composed, so only the root hears it.
    at.left -= 75;
    rail.dispatchEvent(new Event('scroll'));
    await closeEvents();
    expect(dialog.open).toBe(false);
  });

  it('measures from where it was last placed, after the card drew again', async () => {
    const { dialog, root, at } = placedMenu();
    at.top = 160;
    Menu.repositionMenus(root);

    scroll();
    await closeEvents();
    expect(dialog.open).toBe(true);

    at.top = 150;
    scroll();
    await closeEvents();
    expect(dialog.open).toBe(false);
  });
});

/**
 * Where focus goes once a menu closes. WebKit and Firefox on macOS do not focus a button a press
 * lands on, so the press that opened a menu focused the card, the nearest focusable element under
 * it, and closing the dialog put focus back there. In WebKit the menu's own focus counts as the
 * keyboard's, so the whole card rang.
 *
 * happy-dom's dialog fires `close` inside `close()` and puts no focus back, so each dialog here
 * closes as a browser's does: focus goes back to what had it as the menu opened, the card in
 * WebKit or the button in Chrome, and `close` arrives as a task of its own. Each `focus` a script
 * asks of the button is recorded with its options, and each `blur` with how many came before it.
 */
describe('focus after a menu closes', () => {
  function cardMenu(restoresTo: 'card' | 'button' = 'card') {
    const card = document.createElement('div');
    card.tabIndex = -1;
    document.body.append(card);
    const menu = addMenu(card, LEGEND);
    const back = restoresTo === 'card' ? card : menu.opener;
    menu.dialog.close = () => {
      if (!menu.dialog.open) return;
      menu.dialog.removeAttribute('open');
      HTMLElement.prototype.focus.call(back);
      setTimeout(() => menu.dialog.dispatchEvent(new Event('close')), 0);
    };
    const moves: Array<FocusOptions | undefined> = [];
    const blurs: number[] = [];
    menu.opener.focus = (options?: FocusOptions) => {
      moves.push(options);
      HTMLElement.prototype.focus.call(menu.opener, options);
    };
    menu.opener.blur = () => {
      blurs.push(moves.length);
      HTMLElement.prototype.blur.call(menu.opener);
    };
    card.focus();
    return { ...menu, card, moves, blurs };
  }

  const pressOpen = (opener: HTMLElement) =>
    opener.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  const keyOpen = (opener: HTMLElement) =>
    opener.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
  const unringed = { preventScroll: true, focusVisible: false };

  it('gives the button focus without a ring after a press opened the menu and a press closed it', async () => {
    for (const reason of ['backdrop', 'button'] as const) {
      const { opener, dialog, moves, blurs } = cardMenu();
      pressOpen(opener);
      Menu.closeMenu(dialog, reason);
      await closeEvents();
      expect(moves, reason).toEqual([unringed]);
      expect(blurs, reason).toEqual([]);
      expect(document.activeElement, reason).toBe(opener);
      document.body.innerHTML = '';
    }
  });

  it('leaves the button first where closing put focus back on it, so the option is carried', async () => {
    const { opener, dialog, moves, blurs } = cardMenu('button');
    pressOpen(opener);
    Menu.closeMenu(dialog, 'backdrop');
    await closeEvents();
    expect(moves).toEqual([unringed]);
    expect(blurs).toEqual([0]);
  });

  it('rings the button after a key opened the menu, and after Escape however it opened', async () => {
    for (const [open, reason] of [
      [keyOpen, 'backdrop'],
      [keyOpen, 'button'],
      [pressOpen, undefined],
      [keyOpen, undefined],
    ] as const) {
      const { opener, dialog, moves } = cardMenu();
      open(opener);
      if (reason) Menu.closeMenu(dialog, reason);
      else dialog.close();
      await closeEvents();
      expect(moves, `${open.name} ${reason ?? 'escape'}`).toEqual([{ preventScroll: true }]);
      document.body.innerHTML = '';
    }
  });

  it('gives the button focus without a ring after a press’s pick that moved focus nowhere', async () => {
    const { opener, dialog, moves } = cardMenu();
    pressOpen(opener);
    Menu.closeMenu(dialog, 'picked', true);
    await closeEvents();
    expect(moves).toEqual([unringed]);
    expect(document.activeElement).toBe(opener);
  });

  it('leaves focus where a pick moved it, and where a key opened the menu', async () => {
    const moved = cardMenu();
    const elsewhere = document.createElement('button');
    moved.card.append(elsewhere);
    pressOpen(moved.opener);
    Menu.closeMenu(moved.dialog, 'picked', true);
    elsewhere.focus();
    await closeEvents();
    expect(moved.moves).toEqual([]);
    expect(document.activeElement).toBe(elsewhere);
    document.body.innerHTML = '';

    const keyed = cardMenu();
    keyOpen(keyed.opener);
    Menu.closeMenu(keyed.dialog, 'picked', true);
    await closeEvents();
    expect(keyed.moves).toEqual([]);
  });

  it('leaves the ring a key’s pick asked for, in a menu a press opened', async () => {
    // Tab reaches the rows of a menu a press opened, and Enter picks one: the picker rings the
    // button, as a key's pick does, and the close that follows must not take the ring back.
    for (const restoresTo of ['card', 'button'] as const) {
      const { opener, dialog, moves, blurs } = cardMenu(restoresTo);
      pressOpen(opener);
      Menu.closeMenu(dialog, 'picked', false);
      opener.focus({ preventScroll: true });
      await closeEvents();
      expect(moves, restoresTo).toEqual([{ preventScroll: true }]);
      expect(blurs, restoresTo).toEqual([]);
      document.body.innerHTML = '';
    }
  });

  it('asks nothing of focus after a scroll, a resize or the button going', async () => {
    for (const reason of ['scroll', 'resize', 'gone'] as const) {
      const { opener, dialog, moves } = cardMenu();
      pressOpen(opener);
      Menu.closeMenu(dialog, reason);
      await closeEvents();
      expect(moves, reason).toEqual([]);
      document.body.innerHTML = '';
    }
  });
});

describe('a menu opening (backlog item 556)', () => {
  interface Grown {
    readonly keyframes: Keyframe[];
    readonly options: KeyframeAnimationOptions;
  }
  let grown: Grown[];
  let reduce: boolean;

  beforeEach(() => {
    grown = [];
    reduce = false;
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (
      keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      grown.push({
        keyframes: keyframes as Keyframe[],
        options: options as KeyframeAnimationOptions,
      });
      return { finished: Promise.resolve(), cancel: () => {} } as unknown as Animation;
    });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion: reduce'),
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** A menu 200 × 120, below or above a 40 × 36 button at (100, top), in a 1000 × 800 window. */
  function placed(top: number) {
    const root = document.createElement('div');
    document.body.append(root);
    const { opener, dialog } = addMenu(root, LEGEND);
    vi.spyOn(opener, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, top, 40, 36));
    vi.spyOn(dialog, 'getBoundingClientRect').mockImplementation(() => {
      const left = parseFloat(dialog.style.left) || 0;
      const y = parseFloat(dialog.style.top) || 0;
      return new DOMRect(left, y, 200, 120);
    });
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    return { opener, dialog };
  }

  it('grows out of the edge nearest its button, under its middle, opaque from the start', () => {
    const below = placed(100);
    below.opener.click();
    expect(below.dialog.open).toBe(true);
    expect(grown).toHaveLength(1);
    // The button's middle is 20px past the menu's start; below the button, the menu's top.
    expect(grown[0].keyframes).toEqual([
      { transform: `scale(${Menu.MENU_GROW_FROM})`, transformOrigin: '20px 0px' },
      { transform: 'scale(1)', transformOrigin: '20px 0px' },
    ]);
    expect(grown[0].options).toEqual({
      duration: Menu.MENU_GROW_MS,
      easing: Menu.MENU_GROW_EASING,
    });
    // Nothing of the menu fades: what is under it never shows through.
    expect(grown[0].keyframes.some((frame) => 'opacity' in frame)).toBe(false);
    Menu.closeMenus(document.body);

    // Above its button, near the window's foot, it grows from its bottom edge.
    const above = placed(740);
    above.opener.click();
    expect(grown[1].keyframes[0]).toEqual({
      transform: `scale(${Menu.MENU_GROW_FROM})`,
      transformOrigin: '20px 120px',
    });
  });

  it('is placed by its size as laid out while its grow still plays', () => {
    const { opener, dialog } = placed(100);
    opener.click();
    const left = dialog.style.left;
    // Placed again mid-grow, it is drawn at 95%: read as laid out, it stays where it is.
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          transform: `matrix(${Menu.MENU_GROW_FROM}, 0, 0, ${Menu.MENU_GROW_FROM}, 0, 0)`,
        }) as CSSStyleDeclaration,
    );
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 140, 200 * Menu.MENU_GROW_FROM, 120 * Menu.MENU_GROW_FROM),
    );
    vi.spyOn(opener, 'getBoundingClientRect').mockReturnValue(new DOMRect(860, 100, 40, 36));
    Menu.repositionMenus(document.body);
    // Its button now ends 100px from the window's edge: a 200px menu is held 8px inside it.
    expect(dialog.style.left).toBe(`${1000 - 8 - 200}px`);
    expect(left).toBe('100px');
  });

  it('is kept inside the part of a pinch-zoomed page in sight (backlog item 859)', () => {
    const { opener, dialog } = placed(100);
    vi.restoreAllMocks();
    // Safari's window reports the 400 × 320 in sight; the page is 1000 × 800, from (500, 80).
    const viewport = fakePinch({
      width: 1000,
      height: 800,
      scale: 2.5,
      left: 500,
      top: 80,
      webkit: true,
    });
    // Safari measures the button from the part in sight: at (760, 340) on the page.
    const button = vi.spyOn(opener, 'getBoundingClientRect');
    button.mockReturnValue(new DOMRect(260, 260, 40, 36));
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 120));
    opener.click();
    // Its right edge 8px inside what is in sight, and above the button, where there is no room below.
    expect(dialog.style.left).toBe(`${500 + 400 - 8 - 200}px`);
    expect(dialog.style.top).toBe(`${340 - 4 - 120}px`);

    // A pan down the page takes the button above what is in sight: the menu stays at its top.
    // Safari scrolls the window first, which moves the button in client coordinates only.
    button.mockReturnValue(new DOMRect(260, -60, 40, 36));
    viewport.pan(500, 400);
    expect(dialog.open).toBe(true);
    expect(dialog.style.top).toBe(`${400 + 8}px`);

    // As the zoom ends Safari resizes the window, which leaves the menu open, back beside its button.
    button.mockReturnValue(new DOMRect(760, 340, 40, 36));
    viewport.zoom(1, 0, 0);
    expect(dialog.open).toBe(true);
    expect(dialog.style.top).toBe(`${340 + 36 + 4}px`);
  });

  it('opens at once where the system asks for less motion', () => {
    reduce = true;
    const { opener, dialog } = placed(100);
    opener.click();
    expect(dialog.open).toBe(true);
    expect(grown).toEqual([]);
  });
});
