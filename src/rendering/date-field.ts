import { mdiCalendarBlankOutline } from '@mdi/js';
import { type TemplateResult, html, nothing, svg } from 'lit';

import { parseDate } from '../interaction/event-times';
import { intlLocales } from '../translations/intl-locales';
import * as Zone from '../utils/zone';

/** Opens a form's picker and gives the chosen date back to its draft setter. */
export type OpenDateField = (field: HTMLButtonElement, pick: (value: string) => void) => void;

interface DateField {
  ids: readonly [label: string, value: string];
  label: string;
  value: string;
  language: string;
  numericLanguage: string;
  format?: string;
  /** The person's own pattern, which `format: 'custom'` stands for. */
  customFormat?: string;
  onOpen: (field: HTMLButtonElement) => void;
  onFocus?: () => void;
  onBlur?: (event: FocusEvent) => void;
}

/** What each part of a custom date format shows, by Home Assistant's `parseCustomDateFormat`. */
const CUSTOM_PARTS: Readonly<Record<string, readonly ['year' | 'month' | 'day', boolean]>> = {
  YYYY: ['year', false],
  YY: ['year', true],
  MM: ['month', true],
  M: ['month', false],
  DD: ['day', true],
  D: ['day', false],
};

/**
 * A date in the pattern someone wrote in their Home Assistant profile, as Home Assistant writes it:
 * the year, the month and the day once each in any order, with `-`, `/`, `.` or spaces between.
 *
 * @returns The date, or undefined for a pattern Home Assistant wouldn't read either
 */
function customDate(date: Date, language: string, pattern: string): string | undefined {
  const parts = pattern.match(/YYYY|YY|MM|M|DD|D|[-/. ]/g) ?? [];
  const fields = parts.flatMap((part) => CUSTOM_PARTS[part]?.[0] ?? []);
  if (parts.join('') !== pattern || fields.length !== 3 || new Set(fields).size !== 3) {
    return undefined;
  }
  let text = '';
  for (const part of parts) {
    const [field, padded] = CUSTOM_PARTS[part] ?? [];
    // Each on its own: together, a language's own pattern can change the widths asked for.
    const drawn = field
      ? new Intl.DateTimeFormat(
          intlLocales(language),
          Zone.intl({ [field]: padded ? '2-digit' : 'numeric' }),
        )
          .formatToParts(date)
          .find(({ type }) => type === field)?.value
      : part;
    if (!drawn) return undefined;
    text += drawn;
  }
  return text;
}

/** Matches Home Assistant's numeric date input without changing the form's stored day. */
function numericDate(
  date: Date,
  language: string,
  format: string | undefined,
  customFormat: string | undefined,
): string {
  const custom =
    format === 'custom' && customFormat ? customDate(date, language, customFormat) : undefined;
  if (custom) return custom;
  const options = { year: 'numeric', month: 'numeric', day: 'numeric' } as const;
  if (format === 'system')
    return new Intl.DateTimeFormat(undefined, Zone.intl(options)).format(date);
  const formatter = new Intl.DateTimeFormat(intlLocales(language), Zone.intl(options));
  if (format !== 'DMY' && format !== 'MDY' && format !== 'YMD') return formatter.format(date);

  const parts = formatter.formatToParts(date);
  const find = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  const values = { D: find('day'), M: find('month'), Y: find('year') };
  if (!values.D || !values.M || !values.Y) return formatter.format(date);
  const last = parts[parts.length - 1];
  const suffix =
    last?.type === 'literal' && !(language === 'bg' && format === 'YMD') ? last.value : '';
  const order =
    format === 'DMY'
      ? [values.D, values.M, values.Y]
      : format === 'MDY'
        ? [values.M, values.D, values.Y]
        : [values.Y, values.M, values.D];
  return order.join(find('literal') ?? '') + suffix;
}

/** What a field's button draws: its value, its end icon and its name. */
interface FieldButton extends Pick<DateField, 'ids' | 'label' | 'value' | 'onOpen'> {
  className: string;
  /** Its icon at the end, where it has one. */
  icon?: string;
  language: string;
  /** What a screen reader says after the label. */
  spoken: string;
  shown: string | TemplateResult;
  shownLanguage?: string;
  onFocus?: () => void;
  onBlur?: (event: FocusEvent) => void;
}

/** A field of a form as a button, which opens its picker. */
function renderFieldButton(field: FieldButton): TemplateResult {
  const [labelId, valueId] = field.ids;
  return html`<button
    type="button"
    class=${field.className}
    value=${field.value}
    aria-labelledby=${`${labelId} ${valueId}`}
    aria-haspopup="dialog"
    @focus=${field.onFocus ?? nothing}
    @blur=${field.onBlur ?? nothing}
    @click=${(ev: MouseEvent) => {
      if (ev.currentTarget instanceof HTMLButtonElement) field.onOpen(ev.currentTarget);
    }}
  >
    <span class="visually-hidden" id=${labelId}>${field.label}</span>
    <span class="visually-hidden" id=${valueId} lang=${field.language}>${field.spoken}</span>
    <bdi class="date-value" aria-hidden="true" lang=${field.shownLanguage ?? nothing}
      >${field.shown}</bdi
    >${
      field.icon
        ? html`<svg class="field-end" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            ${svg`<path d=${field.icon}></path>`}
          </svg>`
        : nothing
    }
  </button>`;
}

/** The event and to-do popovers' shared date button. */
export function renderDateField(field: DateField): TemplateResult {
  const { value, language, numericLanguage, format, customFormat } = field;
  const date = parseDate(value);
  const short = date ? numericDate(date, numericLanguage, format, customFormat) : value;
  const full = date
    ? new Intl.DateTimeFormat(intlLocales(language), Zone.intl({ dateStyle: 'full' })).format(date)
    : short;
  return renderFieldButton({
    ...field,
    className: 'date-field',
    icon: mdiCalendarBlankOutline,
    spoken: full,
    shown: short,
    shownLanguage: !date ? language : format === 'system' ? undefined : numericLanguage,
  });
}

/** Their shared time button, beside the date's. */
export function renderTimeField(
  field: Pick<DateField, 'ids' | 'label' | 'value' | 'language' | 'onOpen'> & {
    /** The time as the card writes it. */
    text: string;
  },
): TemplateResult {
  return renderFieldButton({
    ...field,
    className: 'time-field',
    spoken: field.text,
    shown: field.text,
    shownLanguage: field.language,
  });
}
