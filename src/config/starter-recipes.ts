/** The starter shown in the usage guide and offered in Quick Setup and By entity. */
export function simpleAgenda() {
  return {
    days_to_show: 3,
    show_location: false,
    show_month: false,
    tap_action: { action: 'overlay' },
    // As many columns as it has the width for; List itself keeps one. It ends with its three days, which
    // is as tall as it gets.
    agenda: { mode: 'column_list', scroll: 'off' },
  };
}

/** The time range and scale of the Two Days by the Hour starter. */
export function twoDayGrid() {
  return {
    start_time: '07:00',
    end_time: '21:00',
    hour_height: '56px',
    slot_minutes: 30,
    event_font_size: '13px',
  };
}
