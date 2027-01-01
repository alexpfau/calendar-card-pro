import { type TemplateResult, css, html } from 'lit';
import { state } from 'lit/decorators.js';

import { fadeEdges } from './edge-fade';
import { selectedDayFill, selectedDayInk } from './month-marks';
import { FULL_FEEDBACK, type PointerFeedback } from './pointer-feedback';
import * as Shell from './popover-shell';
import type { PopoverAnchor } from '../interaction/popover-model';
import { languageDirection } from '../translations/language-codes';
import * as Zone from '../utils/zone';

const REPEAT_PRESS_MS = 1000;
const REPEAT_PRESS_SLOP = 4;

/** What the card's date picker and its time picker both open with. */
export interface PickerParams {
  /** The card that opens it (`utils/open-dialogs.ts`). */
  opener?: Element;
  anchor?: PopoverAnchor;
  /** The activating control when it differs from the anchor used for positioning. */
  openerRect?: DOMRectReadOnly;
  /** Whether a key opened it, which then sees where focus is, and has it scrolled into view. */
  keyboard?: boolean;
  dark: boolean;
  feedback?: PointerFeedback;
  language: string;
  attach?: (close: () => void) => () => undefined;
  /** Draws over what it was opened from, whose text must not show through the picker. */
  embedded?: boolean;
  /** Opened from a form of the card's that is a dialog itself, which closes it for Back. */
  inForm?: boolean;
  /** Runs once the modal is gone, including its closing motion and focus return. */
  didClose?: () => void;
}

/** What the card's date picker and its time picker share: the sheet, the anchor and the focus. */
export abstract class PickerShell<P extends PickerParams> extends Shell.PopoverShell {
  @state() protected _params?: P;
  /** Whether a key was used for it: a finger that opened it needs no ring around what is chosen. */
  @state() private _rings = false;
  protected override readonly _pagingKeysFirst = false;
  /**
   * How long after opening a press is the second of a double press on the field, whatever it lands
   * on. None here: the date picker ignores one where the field was (`_isRepeatPress`).
   */
  protected readonly _secondPressMs: number = 0;
  /** Whether the press under way began as such a second press. */
  private _secondPress = false;

  protected get _opener(): Element | undefined {
    return this._params?.opener;
  }

  protected get _anchor(): PopoverAnchor | undefined {
    return this._params?.anchor;
  }

  protected override get _spokenLanguage(): string {
    return this._params?.language ?? '';
  }

  protected override get _feedback(): PointerFeedback {
    return this._params?.feedback ?? FULL_FEEDBACK;
  }

  protected _clear(): void {
    const didClose = this._params?.didClose;
    this._params = undefined;
    if (didClose) queueMicrotask(didClose);
  }

  /** Sets the picker on what it opens with. */
  protected abstract _begin(params: P): void;

  /** Opens afresh, even if the dialog manager is reusing the element. */
  public showDialog(params: P): void {
    if (this._closing) this._closeNow();
    this._params = params;
    this._rings = params.keyboard === true;
    this._secondPress = false;
    this._begin(params);
    this._onClosed = params.attach?.(() => this.closeDialog());
    if (params.inForm) {
      this._wantOpen = true;
      this.requestUpdate();
    } else this._opens();
  }

  /** Whether it is playing its way out, and counts as closed for whoever opened it. */
  public get isClosing(): boolean {
    return this._closing;
  }

  /** The dialog manager's Back action cancels without picking anything. */
  public closeDialog(): boolean {
    return this._closing || this._finish();
  }

  /**
   * The picker can open over its trigger. Ignore a repeat press there, not a choice elsewhere.
   *
   * @param event - The press
   * @returns Whether to ignore it
   */
  protected _isRepeatPress(event: MouseEvent): boolean {
    const rect = this._params?.openerRect ?? this._params?.anchor?.rect;
    return (
      event.detail > 0 &&
      !!rect &&
      Date.now() - this._openedAt < REPEAT_PRESS_MS &&
      event.clientX >= rect.left - REPEAT_PRESS_SLOP &&
      event.clientX <= rect.right + REPEAT_PRESS_SLOP &&
      event.clientY >= rect.top - REPEAT_PRESS_SLOP &&
      event.clientY <= rect.bottom + REPEAT_PRESS_SLOP
    );
  }

  protected readonly _cancel = (event: MouseEvent): void => {
    if (this._closing) return;
    this._guardRepeatPress(event, true);
    this.closeDialog();
  };

  /** A press on the backdrop, which cancels unless a picker says otherwise. */
  protected _pressOutside(event: MouseEvent): void {
    this._cancel(event);
  }

  /**
   * Keeps the second press of a double press on the field from everything in the picker, and, where it
   * lands beside it, from taking the focus. Keys have none.
   */
  private readonly _secondPressGuard = {
    capture: true,
    handleEvent: (event: MouseEvent): void => {
      const early = Date.now() - this._openedAt < this._secondPressMs;
      if (event.type === 'pointerdown') {
        this._secondPress = early;
        return;
      }
      if (!event.detail || !(early || this._secondPress)) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };

  /** The keys pressed in the picker. */
  protected abstract _key(event: KeyboardEvent): void;

  /** Whether a key is a plain one the picker may take. */
  protected _takesKey(event: KeyboardEvent): boolean {
    return !(
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      Shell.isComposing(event)
    );
  }

  protected _renderFrame(params: P, content: TemplateResult): TemplateResult {
    return html` <dialog
      class="${params.dark ? 'dark' : 'light'} ${this._sheet ? 'sheet' : 'popover'}${params.embedded ? ' embedded' : ''}${this._rings ? ' rings' : ''}"
      ?data-placed=${this._sheet || !!this._place}
      style=${Shell.placedStyle(this._sheet, this._place, this._lift)}
      aria-labelledby="picker-title"
      @cancel=${(event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        this.closeDialog();
      }}
      @pointerdown=${(event: PointerEvent) => {
        this._backdropDown = event.target === this._dialog;
      }}
      @mousedown=${this._secondPressGuard}
      @click=${(event: MouseEvent) => {
        if (this._isBackdropPress(event)) this._pressOutside(event);
      }}
      @keydown=${(event: KeyboardEvent) => {
        this._rings = true;
        this._key(event);
      }}
    >
      <div
        class="panel ${this._scrolls ? 'scrolls' : ''}"
        lang=${params.language}
        dir=${languageDirection(params.language)}
        style="${this._roomStyle}${this._place?.arrow ? `transform-origin:${Shell.arrowPoint(this._place.arrow)}` : ''}"
        @pointerdown=${this._secondPressGuard}
        @click=${this._secondPressGuard}
      >
        <div class="panel-body" ${fadeEdges(Shell.BODY_FADES)}>
          ${Shell.renderGrabber(this._sheet)}${content}
        </div>
      </div>
      ${Shell.renderBeak(this._place?.arrow)}
    </dialog>`;
  }

  static styles = [
    Shell.shellStyles,
    Shell.cellStyles,
    Shell.bodyStyles,
    Shell.footStyles,
    css`
      .embedded:is(.light, .dark) {
        --pop-bg: var(--pop-solid);
      }
      .panel-body {
        gap: 8px;
      }
      h2 {
        margin: 0;
        padding: 1px 3px;
        font-size: 15px;
        font-weight: 650;
      }
      button {
        min-width: 44px;
        min-height: 44px;
        font: inherit;
        color: var(--text);
        touch-action: manipulation;
      }
      .step {
        display: grid;
        place-items: center;
        border: 0;
        border-radius: 999px;
        background: var(--button);
        padding: 0;
      }
      .step svg {
        width: 21px;
        height: 21px;
        fill: currentColor;
      }
      .picker-choices {
        --primary-text-color: var(--text);
        --calendar-card-background-color: Canvas;
      }
      .pick {
        display: grid;
        width: 100%;
        place-items: center;
        border: 0;
        padding: 0;
        background: transparent;
      }
      .pick span {
        display: grid;
        place-items: center;
        min-width: 30px;
        min-height: 30px;
        border-radius: 9px;
      }
      .pick:is([aria-selected='true'], [aria-checked='true'], [data-chosen]) span {
        color: ${selectedDayInk};
        background: ${selectedDayFill};
        font-weight: 650;
      }
      @media (hover: hover) {
        :is(.step, .pick):hover {
          background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
        }
      }
      :is(.step, .pick):active {
        background-image: linear-gradient(var(--press-wash), var(--press-wash));
      }
      button:focus-visible {
        outline: 2px solid var(--accent-ink);
        outline-offset: -2px;
      }
      dialog:not(.rings) .pick:focus-visible {
        outline: none;
      }
      @media (forced-colors: active) {
        .pick:is([aria-selected='true'], [aria-checked='true'], [data-chosen]) span {
          forced-color-adjust: none;
          background: Highlight;
          color: HighlightText;
        }
        button:focus-visible {
          outline-color: CanvasText;
        }
      }
    `,
  ];
}

/** What a form hands over with its field as it opens a picker beside it. */
export type FieldPickerOptions = Pick<
  PickerParams,
  'dark' | 'feedback' | 'language' | 'keyboard' | 'didClose' | 'openerRect'
> & {
  pick: (value: string) => void;
  focus?: (field: HTMLButtonElement) => void;
};

/**
 * Opens a picker beside a field without letting its dialog events reach the surrounding form.
 *
 * @param field - The field
 * @param options - What the form hands over
 * @param make - Makes the picker
 * @param params - Its own parameters, given what takes a value back to the form
 * @returns The picker, or nothing where the field is in no form
 */
export function openFieldPicker<P extends PickerParams, T extends PickerShell<P>>(
  field: HTMLButtonElement,
  options: FieldPickerOptions,
  make: () => T,
  params: (pick: (value: string) => void) => Omit<P, keyof PickerParams>,
): T | undefined {
  const zone = Zone.currentRevision();
  const root = field.getRootNode();
  if (!(root instanceof ShadowRoot)) return undefined;
  const focus =
    options.focus ?? ((button: HTMLButtonElement) => button.focus({ preventScroll: true }));
  if (root.activeElement !== field) focus(field);
  const picker = make();
  picker.addEventListener('dialog-closed', (ev) => ev.stopPropagation());
  const rect = field.getBoundingClientRect();
  picker.showDialog({
    ...params((value) => {
      if (field.isConnected && Zone.currentRevision() === zone) options.pick(value);
    }),
    dark: options.dark,
    feedback: options.feedback,
    language: options.language,
    keyboard: options.keyboard,
    anchor: { x: rect.x + rect.width / 2, y: rect.bottom, rect, below: true },
    openerRect: options.openerRect,
    embedded: true,
    inForm: root.host instanceof Shell.PopoverShell,
    didClose: () => {
      if (!picker.isConnected) return;
      if (field.isConnected && root.activeElement !== field) focus(field);
      picker.remove();
      options.didClose?.();
    },
  } as unknown as P);
  root.append(picker);
  return picker;
}
