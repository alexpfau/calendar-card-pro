import { mdiCalendarBlankOutline } from '@mdi/js';
import { type TemplateResult, html, nothing, svg } from 'lit';

import { DatePicker, type DatePickerCalendar, type DatePickerParams } from './date-picker';
import { dateValue, parseDate } from '../interaction/event-times';
import { intlLocales } from '../translations/intl-locales';
import { startOfDay } from '../utils/dates';
import * as Logger from '../utils/logger';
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

type FieldPickerOptions = Pick<DatePickerParams, 'dark' | 'feedback' | 'language' | 'didClose'> & {
  calendar: DatePickerCalendar;
  openerRect?: DOMRectReadOnly;
  pick: (value: string) => void;
  focus?: (field: HTMLButtonElement) => void;
};

/** Opens a picker beside a field without letting its dialog events reach the surrounding form. */
export function openDateFieldPicker(
  field: HTMLButtonElement,
  value: string,
  options: FieldPickerOptions,
): DatePicker | undefined {
  const zone = Zone.currentRevision();
  const date = value ? parseDate(value) : startOfDay(new Date());
  if (!date) {
    Logger.warn('Date field: no readable day', value);
    return undefined;
  }
  const root = field.getRootNode();
  if (!(root instanceof ShadowRoot)) return undefined;
  const focus =
    options.focus ?? ((button: HTMLButtonElement) => button.focus({ preventScroll: true }));
  if (root.activeElement !== field) focus(field);
  const picker = new DatePicker();
  picker.addEventListener('dialog-closed', (ev) => ev.stopPropagation());
  const rect = field.getBoundingClientRect();
  picker.showDialog({
    ...options.calendar,
    dark: options.dark,
    feedback: options.feedback,
    language: options.language,
    anchor: { x: rect.x + rect.width / 2, y: rect.bottom, rect, below: true },
    openerRect: options.openerRect,
    date,
    unselected: !value,
    embedded: true,
    pick: (day) => {
      if (field.isConnected && Zone.currentRevision() === zone) options.pick(dateValue(day));
    },
    didClose: () => {
      if (!picker.isConnected) return;
      if (field.isConnected && root.activeElement !== field) focus(field);
      picker.remove();
      options.didClose?.();
    },
  });
  root.append(picker);
  return picker;
}
