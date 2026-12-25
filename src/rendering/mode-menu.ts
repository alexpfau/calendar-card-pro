/**
 * The mode button at the end of the heading row and the menu it opens: how a layout is drawn, how
 * many days or weeks of it, and the switches: Grid's lanes, List's days in columns. One of the toolbar's menus (`menu.ts`), drawn from
 * what `modes-controller.ts` says is there to choose.
 */

import { mdiCheck, mdiMenuDown, mdiMinus, mdiPlus } from '@mdi/js';
import { TemplateResult, html, nothing } from 'lit';

import * as Menu from './menu';
import { renderPictogram } from './pictogram';
import type { PictogramRect } from './view-pictograms';

/** How the button is drawn: its full name, a shorter one, or its mode's pictogram. */
export type ModeForm = 'full' | 'brief' | 'icon';

/** One mode in the menu. */
export interface ModeMenuRow {
  readonly mode: string;
  readonly label: string;
  /** Its name for assistive technology, where the label alone leaves out what it is. */
  readonly spoken?: string;
  readonly line: string;
  readonly pictogram: ReadonlyArray<PictogramRect>;
  readonly checked: boolean;
  /** Whether the menu has more to choose once it is picked, and so stays open. */
  readonly leadsOn: boolean;
}

/** One of the count's two buttons. */
interface CountStep {
  readonly label: string;
  /** False at an end, where it stays, dimmed, and does nothing. */
  readonly possible: boolean;
}

/** What the card hands the toolbar for the mode button. */
export interface ModeMenu {
  /** The mode drawn, as the button names it, and shorter where the name has a part to spare. */
  readonly label: string;
  readonly brief?: string;
  readonly pictogram: ReadonlyArray<PictogramRect>;
  readonly form: ModeForm;
  /** "Mode: Day Cards", the button's name and its tooltip while it draws a pictogram. */
  readonly name: string;
  /** True while the card is being edited: the button is drawn, and opens nothing. */
  readonly inert: boolean;
  /**
   * Whether the button is enough for the toolbar to be drawn: a card that asks for it, with the
   * switcher or by itself, may have no other control. Over an opened day it is not.
   */
  readonly alone: boolean;
  /** The modes to choose from; none where there is one. */
  readonly rows: ReadonlyArray<ModeMenuRow>;
  readonly count?: {
    readonly name: string;
    /** The line as a whole: "Days, 5, Automatic". */
    readonly spoken: string;
    readonly value: number;
    readonly auto: { readonly label: string; readonly spoken: string; readonly on: boolean };
    readonly fewer: CountStep;
    readonly more: CountStep;
    /** "7 where there is room", while fewer fit than were asked for. */
    readonly room?: string;
  };
  /** The layout's one switch: Grid's lanes, or List's days in columns. */
  readonly toggle?: { readonly label: string; readonly on: boolean };
  /** Which modes the width leaves out. */
  readonly missing?: string;
  /** What a press in the open menu came to, said once. */
  readonly said: string;
  readonly onPick: (mode: string) => void;
  readonly onStep: (by: -1 | 1) => void;
  readonly onAuto: () => void;
  readonly onToggle: () => void;
}

const MODE_MENU: Menu.MenuParts = {
  kind: 'mode',
  surface: 'layout-menu-surface',
  page: 'layout-menu-page',
  align: 'end',
};

const icon = (path: string, className: string) =>
  html`<svg class=${className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d=${path}></path>
  </svg>`;

/**
 * Moves focus in the menu: up and down through everything in it, wrapping at either end, and left
 * and right among the count's three, which stand in one line and mirror with the card.
 */
function moveInModeMenu(ev: KeyboardEvent): void {
  const menu = ev.currentTarget as HTMLElement;
  const from = ev.target as HTMLElement;
  const across = ev.key === 'ArrowLeft' || ev.key === 'ArrowRight';
  const line = across ? from.closest<HTMLElement>('.mode-count') : menu;
  if (!line) return;
  const items = [...line.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  const at = items.indexOf(from);
  const last = items.length - 1;
  let to: number;
  if (across) {
    const forward = (ev.key === 'ArrowRight') !== (getComputedStyle(line).direction === 'rtl');
    to = Math.max(0, Math.min(last, at + (forward ? 1 : -1)));
  } else if (ev.key === 'ArrowDown') to = at === last ? 0 : at + 1;
  else if (ev.key === 'ArrowUp') to = at <= 0 ? last : at - 1;
  else if (ev.key === 'Home') to = 0;
  else if (ev.key === 'End') to = last;
  else return;
  ev.preventDefault();
  items[to]?.focus();
}

function renderCount(count: NonNullable<ModeMenu['count']>, menu: ModeMenu): TemplateResult {
  const press = (run: () => void) => (ev: Event) => {
    ev.stopPropagation();
    run();
  };
  const step = (by: -1 | 1, { label, possible }: CountStep) =>
    html`<button
      type="button"
      class="mode-control mode-step"
      role="menuitem"
      aria-label=${label}
      aria-disabled=${possible ? 'false' : 'true'}
      title=${label}
      @click=${press(() => {
        if (possible) menu.onStep(by);
      })}
    >
      ${icon(by < 0 ? mdiMinus : mdiPlus, 'toolbar-button-icon')}
    </button>`;
  return html`<div class="mode-count" role="group" aria-label=${count.spoken}>
      <span class="mode-count-name" aria-hidden="true">${count.name}</span>
      <button
        type="button"
        class="mode-control mode-auto"
        role="menuitemcheckbox"
        aria-checked=${count.auto.on ? 'true' : 'false'}
        aria-label=${count.auto.spoken}
        @click=${press(menu.onAuto)}
      >
        ${count.auto.label}
      </button>
      ${step(-1, count.fewer)}
      <span class="mode-count-value" aria-hidden="true">${count.value}</span>
      ${step(1, count.more)}
    </div>
    ${count.room === undefined ? nothing : html`<div class="mode-note">${count.room}</div>`}`;
}

/** The button's forms, in the order the card measures them (`_syncMonthFit`). */
const FORMS: ReadonlyArray<ModeForm> = ['full', 'brief', 'icon'];

/** What the button draws in a form: its word or its pictogram, and the caret. */
const face = (menu: ModeMenu, form: ModeForm) =>
  html`${
    form === 'icon'
      ? renderPictogram(menu.pictogram)
      : html`<span>${form === 'brief' ? (menu.brief ?? menu.label) : menu.label}</span>`
  }${icon(mdiMenuDown, 'mode-button-caret')}`;

/**
 * Render the mode button and its menu.
 *
 * The button names the mode drawn, with the toolbar's caret. Where the heading row has no room for a
 * word it draws the mode's pictogram and the caret, named by its tooltip.
 *
 * The menu is a menu of items: the modes, of which one is checked; under a rule how many days or
 * weeks, with Auto, fewer and more; and the switches. A press on a mode closes it where the menu
 * holds nothing else, and every other press keeps it open and focus where it is. An item at its end
 * is marked disabled and keeps its focus. Its last line says which modes the width leaves out, which
 * describes the menu as well.
 *
 * @param menu - What there is to choose
 * @returns The button and its menu
 */
export function renderModeMenu(menu: ModeMenu): TemplateResult {
  const { form, rows, count, toggle } = menu;
  const more = count !== undefined || toggle !== undefined;
  const open = (ev: MouseEvent) => {
    ev.stopPropagation();
    const dialog = (ev.currentTarget as HTMLElement).nextElementSibling;
    if (dialog instanceof HTMLDialogElement) {
      Menu.pressMenuButton(ev, dialog, menu.inert, MODE_MENU);
    }
  };
  const pick =
    ({ mode, leadsOn }: ModeMenuRow) =>
    (ev: MouseEvent) => {
      ev.stopPropagation();
      const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
      const opener = dialog?.previousElementSibling;
      if (!more && !leadsOn && dialog) {
        Menu.closeMenu(dialog, 'picked', ev.detail > 0);
        if (ev.detail === 0 && opener instanceof HTMLElement) opener.focus({ preventScroll: true });
      }
      menu.onPick(mode);
    };
  return html`<div class="mode-menu-slot">
    <button
      type="button"
      class="mode-control mode-button"
      data-form=${form}
      aria-haspopup="menu"
      aria-expanded="false"
      aria-label=${menu.name}
      title=${form === 'full' ? nothing : menu.name}
      @pointerdown=${stopPress}
      @click=${open}
    >
      ${face(menu, form)}
    </button>
    <dialog
      class="layout-menu mode-menu"
      tabindex="-1"
      aria-label=${menu.name}
      @pointerdown=${stopPress}
      @click=${Menu.closeOnPressOutside}
      @keydown=${moveInModeMenu}
    >
      <div
        class="layout-menu-list"
        role="menu"
        aria-label=${menu.name}
        aria-describedby=${menu.missing === undefined ? nothing : 'mode-menu-missing'}
      >
        ${rows.map(
          (row) =>
            html`<button
              type="button"
              class=${row.checked ? 'layout-menu-row selected' : 'layout-menu-row'}
              data-mode=${row.mode}
              role="menuitemradio"
              aria-checked=${row.checked ? 'true' : 'false'}
              aria-label=${row.spoken === undefined ? nothing : `${row.spoken}. ${row.line}`}
              ?autofocus=${row.checked}
              @click=${pick(row)}
            >
              ${renderPictogram(row.pictogram)}
              <span class="layout-menu-label"
                >${row.label}<span class="mode-line">${row.line}</span></span
              >
              ${row.checked ? icon(mdiCheck, 'layout-menu-check') : nothing}
            </button>`,
        )}
        ${rows.length > 0 && more ? html`<div class="mode-rule" role="separator"></div>` : nothing}
        ${count ? renderCount(count, menu) : nothing}
        ${
          toggle
            ? html`<button
                type="button"
                class="custom-menu-row mode-switch"
                role="menuitemcheckbox"
                aria-checked=${toggle.on ? 'true' : 'false'}
                @click=${(ev: Event) => {
                  ev.stopPropagation();
                  menu.onToggle();
                }}
              >
                <span class="custom-menu-label">${toggle.label}</span>
                <span class="mode-switch-track" aria-hidden="true"></span>
              </button>`
            : nothing
        }
      </div>
      ${
        menu.missing === undefined
          ? nothing
          : html`<div id="mode-menu-missing" class="mode-note">${menu.missing}</div>`
      }
      <span class="toolbar-range-text" role="status">${menu.said}</span>
      <span class="layout-menu-surface" aria-hidden="true"></span>
      <span class="layout-menu-page" aria-hidden="true"></span>
    </dialog>
    <span class="mode-measure" aria-hidden="true"
      >${FORMS.map(
        (each) =>
          html`<span class="mode-control mode-button" data-form=${each}>${face(menu, each)}</span>`,
      )}</span
    >
  </div>`;
}

/** Keeps a press on the button and in its menu from the card (`Toolbar.stopCardGesture`). */
function stopPress(ev: Event): void {
  ev.stopPropagation();
}
