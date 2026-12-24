/**
 * The one dropdown every popover choice opens (backlog item 843): the event popover's Calendar and
 * its repeat rows, the to-do popover's List, Priority and Assigned to, and the add form's List. A
 * button that names the choice and its value, and a menu of the options beside it, drawn the same
 * and answering the same keys wherever it is, in place of the browser's own select list, which
 * looked like the system's beside the card's own menus.
 *
 * The menu is a native `<dialog>` opened through the toolbar's controller (`menu.ts`), so it reaches
 * the top layer over a popover as over the card, is placed beside its button within the viewport,
 * grows out of it, is painted opaque, and closes on a press outside it, Escape, a scroll that moves
 * its button and a resize, with focus back on its button. `todos.js` draws it through the kit, so
 * both bundles open the same menu.
 *
 * Its options are a listbox: the arrows, Home and End move between them, skipping one that cannot
 * be picked; typing a name's first letters moves to it; Enter, Space or a press picks; Escape and
 * Tab close it. The option held is checked, and is where focus lands as a key opens it.
 *
 * A choice of several (`multiple`, the to-do's Assigned to, backlog item 849) is a listbox that
 * says so: Enter, Space or a press toggles an option and the menu stays open, focus on that
 * option, until Escape, Tab, a press outside or on its button closes it. An option marked `closes`
 * (Assigned to's None) is picked as in a choice of one, the menu closing.
 */

import { type CSSResult, type TemplateResult, css, html, nothing, svg } from 'lit';

import { fadeEdges } from './edge-fade';
import { type MenuParts, closeMenu, closeOnPressOutside, openMenu } from './menu';
import { MENU_CHECK_INK, MENU_CHECK_TINT, MENU_EDGE, MENU_RADIUS, MENU_SHADOW } from './menu-look';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** One option of a choice. */
export interface ChoiceOption {
  /** What a pick hands back, unique among the options. */
  readonly key: string;
  /** Its words: what it reads as, its name, and what typing finds it by. */
  readonly label: string;
  /** Drawn before the words: a calendar's or list's dot, a face, a priority's marks. */
  readonly lead?: TemplateResult;
  /** Whether it is the value held, checked. */
  readonly selected?: boolean;
  /** Whether it is shown but cannot be picked, as a list no longer on show. */
  readonly disabled?: boolean;
  /** Whether a line separates it from the options before it, as after Reminders' None. */
  readonly lineBefore?: boolean;
  /** In a choice of several, whether picking it closes the menu, as None does. */
  readonly closes?: boolean;
}

/** A choice: the button that opens it, and its menu. */
export interface Choice {
  /** The menu's id, unique in the root it is drawn in; its list is `${id}-list`. */
  readonly id: string;
  /** The list's name: what the choice is, as its field's label says. */
  readonly name: string;
  readonly options: readonly ChoiceOption[];
  /**
   * Takes the option picked, never the one already held where it is held alone; the menu has closed
   * by then. In a choice of several it takes every option pressed but a `closes` one already held,
   * and the menu stays open unless the option `closes`.
   */
  readonly pick: (key: string) => void;
  /** Whether options toggle, any number held, the menu staying open between picks. */
  readonly multiple?: boolean;
  /** The button: its classes, what it draws, and its name and description where it needs them. */
  readonly trigger: {
    readonly className: string;
    readonly content: TemplateResult;
    readonly label?: string;
    /** Its tooltip, where what it draws names less than its label says. */
    readonly title?: string;
    readonly describedBy?: string;
    readonly disabled?: boolean;
  };
  /**
   * Which inline edge of the button the menu lines up with: `end` for a field row, whose value
   * sits at its end; `start`, the default, for a button that holds the value itself.
   */
  readonly align?: 'start' | 'end';
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** The menu's stand-ins, which its controller paints its surface from (`menu.ts` › `paintMenu`). */
const PARTS: Readonly<Record<'start' | 'end', MenuParts>> = {
  start: { kind: 'choice', surface: 'choice-menu-surface', page: 'choice-menu-page' },
  end: { kind: 'choice', surface: 'choice-menu-surface', page: 'choice-menu-page', align: 'end' },
};

/** How long a pause in typing starts a new search, as the browser's own lists wait. */
export const TYPE_AHEAD_MS = 800;

/** The check before the option held (mdi check). */
const CHECK = 'M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z';

//-----------------------------------------------------------------------------
// KEYS
//-----------------------------------------------------------------------------

/** What has been typed into the open menu, and when last. One keyboard types at a time. */
let typed = { text: '', at: 0 };

/**
 * The menu's options as drawn.
 *
 * @param dialog - The menu
 * @returns Its options, in order
 */
function optionsOf(dialog: HTMLDialogElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>('.choice-option')];
}

/**
 * Whether an option can be picked.
 *
 * @param option - The option
 * @returns True unless it is shown disabled
 */
function pickable(option: HTMLElement): boolean {
  return option.getAttribute('aria-disabled') !== 'true';
}

/**
 * Focuses an option, scrolled into the menu's view.
 *
 * @param option - The option, if any
 */
function focusOption(option: HTMLElement | undefined): void {
  if (!option) return;
  option.focus({ preventScroll: true });
  option.scrollIntoView?.({ block: 'nearest' });
}

/**
 * The option a key starts from where none has focus: the one held, else the first or the last
 * that can be picked.
 *
 * @param dialog - The menu
 * @param last - Whether to start from the end
 * @returns The option
 */
function startOption(dialog: HTMLDialogElement, last = false): HTMLElement | undefined {
  const options = optionsOf(dialog).filter(pickable);
  return (
    options.find((option) => option.getAttribute('aria-selected') === 'true') ??
    (last ? options[options.length - 1] : options[0])
  );
}

/**
 * The option whose words begin with what has been typed, searching from the one after `from`
 * round to it; the same letter typed again moves on among the options it begins.
 *
 * @param options - The options that can be picked
 * @param from - Where focus is, or -1
 * @param text - What has been typed, lowercased
 * @returns The option, if any matches
 */
export function typedOption(
  options: readonly HTMLElement[],
  from: number,
  text: string,
): HTMLElement | undefined {
  const words = (option: HTMLElement) =>
    (option.dataset.label ?? option.textContent ?? '').trim().toLocaleLowerCase();
  const repeated = text.length > 1 && [...text].every((letter) => letter === text[0]);
  const wanted = repeated ? text[0] : text;
  // A new search starts at the option focused, so a longer prefix keeps it where it still fits.
  const start = wanted.length > 1 ? Math.max(from, 0) : from + 1;
  for (let step = 0; step < options.length; step += 1) {
    const option = options[(start + step) % options.length];
    if (option && words(option).startsWith(wanted)) return option;
  }
  return undefined;
}

/**
 * The menu's keys (`Choice`'s docblock). Every key it acts on goes no further, so the popover or
 * card around it does not act on it too.
 *
 * @param ev - The key
 */
function menuKeys(ev: KeyboardEvent): void {
  const dialog = ev.currentTarget as HTMLDialogElement;
  const options = optionsOf(dialog).filter(pickable);
  const at = options.indexOf(ev.target as HTMLElement);
  const handled = () => {
    ev.preventDefault();
    ev.stopPropagation();
  };
  const go = (option: HTMLElement | undefined) => {
    typed = { text: '', at: 0 };
    handled();
    focusOption(option);
  };
  if (ev.isComposing) return;
  switch (ev.key) {
    case 'ArrowDown':
      return go(at < 0 ? startOption(dialog) : options[(at + 1) % options.length]);
    case 'ArrowUp':
      return go(
        at < 0 ? startOption(dialog, true) : options[(at - 1 + options.length) % options.length],
      );
    case 'Home':
    case 'PageUp':
      return go(options[0]);
    case 'End':
    case 'PageDown':
      return go(options[options.length - 1]);
    case 'Escape':
    case 'Tab':
      // Tab leaves the menu where it opened, as a browser's own list does, rather than walking
      // into the page behind the modal menu.
      handled();
      closeMenu(dialog, 'escape');
      return;
    default:
      break;
  }
  if (ev.key.length !== 1 || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  // Space picks or toggles the focused option, even right after typing a letter.
  if (ev.key === ' ') {
    typed = { text: '', at: 0 };
    return;
  }
  const now = Date.now();
  const text = (now - typed.at > TYPE_AHEAD_MS ? '' : typed.text) + ev.key.toLocaleLowerCase();
  typed = { text, at: now };
  handled();
  focusOption(typedOption(options, at, text));
}

/**
 * Opens a choice's menu beside its button: from a key, focus on the option held, else the first.
 *
 * @param trigger - The button
 * @param dialog - The menu
 * @param pressed - Whether a press opened it, which leaves focus on the menu itself
 * @param align - Which of the button's edges it lines up with
 */
function show(
  trigger: HTMLElement,
  dialog: HTMLDialogElement,
  pressed: boolean,
  align: 'start' | 'end',
): void {
  openMenu(dialog, trigger, pressed, PARTS[align]);
  if (!dialog.open) return;
  typed = { text: '', at: 0 };
  const held = startOption(dialog);
  if (pressed) held?.scrollIntoView?.({ block: 'nearest' });
  else focusOption(held);
}

/**
 * The menu a button opens, found by its id in the button's own root.
 *
 * @param trigger - The button
 * @param id - The menu's id
 * @returns The menu, if it is drawn
 */
function menuOf(trigger: HTMLElement, id: string): HTMLDialogElement | null {
  const root = trigger.getRootNode() as Document | ShadowRoot;
  const found = root.getElementById?.(id);
  return found instanceof HTMLDialogElement ? found : null;
}

//-----------------------------------------------------------------------------
// RENDERING
//-----------------------------------------------------------------------------

/**
 * A choice's button and its menu, side by side: the menu sits closed until the button opens it.
 *
 * @param choice - The choice
 * @returns The button and the menu
 */
export function renderChoice(choice: Choice): TemplateResult {
  const { id, trigger } = choice;
  const align = choice.align ?? 'start';
  const listId = `${id}-list`;
  const toggles = choice.multiple === true;
  const several = toggles || choice.options.filter((option) => option.selected).length > 1;
  const click = (ev: MouseEvent) => {
    const button = ev.currentTarget as HTMLElement;
    const dialog = menuOf(button, id);
    if (!dialog) return;
    if (dialog.open) closeMenu(dialog, 'button');
    else show(button, dialog, ev.detail > 0, align);
  };
  const keydown = (ev: KeyboardEvent) => {
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    const button = ev.currentTarget as HTMLButtonElement;
    const dialog = menuOf(button, id);
    if (!dialog || dialog.open || button.disabled) return;
    ev.preventDefault();
    ev.stopPropagation();
    show(button, dialog, false, align);
  };
  const pickOption = (option: ChoiceOption) => (ev: MouseEvent) => {
    if (option.disabled) return;
    // The value held, picked again, changes nothing, as a select fires no change for it: a repeat's
    // frequency picked again would otherwise start its rule over. Where several are held, picking
    // one of them keeps that one alone.
    const again = option.selected === true && (!several || (toggles && option.closes === true));
    const row = ev.currentTarget as HTMLElement;
    // A choice of several stays open on a toggle, focus on the option toggled, which a press does
    // not give a button everywhere (WebKit).
    if (toggles && option.closes !== true) {
      row.focus({ preventScroll: true });
      choice.pick(option.key);
      return;
    }
    const dialog = row.closest('dialog');
    if (dialog) closeMenu(dialog, 'picked', ev.detail > 0);
    // A key's pick leaves focus on the button, as closing the menu puts it back in a browser; a
    // pick never moves focus anywhere else. A press's is the controller's (`menu.ts`).
    if (ev.detail === 0) {
      const root = row.getRootNode() as Document | ShadowRoot;
      const opener = root.querySelector<HTMLElement>(`[aria-controls="${listId}"]`);
      if (opener && root.activeElement !== opener) opener.focus({ preventScroll: true });
    }
    if (!again) choice.pick(option.key);
  };
  return html`<button
      type="button"
      class=${trigger.className}
      aria-haspopup="listbox"
      aria-expanded="false"
      aria-controls=${listId}
      aria-label=${trigger.label ?? nothing}
      title=${trigger.title ?? nothing}
      aria-describedby=${trigger.describedBy ?? nothing}
      ?disabled=${trigger.disabled === true}
      @click=${click}
      @keydown=${keydown}
    >
      ${trigger.content}
    </button>
    <dialog
      class="choice-menu"
      id=${id}
      aria-label=${choice.name}
      @click=${closeOnPressOutside}
      @keydown=${menuKeys}
    >
      <div
        class="choice-menu-list"
        id=${listId}
        role="listbox"
        aria-label=${choice.name}
        aria-multiselectable=${several ? 'true' : nothing}
        ${fadeEdges({ axis: 'y' })}
      >
        ${choice.options.map(
          (option) =>
            html`${
                option.lineBefore
                  ? html`<div class="choice-menu-line" aria-hidden="true"></div>`
                  : nothing
              }<button
                type="button"
                class=${option.selected ? 'choice-option selected' : 'choice-option'}
                role="option"
                data-key=${option.key}
                data-label=${option.label}
                aria-selected=${option.selected ? 'true' : 'false'}
                aria-disabled=${option.disabled ? 'true' : nothing}
                tabindex="-1"
                @click=${pickOption(option)}
              >
                <span class="choice-check" aria-hidden="true"
                  >${
                    option.selected
                      ? html`<svg viewBox="0 0 24 24" focusable="false">
                          ${svg`<path d=${CHECK}></path>`}
                        </svg>`
                      : nothing
                  }</span
                >${option.lead ?? nothing}<span class="choice-word" dir="auto"
                  >${option.label}</span
                >
              </button>`,
        )}
      </div>
      <span class="choice-menu-surface" aria-hidden="true"></span>
      <span class="choice-menu-page" aria-hidden="true"></span>
    </dialog>`;
}

//-----------------------------------------------------------------------------
// STYLES
//-----------------------------------------------------------------------------

/**
 * The menu's look, wherever it opens: the popover's stylesheet holds it, and the to-do stylesheet
 * for the card's own surfaces. Over a popover its surface is the popover palette's; over the card,
 * the card's, painted opaque by its controller.
 */
export const choiceStyles: CSSResult = css`
  .choice-menu {
    position: fixed;
    inset: auto;
    box-sizing: border-box;
    min-inline-size: 200px;
    max-inline-size: min(340px, calc(100vw - 16px));
    margin: 0;
    padding: 4px;
    overflow: hidden;
    border: ${MENU_EDGE};
    border-radius: ${MENU_RADIUS};
    background-color: var(
      --calendar-card-legend-menu-surface,
      var(--choice-menu-surface, var(--ha-card-background, var(--card-background-color, #fff)))
    );
    color: var(--text, var(--primary-text-color));
    box-shadow: ${MENU_SHADOW};
    font: inherit;
    line-height: 1.3;
    /* An option answers as the controls around it do: the popover's wash over a popover, the
       card's over the card. */
    --choice-wash-hover: var(--hover-wash, var(--calendar-card-wash-hover));
    --choice-wash-pressed: var(--press-wash, var(--calendar-card-wash-pressed));
  }

  /* Over a popover, the popover's palette (popover-shell.ts): opaque white in light, the panel's
     own gray in dark. */
  .light .choice-menu {
    --choice-menu-surface: #fff;
  }

  .dark .choice-menu {
    --choice-menu-surface: #2c2c2e;
  }

  /* Nothing dims behind it: it is a menu, and a press out there closes it. */
  .choice-menu::backdrop {
    background: transparent;
  }

  .choice-menu:focus {
    outline: none;
  }

  /* The surface and the page color its controller paints it from (menu.ts › paintMenu). Never
     shown. */
  .choice-menu-surface {
    display: none;
    --calendar-card-surface-value: var(
      --choice-menu-surface,
      var(--ha-card-background, var(--card-background-color, #fff))
    );
    background: var(
      --choice-menu-surface,
      var(--ha-card-background, var(--card-background-color, #fff))
    );
    /* The check's tinted ink and an option's press wash, which the controller reads here to test
       the check on the surface. */
    color: ${MENU_CHECK_TINT};
    outline-color: var(--choice-wash-pressed);
  }

  .choice-menu-page {
    display: none;
    background-color: var(--primary-background-color);
  }

  /* Its options scroll inside its frame, which stays whole where they fade (edge-fade.ts). */
  .choice-menu[open] {
    display: flex;
    flex-direction: column;
  }

  .choice-menu-list {
    display: flex;
    flex-direction: column;
    min-block-size: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .choice-menu-list > * {
    flex-shrink: 0;
  }

  /* An option: the check column, what leads it, then its words. 36px under a mouse, 44px where a
     finger presses it. */
  .choice-option {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: 36px;
    margin: 0;
    padding-block: 4px;
    padding-inline: 8px 12px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: var(--ha-font-weight-normal, 400);
    text-align: start;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition-property: background-color, box-shadow;
    transition-duration: var(--calendar-card-motion-out, 15ms);
    transition-timing-function: linear;
  }

  @media (pointer: coarse) {
    .choice-option {
      min-block-size: 44px;
    }
  }

  @media (hover: hover) {
    .choice-option:hover {
      transition-duration: var(--calendar-card-motion-in, 15ms);
    }

    .choice-option:not([aria-disabled='true']):hover {
      background-image: linear-gradient(var(--choice-wash-hover), var(--choice-wash-hover));
    }
  }

  .choice-option:active {
    transition-duration: var(--calendar-card-motion-press, 15ms);
  }

  .choice-option:not([aria-disabled='true']):active {
    background-image: linear-gradient(var(--choice-wash-pressed), var(--choice-wash-pressed));
  }

  .choice-option:focus {
    outline: none;
  }

  .choice-option:focus-visible {
    outline: 2px solid
      var(--accent-ink, var(--calendar-card-focus-ring-color, var(--primary-color)));
    outline-offset: -2px;
  }

  .choice-option[aria-disabled='true'] {
    color: var(--dim-text, var(--secondary-text-color));
    cursor: default;
  }

  .choice-check {
    display: inline-flex;
    flex: none;
    inline-size: 18px;
    block-size: 18px;
  }

  /* The check, tinted toward the theme's primary color (menu-look.ts). */
  .choice-check > svg {
    inline-size: 18px;
    block-size: 18px;
    fill: ${MENU_CHECK_INK};
  }

  .choice-word {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .choice-menu-line {
    block-size: 1px;
    margin: 4px 8px;
    background: var(--pop-edge, var(--divider-color, rgba(0, 0, 0, 0.12)));
  }

  /* In forced colors the washes are discarded: an outline in the system's highlight instead,
     dashed under the pointer and doubled while pressed, never over the keyboard's ring. */
  @media (forced-colors: active) {
    .choice-menu {
      border-color: CanvasText;
    }

    @media (hover: hover) {
      .choice-option:not([aria-disabled='true']):hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .choice-option:not([aria-disabled='true']):active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    .choice-option:focus-visible {
      outline-color: Highlight;
    }

    .choice-check > svg {
      fill: CanvasText;
    }
  }
`;
