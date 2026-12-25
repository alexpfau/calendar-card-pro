/**
 * The label of each field the editor draws as a toggle chip, with no imports, so
 * `gates.ts` reads it for a gate line's clause ("Progress Bar is pressed") without joining an
 * import cycle. Which fields are chips is the page registry's; `tests/editor-chips.test.ts` holds
 * this table to it in both directions, and pins it by value.
 */

/**
 * Each chip's label: a short word where the field's own label reads as a sentence ("Show End
 * Time"). Time, Location and Description are their headings' words, so they cost no string.
 */
export const CHIP_LABELS: Readonly<Record<string, string>> = {
  'events:show_labels': 'chip.labels',
  'events:show_time': 'time',
  'events:show_end_time': 'chip.end_time',
  'events:show_location': 'location',
  'events:show_description': 'description',
  'events:show_countdown': 'chip.countdown',
  'events:show_time_left': 'chip.time_left',
  'events:show_progress_bar': 'chip.progress_bar',
  'events:show_duration': 'chip.duration',
  'events:show_now_indicator': 'chip.now',
  // The sidebar button, on a card with to-do lists: its field's own label, a name already.
  'card:toolbar.todos': 'toolbar.todos',
  'card:toolbar.add_event': 'toolbar.controls.add_event',
  'card:toolbar.view_switcher': 'toolbar.view_switcher',
  'card:toolbar.mode_button': 'toolbar.mode_button',
  'card:toolbar.legend': 'toolbar.legend',
  'card:toolbar.reset': 'toolbar.controls.reset',
  'card:toolbar.refresh': 'toolbar.controls.refresh',
  'card:toolbar.search': 'toolbar.controls.search',
  'card:toolbar.overlay': 'toolbar.controls.overlay',
  'card:toolbar.navigation': 'toolbar.navigation',
  // The full-size card's toolbar, on Full-Size Settings: the same controls, named the same.
  'actions:overlay.toolbar.todos': 'toolbar.todos',
  'actions:overlay.toolbar.add_event': 'toolbar.controls.add_event',
  'actions:overlay.toolbar.view_switcher': 'toolbar.view_switcher',
  'actions:overlay.toolbar.mode_button': 'toolbar.mode_button',
  'actions:overlay.toolbar.legend': 'toolbar.legend',
  'actions:overlay.toolbar.reset': 'toolbar.controls.reset',
  'actions:overlay.toolbar.refresh': 'toolbar.controls.refresh',
  'actions:overlay.toolbar.search': 'toolbar.controls.search',
  'actions:overlay.toolbar.navigation': 'toolbar.navigation',
};
