const TODO_ID = /^todo\.[a-z0-9_]+$/;

/** A calendar's entity id, as a list's `link_calendar` names one. */
export const CALENDAR_ID = /^calendar\.[a-z0-9_]+$/;

/** Whether a value is a `todo.*` entity id the card accepts as a list. */
export function isTodoListId(value: unknown): value is string {
  return typeof value === 'string' && TODO_ID.test(value);
}
