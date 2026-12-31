/**
 * The mode button at the end of the heading row and the menu it opens: how a layout is drawn, how
 * many days or weeks of it, and its lanes. One of the toolbar's menus (`menu.ts`), drawn from what
 * `modes-controller.ts` says is there to choose.
 */

import { mdiCheck, mdiMenuDown, mdiMinus, mdiPlus } from '@mdi/js';
import { TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import * as LaneRender from './lanes';
import * as Menu from './menu';
import { renderPictogram } from './pictogram';
import type { PictogramRect } from './view-pictograms';

/** How the button is drawn: its full name, a shorter one, or its mode's pictogram. */
export type ModeForm = 'full' | 'brief' | 'icon';

/** One mode in the menu. */
export interface ModeMenuRow {
  readonly mode: string;
  /** The mode a press asks for, on the row of one that stands in for it, whose row it then becomes. */
  readonly asks?: string;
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

/** The list of who has a lane of their own (backlog item 970). */
export interface OwnLanes {
  readonly label: string;
  /** "2 of 4". */
  readonly value: string;
  /** Whether the list is unfolded. */
  readonly open: boolean;
  /** What becomes of everybody else. */
  readonly hint: string;
  readonly rows: ReadonlyArray<{
    readonly head: LaneRender.LaneHead;
    readonly on: boolean;
    /** False where a press would leave fewer than two lanes: it stays, dimmed, and does nothing. */
    readonly possible: boolean;
  }>;
  /** The lane everybody else shares, there once somebody does. */
  readonly others?: {
    readonly label: string;
    readonly who: string;
    readonly on: boolean;
    readonly possible: boolean;
  };
  /** Why a check can't go: "Two lanes at least". */
  readonly least: string;
  /** Said by the button while that lane is hidden, and its events with it. */
  readonly hiding?: string;
  readonly onList: () => void;
  readonly onLane: (key: string) => void;
  readonly onOthers: () => void;
}

/** The mode's switch for lanes. */
export interface ModeSwitch {
  readonly label: string;
  readonly on: boolean;
  /** Why it can't be turned on here: "Needs a wider card: Lanes". It stays, dimmed, and does nothing. */
  readonly note?: string;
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
  readonly lanes?: ModeSwitch;
  /** Who has a lane of their own, where the layout draws lanes and there is a choice. */
  readonly ownLanes?: OwnLanes;
  /** Which modes the width leaves out, and which the height, a sentence each. */
  readonly missing?: ReadonlyArray<string>;
  /** What a press in the open menu came to, said once. */
  readonly said: string;
  /** Called as the menu is about to open. */
  readonly onOpen?: () => void;
  readonly onPick: (mode: string, keyed: boolean) => void;
  readonly onStep: (by: -1 | 1) => void;
  readonly onAuto: () => void;
  readonly onLanes: (keyed: boolean) => void;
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

/** The switch for lanes, and under it why it can't be turned on here. */
function renderLanesSwitch(
  { label, on, note }: ModeSwitch,
  press: (keyed: boolean) => void,
): TemplateResult {
  return html`<button
      type="button"
      class="custom-menu-row mode-switch"
      data-switch="lanes"
      role="menuitemcheckbox"
      aria-checked=${on ? 'true' : 'false'}
      aria-disabled=${note === undefined ? nothing : 'true'}
      aria-describedby=${note === undefined ? nothing : 'mode-switch-lanes'}
      @click=${(ev: MouseEvent) => {
        ev.stopPropagation();
        if (note === undefined) press(ev.detail === 0);
      }}
    >
      <span class="custom-menu-label">${label}</span>
      <span class="mode-switch-track" aria-hidden="true"></span>
    </button>
    ${
      note === undefined
        ? nothing
        : html`<div id="mode-switch-lanes" class="mode-note">${note}</div>`
    }`;
}

/** What names a sentence about missing modes, for the menu they describe. */
const missingId = (at: number) => `mode-menu-missing${at === 0 ? '' : `-${at + 1}`}`;

/** One check of the list: a lane's, or the lane everybody else shares. */
function renderLaneCheck(
  { on, possible }: { readonly on: boolean; readonly possible: boolean },
  face: unknown,
  press: () => void,
): TemplateResult {
  return html`<button
    type="button"
    class="custom-menu-row lane-check"
    role="menuitemcheckbox"
    aria-checked=${on ? 'true' : 'false'}
    aria-disabled=${possible ? nothing : 'true'}
    aria-describedby=${possible ? nothing : 'mode-lanes-least'}
    @click=${(ev: Event) => {
      ev.stopPropagation();
      if (possible) press();
    }}
  >
    <span class="lane-check-box" aria-hidden="true"
      >${on ? icon(mdiCheck, 'lane-check-tick') : nothing}</span
    >
    ${face}
  </button>`;
}

/**
 * Who has a lane of their own: a line that says how many do, and unfolds the list of them. Whoever is
 * unchecked shares one lane, which has a check of its own under theirs.
 */
function renderOwnLanes(own: OwnLanes): TemplateResult {
  const { others } = own;
  const bound = own.rows.some(({ possible }) => !possible) || others?.possible === false;
  return html`<button
      type="button"
      class="custom-menu-row lanes-choice"
      role="menuitem"
      aria-expanded=${own.open ? 'true' : 'false'}
      @click=${(ev: Event) => {
        ev.stopPropagation();
        own.onList();
      }}
    >
      <span class="custom-menu-label">${own.label}</span>
      <span class="lanes-choice-value">${own.value}</span>
      ${icon(mdiMenuDown, 'mode-button-caret')}
    </button>
    ${
      own.open
        ? html`<div class="lanes-choice-list" role="group" aria-label=${own.label}>
            ${own.rows.map((row) =>
              renderLaneCheck(
                row,
                html`<span
                  class="lane-check-face"
                  style=${`--calendar-card-lane-accent: ${row.head.accent}`}
                  ><span class="lane-label" aria-hidden="true"
                    >${LaneRender.laneMark(row.head)}</span
                  ><span class="custom-menu-label">${row.head.name}</span></span
                >`,
                () => own.onLane(row.head.key),
              ),
            )}
            <div class="mode-note">${own.hint}</div>
            ${
              others
                ? renderLaneCheck(
                    others,
                    html`<span class="lane-check-face"
                      ><span class="lane-label" aria-hidden="true"
                        >${LaneRender.othersMark(others.label)}</span
                      ><span class="layout-menu-label"
                        >${others.label}<span class="mode-line">${others.who}</span></span
                      ></span
                    >`,
                    own.onOthers,
                  )
                : nothing
            }
            ${bound ? html`<div id="mode-lanes-least" class="mode-note">${own.least}</div>` : nothing}
          </div>`
        : nothing
    }`;
}

/** The button's forms, in the order the card measures them (`_syncMonthFit`). */
const FORMS: ReadonlyArray<ModeForm> = ['full', 'brief', 'icon'];

/** What the button draws in a form: its word or its pictogram, and the caret. */
type ModeFace = Pick<ModeMenu, 'label' | 'brief' | 'pictogram'>;

const face = (menu: ModeFace, form: ModeForm) =>
  html`${
    form === 'icon'
      ? renderPictogram(menu.pictogram)
      : html`<span>${form === 'brief' ? (menu.brief ?? menu.label) : menu.label}</span>`
  }${icon(mdiMenuDown, 'mode-button-caret')}`;

/** Measure every offered face, without adding any of them to the tab order. */
export function renderTitleModes(faces: ReadonlyArray<ModeFace>): TemplateResult {
  return html`<span class="mode-measure title-mode-measure" aria-hidden="true">
    ${FORMS.map((form) =>
      faces.map(
        (menu) =>
          html`<span class="mode-control mode-button" data-form=${form}>${face(menu, form)}</span>`,
      ),
    )}
    <span class="title-arrow-probe"></span>
  </span>`;
}

/**
 * Render the mode button and its menu.
 *
 * The button names the mode drawn, with the toolbar's caret. Where the heading row has no room for a
 * word it draws the mode's pictogram and the caret, named by its tooltip.
 *
 * The menu is a menu of items: the modes, of which one is checked; under a rule how many days or
 * weeks, with Auto, fewer and more; and the switch for lanes. A press on a mode closes it where the
 * menu holds nothing else, and every other press keeps it open and focus where it is. An item at its
 * end is marked disabled and keeps its focus. Its last lines say which modes the width leaves out and
 * which the height, which describes the menu as well.
 *
 * @param menu - What there is to choose
 * @returns The button and its menu
 */
export function renderModeMenu(menu: ModeMenu): TemplateResult {
  const { form, rows, count, lanes, missing = [] } = menu;
  const hiding = menu.ownLanes?.hiding;
  const name = hiding === undefined ? menu.name : `${menu.name}. ${hiding}`;
  const more = [count, lanes, menu.ownLanes].some((each) => each !== undefined);
  const open = (ev: MouseEvent) => {
    ev.stopPropagation();
    const dialog = (ev.currentTarget as HTMLElement).nextElementSibling;
    if (dialog instanceof HTMLDialogElement) {
      // As left the last time, since closing draws nothing.
      if (menu.ownLanes?.open && !dialog.open) menu.ownLanes.onList();
      if (!dialog.open && !menu.inert) menu.onOpen?.();
      Menu.pressMenuButton(ev, dialog, menu.inert, MODE_MENU);
    }
  };
  const pick =
    ({ mode, asks = mode, leadsOn }: ModeMenuRow) =>
    (ev: MouseEvent) => {
      ev.stopPropagation();
      const dialog = (ev.currentTarget as HTMLElement).closest('dialog');
      const opener = dialog?.previousElementSibling;
      if (!more && !leadsOn && dialog) {
        Menu.closeMenu(dialog, 'picked', ev.detail > 0);
        if (ev.detail === 0 && opener instanceof HTMLElement) opener.focus({ preventScroll: true });
      }
      menu.onPick(asks, ev.detail === 0);
    };
  return html`<div class="mode-menu-slot">
    <button
      type="button"
      class=${hiding === undefined ? 'mode-control mode-button' : 'mode-control mode-button hiding'}
      data-form=${form}
      aria-haspopup="menu"
      aria-expanded="false"
      aria-label=${name}
      title=${form === 'full' && hiding === undefined ? nothing : name}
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
        aria-describedby=${missing.length === 0 ? nothing : missing.map((_, at) => missingId(at)).join(' ')}
      >
        ${repeat(
          rows,
          // A row may come or go in the open menu, and the one with focus stays itself.
          ({ mode, asks = mode }) => asks,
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
        ${lanes ? renderLanesSwitch(lanes, menu.onLanes) : nothing}
        ${menu.ownLanes ? renderOwnLanes(menu.ownLanes) : nothing}
      </div>
      ${
        missing.length === 0
          ? nothing
          : missing.map(
              (line, at) => html`<div id=${missingId(at)} class="mode-note">${line}</div>`,
            )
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
