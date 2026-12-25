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
  onOpen: (field: HTMLButtonElement) => void;
  onFocus?: () => void;
  onBlur?: (event: FocusEvent) => void;
}

/** Matches Home Assistant's numeric date input without changing the form's stored day. */
function numericDate(date: Date, language: string, format: string | undefined): string {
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

/** The event and to-do popovers' shared date button. */
export function renderDateField(field: DateField): TemplateResult {
  const {
    ids: [labelId, valueId],
    label,
    value,
    language,
    numericLanguage,
    format,
  } = field;
  const date = parseDate(value);
  const short = date ? numericDate(date, numericLanguage, format) : value;
  const full = date
    ? new Intl.DateTimeFormat(intlLocales(language), Zone.intl({ dateStyle: 'full' })).format(date)
    : short;
  return html`<button
    type="button"
    class="date-field"
    value=${value}
    aria-labelledby=${`${labelId} ${valueId}`}
    aria-haspopup="dialog"
    @focus=${field.onFocus ?? nothing}
    @blur=${field.onBlur ?? nothing}
    @click=${(ev: MouseEvent) => {
      if (ev.currentTarget instanceof HTMLButtonElement) field.onOpen(ev.currentTarget);
    }}
  >
    <span class="visually-hidden" id=${labelId}>${label}</span>
    <span class="visually-hidden" id=${valueId} lang=${language}>${full}</span>
    <bdi
      aria-hidden="true"
      lang=${!date ? language : format === 'system' ? nothing : numericLanguage}
      >${short}</bdi
    ><svg class="field-end" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      ${svg`<path d=${mdiCalendarBlankOutline}></path>`}
    </svg>
  </button>`;
}
