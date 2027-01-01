import { mdiMinus, mdiPlus } from '@mdi/js';
import { type TemplateResult, css, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';

import { TIME_PICKER_TAG } from './dialog-names';
import {
  type FieldPickerOptions,
  type PickerParams,
  PickerShell,
  openFieldPicker,
} from './picker-shell';
import { leadFieldStyles, modeSwitchStyles } from './popover-shell';
import { toMinuteStep } from '../config/minute-step';
import { timeValue } from '../interaction/event-times';
import { readTypedTime } from '../interaction/typed-time';
import { languageDirection } from '../translations/language-codes';
import { getTranslations } from '../translations/localize';
import { formatTime } from '../utils/format';
import * as Zone from '../utils/zone';

export { TIME_PICKER_TAG } from './dialog-names';

/** The width of the form it opens over. */
const WIDTH = 340;
/** On a screen lower than this, as a phone's on its side, the minutes stand beside the hours. */
const LOW = 520;
const WIDE = 660;
const COLUMNS = 6;
const HALF_DAY = 720;
const DAY = 1440;
/**
 * How long after opening a press where the field was is still the second of a double press. Short,
 * since a sheet can open with an hour there, which is meant when pressed a moment later.
 */
const SECOND_PRESS_MS = 350;

/** What a form asks a time for. */
export interface TimeAsk {
  /** What the time is of: Start, End, Time. */
  title: string;
  /** The moment a time stands for, which is another one where a clock change skips it. */
  at: (value: string) => Date | undefined;
  /** What a moment means for the form, such as how long the event then lasts. */
  note?: (at: Date) => string;
}

/** The card's clock. */
export interface TimePickerClock {
  hour24: boolean;
  twoDigitHours?: boolean;
  /** `minute_step`, as written. */
  minuteStep?: unknown;
}

interface TimePickerParams extends PickerParams, TimeAsk, TimePickerClock {
  /** The time it opens on, `HH:mm`. */
  value: string;
  pick: (value: string) => void;
}

/** One choice: the time it makes, and how it reads. */
interface Choice {
  time: number;
  label: string;
  checked: boolean;
  disabled?: boolean;
}

const valueOf = (time: number): string =>
  `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;

/**
 * The card's time picker: every hour, and every minute on `minute_step`, a press each, and the time
 * itself as a field any minute can be typed into. It keeps what is chosen to itself until it closes:
 * Done, Return and a press outside take it, while Cancel, Escape and Back leave the form as it was.
 */
export class TimePicker extends PickerShell<TimePickerParams> {
  /** The time chosen, in minutes of the day. */
  @state() private _time = 0;
  /** What the field holds while it is typed in. */
  @state() private _text?: string;
  /** Whether that is no time. */
  @state() private _wrong = false;
  private _opensOn = 0;
  protected readonly _logName = 'Time picker';

  protected get _panelWidth(): number {
    return window.innerHeight < LOW ? WIDE : WIDTH;
  }

  protected _begin({ value }: TimePickerParams): void {
    const [hours, minutes] = value.split(':').map(Number);
    this._time = this._opensOn = hours * 60 + minutes;
    this._text = undefined;
    this._wrong = false;
  }

  /** A time as the card writes one. */
  private _say(time: number): string {
    const { hour24, twoDigitHours, language } = this._params!;
    const at = Zone.at(2000, 0, 1, Math.floor(time / 60), time % 60);
    return formatTime(at, hour24, twoDigitHours, language);
  }

  /** The two halves of a 12-hour day, as the card writes them. */
  private _halves(): string[] {
    return this._params?.hour24
      ? []
      : [0, HALF_DAY].map((time) => this._say(time).replace(/[\d:]/g, '').trim());
  }

  /** Whether the day has a time: a clock change can skip it. */
  private _exists(time: number): boolean {
    const at = this._params?.at(valueOf(time));
    return !!at && timeValue(at) === valueOf(time);
  }

  /** Chooses a time, or the one the clocks go to where the day skips it. */
  private _choose(time: number): void {
    const at = this._params?.at(valueOf(time));
    this._time = at ? Zone.hours(at) * 60 + Zone.minutes(at) : time;
  }

  private _press(time: number): void {
    this._text = undefined;
    this._wrong = false;
    this._choose(time);
  }

  private _type(text: string): void {
    this._text = text;
    const time = readTypedTime(
      text,
      this._halves(),
      this._params?.hour24 ? undefined : this._time >= HALF_DAY,
    );
    this._wrong = time === undefined && text.trim() !== '';
    if (time !== undefined) this._choose(time);
  }

  private _take(event?: MouseEvent): void {
    if (!this._params || this._closing) return;
    if (this._wrong) {
      this._startTyping();
      return;
    }
    if (event) this._guardRepeatPress(event, true);
    this._params.pick(valueOf(this._time));
    this._finish();
  }

  /** A press outside takes what was changed, and nothing where nothing was. */
  protected override _pressOutside(event: MouseEvent): void {
    if (this._closing) return;
    this._guardRepeatPress(event, true);
    this._dismiss();
  }

  /** So does a sheet dragged down. */
  protected override _dismiss(): boolean {
    if (!this._closing && !this._wrong && this._time !== this._opensOn) {
      this._params?.pick(valueOf(this._time));
    }
    return this._finish();
  }

  private get _field(): HTMLInputElement | null | undefined {
    return this._panel?.querySelector<HTMLInputElement>('.typed');
  }

  /** Puts the keyboard in the field, over what it holds. */
  private _startTyping(): void {
    this._field?.focus();
    this._field?.select();
  }

  protected _key(event: KeyboardEvent): void {
    this._keepKeys(event);
    const { target, key } = event;
    if (!this._takesKey(event) || !(target instanceof HTMLElement)) return;
    const choice = target.closest<HTMLButtonElement>('[role="radio"]');
    if (key === 'Enter' && (choice || target === this._field)) {
      event.preventDefault();
      event.stopPropagation();
      if (choice) this._press(Number(choice.value));
      if (!event.repeat) this._take();
      return;
    }
    if (target === this._field) return;
    // A digit goes into the field from anywhere in the picker, in place of what it holds.
    if (/^\d$/.test(key)) this._startTyping();
    if (!choice) return;

    const all = [...choice.parentElement!.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    const columns = Number(choice.parentElement!.dataset.columns);
    const across = languageDirection(this._params!.language) === 'rtl' ? -1 : 1;
    const step = {
      ArrowRight: across,
      ArrowLeft: -across,
      ArrowDown: columns,
      ArrowUp: -columns,
      Home: -all.length,
      End: all.length,
    }[key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const jumps = Math.abs(step) === all.length;
    let at = jumps ? (step < 0 ? 0 : all.length - 1) : all.indexOf(choice) + step;
    while (all[at]?.disabled) at += jumps ? -Math.sign(step) : step;
    const next = all[at];
    if (!next) return;
    this._press(Number(next.value));
    next.focus();
  }

  /**
   * One of the picker's groups of choices.
   *
   * @param name - Its name
   * @param columns - How many stand side by side
   * @param choices - The choices
   * @param start - Which of them the keyboard starts at where none is chosen
   * @param focused - Whether the picker opens on it
   * @returns The group
   */
  private _renderChoices(
    name: string,
    columns: number,
    choices: readonly Choice[],
    start = 0,
    focused = false,
  ): TemplateResult {
    const chosen = choices.findIndex(({ checked }) => checked);
    const first = chosen >= 0 ? chosen : start;
    const at = choices[first].disabled ? choices.findIndex(({ disabled }) => !disabled) : first;
    return html`<div
      class="choices"
      role="radiogroup"
      aria-label=${name}
      data-columns=${columns}
      style="--columns:${columns}"
    >
      ${choices.map(
        ({ time, label, checked, disabled }, index) =>
          html`<button
            type="button"
            role="radio"
            class="pick"
            value=${time}
            aria-checked=${String(checked)}
            ?disabled=${disabled}
            tabindex=${index === at ? '0' : '-1'}
            ?autofocus=${focused && index === at}
            @click=${(event: MouseEvent) => {
              if (!this._isRepeatPress(event, SECOND_PRESS_MS)) this._press(time);
            }}
          >
            <span dir="ltr">${label}</span>
          </button>`,
      )}
    </div>`;
  }

  protected render(): TemplateResult {
    const params = this._params;
    if (!params) return html`<dialog></dialog>`;
    const words = getTranslations(params.language);
    const { hour24 } = params;
    const hour = Math.floor(this._time / 60);
    const minute = this._time % 60;
    const late = this._time >= HALF_DAY;
    const step = toMinuteStep(params.minuteStep);
    // Sixty minutes would be too small to hit: every fifth, and a minute either way beside the time.
    const shown = Math.max(step, 5);
    const offStep = minute % shown !== 0;
    const at = params.at(valueOf(this._time));
    // A keyboard is at hand where there is a mouse and no finger: there the time can be typed at once,
    // and nowhere does opening the picker raise a keyboard on the screen.
    const types =
      !navigator.maxTouchPoints &&
      window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const nudge = (by: -1 | 1) =>
      step > 1
        ? nothing
        : html`<button
            type="button"
            class="step"
            aria-label=${`${by < 0 ? '−' : '+'}1 ${words.timePickerMinute}`}
            @click=${() => this._press((this._time + by + DAY) % DAY)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d=${by < 0 ? mdiMinus : mdiPlus}></path>
            </svg>
          </button>`;
    const text = this._text ?? this._say(this._time);

    return this._renderFrame(
      params,
      html`<div class="head" data-sheet-drag>
          <h2 id="picker-title">${params.title}</h2>
          <span class="note" role="status">${(at && params.note?.(at)) || nothing}</span>
        </div>
        <div class="reading">
          ${nudge(-1)}<input
            class="cell typed"
            type="text"
            dir="auto"
            inputmode=${hour24 ? 'numeric' : 'text'}
            autocomplete="off"
            enterkeyhint="done"
            aria-label=${params.title}
            aria-invalid=${this._wrong ? 'true' : nothing}
            ?autofocus=${types}
            .value=${text}
            @focus=${(event: Event) => (event.target as HTMLInputElement).select()}
            @input=${(event: Event) => this._type((event.target as HTMLInputElement).value)}
            @blur=${() => {
              if (!this._wrong) this._text = undefined;
            }}
          />${nudge(1)}
        </div>
        <div class="picker-choices">
          <div class="name">
            <span>${words.timePickerHour}</span>${
              hour24
                ? nothing
                : html`<div class="mode-switch" role="group" aria-label=${words.timePickerHour}>
                    ${this._halves().map(
                      (label, half) =>
                        html`<button
                          type="button"
                          class="mode-choice"
                          aria-pressed=${String(late === (half === 1))}
                          @click=${() => this._press((this._time % HALF_DAY) + half * HALF_DAY)}
                        >
                          ${label}
                        </button>`,
                    )}
                  </div>`
            }
          </div>
          ${this._renderChoices(
            words.timePickerHour,
            COLUMNS,
            Array.from({ length: hour24 ? 24 : 12 }, (_, index) => {
              const each = hour24 || !late ? index : index + 12;
              const number = hour24 ? each : each % 12 || 12;
              return {
                time: each * 60 + minute,
                label: params.twoDigitHours ? String(number).padStart(2, '0') : String(number),
                checked: each === hour,
                disabled: !this._exists(each * 60) && !this._exists(each * 60 + 30),
              };
            }),
            0,
            !types,
          )}
          <div class="name">
            <span>${words.timePickerMinute}</span>${
              offStep
                ? html`<span class="pick off-step" dir="ltr" data-chosen aria-hidden="true"
                    ><span>${valueOf(minute).slice(2)}</span></span
                  >`
                : nothing
            }
          </div>
          ${this._renderChoices(
            words.timePickerMinute,
            Math.min(COLUMNS, 60 / shown),
            Array.from({ length: 60 / shown }, (_, index) => ({
              time: hour * 60 + index * shown,
              label: valueOf(index * shown).slice(2),
              checked: minute === index * shown,
              disabled: !this._exists(hour * 60 + index * shown),
            })),
            Math.floor(minute / shown),
          )}
        </div>
        <div class="foot">
          <button type="button" class="btn end words cancel" @click=${this._cancel}>
            ${words.datePickerCancel}
          </button>
          <button
            type="button"
            class="btn primary"
            @click=${(event: MouseEvent) => this._take(event)}
          >
            ${words.timePickerDone}
          </button>
        </div>`,
    );
  }

  static styles = [
    ...PickerShell.styles,
    modeSwitchStyles,
    css`
      .head,
      .name {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .note,
      .name {
        color: var(--dim-text);
        font-size: 13px;
      }
      .note {
        text-align: end;
      }
      .note,
      .name {
        padding-inline: 3px;
      }
      .name {
        min-height: 30px;
      }
      .reading {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .reading .step {
        flex: none;
      }
      .typed {
        ${leadFieldStyles}
        font-variant-numeric: tabular-nums;
        text-align: center;
      }
      .typed[aria-invalid] {
        outline: 2px solid var(--danger);
      }
      .picker-choices > .choices + .name {
        margin-top: 4px;
        border-top: 1px solid var(--pop-outline);
      }
      .choices {
        display: grid;
        grid-template-columns: repeat(var(--columns), minmax(44px, 1fr));
      }
      .pick {
        font-variant-numeric: tabular-nums;
      }
      .pick span {
        box-sizing: border-box;
        padding-inline: 6px;
      }
      .off-step {
        width: auto;
        color: var(--text);
      }
      .pick:disabled {
        opacity: 0.5;
      }
      .mode-choice {
        min-width: 56px;
      }
      /* A small phone has every row in sight, each still as tall as a finger needs. */
      @media (max-height: 620px) {
        .panel-body {
          gap: 4px;
        }
        .typed {
          padding-block: 7px;
        }
        .name {
          min-height: 22px;
        }
        .off-step span {
          min-height: 22px;
        }
      }
      @media (max-height: ${LOW - 1}px) {
        .popover .panel {
          width: ${WIDE}px;
        }
        .popover .picker-choices {
          display: grid;
          grid-auto-flow: column;
          grid-template: auto 1fr / 1fr 1fr;
          column-gap: 24px;
        }
        .popover .picker-choices > .choices {
          align-content: start;
        }
        .popover .picker-choices > .choices + .name {
          margin-top: 0;
          border-top: 0;
        }
      }
      @media (forced-colors: active) {
        .pick:disabled {
          opacity: 1;
          color: GrayText;
        }
      }
    `,
  ];
}

if (!customElements.get(TIME_PICKER_TAG)) {
  customElements.define(TIME_PICKER_TAG, TimePicker);
}

/** Opens a form's picker on a time and gives the chosen one back to its draft setter. */
export type OpenTimeField = (
  field: HTMLButtonElement,
  value: string,
  ask: TimeAsk,
  pick: (value: string) => void,
) => void;

/** Opens the time picker beside a field. */
export function openTimeFieldPicker(
  field: HTMLButtonElement,
  value: string,
  options: FieldPickerOptions & TimeAsk & TimePickerClock,
): TimePicker | undefined {
  const { title, at, note, hour24, twoDigitHours, minuteStep } = options;
  return openFieldPicker<TimePickerParams, TimePicker>(
    field,
    options,
    () => new TimePicker(),
    (pick) => ({ value, title, at, note, hour24, twoDigitHours, minuteStep, pick }),
  );
}
