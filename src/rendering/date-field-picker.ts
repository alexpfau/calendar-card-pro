import { DatePicker, type DatePickerCalendar, type DatePickerParams } from './date-picker';
import { type FieldPickerOptions, openFieldPicker } from './picker-shell';
import { dateValue, parseDate } from '../interaction/event-times';
import { startOfDay } from '../utils/dates';
import * as Logger from '../utils/logger';

/** Opens a picker beside a field without letting its dialog events reach the surrounding form. */
export function openDateFieldPicker(
  field: HTMLButtonElement,
  value: string,
  options: FieldPickerOptions & { calendar: DatePickerCalendar },
): DatePicker | undefined {
  const date = value ? parseDate(value) : startOfDay(new Date());
  if (!date) {
    Logger.warn('Date field: no readable day', value);
    return undefined;
  }
  return openFieldPicker<DatePickerParams, DatePicker>(
    field,
    options,
    () => new DatePicker(),
    (pick) => ({
      ...options.calendar,
      date,
      unselected: !value,
      pick: (day) => pick(dateValue(day)),
    }),
  );
}
