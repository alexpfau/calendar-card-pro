/** The starter shown in the usage guide and offered in Quick Setup and By entity. */
export function simpleAgenda() {
  return {
    days_to_show: 3,
    show_location: false,
    show_month: false,
    tap_action: { action: 'overlay' },
  };
}

/** The dashboard time range and scale of the Today & Tomorrow story. */
export function todayTomorrowGrid() {
  return {
    start_time: '07:00',
    end_time: '21:00',
    hour_height: '56px',
    slot_minutes: 30,
    event_font_size: '13px',
  };
}
