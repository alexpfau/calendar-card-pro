import { DatePicker, type DatePickerCalendar, type DatePickerParams } from './date-picker';
import { dateValue, parseDate } from '../interaction/event-times';
import { startOfDay } from '../utils/dates';
import * as Logger from '../utils/logger';
import * as Zone from '../utils/zone';

type FieldPickerOptions = Pick<
  DatePickerParams,
  'dark' | 'feedback' | 'language' | 'keyboard' | 'didClose'
> & {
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
    keyboard: options.keyboard,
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
