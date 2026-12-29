/**
 * English editor strings; keep keys aligned with schemas and translations.
 * `en-GB` is override-only: it carries spelling differences and otherwise falls back to `en`.
 *
 * A `<label key>.aliases` string is never shown. It holds, comma-separated, the words people use
 * for a setting where its label says something else, so the search finds it by them ("12h" for
 * Time Format). Add one only for a word users have used and the search misses; a translation
 * carries its own only where the words differ, and otherwise searches by these.
 */
export const EDITOR_STRINGS: Readonly<Record<string, string>> = {
  // --- Filter bar -----------------------------------------------------------
  //
  // The chassis's own control, above the panels. Written as *settings* rather than as
  // *options* in the two sentences a user reads while searching: at that moment they are
  // looking for a thing in a user interface, not for a config key, and the reference
  // documentation's noun would be the wrong register. Everything that names an option in
  // its own right still calls it an option.
  search: 'Search Settings',
  'filter.no_matches': 'Nothing matches “{query}”.',

  // --- Panels ---------------------------------------------------------------

  // --- Pages ----------------------------------------------------------------
  //
  // Read from the page registry (`pages.ts`), which is what makes them used: `check:i18n`
  // reconciles every `page.`, `heading.` and `gate.needs.` key against the keys the registry and
  // the gate table name. Only the words no string had yet live here. Card & Header, Day Header,
  // Events and Weather keep their panel titles, Grid is the scope's own option label, and every
  // other heading reuses today's heading or group title, so all of those arrive already
  // translated.
  // Year's heading and every other layout's first page, one name for one question.
  'page.opening': 'How It Opens',
  'page.opening.aliases': 'time range, modes, lanes, hours, weeks, scrolling, who is beside whom',
  'page.which_events': 'Which Events',
  'page.which_events.aliases': 'content',
  'page.which_events.note':
    'Hide events by words, or split one calendar, on that calendar’s own page.',
  'page.size_spacing': 'Size & Spacing',
  'page.size_spacing.aliases': 'layout, separators',
  'page.taps_refresh': 'Taps & Refresh',
  'page.taps_refresh.aliases': 'actions',
  'page.taps_refresh.note':
    'The preview does not run taps while you edit the card. Try them on the dashboard.',
  // The page of what the card opens full size with. Its aliases carry the name of the toolbar
  // chip and the action that open it, which its title no longer holds.
  'page.full_size': 'Full-Size Settings',
  'page.full_size.aliases':
    'overlay, open full size, fullscreen, full screen, expand, enlarge, maximize, popup',
  'page.full_size.note':
    'What the card opens with when Open Full Size opens it over the dashboard. The rest comes from the card but its height, its day count and its compact limits, since it fills the overlay. There a tap on an event opens it, unless the card’s own tap on an event runs something else.',
  // The page of what a narrow card opens in, opened by a row under Layouts.
  'page.start': 'Start & Layout Switcher',
  'page.start.aliases':
    'narrow start, phone, mobile, small screen, narrow cards, starting layout on a phone, responsive, opens in',
  // Month's Event Appearance page: where its marks say a setting acts, in the four names Month's
  // pages use for what it draws (Wide Month, Narrow Month, Day List, Day Panel).
  'page.month_rows.note':
    'A mark under a setting says where Month draws it: Wide Month in the wide form’s days only; Day List & Day Panel in the Day List and in what “+N more” opens in either form. Unmarked settings act in both forms.',
  // Month's Weather page: the forecast is drawn beside a day's events, never in the weeks.
  'page.month_weather.note':
    'Month draws the forecast beside each event in the Day List and the Day Panel, never in its weeks.',
  // Whole Card's page for a first setup's questions, in the order its headings ask them.
  'page.events_weather_language': 'Events, Weather & Language',
  // The line under each page's row: what to expect there, the same whatever the card holds.
  'panel.card.description': 'Title, colors and toolbar controls',
  'page.events_weather_language.description': 'Start date, week start and time format',
  'page.taps_refresh.description': 'Tap and hold actions, editing, return to start and refresh',
  'page.full_size.description': 'How the card looks and works at full size',
  'page.start.description': 'What the card opens in, and the layouts people can switch to',
  'page.opening.description': 'How many days, from when, and lanes',
  'page.opening.description.agenda': 'Modes, how many days, and lanes',
  'page.opening.description.grid': 'Modes, how many days, hours and lanes',
  'page.opening.description.month': 'Modes, how many weeks, and scrolling',
  'page.which_events.description': 'Filters, order and past events',
  'panel.day_header.description': 'Dates, week numbers, today and weekends',
  'panel.events.description': 'Event details, text styles and colors',
  'page.size_spacing.description': 'Card height, gaps and separator lines',
  'panel.weather.description': 'Forecast placement, details and styling',
  // A line after a whole-card setting linking to the layouts that hold the setting it goes with,
  // each layout's name a link: "Days to show, per layout: List · Grid".
  'links.days_to_show': 'Days to show, per layout:',
  'links.forecast': 'Show the forecast in:',
  'heading.format_language': 'Format & Language',
  'heading.past_events': 'Past Events',
  // Week Numbers until this heading took the first day of the week as well.
  'heading.weeks': 'Weeks',
  'heading.name_and_look': 'Name & Look',
  'heading.refresh': 'Refresh',
  // The first group of a page, a card of its own like every other heading.
  'heading.selection_and_order': 'Selection & Order',
  // How It Opens: a layout's modes, then Days To Show and Start Date.
  heading_month_modes: 'Modes',
  'heading.date_range': 'Date Range',
  'heading.general': 'General',
  'heading.todo_text': 'To-do Text',
  'heading.todo_text.helper':
    'The size of each to-do’s title, of its due time and notes, and whether hours get two digits, in the To-do view.',
  'heading.date': 'Date',
  'heading.forecast': 'Forecast',
  'heading.taps': 'Taps',
  // The Full-Size Settings page: its own settings, then what else `overlay:` holds.
  'heading.full_size_opens': 'Opens With',
  'heading.full_size_more': 'Also Set for Full Size',
  'heading.wide_cards': 'Wide Cards',
  'heading.wide_cards.helper':
    'What the card opens in. A narrow card opens in the same, unless Narrow Cards says otherwise.',
  'heading.narrow_cards': 'Narrow Cards',
  'heading.narrow_cards.helper':
    'What the card opens in where it is narrow, as on a phone or in a narrow dashboard column. It is decided once, as the card loads: turning the device or resizing the window changes nothing. A layout someone picked on their device goes before it, until they reset the card.',
  'heading.switching': 'Layout Switcher',
  'heading.switching.toolbar': 'Whether the switcher is drawn:',
  'heading.full_size_more.helper':
    'Set in YAML, under overlay. Remove one, and the card opened full size takes the card’s own again.',
  // On a line of that list the card opened full size never reads: a height, as it fills the
  // overlay, or a to-do setting, as it takes the card's lists and to-do settings.
  'full_size.unused_size': 'Not in Use: full size fills the overlay',
  'full_size.unused_todos': 'Not in Use: to-dos follow the card',

  // --- Overview & navigation ------------------------------------------------
  //
  // The overview's own words, the pages' Back and cross-links, the scope control and the line
  // under each section row. Every key here is looked up by a literal in code, which `check:i18n`
  // holds them to. Counts are a label and a number ("Set: 3"), so no language inflects for one.
  'overview.settings': 'Settings',
  'overview.more': 'More',
  'more.example': 'Start From an Example',
  'more.example_note': 'Quick Setup: an example card and a few questions',
  'more.audit': 'Stored Settings',
  'more.audit_note': 'What is set, grouped by where it lives',
  'audit.intro':
    'Every value this card stores, grouped by where it lives, including values that match a default or are not in use. Anything not listed uses its default.',
  'audit.none': 'No Stored Settings',
  'audit.whole_note': 'One value for every layout.',
  'audit.all_layouts_note': 'Every layout uses these unless it has its own.',
  'audit.agenda_note': 'List and Day Cards use these unless one has its own.',
  // At a page's foot, where something on it is set: every one of its settings back, in one step.
  'reset.page_one': 'Reset This Page (1 Setting)',
  'reset.page': 'Reset This Page ({count} Settings)',
  'audit.reset_all': 'Reset All in {layout}',
  'audit.reset_all_done': 'Reset every value stored for {layout}.',
  'audit.change_here': 'Change Here',
  'audit.change_named': 'Change Here: {label}',
  'audit.open_in': 'Open in {page}',
  'audit.open_named': 'Open in {page}: {label}',
  'audit.remove_named': 'Remove {label}',
  'audit.go_to': 'Go to {name}',
  'audit.go_to_list': 'Go to {name}',
  'audit.profile_note': 'Its calendars and lists follow. Change these on its page.',
  // A key its profile holds, left on a calendar or a list in YAML, which the card ignores there.
  'audit.profile_held': '{name}’s setting. The card ignores it here; set it on {name}’s page.',
  'audit.profile_held_any': 'A profile’s setting. The card ignores it here.',
  'audit.not_read': 'No longer read. The card ignores it.',
  'audit.go_setting': 'Go to Setting',
  'audit.in_layout': '{label} in {layout}',
  'audit.on_calendar': '{label} on {name}',
  'audit.on_list': '{label} on {name}',
  'audit.same': 'Same as the Default',
  'audit.start_left_out': 'Viewers Can Pick leaves it out, so Month opens in {mode}',
  'audit.start_left_out_in': 'Viewers Can Pick leaves it out, so {layout} opens in {mode}',
  'audit.start_one_day': 'With one day to show, Grid opens in {mode}',
  'audit.inactive': 'Not in Use until {when}',
  'audit.full_size_note': 'What the card opened full size uses in place of the card’s own.',
  'audit.kept': 'Kept as Written',
  'audit.kept_note': 'Lines this editor does not own. It keeps them exactly as written.',
  'audit.ha_own': 'Home Assistant’s own, from the Layout tab',
  'notices.ignored': 'Options the Card Ignores: {count}',
  'notices.old': 'Old Options: {count}',
  // Shown in English, as the editor is once the card's language could not load.
  'notices.language_failed':
    'The editor could not load {language}, so it shows English. Reload the page once the connection is back.',
  'notices.old_title': 'Old Options',
  'notices.old_note': 'The next change removes these.',
  'notices.replaced': 'Replaced by {label}.',
  'value.from_yaml': '{value} (From YAML)',
  // What a folded setting says it uses while no value is set (`unset.ts`): one that follows another
  // setting names it; any other names what applies.
  'value.same_as': 'Same as {label}',
  'value.tile_ink': "Matches Today's Tile",
  'value.depends_on': 'Depends on {label}',
  'value.follow_card': 'Follow the card',
  'value.end_of_day': 'End of Day',
  'value.none': 'None',
  // An action set to `null`, worded before Home Assistant has named its `none`. "Nothing" is the
  // word Home Assistant's action editor uses for it, and each translation takes Home Assistant's
  // own word, so the editor says it one way in every language.
  'value.nothing': 'Nothing',
  'value.no_limit': 'No Limit',
  'value.theme_default': 'Theme Default',
  'value.map_marker': 'Map Marker',
  'value.text_height': 'Text Height',
  'value.first_calendar_color': "First Calendar's Color",
  'value.list_color': "Each List's Color",
  'value.text_or_calendar_color': 'Text Color, or Calendar Color in Lanes',
  // Day Rule Width while unset: a quiet rule between days where lanes are drawn, none elsewhere.
  'value.lane_day_rule': 'Quiet Rule Beside Lanes',
  'value.none_or_lane_day_rule': 'None, or a Quiet Rule Beside Lanes',
  'quick_setup.dismiss': 'Dismiss Quick Setup',
  'nav.back': 'Back',
  // A row on a topic naming a whole-card setting at home on a Whole Card page: what it opens, for
  // screen readers, after the setting's name, value and Whole Card.
  'nav.opens': 'Opens {page}',
  // A page's foot: its page on the documentation site, which says what the helpers leave out.
  'nav.docs': 'Documentation',
  // A link to the heading on another page that answers the neighboring question.
  'nav.crumb': '{page} › {heading}',
  'nav.cross_link.past_days': 'Dates of past days:',
  // On a layout's page, before what Day Tap Action is set to, which leads there: "Pressing a day: Open
  // Day".
  'nav.day_tap': 'Pressing a day:',
  'nav.cross_link.past_events': 'Whether past events show:',
  // Layout Defaults' page line.
  'settings_for.help_shared':
    'Every layout uses these unless it has its own value. Settings marked Whole Card have one value for every layout.',
  // On a layout's page and its topics while the preview draws another layout than the card opens
  // in. Nothing is saved by it.
  'settings_for.preview': 'Preview shows {layout} · The card opens in {displayed}',
  // The overview: Whole Card's frame, then Layouts.
  'overview.whole_card': 'Whole Card',
  'overview.whole_card.hint': 'The same in every layout.',
  'overview.layouts': 'Layouts',
  // The Layouts block on a card with to-do lists and no calendar, which has no layout (spec §18.1).
  'overview.layouts_todo_only': 'Layouts apply once the card has a calendar.',
  // The section between Whole Card and Layouts: where the card opens, then full size.
  'overview.opening': 'Opening & Switching',
  'overview.full_size': 'Full Size',
  // The line leading to the Full-Size Settings page, from Taps and from the toolbar's chips: what
  // the card opens full size with.
  'full_size.days': '{count} days',
  'full_size.days_one': '1 day',
  // Under Full Size's Days To Show while it holds a 1: `{layout}` and `{opens}` name the two settings
  // over it, `{grid}` and `{day}` what to choose in them.
  'full_size.one_day':
    '1 is not saved, since every layout would show one day. For one day, choose {grid} under {layout} and {day} under {opens}.',
  // The same for anything else that is no count of days there: 0, -1, 1.5.
  'full_size.days_held': 'Not a number of days the card can use, so it stays {value}.',
  'full_size.link': 'Opens full size in {layout}, {days}:',
  'full_size.link_month': 'Opens full size in {layout}:',
  // Where only a wide or only a narrow card starts on To-do, which full size then opens on.
  'full_size.link_each':
    'Opens full size in {wide} from a wide card, in {narrow} from a narrow one:',
  // The line Full-Size Settings leads with on a card with lists and a calendar, where full size offers
  // To-do. {todos} is To-do's name.
  'full_size.todos': 'When the card shows {todos}, full size opens there too.',
  // The preview line on Full-Size Settings, where the preview draws the card as full size opens it
  // (`full-size.ts` › `fullSizePreview`), as wide as the dialog, and without its Close button.
  'full_size.preview':
    'Preview shows the full-size view, as wide as this dialog. Full size adds Close.',
  'overview.layout_defaults.summary': 'What a layout uses where it has no value of its own',
  // After a starting layout the switcher did not offer is picked: it offers it now too.
  'layouts.offered': 'The layout switcher now offers {layouts}.',
  'layouts.help_open': 'Select a layout to change its own settings.',
  // The row and page of the values every layout starts from; a layout's own name is its option
  // under Starting Layout (`view.option.<view>.label`).
  'layouts.defaults': 'Layout Defaults',
  // A layout row's button, which opens the layout's page.
  'layouts.settings_named': '{layout} Settings',
  'layouts.todos_full_size_only': 'Offered full size only, so the card cannot open in it',
  'layouts.todos_not_wide':
    'Offered full size and on narrow cards only, so a wide card cannot open in it',
  // A line about each mode where something can open in it, in the words of the card's own mode menu.
  'modes.line.list': 'Events in order',
  'modes.line.column_list': 'Runs on, column by column',
  'modes.line.summary': 'Each day in short lines',
  'modes.line.day_cards': 'A column per day',
  'modes.line.day': 'One day, hour by hour',
  'modes.line.days': 'Days side by side',
  'modes.line.weeks': 'The coming weeks',
  'modes.line.day_list': 'A small month and its days',
  'modes.line.planner': 'A row per month',
  'modes.line.month_columns': 'Months side by side',
  'modes.line.dates': 'A list of dates',
  // The mode of a narrow card where that is Planner for the wider ones alone, in place of the mode's name
  // in any line: "Narrow cards open Year in Planner, or Dates under 594 px:".
  'modes.planner_or_dates': '{planner}, or {dates} under {width} px',
  // Under a layout's Modes, each with a link to where that is set.
  'modes.on_narrow': 'Narrow cards open {layout} in {mode}:',
  'modes.at_full_size': 'Full size opens {layout} in {mode}:',
  // The line a layout's page leads with there, and its link, which opens Layouts in Switcher.
  'layouts.left_out':
    'The card’s layout switcher leaves {layout} out, so nobody can switch to it there:',
  'layouts.offer': 'Offer {layout}',
  // Start & Layout Switcher. A start in a sentence: "Agenda (Day Cards)".
  'start.layout_mode': '{layout} ({mode})',
  'start.opens_in': '{layout} opens in {mode}, set with the modes viewers can pick:',
  'start.modes_link': '{layout} Modes',
  // The lines of the first choices, which follow another setting.
  'start.same_layout': 'Now {start}',
  'start.same_mode': 'Now {mode}, as set for {layout}',
  // Under a narrow card's start: which one applies at which width.
  'start.widths': 'Under {width} px: {narrow}. From {width} px: {wide}.',
  'start.narrow_offers': 'A narrow card offers {layout} too, since it opens there.',
  'start.wide_offers': 'Only a wide card offers {layout}, since it opens there.',
  // Under a layout's name on its page, and the line there.
  'layouts.layout': 'Layout',
  'layouts.page_note': "This layout's own settings. Opening them changes nothing on the card.",
  // Under it on Month's page: the four names Month's pages use for what it draws.
  'layouts.month_note':
    'Full Month and Weeks draw one of two forms, chosen by the card’s width and height. The Wide Month shows events in its days; the Narrow Month shows a dot per event and the chosen day’s Day List under its weeks. The Day List mode is the small month at every width, with the list beside it on a wide card that is tall enough. “+N more” opens the Day Panel.',
  // A topic page under a layout: the jump to the same topic in another layout, and the walk on.
  'layouts.also_for': 'Also for:',
  'layouts.continue_with': 'Continue with',
  // The bar at a topic's top, which says what an edit changes and stays in view: "Editing: All of
  // Month · Full Month · Weeks · Day List", each mode with the number of settings it has of its own.
  'modes.editing': 'Editing:',
  'modes.group': 'Editing',
  'modes.all': 'All of {layout}',
  'modes.count': '{mode} ({count})',
  'modes.count_named_one': '{mode}, 1 setting of its own',
  'modes.count_named': '{mode}, {count} settings of its own',
  // The line under it.
  'modes.all_help': 'A change here applies in every mode, except where one has its own value.',
  'modes.one_help': 'A change here applies in {mode} alone.',
  // On a mode another takes its values from, as Column List does from List.
  'modes.like_help':
    'A change here applies in {mode}, and in {other} where that has no value of its own.',
  // One of the two above, then this, on the mode Agenda's topics open on, where the card says more for
  // it than for all.
  'modes.home_help':
    '{scope} The page opens here because this card sets more for {mode}, which it opens in, than for all of {layout}.',
  // Under it for Full Month and Weeks, which give way to the small month on a narrow card.
  'modes.narrow_form':
    'A card too narrow for {mode} draws the Day List instead, with the Day List’s settings.',
  // The same for Year's Planner, which a narrow card draws once somebody asks for it.
  'modes.narrow_form_year':
    'A narrow card opens in Dates instead, with the settings of Dates, until someone picks {mode}.',
  'modes.now': 'Editing {name}.',
  // Hides what the mode takes from its layout, and what it says where the mode sets nothing. The
  // number the bar gives the mode follows it: "Show Only What's Set Here (2)".
  'modes.only': "Show Only What's Set Here",
  'modes.only_none': 'Nothing on this page is set for {mode} alone.',
  // A page's title in one mode, and a link under a setting to a mode's own value: "Day List: 5".
  'modes.title': '{title} · {mode}',
  'modes.own_named': '{label} in {mode}: {value}',
  // On a layout's page, the modes with values of their own, each a link to them.
  'modes.set_apart': 'Set for one mode:',
  'summary.pair': '{label}: {value}',
  'summary.on': 'On',
  'summary.off': 'Off',
  // Layouts in Switcher's value while it offers every layout; otherwise their names.
  'summary.all_layouts': 'All Layouts',
  // Viewers Can Pick's, while Month offers every mode.
  'summary.all_modes': 'All Modes',
  'announce.removed': 'Removed {name}.',
  'announce.applied': 'Applied {story}.',
  'announce.moved': 'Moved {name} to position {position} of {total}.',
  'announce.pasted': 'Pasted settings into {name}.',
  'announce.added': 'Added {label}.',
  'announce.removed_setting': 'Removed {label} and reset it.',

  // --- Show What Applies ----------------------------------------------------
  //
  // A page draws every setting that applies; one at its default folds to its head row, which
  // opens it. Its ⓘ, named for the setting, shows its helper.
  'setting.about': 'About {label}',
  // What a setting says under its name, one vocabulary on every page, since the page's title
  // already names the layout: whether a value is stored here, what it reaches, where it comes from, and
  // what each other layout uses. A setting at its default says nothing; a screen reader hears
  // "Default".
  'state.set': 'Set',
  'state.default': 'Default',
  // Drawn alone while the editor's language is on its way, where Home Assistant has no word.
  'state.loading': 'Loading…',
  'state.whole_card': 'Whole Card',
  // The Sidebar Button's row on the To-dos page while the toolbar it sits in is hidden.
  'state.toolbar_off': 'Toolbar off',
  // Under a Grid setting while Layout Defaults stores a value Grid's own default overrides.
  'state.from_all_layouts': 'From Layout Defaults',
  // On List's and Day Cards' pages, a value the YAML writes for all of Agenda.
  'state.from_agenda': 'From Agenda',
  // On the page of one mode: a value written for that mode alone, "Set for Day List", with "same as
  // Month" after it where its layout says the same, and a value the mode takes from its layout.
  'state.set_mode': 'Set for {mode}',
  'state.same_as': '{state} · same as {layout}',
  'state.from_layout': 'From {layout}',
  // Under a setting only some modes of a layout read, where it opens in none of them.
  'state.read_elsewhere': 'Only in {modes}. {layout} opens in {mode}.',
  // Under Opens In, where a count of one day leaves Grid no other mode, on the card or at full size.
  'state.one_day': 'Days To Show is 1, so Grid is always one day',
  // Under Calendar Lanes in Grid, where viewers can’t turn them on and off: it decides rather than starts them.
  'state.lanes_fixed': 'Viewers can’t change it',
  // Under a setting some layout draws nothing for: "Not in Grid". A whole-card one says it on
  // every page, a per-layout one on Layout Defaults.
  'state.not_in': 'Not in {layouts}',
  // Under a Month setting that acts only on the rows of a day: the Day List under the Narrow Month's
  // weeks and the Day Panel "+N more" opens in either form, never the weeks.
  'state.opens_in': 'Opens in {mode} at full size',
  'state.day_list': 'Day List & Day Panel',
  // The same on Full Month's or Weeks' own page, whose small month reads the Day List's settings.
  'state.day_panel': 'Day Panel',
  // Under a Month setting that acts only on the Wide Month's days: nothing in the Narrow Month, the
  // Day List or the Day Panel draws it.
  'state.wide_month': 'Wide Month',
  // A calendar option the calendar's entries share, naming the other entries by number.
  'state.shared_entry': 'Also Applies to Entry {entries}',
  'state.shared_entries': 'Also Applies to Entries {entries}',
  // An entry's value that comes from the card.
  'state.from_card': 'From the Card',
  // On the Full-Size Settings page: a value set under `overlay:`, and the full-size card's own.
  'state.set_full_size': 'Set for Full Size',
  'state.full_size_default': 'Full-Size Default',
  // Under a field in Layout Defaults, for each layout its value does not reach: one that
  // stores its own value, and one whose own default differs.
  'state.layout_own': '{layout} Has Its Own: {value}',
  'state.layout_default': '{layout} Default: {value}',
  // Under Start Date on Month's page, where Month reads the stored start date as Today: what the
  // other layouts start on, "Start of Week in List, Day Cards, and Grid".
  'state.start_date_layouts': '{value} in {layouts}',
  'state.set_on_calendars': 'Set on Calendars:',
  // The button under a stored field. Reset keeps the setting on the page and names the value it
  // goes back to, "Reset (Off)", or "Reset (Empty)" where nothing comes back. Remove Setting takes
  // the setting back to its heading's Add row. The `named` ones are their names for screen
  // readers, which name the setting too.
  'reset.to': 'Reset ({value})',
  'reset.empty': 'Reset (Empty)',
  // On the page of one mode, naming whose value it goes back to: "Reset to 14, as in Month".
  'reset.to_as_in': 'Reset to {value}, as in {layout}',
  'reset.reset': 'Reset',
  'reset.remove': 'Remove',
  'reset.named': 'Reset {label}',
  'reset.named_to': 'Reset {label} to {value}',
  'reset.named_empty': 'Reset {label} to Empty',
  'reset.named_to_as_in': 'Reset {label} to {value}, as in {layout}',
  'reset.remove_setting': 'Remove Setting',
  'reset.remove_named': 'Remove {label} and Reset It',
  'reset.remove_named_to': 'Remove {label} and Reset It to {value}',
  // One Reset per group of chips, for every chip stored in this scope; its name lists them.
  'reset.parts': 'Reset Parts',
  'reset.controls': 'Reset Controls',
  'reset.group_named': '{action}: {names}',
  // A value the YAML holds for a setting a gate withholds; the gate line above it says why.
  'inactive.line': 'Stored but not in use: {label} ({value})',
  'inactive.line_top': 'Stored but not in use: {label} ({value}), from Layout Defaults',
  'inactive.line_agenda': 'Stored but not in use: {label} ({value}), from Agenda',
  'inactive.line_agenda_bare': 'Stored but not in use: {label}, from Agenda',
  'inactive.line_bare': 'Stored but not in use: {label}',
  'inactive.line_top_bare': 'Stored but not in use: {label}, from Layout Defaults',
  // The preference under More, remembered in this browser (`prefs.ts`).
  'prefs.yaml': 'Show YAML Option Names',
  'prefs.yaml_note':
    'Shows each setting’s option name beside its label, in search and in Stored Settings. Remembered in this browser.',
  'prefs.menu': 'Editor Preferences',

  // --- Undo & Redo ----------------------------------------------------------
  //
  // Each step is named for what it did, so the buttons read "Undo: Remove Ben" and a screen
  // reader hears "Undid: Remove Ben.". Undo and Redo on their own are Home Assistant's words
  // (`ui.common.undo`, `ui.common.redo`) wherever it has them; these are the fallback.
  'history.undo': 'Undo',
  'history.redo': 'Redo',
  'history.undo_named': 'Undo: {action}',
  'history.redo_named': 'Redo: {action}',
  'history.undone': 'Undid: {action}.',
  'history.redone': 'Redid: {action}.',
  // A step taken on another page opens it, and the announcement names it.
  'history.undone_on': 'Undid: {action}. Showing {place}.',
  'history.redone_on': 'Redid: {action}. Showing {place}.',
  'history.change': 'Change {setting}',
  'history.change_for': 'Change {setting} for {name}',
  'history.reset': 'Reset {setting}',
  'history.remove': 'Remove {name}',
  'history.duplicate': 'Duplicate {name}',
  'history.paste': 'Paste Settings Into {name}',
  'history.move': 'Move {name}',
  'history.apply': 'Apply {story}',
  'history.add': 'Add {name}',
  // Pick From Preview, beside Undo and Redo while Home Assistant's dialog shows the card: its
  // button, the line that says a pick is on (Click where there is a pointer to hover, Tap on a
  // touch screen, whose preview sits below the editor), and the label on the outlined part, whose
  // {label} is where it opens ("Events › Location").
  'pick.button': 'Pick From Preview',
  'pick.banner': 'Click a part of the preview to open its settings.',
  'pick.banner_touch': 'Tap a part of the preview below to open its settings.',
  'pick.keyboard': 'From the keyboard, search the settings or open their pages instead.',
  'pick.click': '{label} · Click to Edit',
  'pick.tap': '{label} · Tap to Edit',
  // The line a removal or an applied story leaves, beside its Undo, until the next change.
  'status.removed': 'Removed {name}',
  'status.applied': 'Applied {story}',
  // The jump list: its count line, the scope it shows values for, and what a row and a jump say.
  'search.results': 'Results for “{query}”: {count}',
  // A result's value where layouts hold different ones: the layout its page opens in.
  'search.value_in': '{layout}: {value}',
  'search.overview': 'Overview',
  'search.not_set': 'Not Set',
  'search.yaml': 'YAML: {path}',
  'search.return': 'Return to Results',
  'search.back_to': 'Back to {place}',
  'search.showing': 'Showing {label}.',
  // A result another layout offers, opened on that layout's page.
  'search.showing_in': 'Showing {label} in {layout}.',
  // The tag on a setting a gate withholds, around a gate phrase below or the label of the control
  // it waits on (`plan.ts` › `needsTag`): "Needs Show Description".
  'search.needs': 'Needs {needs}',
  'search.not_in_use': 'Not in Use · Needs {needs}',
  'search.needs_said': '{label} needs {needs}.',
  'search.only_in': 'Only in {layouts}',
  'search.help_phrase': 'Help: “{phrase}”',
  'search.edit_here': 'Edit Here',
  'search.show_list': 'Show as a List',
  'search.hint': 'Try fewer words, or an option name from YAML such as show_location.',
  'search.clear': 'Clear Search',
  'search.calendars_set': 'Set on Calendars: {count}',
  'search.calendars_none': 'Not Set on Any Calendar',
  'search.ha_tab.layout': 'Card Width',
  'search.ha_tab.layout.aliases': 'full width',
  'search.ha_tab.layout_note': 'In Home Assistant’s Layout Tab, Above This Editor',
  'search.ha_tab.visibility': 'Who Sees the Card',
  'search.ha_tab.visibility_note': 'In Home Assistant’s Visibility Tab, Above This Editor',

  // --- Colors ---------------------------------------------------------------
  //
  // The composed color control (`colors.ts`, `views/color.ts`). The rows Follow the card, Follow
  // Home Assistant, Calendar Accent Color and Row Text Color reuse their dropdown options' words.
  'color.default': 'Default',
  // A to-do list's color until one is chosen: the one the card picks for it.
  'color.automatic': 'Automatic',
  'color.automatic_named': 'Automatic · {color}',
  'color.calendar_color': 'Calendar Color',
  'color.follow_card.description': "The card's Accent Color, {value}",
  'color.follow_ha.card': "Each calendar's color in Home Assistant, where it holds one",
  'color.follow_ha.none': 'None set for {name} there, so it falls back to the card',
  'color.follow_ha.found': "Home Assistant's color for {name}: {value}",
  'color.swatches': 'Home Assistant colors',
  'color.custom': 'Custom…',
  'color.custom.description':
    'Any color the card can draw: #e91e63, a CSS name, or a theme variable',
  'color.custom_field': 'Custom {setting}',
  'color.custom_swatch': 'Choose a color of your own',
  'color.custom_swatch_named': 'Your own color, {color}',
  'color.template': 'Template',
  'color.invalid': 'Not a color the card can draw',
  // A size typed in a unit the card cannot use is held, not written, and the stored one stays.
  'value.size_held': 'Not a size the card can use, so it stays {value}.',
  'value.size_held_unset': 'Not a size the card can use, so nothing is saved.',
  'color.kept': 'The current color stays until you enter a valid color.',
  'color.yaml_none': 'Not in the YAML',
  'color.not_set': 'Not Set',
  'color.named': '{setting}, {value}',
  'color.named_state': '{setting}, {value}, {state}',
  'color.remove': "Remove {name}'s {setting}",
  'color.mix': '{value}, {percent}%',
  // The Now line's default, the one written as a hex code, by name rather than spelled out.
  'color.emerald': 'Emerald',
  // Theme colors the card's defaults are written in, as a value reads.
  'color.theme.primary': "Home Assistant's primary color",
  'color.theme.primary_text': 'Primary Text',
  'color.theme.secondary_text': 'Secondary Text',
  'color.theme.divider': 'Divider',
  'color.theme.card_background': 'Card Background',
  // The swatches' names, English only: Home Assistant's own (`ui.components.color-picker.colors.*`)
  // are read first, in its language, so these show only where it has none.
  'color.name.red': 'Red',
  'color.name.pink': 'Pink',
  'color.name.purple': 'Purple',
  'color.name.deep_purple': 'Deep purple',
  'color.name.indigo': 'Indigo',
  'color.name.blue': 'Blue',
  'color.name.light_blue': 'Light blue',
  'color.name.cyan': 'Cyan',
  'color.name.teal': 'Teal',
  'color.name.green': 'Green',
  'color.name.light_green': 'Light green',
  'color.name.lime': 'Lime',
  'color.name.yellow': 'Yellow',
  'color.name.amber': 'Amber',
  'color.name.orange': 'Orange',
  'color.name.deep_orange': 'Deep orange',
  'color.name.brown': 'Brown',
  'color.name.grey': 'Gray',
  'color.name.blue_grey': 'Blue gray',

  // --- Gates ----------------------------------------------------------------
  //
  // What a withheld setting waits for. A gate line reads "Appears once {when}: {names}.", where
  // `{when}` is a clause written for that one position, after "Appears once": a language whose
  // subordinate clauses end on the verb writes it in that order. A switch reads "{label} is on";
  // every other condition has a clause of its own, or its gate's (`gates.ts` › `whenText`).
  'gate.line': 'Appears once {when}: {names}.',
  'gate.line_bare': 'Appears once {when}.',
  'gate.turn_on': 'Turn On',
  'gate.turn_on_part': 'Turn On {part}',
  'gate.no_entity': 'No Entity',
  'gate.choose': 'Choose {label}',
  'gate.choose_named': 'Choose {label} for {heading}',
  'gate.when.on': '{label} is on',
  'gate.when.pressed': '{part} is pressed',
  'gate.when.indicator_shown': 'a Style other than None is chosen',
  'gate.when.indicator_marker': 'the Style is a dot, an icon or an emoji',
  'gate.when.empty_days_off': 'Show Empty Days is off',
  'gate.when.empty_or_today': 'Show Empty Days or Show Today When Empty is on',
  'gate.when.forecast_by_day': 'the forecast shows in the day header',
  'gate.when.forecast_by_event': 'the forecast shows beside events',
  'gate.when.return_after': 'Return After is a whole number of minutes, at least 1',
  'gate.when.event_details': 'tapping or holding an event shows its details',
  'gate.when.no_event_actions': 'both event actions are set to Nothing',
  'gate.when.events_limit': 'Compact Mode limits the events',
  'gate.when.calendar_filter': 'the toolbar shows a calendar filter',
  'gate.when.narrow_start': 'narrow cards open in a layout of their own',
  'gate.when.narrow_mode': 'narrow cards open in Agenda, Grid, Month or Year',
  'gate.when.planner': 'viewers can pick Planner',
  'gate.when.month_columns': 'viewers can pick Month Columns',
  'gate.when.full_size_days':
    'full size opens in Agenda or Grid, or its Layout Switcher offers one of them',
  'gate.when.week_numbers': 'week numbers are shown',
  'gate.when.month_or_week_name': 'months or weeks are named',
  'gate.when.duplicates': 'duplicates are filtered',
  'gate.when.weather_entity': 'a Weather Entity is chosen',
  'gate.when.label_icon': 'the label is an icon or has several parts',
  'gate.when.label_image': 'the label is an image or has several parts',
  'gate.when.year_custom': 'a custom year pattern is chosen',
  'gate.when.location_shown': 'this calendar shows locations',
  'gate.when.countdown_shown': 'this calendar shows countdowns',
  // What a card with to-do lists and no calendar withholds waits on (`gates.ts` › `HAS_CALENDAR`).
  'gate.when.calendar': 'the card has a calendar',
  // What a card with to-do lists withholds, as it ignores it there (`gates.ts` › `NO_TODO_LIST`).
  'gate.when.no_todo_list': 'the card has no to-do lists',
  // The same, as noun phrases for search's Needs tag, where the control's own label does not say
  // it. Read from the gate table by a condition, or by a gate for any of its conditions without a
  // phrase of its own: "Needs the forecast beside each event".
  'gate.needs.month_or_week_name': 'Month Name or Week Dates',
  'gate.needs.indicator_shown': 'a Style other than None',
  'gate.needs.indicator_marker': 'a dot, icon or emoji Style',
  'gate.needs.empty_days_off': 'Show Empty Days off',
  'gate.needs.empty_or_today': 'Show Empty Days or Show Today When Empty',
  'gate.needs.forecast_by_day': 'the forecast in the day header',
  'gate.needs.forecast_by_event': 'the forecast beside each event',
  'gate.needs.event_details': 'Show Event Details as a tap or hold action',
  'gate.needs.no_event_actions': 'both event actions set to Nothing',
  'gate.needs.events_limit': 'an Events limit under Compact Mode',
  'gate.needs.calendar_filter': 'a calendar filter in the toolbar',
  'gate.needs.narrow_start': 'a layout for narrow cards',
  'gate.needs.narrow_mode': 'Agenda, Grid, Month or Year for narrow cards',
  'gate.needs.planner': 'Planner among the modes viewers can pick',
  'gate.needs.month_columns': 'Month Columns among the modes viewers can pick',
  'gate.needs.full_size_days': 'Agenda or Grid at full size',
  'gate.needs.calendar': 'a calendar on the card',
  'gate.needs.no_todo_list': 'a card without to-do lists',

  // --- View -----------------------------------------------------------------
  // The overview's frame heading as well, over a group with no visible label of its own.
  view: 'Starting Layout',
  // Its name before v6.
  'view.aliases': 'card displays, columns',
  // Agenda holds two of the layouts below, List and Day Cards, which its rows are named with.
  'view.option.agenda.label': 'Agenda',
  'view.option.agenda.description': 'Your days in order: a list, side by side or a summary',
  'view.option.list.label': 'List',
  'view.option.list.description': 'Days stacked, one per row',
  'view.option.column.label': 'Day Cards',
  'view.option.column.description': 'Days side by side',
  'view.option.grid.label': 'Grid',
  'view.option.grid.description': 'Days side by side on an hour axis',
  'view.option.month.label': 'Month',
  'view.option.month.description': 'A whole month, a row per week',
  // Offered under Layouts in Switcher.
  'view.option.year.label': 'Year',
  'view.option.year.description': 'Twelve months at once, or a list of the year’s dates',
  // On a card with to-do lists and a calendar: the To-do view, a sibling of the layouts in the
  // Layouts block and the switcher, never a layout of its own.
  'view.option.todos.label': 'To-do',
  'view.option.todos.description': 'Every to-do list, to work through',
  'view.helper':
    'When space is tight, Day Cards and Grid give up columns or fall back to List, with List’s own settings, and Month draws the Narrow Month.',
  'value_source.card': 'Applies to the whole card.',
  'value_source.reset': 'Reset {option}',

  // --- Misplaced options (backlog item 192) -----------------------------------
  //
  // Read by YAML authors: the option is shown as its YAML path, so these sentences say what
  // the card does with it and where it works, never what the path already says.
  'misplaced.title': 'Options the Card Ignores',
  'misplaced.message':
    'These options are written where the card does not read them. Move each one to where it ' +
    'works, or change it in YAML.',
  'misplaced.fetch_time':
    'Decides which events are loaded, so it works only for the whole card, at the top level.',
  'misplaced.card_wide': 'Works only for the whole card, at the top level.',
  'misplaced.no_effect': 'Has no effect in this layout, here or at the top level.',
  'misplaced.wrong_view': 'Belongs to another layout: {places}.',
  'misplaced.view_only': 'Works only in a layout’s own settings: {places}.',
  'misplaced.calendar': 'Works only on a calendar: set it on the one it is for, under its profile.',
  'misplaced.unknown': 'Not an option of this card. Check its spelling and where it is.',
  'misplaced.move': 'Move to {place}',
  'misplaced.taken': '{place} already sets it.',
  'misplaced.top_level': 'Top Level',

  // --- Quick Setup (backlog item 188) ----------------------------------------
  //
  // A card started from one of the docs' Example Stories. The story names and their two lines
  // are the docs' own, from the Example Stories table, so the editor and the site describe each
  // the same way. The field labels repeat the panels' own where the field is the same setting.
  'quick_setup.open': 'Quick Setup',
  'quick_setup.open_note': 'Start from an example card and answer a few questions.',
  'quick_setup.title': 'Quick Setup',
  'quick_setup.step': 'Step {step} of {steps}: {name}',
  'quick_setup.step.story': 'Starting Point',
  'quick_setup.step.calendars': 'Title & Calendars',
  'quick_setup.step.people': 'Who Uses This Card?',
  'quick_setup.step.layouts': 'Layouts & Toolbar',
  'quick_setup.step.shared': 'Shared Screen',
  'quick_setup.step.weather': 'Weather',
  'quick_setup.step.taps': 'Taps',
  'quick_setup.step.review': 'Review',
  'quick_setup.story_intro':
    'Pick the example closest to what this card is for. You can change everything afterward.',
  'quick_setup.story.simple_agenda': 'Simple Agenda',
  'quick_setup.story.simple_agenda.best_for': 'The next few days, one after another',
  'quick_setup.story.simple_agenda.space': 'Anywhere: a section, a tablet or a phone',
  'quick_setup.story.family_hub': 'Family Hub',
  'quick_setup.story.family_hub.best_for':
    'The whole family’s week, with every control on the card',
  'quick_setup.story.family_hub.space': 'A wall tablet, and the same card on a phone',
  'quick_setup.story.team_and_todos': 'Team & To-dos',
  'quick_setup.story.team_and_todos.best_for': 'Who works when, and who does which to-do',
  'quick_setup.story.team_and_todos.space':
    'A tablet in the back room, and the same card on phones',
  'quick_setup.story.year_on_the_wall': 'Year on the Wall',
  'quick_setup.story.year_on_the_wall.best_for':
    'The year ahead: trips, birthdays and the next break',
  'quick_setup.story.year_on_the_wall.space': 'A big screen in a hallway or an office',
  'quick_setup.story.small_card_big_picture': 'Small Card, Big Picture',
  'quick_setup.story.small_card_big_picture.best_for':
    'The next few days in a dashboard column, and the weeks ahead a tap away',
  'quick_setup.story.small_card_big_picture.space':
    'A column of a dashboard you have, and full size on any screen',
  'quick_setup.story.now_and_next': 'Compact Phone Agenda',
  'quick_setup.story.now_and_next.best_for': 'What is on now and what comes next',
  'quick_setup.story.now_and_next.space': 'A small tile on a phone',
  'quick_setup.story.birthdays_and_holidays': 'Birthdays & Holidays',
  'quick_setup.story.birthdays_and_holidays.best_for':
    'Birthdays with ages, anniversaries and the next holidays',
  'quick_setup.story.birthdays_and_holidays.space': 'A dashboard section or a pop-up',
  'quick_setup.story.house_log': 'House Log',
  'quick_setup.story.house_log.best_for':
    'Every job as it was done, newest first, with how long ago',
  'quick_setup.story.house_log.space': 'A dashboard section, and the same card on a phone',
  'quick_setup.read_story': 'Read about {story}',
  'quick_setup.card_title': 'Title',
  'quick_setup.card_title.helper': 'Leave it empty for a card without a title.',
  'quick_setup.card_calendars': 'Calendars',
  // Who uses the card: a row per person or shared space, then one press each for those Home Assistant
  // knows, for a shared space, and for anybody else.
  'quick_setup.people': 'People & Shared Spaces',
  'quick_setup.people_note':
    'Each gets a color, a chip in the calendar filter and a lane, with or without a calendar.',
  'quick_setup.people.empty': 'Nobody yet. Add who uses this card.',
  'quick_setup.people.found':
    'From Home Assistant, each with the calendar and list of exactly their name',
  // The card's own that were taken off a moment ago.
  'quick_setup.people.removed': 'Removed. One press brings each back as it was.',
  // After that press: what came along with the person.
  'quick_setup.people.brought.calendar': 'Added {name} with the calendar {calendar}.',
  'quick_setup.people.brought.list': 'Added {name} with the list {list}.',
  'quick_setup.people.brought.calendar_list':
    'Added {name} with the calendar {calendar} and the list {list}.',
  'quick_setup.people.brought.nothing': 'Added {name}, without a calendar or list.',
  'quick_setup.people.add': 'Add {name}',
  'quick_setup.people.someone': 'Add Someone',
  'quick_setup.people.other': 'Add Someone Else',
  'quick_setup.people.space.home': 'Household',
  'quick_setup.people.space_note.home':
    'Not a person? Trash collection, school holidays and the like go together in one shared space, such as Household, and take one lane.',
  'quick_setup.people.space.team': 'Team',
  'quick_setup.people.space_note.team':
    'Bookings, deliveries and shared to-dos go together in one shared space, such as Team, and take one lane. To-dos on a list that keeps notes can be assigned to anyone here.',
  'quick_setup.people.new': 'New',
  'quick_setup.people.edit': 'Edit {name}',
  'quick_setup.people.lane_with': 'With {name}',
  'quick_setup.people.lane_shared': 'Lane with {name}',
  'quick_setup.people.lane_note':
    'Day Cards draws the lanes, and Grid does once a viewer turns them on in its menu.',
  'quick_setup.people.name_needed': 'Give everyone a name to go on, or remove them.',
  'quick_setup.people.initials':
    '{names} show the same letters. A picture or an icon tells them apart: after Apply, open each under Profiles.',
  // Under the rows, for each calendar that stands under two or more of them.
  'quick_setup.people.shared': '{calendar} is under {names}.',
  // {names} share it, and each looks for the same {word} in its titles.
  'quick_setup.people.same_word':
    '{names} go by the same name here, “{word}”, so each also shows the others’ events. Give each the name the titles tell them apart by.',
  'quick_setup.only_named': 'Each Shows Only What Names Them',
  'quick_setup.only_named.helper':
    'On, each shows only the events with their name in the title, and an event that names nobody is not shown. Off, every event is drawn once for each of them.',
  // What a step still needs, right above Next.
  'quick_setup.story_needed': 'Choose an example to go on.',
  'quick_setup.people.needed': 'Add someone with a calendar to go on.',
  // On the calendars step of an example that asks for calendars alone: {names} are the profiles that stay.
  'quick_setup.people.kept':
    'Still on this card: {names}. This example only asks which calendars it shows.',
  'quick_setup.calendars_needed': 'Choose at least one calendar to go on.',
  'quick_setup.weather_entity': 'Weather Entity',
  'quick_setup.weather_entity.helper': 'Leave it empty for a card without weather.',
  'quick_setup.no_forecast': '{layout} draws no forecast; other layouts do.',
  'quick_setup.no_forecast_at_all':
    '{layout} draws no forecast, and this card shows no other layout.',
  // The Layouts step, in the words of the pages that hold its settings: what a wide and a narrow card
  // open in, then the toolbar with the layouts its switcher offers.
  'quick_setup.wide_note': 'What the card opens in where it has room, such as on a tablet.',
  'quick_setup.opens_in': '{layout} Opens In',
  // What tells Agenda's modes apart, under them. The names are the modes' own.
  'quick_setup.agenda_modes':
    '{list} reads events in order, {column_list} runs them on from column to column, {day_cards} compares days side by side, and {summary} gives each day a short block.',
  // Year on the Wall asks how the screen hangs in place of the mode Year opens in, which it decides.
  'quick_setup.hangs': 'How Does the Screen Hang?',
  'quick_setup.hangs.planner': 'Across',
  'quick_setup.hangs.planner.line': 'Every month is a row, as on a year planner.',
  'quick_setup.hangs.month_columns': 'Upright',
  'quick_setup.hangs.month_columns.line':
    'Every month is a column, as many side by side as fit, up to twelve.',
  'quick_setup.hangs.preview':
    'The preview has less room than your screen, so it shows a list of dates or fewer months.',
  'quick_setup.first_month': 'Which Twelve Months?',
  'quick_setup.first_month.current': 'Rolling 12 months, from this month',
  'quick_setup.first_month.january': 'Calendar year, January to December',
  'quick_setup.narrow_note': 'Such as on a phone: whenever the card is narrower than {width} px.',
  'quick_setup.no_switcher': 'This example shows no layout switcher. Add it later on {page}.',
  // Over the steps, by an eye: the one line, or the switch where the two starts differ.
  'quick_setup.preview_same': 'Preview shows what wide and narrow cards open in',
  'quick_setup.preview': 'Preview Shows',
  'quick_setup.calendars_next':
    'The next step asks for your calendars. The preview then shows them.',
  'quick_setup.show_toolbar': 'Show Toolbar',
  'quick_setup.toolbar_controls': 'In this example: {controls}.',
  'quick_setup.event_details': 'Pressing an Event Opens It',
  'quick_setup.event_details.helper': 'Shows the event in the card’s own window.',
  // The step only a story for a shared screen has.
  'quick_setup.shared_note':
    'For a screen several people use, such as a tablet on the kitchen wall. For a card of your own, just go on.',
  'quick_setup.say_now_next': 'Say What Is On Now',
  'quick_setup.say_now_next.helper':
    'Above the days, large enough to read across the room: what is on now, and what comes next.',
  'quick_setup.lock_lanes': 'Prevent Viewers From Changing Lanes',
  'quick_setup.lock_lanes.helper':
    'No layout’s menu then lets them turn lanes on or off, or choose who has one.',
  'quick_setup.return_after': 'Return After',
  'quick_setup.return_after.helper':
    'Minutes without a touch until the card shows what it opened with again. Leave it empty to keep what was chosen last.',
  // Under the field, where what was typed is no number of minutes the card can go by.
  'quick_setup.whole_minutes': 'Whole minutes only, at least 1.',
  'quick_setup.whole_minutes.kept': 'Whole minutes only, at least 1. The card stays at {count}.',
  'quick_setup.devices': 'Which Devices Go Back?',
  'quick_setup.devices.all': 'Every Device',
  'quick_setup.devices.all.line':
    'Every device that shows this card goes back to the start, phones included.',
  'quick_setup.devices.named': 'Only the Ones You Name',
  'quick_setup.devices.named.line':
    'You name them by Home Assistant user or screen size, after Apply: on {page} under {setting}. Until then no device goes back.',
  'quick_setup.devices.kept':
    'The devices this card already names stay the only ones that go back.',
  // What a press on a day does. The answers are Day Tap Action's own names, each with its line here.
  'quick_setup.day': 'Pressing a Day',
  'quick_setup.day.open-day': 'Shows the day by the hour, inside the card.',
  'quick_setup.day.day-panel': 'Lists the day’s events in a panel over the card.',
  'quick_setup.day.add-event':
    'On an empty part of the day, where a calendar takes new events. The date still opens the day.',
  // The example's own tap on the card, which its days take too.
  'quick_setup.day.card': 'Same as Pressing the Card',
  'quick_setup.day.card.overlay': 'Opens the card full size.',
  'quick_setup.day.card.expand': 'Expands the card to all its events, or back.',
  'quick_setup.review.example': 'Example',
  'quick_setup.review.calendars': 'Calendars',
  'quick_setup.review.colors': 'Colors From the Example',
  'quick_setup.review.layout': 'Layout',
  'quick_setup.review.layouts': 'Layouts',
  'quick_setup.review.places': 'Each heading is the page to change it on later.',
  'quick_setup.review.event': 'Pressing an Event',
  'quick_setup.review.card': 'Pressing the Card',
  'quick_setup.review.hold': 'Holding an Event',
  // Return to Start in the review: "After 5 minutes without a touch: View, Date and Filter".
  'quick_setup.review.returns': 'After {count} minutes without a touch: {parts}',
  'quick_setup.review.returns_one': 'After 1 minute without a touch: {parts}',
  'quick_setup.review.returns_all': 'On every device',
  'quick_setup.review.returns_some': 'On the devices this card names',
  'quick_setup.review.returns_none': 'Nothing goes back yet: no device is named',
  // The settings no row says, folded, and the whole configuration under them.
  'quick_setup.review.others': 'Everything Else Apply Writes ({count})',
  'quick_setup.review.yaml': 'The Whole Card as YAML',
  'quick_setup.review.toolbar': 'Toolbar',
  'quick_setup.review.days': '{count} days',
  'quick_setup.review.days_one': '1 day',
  // On the year's line of the review, where its Planner doesn't scroll: "Year · All twelve months in view".
  'quick_setup.review.whole_year': 'All twelve months in view',
  // Grid's hours on its line in the review, on the card's clock: "7:00 AM–10:00 PM".
  'quick_setup.review.hours': '{from}–{until}',
  'quick_setup.review.hours_note': '{layout} leaves out events entirely outside its hours.',
  // What the card opens full size with, where something on it opens full size.
  'quick_setup.review.full_size': 'Full Size',
  'quick_setup.review.full_size_note': 'Full size opens on the dashboard, not in this preview.',
  'quick_setup.review.title': 'Title',
  'quick_setup.review.weather': 'Weather',
  // One of those who share a calendar: {calendar} is Shifts, {name} the word its titles must hold.
  'quick_setup.review.only_named': '{calendar} (only events with “{name}”)',
  // A setting of the card opened full size: "First Hour in Grid, at full size".
  'quick_setup.review.at_full_size': '{setting}, at full size',
  'quick_setup.review.none': 'None',
  'quick_setup.review.replaces': 'Apply replaces {count} settings:',
  'quick_setup.review.replaces_one': 'Apply replaces 1 setting:',
  'quick_setup.review.default': 'Default',
  'quick_setup.review_keeps':
    'Settings Home Assistant keeps for this card, such as its size on the dashboard, stay as ' +
    'they are.',
  'quick_setup.back': 'Back',
  'quick_setup.next': 'Next',
  'quick_setup.cancel': 'Cancel',
  // Quick Setup's own way out, worded apart from Cancel in Home Assistant's dialog under it.
  'quick_setup.exit': 'Exit Quick Setup',
  'quick_setup.unsaved': 'Nothing changes until Apply, in the last step.',
  'quick_setup.unsaved_last':
    'Nothing changes until Apply. After it, Home Assistant’s Save keeps the card.',
  'quick_setup.apply': 'Apply',
  // A calendar's show_location or show_description false keeps the field out of the agenda, and
  // no longer out of an event's details, which only Private does (`hidden-details.ts`).
  'upgrade.details_title': 'Event details changed.',
  'upgrade.details_location':
    '{name} hides event locations, but an event\u2019s details now show them.',
  'upgrade.details_description':
    '{name} hides event descriptions, but an event\u2019s details now show them.',
  'upgrade.details_both':
    '{name} hides event locations and descriptions, but an event\u2019s details now show them.',
  'upgrade.make_private': 'Make It Private',
  'upgrade.made_private': '{name} is private now.',
  'config_migration.future_title': 'This Card Uses a Newer Configuration',
  'config_migration.future_message':
    'This editor supports configuration version {current}, but the card uses version {version}. Update Calendar Card Pro before editing it.',

  // --- Width table ----------------------------------------------------------
  'width_table.title': 'This card renders',
  'width_table.columns': '{count} columns',
  'width_table.columns_one': '1 column',
  'width_table.two_rows': '{count} days in two rows',
  'width_table.as_list': 'as a list',
  'width_table.cramped': '{count} columns, scrolling sideways',
  'width_table.at_least': '\u2265 {width} px',
  'width_table.below': '< {width} px',
  'width_table.hysteresis':
    'Within {band} px of a boundary the card keeps the layout it already has, so a ' +
    'card sitting on the line settles instead of flickering.',
  // Month's own table: its two forms, with the one-way margin it keeps once narrow.
  'width_table.month_wide': 'the Wide Month',
  'width_table.month_narrow': 'the Narrow Month',
  'width_table.month_hysteresis':
    'Once narrow, it draws the Wide Month again only from {width} px, so a card sitting on ' +
    'the line settles instead of flickering.',
  // The same where Month opens in Day List: where its list stands.
  'width_table.month_beside': 'the list beside the month',
  'width_table.month_under': 'the list under the month',
  'width_table.month_beside_hysteresis':
    'Once under the month, the list comes back beside it only from {width} px, on a card tall enough for it.',
  // Under both tables, on a card with a calendar and to-do lists.
  // On Agenda's and Grid's pages, while the preview's card has fewer days than it is asked for and no
  // date navigation. The ways out follow as links, named as here.
  'hint.days_left_out':
    'At this width ({width} px), the preview draws {count} of {total} days, and the card can’t page to the rest. Turn on {navigation}, choose a layout that shows every day, or lower {days}:',
  'width_table.sidebar':
    'Beside an open to-do sidebar, read these widths as the calendar’s, not the card’s.',

  // --- Fit summary ----------------------------------------------------------
  //
  // What each layout the card can show draws at common card widths, from the same rules the
  // card uses on a fresh load. Layout names are the Starting Layout's own.
  'fit_summary.title': 'At Common Card Widths',
  'fit_summary.width': '{width} px',
  'fit_summary.width_phone': '{width} px · phone',
  'fit_summary.width_sections': '{width} px · Sections column',
  'fit_summary.days': '{count} days',
  'fit_summary.days_one': '1 day',
  'fit_summary.narrower': '{count} days, scrolling sideways',
  'fit_summary.narrower_one': '1 day, scrolling sideways',
  'fit_summary.list': 'List, {count} days',
  'fit_summary.list_one': 'List, 1 day',
  'fit_summary.month_wide': 'Wide',
  'fit_summary.month_narrow': 'Narrow',
  // Under it, where a to-do sidebar takes its width off a calendar's.
  'fit_summary.sidebar':
    'Counts the to-do sidebar where this card opens it for somebody who sees its lists.',
  // A list whose lanes no longer fit side by side: {layout} is one of the cells above.
  'fit_summary.lanes_scroll': '{layout}, lanes scroll',

  // --- Spacing --------------------------------------------------------------
  day_spacing: 'Day Spacing',
  'day_spacing.helper': 'Gap between days. In Day Cards this is the gutter between columns.',
  event_gap: 'Event Gap',
  'event_gap.helper': 'Zero joins a day’s events into one block.',
  event_spacing: 'Event Spacing',
  'event_spacing.helper': 'Space above and below the text inside each event.',
  additional_card_spacing: 'Additional Card Spacing',

  // --- Height ---------------------------------------------------------------
  //
  // The mode's helper says only what *Automatic*, nothing chosen, comes to; its other three
  // labels say it themselves. The two measurements below say what a helper can only say there:
  // what happens when the events do not fit. Month's `auto` is a height of its own, so that
  // choice says so.
  height_mode: 'Card Height',
  'height_mode.helper':
    'Automatic: 10 rows (632px), on a phone as tall as its days. A card that opens in Month has Month’s own height, one in a panel view fills the screen, and one that stops after its days is as tall as they are.',
  'height_mode.option.default.label': 'Automatic',
  'height_mode.option.auto.label': 'Fit content',
  'height_mode.option.fixed.label': 'Fixed height',
  'height_mode.option.maximum.label': 'Maximum height',
  'month.height_mode.option.default.label': 'Automatic',
  'month.height_mode.option.auto.label': 'Month’s own height',
  'month.height_mode.option.fixed.label': 'Fixed height',
  'month.height_mode.option.maximum.label': 'Maximum height',
  fixed_height: 'Height',
  'fixed_height.helper':
    'The whole card, title and toolbar included: List scrolls, Grid fits its hours down to a ' +
    'readable size, Month its weeks. Rows set in a Sections dashboard’s Layout tab win over it.',
  maximum_height: 'Maximum Height',
  'maximum_height.helper': 'Grows with its content up to this height, then scrolls.',
  'month.maximum_height': 'Maximum Height',
  'month.maximum_height.helper':
    'The Wide Month fits its weeks within this height; the Narrow Month grows with its Day List up to it, then scrolls.',
  // The events area's own pair, which Card Height replaced: shown only on a card that holds one.
  height: 'Events Area Height',
  'height.helper': 'The events under the title only. Card Height takes its place once set.',
  max_height: 'Events Area Maximum Height',
  'max_height.helper': 'Caps the events under the title, under any Card Height too.',
  // A List card's pair while it is compact. Unset, each follows the card's own, which the folded
  // row says ("Same as Card Height"), so the helpers say only what is not obvious.
  compact_card_height: 'Compact Height',
  'compact_card_height.helper':
    'The card’s height until it is expanded. Set alone, it lets the card expand without an Events or Days limit.',
  compact_card_max_height: 'Compact Maximum Height',
  'compact_card_max_height.helper':
    'Until it is expanded, the card grows with its events up to this height, then scrolls.',

  // --- Fit to width ---------------------------------------------------------
  //
  // One choice over `min_days_fallback` and Down To, which stay stored in the layout's block, so
  // every combination reads as one of the three and is kept as written (backlog item 663).
  // When Grid starts with the next day, on How It Opens after its hours.
  next_day_mode: 'Go to the Next Day',
  'next_day_mode.aliases':
    'rollover, roll over, advance, skip to tomorrow, change of day, day over, end of day',
  'next_day_mode.helper':
    'When Grid starts with tomorrow instead of today. The arrows still lead back to today, and the other layouts stay on it.',
  'next_day_mode.option.midnight.label': 'At midnight',
  'next_day_mode.option.end_time.label': 'After the last hour',
  'next_day_mode.option.time.label': 'At a set time',
  next_day_time: 'Next Day From',
  'next_day_time.helper': 'A time after First Hour. An earlier one counts as midnight.',
  narrow_fit: 'When Too Narrow',
  'narrow_fit.helper': 'The list uses List’s own settings.',
  'narrow_fit.aliases': 'fewest day columns, column density, fall back to list',
  'narrow_fit.option.fewer.label': 'Show fewer days, then a list',
  'narrow_fit.option.list.label': 'Show a list',
  'narrow_fit.option.cramp.label': 'Keep the days, scroll sideways',

  // --- Columns' fit ---------------------------------------------------------
  'column.arrange': 'Rows of Days',
  'column.arrange.helper':
    'Two rows hold twice as many days where one has no room for all of them. A card with a height of its own keeps one row, which scrolls.',
  'column.arrange.aliases': 'two rows, second row, wrap days, days below each other, whole week',
  'column.arrange.option.strip.label': 'One row',
  'column.arrange.option.two_rows.label': 'Two rows',
  'column.min_day_width': 'Minimum Day Width',
  'column.min_days_to_show': 'Down To',
  // No default named: unset, the floor is one only with date navigation and not under Keep the
  // days, scroll sideways, where it is every day (`resolveMinDaysToShow`); the row's own value says.
  'column.min_days_to_show.helper': 'The fewest days side by side.',
  'column.day_header_gap': 'Day Header Gap',
  'time_grid.day_header_gap': 'Day Header Gap',

  // --- Profiles -------------------------------------------------------------
  //
  // The landing's block of profiles (A34), and the line under its title: the rows are profiles,
  // each with its calendars and lists, so the title names the rows and the line names what they
  // hold. It also heads the profiles' settings in Stored Settings.
  'panel.profiles': 'Profiles',
  'profiles.hint': 'Each person or topic, with its calendars and lists.',
  // --- Calendar list --------------------------------------------------------
  //
  // The overview's list of calendars (`views/calendars.ts`): a row per entry, a calendar row
  // above the entries of a calendar listed more than once, the action strip under a row, and
  // Add Calendar. Every key is looked up by a literal in code. A row's control is named with its
  // summary, so "Edit {row}" receives "Anna, Without: Homework, Set: 4", already joined.
  'calendars.entries': 'Entries: {count}',
  'calendars.missing': 'Not found in Home Assistant',
  'calendars.actions': 'Actions for {name}',
  'calendars.cancel': 'Cancel',
  'calendars.started_with': 'Home Assistant started this card with {name}.',
  'calendars.started_with_multiple': 'Home Assistant selected the calendars below.',
  'calendars.change': 'Change Calendar',
  'calendars.change_multiple': 'Change Calendars',
  // --- Profiles (backlog item 821) ----------------------------------------------------------
  //
  // The landing's Profiles block, the Add dialog, a profile's page, and the From Anna
  // facts a calendar's or a list's page opens with. Every key is looked up by a literal in code.
  'profiles.add': 'Add',
  'profiles.move_copy': 'Move & Copy',
  'profiles.all_sources': 'All Calendars & Lists',
  'profiles.all_sources.summary': 'Search, reorder, move and copy every calendar and list',
  'profiles.empty': 'Nothing on This Card Yet',
  'profiles.empty_note': 'Add a calendar or to-do list to start.',
  'profiles.edit_row': 'Edit {row}',
  'profiles.private_named': '{name}, private',
  'profiles.summary.empty': 'No calendars or lists',
  'profiles.move_to': 'Move To…',
  // Named by the words it shows first, as the strip's other moves are (`strip.move_top`).
  'profiles.move_to_named': 'Move To…: {name}',
  // A row's ⋮ on a profile's page and on All Calendars & Lists: Copy Settings To… opens Move &
  // Copy with the row chosen; Show Twice Here lists a calendar again right after it.
  'profiles.copy_to': 'Copy Settings To…',
  'profiles.copy_to_named': 'Copy Settings To…: {name}',
  'profiles.twice_here': 'Show Twice Here',
  'profiles.twice_here_named': 'Show Twice Here: {name}',
  'profiles.move_first': 'Move Them First',
  'profiles.move_here': 'Move Here',
  // Move & Copy (A9): its steps, the three actions, why a row cannot be chosen, the review, and
  // the line it leaves on the landing.
  'profiles.flow.close': 'Close Move & Copy',
  'profiles.flow.step': 'Step {step} of {total} · {name}',
  'profiles.flow.progress': 'Step {step} of {total}',
  'profiles.flow.steps.action': 'Action',
  'profiles.flow.steps.pick': 'Choose',
  'profiles.flow.steps.target': 'Where',
  'profiles.flow.steps.review': 'Review',
  'profiles.flow.action.legend': 'What do you want to do?',
  'profiles.flow.action.move': 'Move calendars or lists to another profile',
  'profiles.flow.action.move.note':
    'They take that profile’s avatar, color and chip, and keep their own settings.',
  'profiles.flow.action.twice': 'Show a calendar twice',
  'profiles.flow.action.twice.note':
    'Add a second entry of it, under another profile or the same one, with settings of its own. A list can be on the card once.',
  'profiles.flow.action.copy': 'Copy settings between calendars or lists',
  'profiles.flow.action.copy.note':
    'Give others one calendar’s or list’s settings, such as its days or title rules.',
  'profiles.flow.why.list_once': 'A list can be on the card once.',
  'profiles.flow.why.already_there': 'Already under {name}.',
  'profiles.flow.why.same_source': 'Its settings are the ones copied.',
  'profiles.flow.why.other_kind': 'Settings copy between calendars, or between lists.',
  'profiles.flow.why.no_settings': 'Has no settings of its own to copy.',
  'profiles.flow.why.no_calendar': 'Add a calendar first.',
  'profiles.flow.pick.move': 'Choose the calendars and lists to move.',
  'profiles.flow.pick.twice': 'Choose the calendars to show a second time.',
  'profiles.flow.pick.copy': 'Choose the calendar or list whose settings to copy.',
  'profiles.flow.search': 'Search calendars, lists and profiles',
  'profiles.flow.only.legend': 'Show',
  'profiles.flow.only.all': 'All',
  'profiles.flow.only.calendar': 'Calendars',
  'profiles.flow.only.list': 'Lists',
  'profiles.flow.no_match': 'Nothing matches.',
  'profiles.flow.chosen_none': 'None chosen yet.',
  'profiles.flow.chosen': '{count} chosen.',
  'profiles.flow.entry_of': 'Entry {at} of {of}',
  'profiles.flow.target.move': 'Move them to',
  'profiles.flow.target.twice': 'Show it again under',
  'profiles.flow.new': 'New Profile',
  'profiles.flow.new.note': 'Make one for them, with a name and a color.',
  'profiles.flow.copy_to': 'Copy {name}’s settings onto:',
  'profiles.flow.look.visibility': 'Who Sees It',
  'profiles.flow.review.who': 'Who Sees It',
  'profiles.flow.review.who_same': 'No change.',
  'profiles.flow.review.who_change':
    'Who Sees It for {items} changes from {from}’s to {to}’s, so other people may see these events.',
  'profiles.flow.review.who_narrow':
    'Who Sees It for {items} changes from {from}’s to {to}’s, so fewer people may see these events.',
  'profiles.flow.review.acknowledge': 'I understand other people may see these events.',
  // The review's comparison of each calendar and list moved: its columns and rows, and their values.
  'profiles.flow.review.col_from': 'From',
  'profiles.flow.review.col_to': 'To',
  'profiles.flow.review.col_now': 'Now',
  'profiles.flow.review.col_also': 'Also Under',
  'profiles.flow.review.prefix': 'Before Titles',
  'profiles.flow.review.avatar_of': '{name}’s avatar',
  'profiles.flow.review.no_avatar': 'No avatar',
  'profiles.flow.review.everyone': 'Everyone',
  'profiles.flow.review.conditions_one': '1 condition',
  'profiles.flow.review.conditions': '{count} conditions',
  'profiles.flow.review.chip_off': 'Not in it',
  'profiles.flow.review.chip_hidden': '{name}, hidden at first',
  'profiles.flow.review.no_change': 'no change',
  'profiles.flow.review.todos': 'To-dos',
  'profiles.flow.review.todos_owner':
    'Under Only, an unassigned to-do on {lists} counts as {to}’s; an assigned one still counts as its assignees’. No to-do is changed.',
  'profiles.flow.review.stays': 'What Stays',
  'profiles.flow.review.move_stays': 'The settings of {items} stay as they are.',
  'profiles.flow.review.twice_stays':
    'The new entry starts with the settings of {items}. Both show the same events until you change one.',
  'profiles.flow.review.first': 'Shared Events',
  'profiles.flow.review.first_change':
    '{name} is under several profiles. {to} now comes first, so an event they share takes {to}’s color.',
  'profiles.flow.review.empties': 'Left Empty',
  'profiles.flow.review.empty':
    '{name} will hold no calendars or lists. It stays on the card, and you can remove it next.',
  'profiles.flow.review.copy_change': '{setting}: {before} → {after}',
  'profiles.flow.review.copy_same': 'Already the same.',
  'profiles.flow.review.copy_stays':
    'Each keeps its calendar or list, its name and its profile. Only the settings of {name} are copied.',
  'profiles.flow.review.unset': 'not set',
  'profiles.flow.apply.move': 'Move',
  'profiles.flow.apply.twice': 'Show Twice',
  'profiles.flow.apply.copy': 'Copy Settings',
  'profiles.flow.done.move': 'Moved {items} to {name}',
  'profiles.flow.done.twice': 'Showed {items} again under {name}',
  'profiles.flow.done.copy': 'Copied the settings of {name} to {targets}',
  'profiles.flow.emptied': '{name} holds no calendars or lists now.',
  'profiles.flow.emptied.remove': 'Remove {name}',
  'profiles.flow.emptied.keep': 'Keep',
  // Creating a Local To-do list or a Local Calendar in Home Assistant, from Add.
  'profiles.create.offer_list': 'Create a New To-do List in Home Assistant…',
  'profiles.create.offer_calendar': 'Create a New Calendar in Home Assistant…',
  'profiles.create.admin_only':
    'Only a Home Assistant administrator can create lists and calendars.',
  'profiles.create.title_list': 'New To-do List',
  'profiles.create.title_calendar': 'New Calendar',
  'profiles.create.entity': 'Becomes {entity}',
  'profiles.create.icon': 'Icon',
  'profiles.create.icon_helper_list': 'Shown for this list in Home Assistant.',
  'profiles.create.icon_helper_calendar': 'Shown for this calendar in Home Assistant.',
  'profiles.create.note_list':
    'Creates a Local To-do list in Home Assistant. You can rename or delete it there.',
  'profiles.create.note_calendar':
    'Creates an empty Local Calendar in Home Assistant. You can rename or delete it there.',
  'profiles.create.confirm': 'Create',
  'profiles.create.busy': 'Creating…',
  'profiles.create.created': 'Created {name} in Home Assistant.',
  'profiles.create.use': 'Use {name}',
  'profiles.create.exists_list': 'Home Assistant already has a list named {name}.',
  'profiles.create.exists_calendar': 'Home Assistant already has a calendar named {name}.',
  'profiles.create.slow':
    'Created, but Home Assistant hasn’t listed it yet. It will appear in the picker shortly.',
  'profiles.create.failed_list': 'Home Assistant couldn’t create the list. {message}',
  'profiles.create.failed_calendar': 'Home Assistant couldn’t create the calendar. {message}',
  'profiles.create.icon_failed': 'Created {name}, but its icon wasn’t set.',
  // All Calendars & Lists: every calendar entry and list on the card, under its profile, each
  // moved by its handle within its profile or into another one (backlog item 852).
  'profiles.sources.intro': 'Every calendar and list on this card, under the profile it is in.',
  'profiles.sources.place': 'Under {profile}, {position} of {total}',
  'profiles.sources.place_join': 'Under {profile}, after its other entries',
  'profiles.sources.status': '{name}: {place}.',
  'profiles.sources.takes': 'Takes from {profile}: {looks}',
  'profiles.sources.asks': 'More people may see it there, so dropping it asks first.',
  'profiles.sources.put_back': 'Put {name} back: {place}.',
  'profiles.sources.moved': 'Moved {name}: {place}',
  'profiles.sources.no_drag': 'Show all, with no search, to drag calendars and lists.',
  'profiles.sources.ask_list':
    'Who Sees It for {items} changes from {from}’s to {to}’s, so other people may see its to-dos.',
  'profiles.sources.twice_named': 'Show Twice: {name}',
  'profiles.removed': 'Removed {name}, with {count}, from this card.',
  'profiles.removed_empty': 'Removed {name} from this card.',
  'profiles.remove_hint':
    'Removes {name} and {count} from this card. Nothing is deleted in Home Assistant.',
  'profiles.remove_hint_empty': 'Nothing is deleted in Home Assistant.',
  'profiles.history.add': 'Add {name}',
  'profiles.history.change': 'Change {setting} for {name}',
  'profiles.added': 'Added {name}.',
  'profiles.added_here': 'Put {name} under {owner}.',
  // A calendar the card had under {name} already, given to one more.
  'profiles.like.private': '{calendar} (private, as under {name})',
  'profiles.like.filtered': '{calendar} (filtered, as under {name})',
  'profiles.like.both': '{calendar} (private and filtered, as under {name})',
  'profiles.wider':
    'Not everyone sees {from}. Under {to}, {source} shows to everyone who sees {to}.',
  'profiles.page.sub': 'Profile',
  'profiles.heading.own': 'Profile',
  'profiles.heading.children': 'Calendars & Lists',
  'profiles.heading.filter': 'Calendar Filter & Lane',
  'profiles.name': 'Name',
  'profiles.name.helper': 'What the card calls it. Leave it empty to use its first calendar’s.',
  'profiles.name.taken': '{name} already goes by this name on the card.',
  'profiles.person': 'Home Assistant Person',
  'profiles.person.helper': 'Uses their name and picture. Doesn’t change who can see the card.',
  'profiles.avatar': 'Avatar',
  'profile_form.avatar_kind.option.automatic.label': 'Automatic',
  'profile_form.avatar_kind.option.person.label': 'A Person’s Picture',
  'profile_form.avatar_kind.option.picture.label': 'Picture',
  'profile_form.avatar_kind.option.icon.label': 'Icon',
  'profile_form.avatar_kind.option.emoji.label': 'Emoji',
  'profile_form.avatar_kind.option.letters.label': 'Letters',
  'profile_form.avatar_kind.option.none.label': 'None',
  'profile_form.avatar_helper.automatic':
    'The Home Assistant person’s picture, else the initials of the name.',
  'profile_form.avatar_helper.person': 'That person’s picture, else the initials of the name.',
  'profile_form.avatar_helper.picture': 'A picture’s address, drawn in a circle.',
  'profile_form.avatar_helper.icon': 'The icon on a circle in the profile’s color.',
  'profile_form.avatar_helper.emoji': 'The emoji on a circle in the profile’s color.',
  'profile_form.avatar_helper.letters': 'One or two letters on a circle in the profile’s color.',
  'profile_form.avatar_helper.none': 'No avatar before its events’ titles.',
  'profile_form.avatar_value.person': 'Person',
  'profile_form.avatar_value.picture': 'Picture Address',
  'profile_form.avatar_value.icon': 'Icon',
  'profile_form.avatar_value.emoji': 'Emoji',
  'profile_form.avatar_value.letters': 'Letters',
  'profiles.avatar_size': 'Picture Size',
  'profiles.avatar_size.helper': 'How tall its picture is where it leads an event’s title.',
  'profiles.color': 'Color',
  'profiles.color_note': 'Its chip, lane, avatar and the bar beside its events.',
  'profiles.lane': 'Lane',
  'profiles.lane.aliases': 'column, column of its own, column for a person, side by side',
  'profile_form.lane_mode.option.own.label': 'Its Own Lane',
  'profile_form.lane_mode.option.share.label': 'Share a Lane',
  'profile_form.lane_mode.option.others.label': 'In Others',
  'profile_form.lane_mode.option.none.label': 'No Lane',
  'profile_form.lane_mode.option.named.label': 'Named in YAML',
  'profiles.lane.with': 'Share With',
  'profiles.lane_note':
    'Where its events and to-dos go while a layout draws lanes. With Share a Lane, it takes no column of its own.',
  // Under In Others: "Others" is the lane's name on the card (`othersLane`).
  'profiles.lane_others_note': 'Shares one lane, Others, with every profile set this way.',
  // Under No Lane.
  'profiles.lane_none_note':
    'It takes no lane: its events and to-dos run across all of them. In Grid, an event with a time stands in the all-day band.',
  'profiles.lane.named': 'Its events share the lane {lane}, named in YAML.',
  // A profile's page's heading over its conditions, and the words search finds it by.
  'profiles.who_sees_it': 'Who Sees It',
  'profiles.who_sees_it.aliases':
    'conditions, visibility, specific users, per user, person, visitors, guests',
  'profiles.visibility_note': 'Who sees its calendars, its lists, its chip and its lane, and when.',
  'profiles.children.none': 'No calendars or lists yet.',
  'profiles.add_here': 'Add Here',
  'profiles.list_here': '{name} is already here.',
  'profiles.list_elsewhere': '{name} is under {owner}. A list can be on the card once.',
  'profiles.from': 'From {name}',
  'profiles.from.calendar': 'Takes {name}’s avatar, color, chip, lane and who sees it.',
  'profiles.from.list': 'Takes {name}’s avatar, color, chip, lane and who sees it.',
  'profiles.add.title': 'Add',
  'profiles.add.name': 'Name',
  'profiles.add.name_note':
    'Who or what is it? Matching people, calendars and lists from Home Assistant appear below.',
  'profiles.add.name_from': 'From {name}, picked below.',
  'profiles.add.found': 'Found in Home Assistant',
  'profile_form.offer.person': 'Link {name}',
  'profile_form.offer.calendar': 'Add calendar: {name}',
  'profile_form.offer.list': 'Add to-do list: {name}',
  'profiles.add.offer_all': 'Use All {count}',
  'profiles.add.taken': '{name} is already on this card.',
  'profiles.add.open': 'Open {name}',
  'profiles.add.none_yet': 'Optional. Add any number, or none.',
  'profiles.add.first':
    'Your card has no calendars yet. Add one here, or keep this as a name only.',
  'profiles.add.moves': 'Under {owner} now. It moves here.',
  'profiles.add.cancel': 'Cancel',
  'profiles.pick': 'Add a calendar or list',
  'profiles.avatar_kind': 'Avatar',
  'profiles.lane_mode': 'Lane',
  'profile_form.avatar_kind': 'Avatar',
  'profile_form.lane_mode': 'Lane',
  'profiles.summary.calendars_one': '1 calendar',
  'profiles.summary.calendars': '{count} calendars',
  'profiles.summary.lists_one': '1 list',
  'profiles.summary.lists': '{count} lists',
  'profiles.edit': 'Edit {name}',
  'profiles.show_in_legend': 'Show in Calendar Filter',
  // A profile's filter holds its calendars and its lists alike; Only, one profile alone, still
  // hides one left out (`header-toolbar.md` › More About Only).
  'profiles.show_in_legend_hint':
    'Off leaves {name} out of the calendar filter, so their events and to-dos show unless the filter shows one profile alone.',
  'profiles.hidden_by_default': 'Hidden by Default',
  'profiles.hidden_by_default_hint':
    'On hides {name}’s events and to-dos until someone shows them in the calendar filter.',
  'profiles.remove': 'Remove {name}',
  'profiles.sources.remove': 'Remove {name} from this',
  'profiles.color.automatic': 'Automatic',
  // The To-do Lists block, on a card with a list, and Add To-do List beside Add Calendar until then
  // (spec §18.1). Every key is looked up by a literal in code.
  'todo_lists.title': 'To-do Lists',
  // The line under a list's row, from Show on Calendar Days alone.
  'todo_lists.unavailable': 'Unavailable in Home Assistant',
  // A to-do list's page (spec §18.2). Its title is the list's name; this names the page in search.
  'todo_list.page': 'To-do List',
  'todo_list.page.aliases': 'shopping list, groceries',
  'heading.where_it_appears': 'Where It Appears',
  'heading.what_list_can_do': 'What This List Can Do',
  'todo_list.name': 'Name',
  'todo_list.name.helper':
    'What the card calls this list. Left empty, it takes Home Assistant’s name.',
  'todo_list.color': 'Own Color',
  'todo_list.show_avatar': 'Show Avatar',
  'todo_list.show_avatar.helper':
    'Its profile’s avatar before its to-dos’ titles, ahead of its own label.',
  'todo_list.text_scale': 'Text Scale',
  'todo_list.text_scale.helper':
    'How large its to-dos draw on calendar days. 1 is the day’s own size.',
  'todo_list.color.helper':
    'The color of the list’s rings, dots and heading. Automatic takes its profile’s color, or picks one that stands apart from the calendars where the profile has none.',
  // The list's own icon, as a calendar's follows its own; a calendar's other label strings serve
  // a list's fields as they are (`schemas/todo-list.ts` › `LABEL_TITLE_KEYS`).
  'todo_list.label_icon_source': 'Icon Source',
  'todo_list.label_icon_source.helper':
    'Follows the icon under Settings, Devices & Services, Entities. Lists without one keep their dot.',
  // Display only (#1365): the list leaves the card while empty but stays in the filter and in +.
  'todo_list.hide_when_empty': 'Hide When Empty',
  'todo_list.hide_when_empty.helper':
    'Takes the list off the card while it has no open to-dos. It stays in the filter and in Completed, + still offers it, and its first new to-do brings it back.',
  'todo_list.show_in_calendar': 'Show on Calendar Days',
  'todo_list.show_in_calendar.aliases':
    'to-dos under the days, to-dos under the calendar, to-dos below',
  'todo_list.show_in_calendar.helper':
    'Dated to-dos appear on calendar days, in a lane where a layout draws lanes. This doesn’t change the sidebar or the To-do view.',
  'todo_list.show_in_calendar.no_dates':
    '{list} can’t set due dates here. Dates its integration sends still appear on calendar days.',
  // What a list can do, read from Home Assistant: only what the card uses.
  'todo_list.fact.add': 'Add',
  'todo_list.fact.check_off': 'Check off',
  'todo_list.fact.rename': 'Rename',
  'todo_list.fact.delete': 'Delete',
  'todo_list.fact.due_dates': 'Due dates',
  'todo_list.fact.times': 'Times',
  'todo_list.fact.notes': 'Notes',
  'todo_list.fact.move': 'Move',
  'todo_list.fact.add_only': 'Add only',
  'todo_list.fact.read_only': 'Read only',
  'todo_list.facts_note': 'Set by its integration.',
  // What a card with lists can need saying (spec §18.6).
  'hint.todos_not_in_switcher':
    'To-do isn’t in the layout switcher, so this card has no To-do view. Undated to-dos then show only in the sidebar, which needs a wide card.',
  'hint.add_todos_to_switcher': 'Add To-do to Switcher',
  'hint.todos_added_to_switcher': 'Added To-do to the layout switcher.',
  // Under Offered On's Full Size Only, where nothing opens the card full size, with the settings
  // that would as buttons.
  'hint.todos_full_size_unopened':
    'Offered On keeps the To-do view for the card opened full size, and nothing opens the card full size, so it has no To-do view. Undated to-dos then show only in the sidebar, which needs a wide card.',
  'hint.todos_lock_invalid':
    '{setting} is written as {value}, which isn’t on or off, so it reads as on.',
  'hint.todos_read_only_version':
    'To-dos need Home Assistant 2024.1 or later to change items; they’re shown read-only.',
  'hint.todos_hidden_version':
    'To-dos need Home Assistant 2023.12 or later; until then the card doesn’t show them.',
  'hint.narrow_below_invalid':
    '{setting} is written as {value}, which isn’t a number above 0, so the card uses {used}.',
  'hint.todo_list_repeated': '{name} is listed more than once; the card reads its first entry.',
  'hint.todo_list_invalid': 'Entries naming no to-do list: {count}. The card skips them.',
  'hint.todo_list_not_list':
    'To-do Lists isn’t written as a list, so the card reads no list from it.',
  'hint.todo_list_among_calendars':
    '{name} is a to-do list among the calendars, where the card can’t read it.',
  'hint.move_to_todo_lists': 'Move to To-do Lists',
  'hint.move_to_todo_lists_named': 'Move {name} to To-do Lists',
  'hint.moved_to_todo_lists': 'Moved {name} to To-do Lists.',
  'hint.todo_list_overlap':
    'Dated to-dos from {list} may also appear on calendar days through {calendar}, from the same integration.',
  'hint.hide_from_calendar': 'Hide From Calendar',
  // The strip of actions under a row. Moves act on a whole calendar; the names say whose, after
  // the words the button shows, so a name a person speaks to reach it holds them (WCAG 2.5.3).
  'strip.move_up': 'Move Up: {name}',
  'strip.move_down': 'Move Down: {name}',
  'strip.duplicate': 'Duplicate {name}',
  'strip.copy': 'Copy settings from {name}',
  'strip.paste': 'Paste settings into {name}',
  'strip.paste_empty': 'Copy settings first',
  'strip.paste_from': 'From {name}',
  'strip.remove': 'Remove {name}',
  'strip.remove_entry': 'Remove This Entry',
  'strip.remove_entry_named': 'Remove This Entry: {name}',
  // The keys beside a move in an entry page's menu.
  // Reordering: a calendar's drag handle, and the keyboard grab's line under the
  // list, which the announcement queue also speaks. In `reorder.keys` each `{…}` is drawn as a key
  // cap: `{up}` and `{down}` as arrows, `{space}` and `{esc}` as `reorder.space` and `reorder.esc`.
  'reorder.handle': 'Move {name}',
  'reorder.tooltip': 'Drag to move {name}, or press Space',
  'reorder.status': '{name}, position {position} of {total}.',
  'reorder.keys': '{up} {down} move it, {space} drops it, {esc} puts it back.',
  'reorder.space': 'Space',
  'reorder.esc': 'Esc',
  'reorder.put_back': 'Put {name} back at position {position} of {total}.',
  // The event-part chips at the top of Events. Time, Location and Description
  // are their headings' words. The stored parts are grouped under the chips by their state words
  // (`state.*`): "Set for List · Countdown: On · End Time: Off".
  'chip.end_time': 'End Time',
  'chip.countdown': 'Countdown',
  'chip.time_left': 'Time Left',
  'chip.progress_bar': 'Progress Bar',
  'chip.duration': 'Duration',
  'chip.labels': 'Calendar Labels',
  'chip.now': 'Now',
  'chip.hint':
    "Each event shows the parts that are pressed. A pressed part's settings follow below.",
  'chip.needs': 'Needs {part}',
  'chip.not_in': 'Not in {layout}: {names}.',
  // Month's parts that act only on the Day List and the Day Panel, never on its weeks.
  'chip.day_list': 'Day List & Day Panel: {names}.',
  'chip.day_panel': 'Day Panel: {names}.',
  // The chips stored in the scope the page edits, under the chips with where the others come from.
  'chip.chosen_here': 'Chosen Here: {names}',
  // A part in those lines, with whether it is on: "Countdown (Off)".
  'chip.part_state': '{part} ({state})',
  'chip.calendar_parts': '{name} ({parts})',
  // Why a layout's checkbox under "Layout Switcher offers" stays checked, drawn after its name: the
  // layout the card opens in is always offered, and a switcher of one layout is not drawn.
  'chip.kept_starting': 'Starting Layout',
  'chip.kept_second': 'Switcher Needs Two',
  'chip.kept_narrow': 'Narrow Start',
  // Under "Layout Switcher offers", where the list stored offers the starting layout alone, so Layout
  // Switcher is on and the card draws no switcher; "checked" as its checkboxes are.
  'chip.switcher_alone': 'No switcher is drawn until a second layout is checked.',
  'chip.switcher_alone_wide': 'A wide card draws no switcher until a second layout is checked.',
  // The qualifier lines under the toolbar's chips, one for each pressed control with a choice.
  'chip.qualifier.layouts': 'Layout Switcher offers',
  'chip.qualifier.legend': 'Calendar Filter shows',
  // A calendar entry's page.
  'entry.back': 'Back to the overview',
  'entry.previous': 'Previous Calendar',
  'entry.next': 'Next Calendar',
  'entry.previous_named': 'Previous calendar: {name}',
  'entry.next_named': 'Next calendar: {name}',
  'entry.showing': 'Showing {name}.',
  'entry.calendar': 'Calendar',
  'entry.calendar.helper':
    'Picking another keeps this entry’s settings. A calendar already private or filtered on this ' +
    'card stays so: any filters it has replace this entry’s.',
  'entry.duplicate_warning':
    'Both entries show the same events until one sets Event Type or a word list, so each ' +
    'event shows twice for now.',
  'entry.duplicate_warning_in':
    'Both entries show the same events until one sets Event Type or a word list, so in ' +
    '{layouts} each event shows twice for now.',
  'entry.duplicate_filtered':
    'Duplicate filtering is on, so each event still shows once while both entries show the same events.',
  'entry.duplicated': 'Duplicated {name}.',
  'entry.repointed': '{name} now reads {calendar}.',
  'entry.repointed_adopted':
    '{name} now reads {calendar}, so it uses the name that calendar already has under this profile.',
  'entry.remove': 'Remove {name}',

  // A calendar entry's rules, Label & Color by Words, under its Name & Look (`rules.ts`), and the
  // offer to fold a calendar listed once per keyword into them.
  'rules.title': 'Label & Color by Words',
  'rules.intro':
    "An event takes the first rule whose words are in its title. Events no rule matches keep this calendar's look.",
  'rules.private': "A private calendar's events keep its own look, so its rules do nothing.",
  'rules.add': 'Add Rule',
  'rules.no_words': 'No words yet',
  'rules.invalid': 'Not words the card can read, so it skips this rule',
  'rules.label_kept': "This rule's label is kept as written in YAML.",
  'rules.kept': 'This rule is not one the card can read, so it is kept as written in YAML.',
  'rules.search_words':
    'keyword, keywords, icon by word, color by word, label by word, label by title, rules, mapping, pattern',
  'rules.match.anywhere': 'Anywhere',
  'rules.match.whole_words': 'As Whole Words',
  'rules.match.start': 'At the Start',
  'rules.field.words': 'Words',
  'rules.literal_words_hint': 'Add one word or phrase per line. Punctuation matches literally.',
  'rules.words_hint':
    "Words in the event's title, in any capitalization. Separate alternatives with |, as in garbage|recycling.",
  'rules.field.match': 'Match Words',
  'rules.field.label': 'Label',
  'rules.label_hint': "Shown in place of the calendar's label. Empty keeps the calendar's.",
  'rules.field.color': 'Color',
  'rules.fold.offer':
    "These {count} entries give {name}'s events a label or a color by their words. Fold Into Rules makes them one entry with a rule each: every event draws as now, and {name}'s lane heading and filter dot then show its own look.",
  'rules.fold.button': 'Fold Into Rules',
  'rules.fold.done': 'Folded {name} into rules',

  // --- Split This Calendar --------------------------------------------------
  //
  // The task on an entry's page that turns it into two. Every refusal is a
  // whole sentence naming the entry, and the event type's four are four sentences rather than one
  // with a clause added, so a translator writes each in its own word order. Counts are a label
  // and a number ("Days Shown: 7 · Events: 1"), never an assembled plural.
  'split.title': 'Split This Calendar',
  'split.row_helper':
    'Turn this entry into two, such as all-day events and events with a time, each with its own color.',
  'split.named': 'Split {name}',
  // The row's and the menu item's name, which starts with the words they show (WCAG 2.5.3).
  'split.named_row': 'Split This Calendar: {name}',
  'split.step.how': 'How',
  'split.step.colors': 'Colors',
  'split.step.review': 'Review',
  'split.step_of': 'Step {step} of {total}',
  'split.how.intro':
    'Two entries take this one’s place, each with its own color. Both keep {name}’s other ' +
    'settings and read {entity}; nothing changes in Home Assistant.',
  'split.how.type': 'All-Day vs. With a Time',
  'split.how.type.description': 'One entry for all-day events, one for events with a time.',
  'split.how.words': 'By Words',
  'split.how.words.description':
    'Events whose title, location or description contains certain words get one entry; every ' +
    'other event gets the other.',
  'split.match_against_note': 'Where to look for the words: Event title, Location or Description.',
  'split.word': 'Word',
  'split.words_note':
    'Events whose {field} contains any of these words or phrases go to the first part; every ' +
    'other event goes to the second. One word or phrase per field.',
  'split.field.title': 'event title',
  'split.field.location': 'location',
  'split.field.description': 'description',
  'split.locked': 'Locked to {field}, where this entry’s Hide Events Containing looks.',
  'split.locked_match': 'Locked to {match}, as this entry’s Hide Events Containing matches.',
  'split.refused.all_day':
    'Can’t split {name} into all-day and timed events: it already shows only all-day events. ' +
    'To show events with a time too, use Show Twice Here and change the copy’s Event Type.',
  'split.refused.all_day_card':
    'Can’t split {name} into all-day and timed events: it already shows only all-day events, ' +
    'following the card’s Event Type. To show events with a time too, use Show Twice Here and ' +
    'change the copy’s Event Type.',
  'split.refused.timed':
    'Can’t split {name} into all-day and timed events: it already shows only events with a ' +
    'time. To show all-day events too, use Show Twice Here and change the copy’s Event Type.',
  'split.refused.timed_card':
    'Can’t split {name} into all-day and timed events: it already shows only events with a ' +
    'time, following the card’s Event Type. To show all-day events too, use Show Twice Here and ' +
    'change the copy’s Event Type.',
  'split.refused.words':
    'Can’t split {name} by words: it already shows only events containing “{words}”. One entry ' +
    'keeps one set of words, so the two parts could not show exactly what {name} shows now. ' +
    'Split All-Day vs. With a Time instead, or change Only Show Events Containing first.',
  'split.refused.blocklist':
    'Can’t split {name} by words: its Hide Events Containing cannot be read, so the card ' +
    'ignores it, and the two parts would show some events twice. Fix it first, or split All-Day ' +
    'vs. With a Time.',
  'split.refused.allowlist':
    'Can’t split {name} by words: its Only Show Events Containing cannot be read, so the card ' +
    'ignores it, and the two parts would show some events twice. Fix it first, or split All-Day ' +
    'vs. With a Time.',
  'split.refused.budget':
    'Can’t split {name}: it has its own Compact Events to Show, which two entries would double. ' +
    'Clear it first.',
  'split.edit_allowlist': 'Edit Only Show Events Containing',
  'split.edit_blocklist': 'Edit Hide Events Containing',
  'split.go_budget': 'Go to Compact Events to Show',
  'split.colors.intro':
    'Both parts keep the name {name}, which every entry of a calendar shares. Their profile’s ' +
    'page and the card tell them apart by what they show and by these.',
  'split.part_of': 'Part {part} of {total}',
  'split.color_now': '{name}’s color now.',
  'split.color_free': 'Not used by another calendar on this card.',
  'split.review.intro':
    'Where {name}’s events land on the days this card shows. Splitting writes both entries in ' +
    'one step, and Undo takes it back.',
  'split.review.counts': 'Days Shown: {days} · Events: {count}',
  'split.review.day': '{weekday} {day}',
  'split.review.event': '{day} · {title}',
  'split.review.event_time': '{day} · {time} · {title}',
  'split.review.more': '+{count}',
  'split.review.none': 'No events in the days this card shows.',
  'split.review.loading': 'Reading {name}’s events…',
  'split.review.failed': '{name}’s events could not be read. The preview shows where they land.',
  'split.review.conditions': 'Both parts keep {name}’s visibility conditions.',
  'split.review.note':
    'Every event {name} shows now lands in exactly one part: none shows twice, none goes missing.',
  'split.rule.all_day': 'Only all-day events',
  'split.rule.timed': 'Only events with a time',
  'split.rule.words.title': 'Event title contains {words}',
  'split.rule.words.location': 'Location contains {words}',
  'split.rule.words.description': 'Description contains {words}',
  'split.rule.whole_words': '{rule}, as whole words',
  'split.rule.start': '{rule}, as whole words at the start',
  'split.rule.other': 'Every other event',
  'split.writes.allowlist': 'Writes Only Show Events Containing: {words}, matching the {field}',
  'split.writes.blocklist': 'Writes Hide Events Containing: {words}, matching the {field}',
  'split.writes.match': '{writes}, Match Words: {match}',
  'split.apply': 'Split',
  'split.done': 'Split {name} into 2 entries. This page now edits the first.',
  'split.done_button': 'Done',
  'split.new': 'New',
  // Under Hide Events Containing, Only Show Events Containing or Countries To Remove the card cannot compile.
  'word_list.invalid': 'This pattern cannot be read, so the card ignores it.',
  'word_list.use_pattern': 'Use a Pattern',
  'word_list.use_words': 'Use Words',

  // --- Calendar list rows ---------------------------------------------------
  //
  // What tells one entry from its calendar's others on the list (`calendar-list.ts` ›
  // `rowParts`), at most two of them, in sentence case as option labels are. "All events",
  // for an entry that sets none of them, is the Event Type option's own string.
  'row.all_day': 'All-day events',
  'row.timed': 'Events with a time',
  'row.only': 'Only: {words}',
  'row.without': 'Without: {words}',
  'row.only.whole_words': 'Only: {words}, as whole words',
  'row.only.start': 'Only: {words}, at the start',
  'row.without.whole_words': 'Without: {words}, as whole words',
  'row.without.start': 'Without: {words}, at the start',
  'row.weekdays': 'Weekdays',
  'row.weekends': 'Weekend days',
  'row.starts_after': 'Starts from {time}',
  'row.starts_before': 'Starts before {time}',
  'row.starts_between': 'Starts {from}–{until}',
  'row.expires': 'Expires at {time}',
  // An entry's name inside a calendar with several, as its controls are named: "Remove Family,
  // entry 2, All-day events". A template, so a language can order the three its own way.
  'row.name': '{name}, entry {position}, {part}',
  // An entry that names no calendar, which the YAML can hold and the card cannot draw.
  'row.invalid': 'Invalid calendar, entry {position}',
  'row.invalid_calendar': 'Invalid calendar',
  // Under an entry that keeps exactly the events an earlier entry of its calendar keeps.
  'row.same_events': 'Same events as entry {position}',

  // --- Per-calendar settings ------------------------------------------------
  //
  // Each calendar entry gets a page of its own, opened from its row. Four of these are
  // three-way rather than switches, because the card reads them presence-first — an
  // absent key means "follow the card", which no checkbox can say.
  // Not "Copy 2 of 2": neither block is the copy once both exist, and which one was
  // duplicated stops being interesting the moment their settings diverge. What the user
  // needs is only which of the two panels they are looking at.
  'entity.occurrence': 'Entry {position} of {total}',
  'entity.copy': 'Copy Settings',
  'entity.paste': 'Paste Settings',
  'entity.duplicate': 'Duplicate',
  'entity.remove': 'Remove',

  'entity.name': 'Name',
  'entity.name.helper':
    'Every entry for this calendar shares it. Left empty, the card uses Home Assistant’s name.',
  'entity.show_avatar': 'Show Avatar',
  'entity.show_avatar.helper':
    'Its profile’s avatar before each event’s title, ahead of its own label.',
  'entity.label_type': 'Label Type',
  'entity.label_type.helper':
    'An image label is a path the browser can reach, such as /local/work.png.',
  'entity.label_type.option.none.label': 'None',
  'entity.label_type.option.text.label': 'Text or Emoji',
  'entity.label_type.option.tag.label': 'A Tag',
  'entity.label_type.option.icon.label': 'An Icon',
  'entity.label_type.option.image.label': 'An Image',
  'entity.label_type.option.parts.label': 'Several Parts',
  'entity.label_icon_source': 'Icon Source',
  'entity.label_icon_source.helper':
    'Follows the icon under Settings, Devices & Services, Entities. Calendars without one show no label.',
  'entity.label_icon_source.option.home_assistant.label': 'Follow Home Assistant',
  'entity.label_icon_source.option.custom.label': 'Custom icon',
  'entity.label_image_source': 'Image Source',
  'entity.label_image_source.helper':
    'The person’s picture under Settings, People. People without one show no label.',
  'entity.label_image_source.option.custom.label': 'Custom image',
  'entity.label_image_source.option.person.label': "A person's picture",
  'entity.label': 'Label',
  'entity.label.helper':
    'One part per line: text or an emoji, a tag such as [Work], an icon such as mdi:star, an image path, or a person such as person.anna.',
  'entity.color': 'Event Title Color',
  'entity.color.helper': 'Event titles from this calendar. Overrides the card color.',
  'entity.accent_color': 'Custom Accent Color',
  'entity.accent_color.helper':
    'The line beside each event, and its background where the opacity is above zero.',
  'entity.accent_color_mode': 'Own Color',
  'entity.accent_color_mode.helper':
    'Home Assistant’s color under Settings, Devices & Services, Entities. Calendars without one fall back to the card.',
  'entity.accent_color_mode.option.inherit.label': 'Same as Its Profile',
  'entity.accent_color_mode.option.home_assistant.label': 'Follow Home Assistant',
  'entity.accent_color_mode.option.custom.label': 'Custom color',
  'entity.label_icon_color': 'Label Icon Color',
  'entity.label_icon_color.helper': 'Left empty, the icon takes the text color around it.',
  'entity.label_image_size': 'Image Size',
  'entity.label_image_size.helper': 'The picture’s height, such as 2em or 40px.',
  // "Scale" and not "Size": a size reads as a pixel value, and this is a multiplier. The
  // translations keep that distinction, using each language's word for a display scale.
  'entity.text_scale': 'Text Scale',
  'entity.text_scale.aliases': 'text size, font size, bigger text, smaller text',
  'entity.text_scale.helper':
    'Below 1 draws this calendar’s events smaller, above 1 larger. Left empty, they match the card.',

  'entity.show_time': 'Event Times',
  'entity.show_time.option.inherit.label': 'Follow the card',
  'entity.show_time.option.show.label': 'Always show',
  'entity.show_time.option.hide.label': 'Never show',
  'entity.show_location': 'Event Locations',
  'entity.show_location.option.inherit.label': 'Follow the card',
  'entity.show_location.option.show.label': 'Always show',
  'entity.show_location.option.hide.label': 'Never show',
  // An event's details show every field it has whatever this says, so the helper names the one
  // setting that keeps a location out of them too.
  'entity.show_location.helper':
    'An event\u2019s details still show them. Private hides them there too.',
  'entity.location_icon': 'Location Icon',
  'entity.location_icon.helper':
    'In place of the map marker. Left empty, Microsoft Teams meetings get the Teams icon.',
  'entity.show_description': 'Event Descriptions',
  'entity.show_description.option.inherit.label': 'Follow the card',
  'entity.show_description.option.show.label': 'Always show',
  'entity.show_description.option.hide.label': 'Never show',
  'entity.show_description.helper':
    'An event\u2019s details still show them. Private hides them there too.',
  'entity.show_countdown': 'Event Countdowns',
  'entity.show_countdown.option.inherit.label': 'Follow the card',
  'entity.show_countdown.option.show.label': 'Always show',
  'entity.show_countdown.option.once_per_day.label': 'Show, leaving out repeats',
  'entity.show_countdown.option.hide.label': 'Never show',
  'entity.countdown_max_days': 'Count Down Only Within Days',
  'entity.countdown_max_days.helper': 'Left empty, the card\u2019s limit applies.',
  'entity.show_countdown_allday': 'Countdowns to All-Day Events',
  'entity.show_countdown_allday.option.inherit.label': 'Follow the card',
  'entity.show_countdown_allday.option.show.label': 'Always show',
  'entity.show_countdown_allday.option.hide.label': 'Never show',
  'entity.countdown_exact_days': 'Count In Days Only',
  'entity.countdown_exact_days.option.inherit.label': 'Follow the card',
  'entity.countdown_exact_days.option.days.label': 'Always',
  'entity.countdown_exact_days.option.natural.label': 'Never',
  'entity.show_time_left': 'Time Left',
  'entity.show_time_left.option.inherit.label': 'Follow the card',
  'entity.show_time_left.option.show.label': 'Always show',
  'entity.show_time_left.option.hide.label': 'Never show',
  // Only two choices: the card's weather position decides whether events get weather at all,
  // so this can only take it away. The day header's forecast belongs to every calendar.
  'entity.show_weather': 'Event Weather',
  'entity.show_weather.option.inherit.label': 'Follow the card',
  'entity.show_weather.option.hide.label': 'Never show',
  'entity.show_weather.helper': 'The forecast in the day header stays.',

  'entity.split_multiday_events': 'Split Across Days',
  'entity.split_multiday_events.option.inherit.label': 'Follow the card',
  'entity.split_multiday_events.option.split.label': 'Split across each day',
  'entity.split_multiday_events.option.whole.label': 'Keep as one event',
  'entity.multiday_banners': 'Long Timed Events',
  'entity.multiday_banners.option.inherit.label': 'Follow the card',
  'entity.multiday_banners.option.banner.label': 'One banner across its days',
  'entity.multiday_banners.option.blocks.label': 'On each day it covers',
  'entity.multiday_banners.helper':
    'How this calendar\u2019s events with a time that last a full day or longer are drawn.',

  // --- Sub-headings ---------------------------------------------------------
  //
  // Named by the page registry (`pages.ts`), which draws them as the pages' own headings, a
  // calendar entry's page among them. The same key serves the card's pages and an entry's
  // wherever they name the same category, so the two read with one vocabulary rather than two.
  //
  // Terse noun phrases, and deliberately so. The earlier set were sentence fragments —
  // `Which Events Appear`, `What Each Event Shows` — which read well in isolation and
  // collided the moment a section about what an event *says* was added beside one about
  // what it *shows*. The collision is worse in translation than in English, because
  // "appear" and "show" collapse to one verb in several of the nine translated languages.
  //
  // 🚨 `heading_multiday` names the same thing as the field beneath it once, which is why
  // `entity.split_multiday_events` is `Split Across Days` rather than `Multi-Day Events`:
  // a heading repeating its only field's label is the stutter `AGENTS.md` warns about, and
  // it is invisible to a DOM probe. Renaming the field rather than the heading also moves
  // the per-calendar label closer to the card-level `Split Multi-Day Events`.
  heading_gap_and_rule: 'Gap & Rule',
  heading_hour_labels: 'Hour Labels',
  // Grid's First and Last Hour, on How It Opens after the dates.
  heading_hours: 'Hours',
  // Grid's Stacked or Side by Side, and how many fit side by side, on Event Appearance.
  heading_lanes: 'Calendars Side by Side',
  heading_overlapping_events: 'Overlapping Events',
  heading_card_size: 'Card Size & Spacing',
  // How many columns a wide List's days run in, and the card's height while it has one.
  heading_column_list: 'Column List',
  // A List card's height while it is compact, which follows Card Height while unset.
  heading_compact_card: 'Compact Mode',
  // Month's narrow form's height, which follows Card Height while unset.
  heading_narrow_month: 'Narrow Month',
  // Under Card Size & Spacing on Month's page: its height is both forms' until the Narrow Month's
  // own is set.
  'heading_card_size.month_note':
    'Both forms. Once set, Narrow Month Height below takes its place in the Narrow Month.',
  // When Too Narrow, each layout's Minimum Day Width, and the tables of what the card draws.
  heading_narrow_cards: 'Narrow Cards',
  // Month's title for it: Minimum Day Width, which decides between its two forms, and its tables.
  heading_month_forms: 'Wide or Narrow Month',
  // Event Gap and Event Spacing, which Month draws only in the Day List and the Day Panel, so Month
  // names those instead; Month's forecast beside events is drawn there too.
  heading_event_rows: 'Event Rows',
  heading_day_list_panel: 'Day List & Day Panel',
  heading_accent: 'Accent',
  heading_title: 'Title',
  heading_icon_and_badge: 'Icon & Badge',
  heading_icons: 'Icons',
  heading_between_days: 'Between Days',
  heading_between_lanes: 'Between Lanes',
  heading_across_the_grid: 'Across the Grid',
  heading_replace: 'Text Replacement',
  heading_age: 'Ages & Anniversaries',
  heading_multiday: 'Multi-Day Events',
  // Which Events' heading over how multi-day events are split and drawn, and how many rows of
  // all-day events Grid's band holds. A calendar's page keeps `heading_multiday`.
  heading_allday_multiday: 'All-Day & Multi-Day',
  heading_nothing: 'Empty Days',
  // The parts each event shows; "Event Details" names the dialog an event opens.
  heading_details: 'Visible Event Parts',
  heading_event_state: 'Event State',
  heading_toolbar: 'Toolbar',

  // After the text's size, as the last of how its events look: whether they are drawn as events at
  // all in Month, or as their days' color. For school breaks, whose words find it.
  'entity.day_tint': 'Shade Its Days',
  'entity.day_tint.aliases':
    'day tint, school holidays, school breaks, public holidays, vacation, background color, highlight days',
  'entity.day_tint.helper':
    'In Month and Year, its all-day events shade the days they cover instead of taking a line in each. Meant for school breaks and public holidays.',

  // Last under Name & Look. The word is the one the card draws on the events (`private` in the
  // card's translations), so the switch and what it does read the same.
  'entity.private': 'Private',
  'entity.private.aliases': 'privacy, hide titles, hide details, confidential, busy, show as busy',
  'entity.private.helper':
    'Everyone sees Private in place of its events’ titles, locations and descriptions, you too, in their details as well, and nobody can change or delete them here. To see your own titles, put the calendar in two profiles and choose Who Sees It on each: one for you without Private, one for the others with it.',

  'entity.event_type': 'Event Type',
  'entity.event_type.option.inherit.label': 'Follow the card',
  'entity.event_type.option.all.label': 'All events',
  'entity.event_type.option.timed.label': 'Only events with a time',
  'entity.event_type.option.all_day.label': 'Only all-day events',
  'entity.event_type.helper':
    'To give its all-day and timed events different colors, use Split This Calendar under ' +
    'Which Events.',

  'entity.compact_events_to_show': 'Compact Events to Show',
  'entity.compact_events_to_show.helper': 'Left empty, the card’s limit applies.',
  'entity.blocklist': 'Hide Events Containing',
  'entity.blocklist.aliases': 'blocklist, filter out, exclude, keywords',
  'entity.blocklist.helper': 'Checks the event title, or what Match Against names.',
  'entity.allowlist': 'Only Show Events Containing',
  'entity.allowlist.aliases': 'allowlist, filter, include only, keywords',
  'entity.allowlist.helper': 'Checks the event title, or what Match Against names.',
  'entity.filter_field': 'Match Against',
  'entity.filter_field.option.title.label': 'Event title',
  'entity.filter_field.option.location.label': 'Location',
  'entity.filter_field.option.description.label': 'Description',
  'entity.filter_field.helper':
    'One at a time: list the same calendar twice to filter on a second.',
  'entity.filter_match': 'Match Words',
  'entity.filter_match.aliases': 'whole word, word boundary, starts with, prefix, exact word',
  'entity.filter_match.option.anywhere.label': 'Anywhere, even inside a word',
  'entity.filter_match.option.whole_words.label': 'As whole words',
  'entity.filter_match.option.start.label': 'As whole words at the start',
  'entity.filter_match.helper':
    'As whole words, T matches “T: Dentist” and “Lunch with T” but not “Tennis”. At the start, only “T: Dentist”.',
  'entity.starts_after': 'Starts At or After',
  'entity.starts_after.helper':
    'All-day events always show, and an event over several days follows its start.',
  'entity.starts_before': 'Starts Before',
  'entity.starts_before.helper': 'Earlier than Starts At or After, the hours run past midnight.',
  'entity.allday_expires_at': 'All-Day Events Expire At',
  'entity.allday_expires_at.helper':
    'When this calendar’s all-day events count as over on their last day: gone where past events are hidden, dimmed where they are shown.',
  'entity.days_of_week': 'Days of the Week',
  'entity.days_of_week.option.inherit.label': 'Every day',
  'entity.days_of_week.option.weekdays.label': 'Every day except the weekend',
  'entity.days_of_week.option.weekends.label': 'Weekend days only',
  'entity.days_of_week.helper': 'Weekend days follow the country set in Home Assistant.',

  // --- Text replacement -----------------------------------------------------
  //
  // Find/replace wording rather than pattern wording, because that is the vocabulary every
  // user already has. The regular expression is named in the helper for the people who
  // want one; nobody has to know the word to strip a prefix off a birthday.
  //
  // 🚨 Both text fields say what happens when they are left **empty**, and those two
  // sentences are the whole feature rather than politeness. Empty `Find` replaces the whole
  // field; empty `Replace With` deletes the match. The editor cannot store an empty string
  // — `isSet` in `synthetic.ts` rejects it — so an absent value is the only way either
  // instruction can be given, and a helper that did not say so would leave both unreachable
  // in practice.
  'entity.replace_field': 'Replace In',
  'entity.replace_field.option.title.label': 'Event title',
  'entity.replace_field.option.location.label': 'Location',
  'entity.replace_field.option.description.label': 'Description',
  'entity.replace_field.helper': 'One at a time: listing the calendar twice does not add a second.',
  'entity.replace_pattern': 'Find',
  'entity.replace_pattern.helper':
    'A regular expression, matched in any case. Left empty, the whole field is replaced.',
  'entity.replace_with': 'Replace With',
  'entity.replace_with.helper': 'Left empty, the match is removed.',

  // --- Ages & anniversaries -------------------------------------------------
  'entity.year_pattern_mode': 'Year Pattern',
  'entity.year_pattern_mode.option.default.label': 'Default (YEAR=…)',
  'entity.year_pattern_mode.option.custom.label': 'Custom',
  'entity.year_pattern_mode.helper':
    'Default reads the year from a YEAR= marker in the description, such as YEAR=1990. Custom reads it with a pattern of your own.',
  'entity.year_pattern': 'Custom Year Pattern',
  'entity.year_pattern.helper':
    'A regular expression with a capturing group around the four-digit year, such as \\((\\d{4})\\). Left empty, only a YEAR= marker is read.',
  'entity.year_field': 'Read Year From',
  'entity.year_field.option.description.label': 'Description',
  'entity.year_field.option.title.label': 'Event title',
  'entity.year_field.helper':
    'Where the custom pattern looks for the year. The built-in YEAR= marker always reads the description.',
  'entity.year_pattern.aliases': 'birthday, birth year',

  // --- The time grid's own block ----------------------------------------------
  //
  // Options stored in `time_grid:`, labeled under its prefix (`schemas/common.ts` ›
  // `blockScope`).
  // The mode Grid opens in, named as the card's own menu names each.
  'time_grid.start': 'Opens In',
  'time_grid.start.aliases': 'one day, single day, today, week, several days, day view, week view',
  'time_grid.start.helper':
    'Day shows one day by the hour. Several Days shows as many as Days To Show says, or as fit.',
  'time_grid.start.option.day.label': 'Day',
  'time_grid.start.option.days.label': 'Several Days',
  'time_grid.modes': 'Viewers Can Pick',
  'time_grid.modes.aliases': 'mode menu, mode button, allowed modes, lock the mode',
  'time_grid.modes.helper':
    'What the button beside the date offers. Without Day, a pressed day still opens by the hour, unless Day Tap Action says otherwise.',
  'time_grid.lanes_switch': 'Viewers Can Turn Lanes On & Off',
  'time_grid.lanes_switch.aliases': 'lanes on and off, lanes switch, lock lanes, toggle lanes',
  'time_grid.lanes_switch.helper':
    'In every layout, viewers can turn lanes on and off and choose who has one, in the menu beside the date, once the card has two lanes. Off, each layout keeps what its Calendar Lanes says.',
  'time_grid.min_day_width': 'Minimum Day Width',
  'time_grid.min_day_width.helper': 'The default, 100px, fits three days at 383px.',
  'time_grid.min_days_to_show': 'Down To',
  'time_grid.min_days_to_show.helper': 'The fewest days side by side; 1 while unset.',
  'time_grid.start_time': 'First Hour',
  'time_grid.start_time.aliases': 'start hour, start time, opening hours, from',
  'time_grid.start_time.helper':
    'Choose a time to the minute. Clear it to use 07:00. Events entirely before it are not drawn.',
  'time_grid.end_time': 'Last Hour',
  'time_grid.end_time.aliases': 'end hour, end time, opening hours, until',
  'time_grid.end_time.end_of_day': 'End of Day (24:00)',
  'time_grid.end_time.helper':
    'Choose a time to the minute or toggle End of Day (24:00). Clear the clock to use 22:00. An invalid or reversed range falls back to 07:00–22:00.',
  'time_grid.slot_minutes': 'Grid Lines Every',
  'time_grid.slot_minutes.helper': 'Only the rules: an hour is the same height whichever you pick.',
  'time_grid.slot_minutes.option.15.label': '15 minutes',
  'time_grid.slot_minutes.option.20.label': '20 minutes',
  'time_grid.slot_minutes.option.30.label': '30 minutes',
  'time_grid.slot_minutes.option.60.label': '1 hour',
  weekend_background_color: 'Weekend Shading',
  'weekend_background_color.helper':
    'A round background behind the date of a weekend day. None until you choose a color.',
  'time_grid.weekend_background_color': 'Weekend Shading',
  'time_grid.weekend_background_color.helper':
    'Any CSS color; keep it faint, since event text sits on top. Weekend days follow the country set in Home Assistant.',
  'time_grid.today_background_color': 'Today Shading',
  'time_grid.today_background_color.helper':
    'Any CSS color; keep it faint, since event text sits on top. On a weekend it replaces the weekend shading.',
  'time_grid.hour_height': 'Height Per Hour',
  'time_grid.hour_height.helper': 'Ignored when a fixed Height is set: the hours compress to fit.',
  'time_grid.hour_line_width': 'Hour Rule Width',
  'time_grid.hour_line_color': 'Hour Rule Color',
  'time_grid.allday_band_line_width': 'All-Day Band Rule Width',
  'time_grid.allday_band_line_color': 'All-Day Band Rule Color',
  'time_grid.axis_width': 'Hour Label Width',
  'time_grid.show_axis_labels': 'Show Hour Labels',
  'time_grid.axis_label_minutes': 'Axis Labels Every',
  'time_grid.axis_label_minutes.helper':
    'Independent of the grid lines. Below an hour, labels carry minutes, which widens the gutter.',
  'time_grid.axis_label_minutes.option.30.label': '30 minutes',
  'time_grid.axis_label_minutes.option.60.label': '1 hour',
  'time_grid.axis_label_minutes.option.120.label': '2 hours',
  'time_grid.axis_label_minutes.option.180.label': '3 hours',
  'time_grid.show_now_line': 'Now Line',
  'time_grid.show_now_line.helper':
    'The time on the hour axis, a faint line across the days and a solid one across today. Hidden when the days shown do not include today, or now falls outside the hours shown.',
  'time_grid.allday_band_max_rows': 'Most All-Day Rows',
  'time_grid.allday_band_max_rows.helper':
    'Where not all banners fit, the last row shows “+N more”.',
  // Not "Overlapping Events", the heading it sits under: a heading repeating its first field reads
  // as a stutter.
  'time_grid.lane_headers': 'Lane Headers',
  'time_grid.lane_headers.helper': 'Each lane’s avatar and name under the date.',
  'time_grid.lane_headers.option.auto.label': 'Always show',
  'time_grid.lane_headers.option.never.label': 'Never show',
  'time_grid.overlap_layout': 'Arrangement',
  'time_grid.overlap_layout.helper':
    'Stacked draws an event over a longer one it starts inside; Side by Side splits the column.',
  'time_grid.overlap_layout.option.cascade.label': 'Stacked',
  'time_grid.overlap_layout.option.columns.label': 'Side by side',
  'time_grid.max_simultaneous_events': 'Most Events Side By Side',
  'time_grid.max_simultaneous_events.helper': 'The rest collapse into a +N block at the edge.',

  // --- The list's own block ---------------------------------------------------
  //
  // Options one of Agenda's modes has to itself, labeled under `list` (`schemas/common.ts` › `blockScope`).
  'list.column_width': 'Column Width',
  'list.column_width.helper':
    'Every column is this wide on any card; a wider card shows more of them. Unset, it is 260px, and more with larger text. Any CSS length works, but not a percentage.',
  'list.column_width.aliases':
    'list in columns, two columns, multiple columns, wide card, tablet, newspaper',
  // --- The month's own block --------------------------------------------------
  //
  // Options stored in `month:`, labeled under its prefix (`schemas/common.ts` › `blockScope`).
  // The narrow form's heights, which take Card Height's while unset.
  'month.narrow_card_height': 'Narrow Month Height',
  'month.narrow_card_height.helper':
    'Unset, it follows Card Height. auto is the default height, 632px, or 760px with the toolbar, as in the Wide Month.',
  'month.narrow_card_max_height': 'Narrow Month Maximum Height',
  'month.narrow_card_max_height.helper':
    'With Narrow Month Height at auto, the card grows with the Day List up to this.',
  'month.weekend_background_color': 'Weekend Shading',
  'month.weekend_background_color.helper':
    'Any CSS color, or transparent for none; weekend days follow the country set in Home Assistant.',
  'month.today_background_color': 'Today Shading',
  'month.today_background_color.helper': 'On a weekend it replaces the weekend shading.',
  'month.cell_event_font_size': 'Event Font Size in Wide Month',
  'month.cell_event_font_size.helper':
    'Titles and “+N more” in the Wide Month’s days. Event Font Size sets the Day List and the Day Panel.',
  'month.cell_time_font_size': 'Time Font Size in Wide Month',
  'month.cell_time_font_size.helper':
    'Times in the Wide Month’s days. Time Font Size sets the Day List and the Day Panel.',
  'month.min_day_width': 'Minimum Day Width',
  'month.min_day_width.helper':
    'For Full Month and Weeks. Narrower days draw the Narrow Month: a dot per event, and the chosen day’s Day List under the weeks.',
  // The mode Agenda opens in, named as the card's own menu names each.
  'list.start': 'Opens In',
  'list.start.aliases':
    'list, columns, list in columns, day cards, summary, snippet, agenda view, side by side',
  'list.start.helper':
    'List shows days one under another, Day Cards side by side, Summary in a line or two each.',
  'list.start.option.list.label': 'List',
  'list.start.option.column_list.label': 'Column List',
  'list.start.option.summary.label': 'Summary',
  'list.start.option.day_cards.label': 'Day Cards',
  'list.modes': 'Viewers Can Pick',
  'list.modes.aliases': 'mode menu, mode button, allowed modes, lock the mode',
  'list.modes.helper':
    'What the button beside the date offers. With only one picked, viewers stay in that mode.',
  'list.lines': 'Lines per Day',
  'list.lines.aliases': 'summary lines, snippet, row per day, +N',
  'list.lines.helper': 'How much of each day Summary shows. The rest is behind “+N”.',
  'list.lines.option.1.label': 'One line',
  'list.lines.option.2.label': 'Up to 2',
  'list.lines.option.3.label': 'Up to 3',
  'list.lines.option.all.label': 'As many as needed',
  // The mode Month opens in, named as the card's own menu names each.
  'month.start': 'Opens In',
  // The words of the request that asked for it: the next weeks rather than a month.
  'month.start.aliases':
    'next weeks, coming weeks, upcoming weeks, rolling weeks, current week, this week, weeks ahead, four weeks, first week, compact month, mini month, agenda beside month',
  'month.start.helper':
    'Weeks starts at the start date’s week, or today’s, and pages by them. Day List is a small month beside a list of its days, or above it on a narrow card.',
  'month.start.option.month.label': 'Full Month',
  'month.start.option.week.label': 'Weeks',
  'month.start.option.day_list.label': 'Day List',
  'month.modes': 'Viewers Can Pick',
  'month.modes.aliases': 'mode menu, mode button, allowed modes, lock the mode',
  'month.modes.helper':
    'What the button beside the date offers. With only Full Month or only Day List, that button goes. With only Weeks, it still sets how many weeks show.',
  'month.modes.narrow': 'A narrow card opens in {mode}, so viewers can always pick it there.',
  'month.weeks': 'Weeks Shown',
  'month.weeks.helper': 'In Weeks. Fewer weeks make each one taller; the card keeps its height.',
  // `scroll` in Month's words, which has a height of its own and no Days To Show.
  'month.scroll': 'After These Days',
  'month.scroll.helper':
    'Where the card is tall enough, Weeks scroll on through the coming weeks and the Day List through every day. Stop there turns Weeks page by page and shows one day at a time. Full Month always turns month by month. On a phone the Day List shows one day at a time, except at full size and in a panel view it fills.',
  'month.scroll.aliases':
    'scroll through dates, day list under the month, endless, reading on, fold the month',

  // --- Time Range & Content -------------------------------------------------
  days_to_show: 'Days To Show',
  'days_to_show.aliases': 'how many days, number of days, weeks ahead, future weeks, date range',
  'days_to_show.helper':
    'Each layout can set its own. The card loads the longest once, so switching layouts never reloads.',
  // What comes after them, right under it.
  scroll: 'After These Days',
  'scroll.helper':
    'A card with a height fills it with days and, with few exceptions, scrolls on. A height is the 10 rows a card has by itself anywhere but on a phone, a fixed Card Height, rows set on the dashboard or full size, and Column List always has one. Without a height, the card is as tall as its Days To Show. Stop there: it ends with them, and the arrows turn to the next. On a phone, a list goes on only until the card is full, never ending before those days, and then the page scrolls.',
  'scroll.aliases':
    'scroll through dates, summary scroll, endless days, infinite scroll, fill the card, empty space, only these days, only today, list in columns',
  'scroll.option.auto.label': 'Scroll on, where the card has a height',
  'scroll.option.off.label': 'Stop there',
  start_date_mode: 'Start Date',
  'start_date_mode.aliases':
    'tomorrow, yesterday, begin on, first day shown, url, address, query, link',
  'start_date_mode.option.default.label': 'Today',
  'start_date_mode.option.tomorrow.label': 'Tomorrow',
  'start_date_mode.option.start_of_week.label': 'Start of Week',
  'start_date_mode.option.url.label': 'From the Page URL',
  'start_date_mode.option.url.description':
    'Starts on the day the page URL names, as ?date=2026-12-22, and on today where it names none. A Day Tap Action that navigates to this view can name the tapped day there.',
  'start_date_mode.option.fixed.label': 'A Fixed Date',
  'start_date_mode.option.offset.label': 'Relative to Today',
  start_date_fixed: 'Date',
  start_date_offset: 'Expression',
  'start_date_offset.helper':
    'An anchor (today, start_of_week, a weekday, or url for the day the page URL names), then +N or -N days, +Nw weeks or +weekday. For example today+7, saturday, monday+1w, url-mon.',
  first_day_of_week: 'First Day Of Week',
  'first_day_of_week.aliases': 'week start',
  'first_day_of_week.option.system.label': 'Follow Home Assistant',
  'first_day_of_week.option.monday.label': 'Monday',
  'first_day_of_week.option.sunday.label': 'Sunday',
  event_order: 'Event Order',
  'event_order.aliases': 'newest first, oldest first, reverse order, sort, descending',
  'event_order.option.earliest_first.label': 'Earliest first',
  'event_order.option.latest_first.label': 'Latest first',
  'event_order.helper': 'With Latest First, the event limit keeps the most recent events.',

  compact_mode: 'Compact Mode',
  'compact_mode.helper': 'Shortens the card in a compact dashboard slot.',
  compact_days_to_show: 'Days',
  compact_events_to_show: 'Events',
  // Also a calendar's own limit, which has no words of its own and resolves to these.
  'compact_events_to_show.aliases': 'limit events, maximum events, max events, number of events',
  compact_events_complete_days: 'Finish The Last Day',
  'compact_events_complete_days.helper':
    'Rather than stopping mid-day at the event limit, show the rest of that day too.',

  show_past_events: 'Show Past Events',
  'show_past_events.aliases': 'hide past events, finished events, ended events',
  skip_first_events: 'Skip First Events',
  'skip_first_events.helper':
    'Leaves this many events off the top, so this card can continue where another stops.',
  show_empty_days: 'Show Empty Days',
  show_empty_today: 'Show Today When Empty',
  'show_empty_today.helper':
    'Keeps today on the card when it has no events, while other empty days stay hidden.',
  empty_day_text: 'Empty Day Text',
  'empty_day_text.helper': 'Replaces the translated default, and drops the check mark before it.',
  empty_day_color: 'Empty Day Color',
  hide_when_empty: 'Hide The Card When Empty',
  filter_duplicates_mode: 'Filter Duplicates',
  'filter_duplicates_mode.option.off.label': 'Off',
  'filter_duplicates_mode.option.exact.label': 'Same title, start, end and location',
  'filter_duplicates_mode.option.ignore_location.label': 'Same title, start and end',
  'filter_duplicates_mode.option.merge_locations.label':
    'Same title, start and end, listing every location',
  // See `calendars.helper`: the entry listed first wins, and that entry may be a second
  // block of the same calendar rather than a different one. Colors only — since v4.2 a row
  // merged across two or more distinct calendars shows every one of their labels.
  'filter_duplicates_mode.helper':
    'Hides an event that matches another on these fields. The copy from the entry listed first is kept, with its color.',
  duplicate_accent_color: 'Shared Event Color',
  'duplicate_accent_color.helper':
    'For an event kept from two or more calendars. Left empty, it keeps the first calendar’s color.',
  split_multiday_events: 'Split Multi-Day Events',
  'split_multiday_events.helper':
    'Show an event on every day it covers rather than only on the day it starts.',
  multiday_banners: 'Long Timed Events as Banners',
  'multiday_banners.helper':
    'Draws an event with a time that lasts a day or longer as one banner across its days.',
  lanes: 'Calendar Lanes',
  'lanes.helper':
    'Each calendar keeps its own place in every day; calendars given the same Lane share one.',
  // Under Calendar Lanes while several profiles that are no person's have lanes apart, before a link to
  // Profiles.
  // Under After These Days on a card without a height, where nothing scrolls on.
  'hint.scroll_no_height':
    'This card is as tall as its Days To Show. With a height, it fills with days and scrolls on.',
  'hint.own_rows':
    'On a Sections dashboard, this card is {rows} rows tall in every layout, whatever you set here.',
  'hint.endless_columns':
    'Column List doesn’t use Days To Show, since it scrolls on. Narrow cards, which draw List, still do.',
  'hint.endless_columns_own':
    'Column List uses Days To Show only where it turns page by page. While it scrolls on, it shows every day.',
  'hint.lane_spaces':
    'Not everything needs a lane. What isn’t a person, such as trash collection, can go in a shared space like Household, or two can share a lane:',
  'lanes.aliases':
    'people, person, column per person, side by side, family, swimlanes, fixed position',
  min_lane_width: 'Minimum Lane Width',
  'min_lane_width.helper':
    'The default is 112px in List and 56px in Grid, 64px where Grid shows one day.',
  lanes_fallback: 'When Lanes Don’t Fit',
  'lanes_fallback.option.scroll.label': 'Scroll them sideways',
  'lanes_fallback.option.list.label': 'Show the plain list',
  event_type: 'Event Type',
  'event_type.option.all.label': 'All events',
  'event_type.option.timed.label': 'Only events with a time',
  'event_type.option.all_day.label': 'Only all-day events',
  'event_type.aliases': 'all-day events, timed events',
  'event_type.helper':
    'The kind of event, not how long it lasts. Each calendar can choose its own.',

  language_mode: 'Language',
  'language_mode.option.system.label': 'Follow Home Assistant',
  // Each language the card speaks, by its own name and code, so no translation of this table
  // is needed: a reader finds their language as they write it.
  'language_mode.option.ar.label': 'العربية (ar)',
  'language_mode.option.bg.label': 'Български (bg)',
  'language_mode.option.ca.label': 'Català (ca)',
  'language_mode.option.cs.label': 'Čeština (cs)',
  'language_mode.option.da.label': 'Dansk (da)',
  'language_mode.option.de.label': 'Deutsch (de)',
  'language_mode.option.el.label': 'Ελληνικά (el)',
  'language_mode.option.en.label': 'English (en)',
  'language_mode.option.en-gb.label': 'British English (en-gb)',
  'language_mode.option.es.label': 'Español (es)',
  'language_mode.option.et.label': 'Eesti (et)',
  'language_mode.option.eu.label': 'Euskara (eu)',
  'language_mode.option.fi.label': 'Suomi (fi)',
  'language_mode.option.fr.label': 'Français (fr)',
  'language_mode.option.he.label': 'עברית (he)',
  'language_mode.option.hr.label': 'Hrvatski (hr)',
  'language_mode.option.hu.label': 'Magyar (hu)',
  'language_mode.option.is.label': 'Íslenska (is)',
  'language_mode.option.it.label': 'Italiano (it)',
  'language_mode.option.ja.label': '日本語 (ja)',
  'language_mode.option.ko.label': '한국어 (ko)',
  'language_mode.option.lt.label': 'Lietuvių (lt)',
  'language_mode.option.lv.label': 'Latviešu (lv)',
  'language_mode.option.nb.label': 'Norsk bokmål (nb)',
  'language_mode.option.nl.label': 'Nederlands (nl)',
  'language_mode.option.nn.label': 'Norsk nynorsk (nn)',
  'language_mode.option.pl.label': 'Polski (pl)',
  'language_mode.option.pt.label': 'Português (pt)',
  'language_mode.option.ro.label': 'Română (ro)',
  'language_mode.option.ru.label': 'Русский (ru)',
  'language_mode.option.sk.label': 'Slovenčina (sk)',
  'language_mode.option.sl.label': 'Slovenščina (sl)',
  'language_mode.option.sr.label': 'Српски (sr)',
  'language_mode.option.sr-latn.label': 'Srpski, latinica (sr-latn)',
  'language_mode.option.sv.label': 'Svenska (sv)',
  'language_mode.option.th.label': 'ไทย (th)',
  'language_mode.option.tr.label': 'Türkçe (tr)',
  'language_mode.option.uk.label': 'Українська (uk)',
  'language_mode.option.vi.label': 'Tiếng Việt (vi)',
  'language_mode.option.zh-cn.label': '简体中文 (zh-cn)',
  'language_mode.option.zh-tw.label': '繁體中文 (zh-tw)',
  time_format: 'Time Format',
  'time_format.aliases': '12h, 24h, 12-hour clock, 24-hour clock, AM/PM',
  'time_format.option.system.label': 'Follow Home Assistant',
  'time_format.option.24.label': '24 Hour',
  'time_format.option.12.label': '12 Hour',
  secondary_calendar_mode: 'Second Calendar',
  'secondary_calendar_mode.helper':
    'Shows each date in a second calendar too, small and gray beside it, in the card’s language.',
  'secondary_calendar_mode.aliases': 'alternate calendar, Jewish, Islamic, lunar',
  'secondary_calendar_mode.option.none.label': 'None',
  'secondary_calendar_mode.option.hebrew.label': 'Hebrew',
  'secondary_calendar_mode.option.islamic-umalqura.label': 'Hijri (Umm al-Qura)',
  'secondary_calendar_mode.option.islamic-civil.label': 'Hijri (Tabular)',
  'secondary_calendar_mode.option.persian.label': 'Persian',
  'secondary_calendar_mode.option.chinese.label': 'Chinese Lunar',
  'secondary_calendar_mode.option.dangi.label': 'Korean Lunar',

  // --- Card & Header --------------------------------------------------------
  'panel.card': 'Card & Header',
  title: 'Title',
  'title.helper':
    'Text with {{ or {% is a Home Assistant template. With the toolbar shown, the title’s size and color apply to the month.',
  title_font_size: 'Title Font Size',
  title_color: 'Title Color',
  background_color: 'Background Color',
  'heading.now_next': 'Now & Next',
  now_next: 'Show Now & Next',
  'now_next.helper':
    'Above the days wherever today is shown: what is on now and until when, and what comes next. Not in Month.',
  'now_next.aliases':
    'current event, happening now, in progress, upcoming, next event, at a glance',
  now_next_font_size: 'Now & Next Font Size',
  'now_next_font_size.helper':
    'How large the two lines are where the card has room. On a narrow card they get smaller, but stay a little larger than its events.',
  'toolbar.show': 'Show Toolbar',
  'toolbar.navigation': 'Date Navigation',
  'toolbar.navigation.helper':
    'Arrows, a button back to the starting days, and a date picker on the month. Swiping pages too.',
  'toolbar.view_switcher': 'Layout Switcher',
  'toolbar.view_switcher.helper': 'Each device remembers its choice.',
  // Its name up to v7.
  'toolbar.view_switcher.aliases': 'view switcher, switch views',
  // Also in the line under the toolbar's controls, after `toolbar.controls.hint`.
  'toolbar.mode_button': 'Mode Button',
  // Its value while it is not set, in search and Stored Settings.
  'toolbar.mode_button.follows': 'As Layout Switcher',
  'toolbar.mode_button.helper':
    'Mode Button, beside the date, lets viewers pick how a layout is drawn, how many days or weeks it shows, and lanes. It is on while Layout Switcher is, unless you press it.',
  // Which layouts the switcher offers, a checkbox each, under the controls while Layout Switcher is
  // pressed.
  'toolbar.view_switcher_layouts': 'Layouts in Switcher',
  'toolbar.view_switcher_layouts.aliases': 'layout switcher, view switcher',
  'toolbar.reset': 'Reset Button',
  'toolbar.reset.helper':
    'Undoes this device’s changes to the days, the layout, the calendars and an expanded view.',
  'toolbar.refresh': 'Refresh Button',
  'toolbar.search': 'Search Button',
  'toolbar.search.helper':
    'Finds events by title, location or description, a year either way. Needs Date Navigation.',
  'toolbar.overlay': 'Open Full Size Button',
  'toolbar.overlay.helper': 'Opens the card as set in Full-Size Settings.',
  'toolbar.add_event': 'Add Event Button',
  'toolbar.add_event.helper': 'Shown only when a calendar on the card accepts new events.',
  // The same chip on a card with to-do lists, which adds a to-do as well.
  'toolbar.add_event.todos': 'Add Button',
  'toolbar.legend': 'Calendar Filter',
  'toolbar.legend.helper':
    'Hides calendars on this device. Chips fall back to the menu where they do not fit. Shown where there are two or more calendars or lists to hide, as chips from two profiles on.',
  // A second line under Calendar Filter's forms on a card with to-do lists.
  'toolbar.legend.helper_todos':
    'Also hides to-do lists, in the To-do view too, where the filter is always a menu.',
  // The to-do sidebar's button, first in the toolbar on a card with to-do lists.
  'toolbar.todos': 'Sidebar Button',
  'toolbar.todos.helper':
    'Shows or hides the to-do sidebar and the To-do view’s list rail, together, where the card is wide enough.',
  'toolbar.todos.aliases': 'sidebar, side panel, dock, rail',
  'toolbar.legend.option.off.label': 'Off',
  'toolbar.legend.option.menu.label': 'Menu',
  'toolbar.legend.option.chips.label': 'Chips',
  // What the card opens full size with; Layout's options are the layouts' names (`view.option.*`).
  'overlay.view': 'Layout',
  'overlay.view.helper': 'The others are a press away on its toolbar.',
  'overlay.mode': 'Opens In',
  'overlay.mode.helper': 'Which mode of that layout. The mode button beside the date changes it.',
  'overlay.mode.option.same.label': 'Same as on the Card',
  'overlay.modes': 'Viewers Can Pick',
  'overlay.modes.helper':
    'What the mode button offers at full size. The mode it opens in is always offered.',
  'overlay.days_to_show': 'Days To Show',
  'overlay.days_to_show.helper':
    'In Agenda and Grid. Where fewer fit, Day Cards and Grid show as many as fit.',
  'overlay.day_tap_action': 'Day Tap Action',
  'overlay.day_tap_action.helper':
    'What a tap on a day does at full size. With Add Event, its date still opens the day.',
  // What a narrow card opens in. The layouts' names are Starting Layout's.
  'narrow.view': 'Narrow Cards Open In',
  'narrow.view.aliases': 'starting layout, phone layout',
  'narrow.view.helper':
    'A narrow card offers it in its layout switcher too, even where the switcher’s list leaves it out.',
  'narrow.view.option.same.label': 'Same as Wide Cards',
  'narrow.mode': 'Mode on Narrow Cards',
  'narrow.mode.helper':
    'In Grid, Day shows one day and Several Days as many as fit. A narrow Month shows the chosen day’s list under its weeks. Year’s Planner scrolls sideways on a narrow card, which shows Dates unless you pick Planner here.',
  'narrow.mode.option.same.label': 'Same as the Layout',
  'narrow.mode.option.list.label': 'List',
  'narrow.mode.option.column_list.label': 'Column List',
  'narrow.mode.option.summary.label': 'Summary',
  'narrow.mode.option.day_cards.label': 'Day Cards',
  'narrow.mode.option.day.label': 'Day',
  'narrow.mode.option.days.label': 'Several Days',
  'narrow.mode.option.full_month.label': 'Full Month',
  'narrow.mode.option.weeks.label': 'Weeks',
  'narrow.mode.option.day_list.label': 'Day List',
  'narrow.mode.option.planner.label': 'Planner',
  'narrow.mode.option.month_columns.label': 'Month Columns',
  'narrow.mode.option.dates.label': 'Dates',
  'narrow.below': 'Narrower Than',
  'narrow.below.aliases': 'breakpoint, width',
  'narrow.below.helper':
    'The card’s own width, not the screen’s. A phone in portrait is under 450 px, and a card in a wide dashboard column can be under 600 px too.',
  // Year's page, a row under Layouts. What only one of its modes reads says so.
  'page.year': 'Year',
  'page.year.description': 'Calendars, how it opens and trips',
  'page.year.note':
    'Year draws what lasts a day or longer. Its height and text size come from Layout Defaults.',
  'page.year.aliases': 'annual, twelve months, wall planner, year view',
  'heading.year_shows': 'What a Year Shows',
  'heading.year_opens': 'How It Opens',
  'heading.year_trips': 'Trips',
  'heading.year_countdown': 'Countdown',
  'heading.year_countdown.helper': 'In Dates, beside each event.',
  'year.sources': 'Calendars in Year',
  'year.sources.aliases': 'birthdays, holidays, trips, sources',
  'year.sources.helper':
    'Leave out what fills every week, such as an office day. The other layouts still show it.',
  'year.sources.every': 'Every calendar',
  'year.sources.kept': 'The last one stays: a year without a calendar shows every one.',
  'year.start': 'Opens In',
  'year.start.aliases': 'planner, wall planner, list of dates',
  'year.start.helper':
    'Planner has a row per month and a column per date, and scrolls sideways where not all of them fit. A narrow card opens in Dates, and Planner can be picked there. Month Columns has months side by side. Dates lists the year’s events.',
  'year.start.option.planner.label': 'Planner',
  'year.start.option.month_columns.label': 'Month Columns',
  'year.start.option.dates.label': 'Dates',
  'year.modes': 'Viewers Can Pick',
  'year.modes.aliases': 'mode menu, mode button, allowed modes, lock the mode',
  'year.modes.helper':
    'What the button beside the date offers. The mode the year opens in is always offered.',
  // The Planner's own: whether it runs on through the years or shows one at a time.
  'year.scrolling': 'After These Months',
  'year.scrolling.aliases':
    'scroll through months, vertical scroll, endless, all twelve months, whole year',
  'year.scrolling.helper':
    'The months go on up and down inside the card, in rows that read well. Stop there shows one year at a time, all twelve months in the card’s height, for a wall that should show the year at a glance.',
  'year.scrolling.option.auto.label': 'Scroll on',
  'year.scrolling.option.off.label': 'Stop there, one year at a time',
  'year.months': 'Months Side by Side',
  'year.months.aliases': 'columns, how many months, wall calendar',
  'year.months.helper':
    'In Month Columns. Automatic shows as many as keep their titles readable. Viewers can change it in the mode menu.',
  'year.months.option.auto.label': 'Automatic',
  'year.months.option.1.label': '1 month',
  'year.months.option.2.label': '2 months',
  'year.months.option.3.label': '3 months',
  'year.months.option.4.label': '4 months',
  'year.months.option.5.label': '5 months',
  'year.months.option.6.label': '6 months',
  'year.months.option.7.label': '7 months',
  'year.months.option.8.label': '8 months',
  'year.months.option.9.label': '9 months',
  'year.months.option.10.label': '10 months',
  'year.months.option.11.label': '11 months',
  'year.months.option.12.label': 'All 12',
  'year.start_month': 'First Month',
  'year.start_month.aliases': 'school year, fiscal year, January',
  'year.start_month.helper':
    'With a month of its own, the year shown is the one that holds today. Fewer than twelve months side by side stay inside it, with this month in view.',
  'year.start_month.option.current.label': 'This Month',
  'year.start_month.option.january.label': 'January',
  'year.start_month.option.2.label': 'February',
  'year.start_month.option.3.label': 'March',
  'year.start_month.option.4.label': 'April',
  'year.start_month.option.5.label': 'May',
  'year.start_month.option.6.label': 'June',
  'year.start_month.option.7.label': 'July',
  'year.start_month.option.8.label': 'August',
  'year.start_month.option.9.label': 'September',
  'year.start_month.option.10.label': 'October',
  'year.start_month.option.11.label': 'November',
  'year.start_month.option.12.label': 'December',
  'year.max_rows': 'Trips Stacked per Month',
  'year.max_rows.helper':
    'Trips at the same time stack in rows in Planner and stand side by side in Month Columns. Past this, “+3 more” counts the rest. Narrow months show two.',
  'year.max_rows.option.2.label': 'Up to 2',
  'year.max_rows.option.3.label': 'Up to 3',
  'year.max_rows.option.4.label': 'Up to 4',
  'year.max_rows.option.5.label': 'Up to 5',
  'year.max_rows.option.6.label': 'Up to 6',
  'year.max_rows.option.7.label': 'Up to 7',
  'year.max_rows.option.8.label': 'Up to 8',
  'year.max_rows.option.all.label': 'As many as needed',
  'year.countdown': 'Show Countdown',
  'year.countdown.helper': 'How long until an event starts.',
  'year.countdown_allday': 'Count Down To All-Day Events Too',
  'year.countdown_allday.helper': 'While Show Countdown is on.',
  // How large it is drawn: a panel over the dimmed dashboard, or the whole screen edge to edge.
  'overlay.size': 'Size',
  'overlay.size.helper':
    'Whole Screen covers the dashboard edge to edge, as on a phone. Panel leaves the dashboard dimmed around it.',
  'overlay.size.aliases': 'full screen, fullscreen, kiosk',
  'overlay.size.option.panel.label': 'Panel',
  'overlay.size.option.screen.label': 'Whole Screen',
  'overlay.toolbar.show': 'Show Toolbar',
  'overlay.toolbar.show.helper': 'Off leaves Close alone: no arrows, and no other layout.',
  // Only the date navigation and the calendar chips change size; the label says so, since the
  // option's own name, `size`, leaves room for more. `normal` is named Small: they are small
  // beside the action row's buttons, and Normal reads as the font weight's Regular in most of
  // the editor's languages.
  'toolbar.size': 'Arrow & Chip Size',
  'toolbar.size.aliases': 'touch, bigger buttons, larger buttons',
  'toolbar.size.helper': 'Large makes them bigger and easier to tap on a touch screen.',
  'toolbar.size.option.normal.label': 'Small',
  'toolbar.size.option.large.label': 'Large',
  // The toolbar's built-in controls, drawn as chips (D09): shorter than their fields' labels,
  // which the search still finds them by. Layout Switcher and Date Navigation keep theirs.
  'toolbar.controls': 'Controls',
  'toolbar.controls.hint': 'Pressed controls show in the toolbar. Search needs Date Navigation.',
  // After it on a card with to-do lists, or in its place on one with lists alone.
  'toolbar.controls.hint_todos':
    'Sidebar Button shows or hides the to-do sidebar and the To-do view’s list rail, together, where the card is wide enough. Add Button adds an event or a to-do, whichever the card can write.',
  'toolbar.controls.add_event': 'Add Event',
  'toolbar.controls.reset': 'Reset',
  'toolbar.controls.refresh': 'Refresh',
  'toolbar.controls.search': 'Search',
  'toolbar.controls.overlay': 'Open Full Size',
  // The toolbar's own buttons: a row each under this sub-heading, after the toolbar's controls
  // and only while the toolbar is shown, which opens in place. The words on the rows themselves,
  // Add Button and the rest, are drawn by the editor rather than by a form; `button.summary` is
  // the line under a row's name, the action by Home Assistant's own name, then its target.
  'toolbar.buttons.heading': 'Your Own Buttons',
  'toolbar.buttons.icon': 'Icon',
  'toolbar.buttons.icon.helper': 'A button without an icon is left out of the toolbar.',
  'toolbar.buttons.name': 'Name',
  'toolbar.buttons.name.helper':
    'Read out by screen readers and shown on hover. Left empty, the button is named after its action.',
  'toolbar.buttons.entity': 'Entity',
  'toolbar.buttons.entity.helper':
    'What a toggle or more-info acts on. Left empty, the card’s first calendar.',
  'toolbar.buttons.tap_action': 'Tap Action',
  'toolbar.buttons.tap_action.helper':
    'Go Back returns to the page you came from, or to this dashboard’s first view.',
  // A panel's heading for a button with neither a name nor an icon the editor can put words to.
  'toolbar.buttons.untitled': 'Button {number}',
  'toolbar.buttons.add': 'Add Button',
  'toolbar.buttons.move_up': 'Move Up',
  'toolbar.buttons.move_down': 'Move Down',
  'toolbar.buttons.remove': 'Remove',
  'button.summary': '{action} · {target}',

  // --- To-dos ---------------------------------------------------------------
  //
  // The To-dos page, which only a card with to-do lists has: how the sidebar starts, how to-dos show on
  // calendar days, and who can change them (spec §18.3).
  'page.todos': 'To-do',
  'page.todos.description': 'Sidebar, To-do view, calendar days and changing to-dos',
  'page.todos.aliases': 'task, tasks, reminder, reminders, checklist, chores, errands, to-do view',
  'heading.todos_sidebar': 'Sidebar',
  'heading.todos_view': 'To-do View',
  'heading.todos_text_spacing': 'Text & Spacing',
  'heading.todos_in_calendar': 'In the Calendar',
  'heading.todos_changing': 'Changing To-dos',
  'todos.sidebar': 'Sidebar',
  'todos.sidebar.helper':
    'Beside the calendar, and as the To-do view’s list rail, where the card is wide enough. Automatic opens it, except on Month cards under about 1,000 px and beside Day Cards or Grid where they would drop below three days; choose Open to show it there too. It starts this way with or without a toolbar; the toolbar’s sidebar button lets each viewer change it, and their device remembers.',
  'todos.sidebar.option.auto.label': 'Automatic',
  'todos.sidebar.option.open.label': 'Open',
  'todos.sidebar.option.closed.label': 'Closed',
  'todos.sidebar.aliases': 'side panel, panel, glance, family',
  'todos.sidebar_mode': 'Show',
  'todos.sidebar_mode.helper':
    'What the sidebar starts with: each list’s next to-dos, or what’s overdue, due today and coming up. Viewers can switch inside the sidebar, and their device remembers.',
  'todos.sidebar_mode.option.lists.label': 'Lists',
  'todos.sidebar_mode.option.today.label': 'Today',
  'todos.sidebar_mode.aliases': 'mode, starting mode',
  'todos.sidebar_list_switcher': 'List Switcher',
  'todos.sidebar_list_switcher.helper':
    'A row of avatars above the sidebar’s lists: All, then one for each list. Press one to see that list alone, with every to-do in it. On a touchscreen, a swipe moves from Today to All and on through the lists.',
  'todos.sidebar_list_switcher.aliases':
    'list bar, tabs, one list, single list, avatars, discs, swipe',
  'todos.sidebar_min_rows': 'Minimum Rows',
  'todos.sidebar_min_rows.helper':
    'Each list in Lists mode, and each section in Today mode, keeps at least this many rows before the sidebar scrolls.',
  'todos.sidebar_min_rows.aliases': 'rows, items per list, how many',
  'todos.sidebar_width': 'Sidebar Width',
  'todos.sidebar_width.helper':
    'Automatic scales the sidebar from 256 to 320 pixels. Enter a width to set the card’s default. Resizing on the dashboard applies only in that browser.',
  'todos.view_in': 'Offered On',
  'todos.view_in.helper':
    'Full Size Only keeps the To-do view, and To-do in the switcher, for the card opened full size. The card itself then shows its to-dos on its days and in the sidebar.',
  'todos.view_in.option.card.label': 'Card & Full Size',
  'todos.view_in.option.full_size.label': 'Full Size Only',
  'todos.view_in.aliases': 'small card, compact card, overlay, to-dos entry',
  'todos.all_min_rows': 'To-dos Per List',
  'todos.all_min_rows.helper':
    'Each list’s card under All shows at least this many to-dos before +N more. A list with just one more shows it too, and a card with a height of its own shows more where they fit.',
  'todos.all_min_rows.aliases': 'max items, limit, how many, compact',
  'todos.sidebar_density': 'Density',
  'todos.sidebar_density.helper':
    'Default fits the room around your lists; Compact fits more to-dos with smaller text. Both set the sidebar and the To-do view’s list rail.',
  'todos.sidebar_density.option.default.label': 'Default',
  'todos.sidebar_density.option.compact.label': 'Compact',
  'todos.sidebar_density.aliases': 'dense, spacing, zoom, smaller, fit more',
  'todos.sidebar_list_name_font_size': 'List Name Font Size',
  'todos.sidebar_list_name_font_size.helper':
    'Each list’s name in the sidebar and the list rail, and Today mode’s headings.',
  'todos.sidebar_list_name_color': 'List Name Color',
  'todos.sidebar_list_name_color.helper':
    'Every list’s name in the sidebar and the list rail. Each list’s rings keep its own color.',
  'todos.sidebar_todo_font_size': 'To-do Font Size',
  'todos.sidebar_todo_font_size.helper':
    'Each to-do’s title in the sidebar, and its ring. Left empty, it follows Event Font Size in Layout Defaults, a little smaller under Compact Density.',
  'todos.sidebar_todo_color': 'To-do Color',
  'todos.sidebar_todo_color.helper':
    'Open to-dos in the sidebar. Done ones keep their dimmed color.',
  'todos.sidebar_secondary_font_size': 'Secondary Font Size',
  'todos.sidebar_secondary_font_size.helper':
    'Due words, Today mode’s list names, counts and “+N more” in the sidebar, and the counts in the list rail. Left empty, it follows Time Font Size in Layout Defaults, a little smaller under Compact Density.',
  'todos.sidebar_secondary_color': 'Secondary Color',
  'todos.sidebar_secondary_color.helper':
    'The same text. Overdue words and counts keep the overdue color.',
  'todos.sidebar_row_height': 'Row Height',
  'todos.sidebar_row_height.helper':
    'Each one-line row in the sidebar, the whole of what you tap to check one off, at least 24 px. Rows keep it however much room there is; headers and gaps still fit the room.',
  'todos.sidebar_row_height.aliases': 'touch target, tap target, row size',
  'todos.show_completed': 'Show Completed To-dos',
  'todos.show_completed.helper': 'Done to-dos stay dimmed on their day.',
  'todos.show_completed.aliases': 'done, checked, finished',
  'todos.default_sort': 'Default Sort Order',
  'todos.default_sort.helper':
    'Starting order for open items on each list’s page. A choice on this device overrides it. Custom Order needs a list that supports reordering.',
  'todos.default_sort.option.due_date.label': 'Due Date',
  'todos.default_sort.option.alphabetical.label': 'Alphabetical',
  'todos.default_sort.option.custom.label': 'Custom Order',
  'todos.show_notes': 'Show Notes',
  'todos.show_notes.helper':
    'A to-do’s notes show under its title in the To-do view, up to eight lines.',
  'todos.show_notes.aliases': 'description, details',
  'todos.allow_edit': 'Allow Editing To-dos',
  'todos.allow_edit.helper':
    'Lets you rename, date, note or move a to-do in its details, on lists that support it.',
  'todos.allow_edit.aliases': 'lock, kiosk, wall tablet, read only',
  'todos.allow_delete': 'Allow Deleting To-dos',
  'todos.allow_delete.helper':
    'Offers Delete and Remove Completed Items, and moving a to-do, on lists that support it.',
  'todos.allow_delete.aliases': 'lock, kiosk, wall tablet, read only',

  // --- Days -----------------------------------------------------------------
  // The page holds each day's date and, since Grid's shading came here, its background too.
  'panel.day_header': 'Days',
  'panel.day_header.aliases': 'day header',
  date_vertical_alignment: 'Vertical Alignment',
  'date_vertical_alignment.option.top.label': 'Top',
  'date_vertical_alignment.option.middle.label': 'Middle',
  'date_vertical_alignment.option.bottom.label': 'Bottom',
  weekday_font_size: 'Weekday Font Size',
  weekday_color: 'Weekday Color',
  day_font_size: 'Day Number Font Size',
  day_color: 'Day Number Color',
  show_month: 'Show Month',
  month_font_size: 'Month Font Size',
  month_color: 'Month Color',

  accent_event_text: 'Use Calendar Colors For Event Text',
  'accent_event_text.helper':
    'Draws each event’s title, time, location, description and progress bar in its calendar’s color. Grid does this by default.',

  weekend_colors: 'Weekend Colors',
  // 🚨 Deliberately free of the word this file spells Color, which is what
  // `generate-en-gb.mjs` substitutes on. `editor-translations.test.ts` uses this exact
  // label/helper pair as its witness that a partial language falls back per key: the label
  // carries the word and is always overridden, the helper does not and never is. Put it
  // back in and that test fails, on a claim about the generator rather than about wording.
  'weekend_colors.helper':
    'Weekend days follow the country set in Home Assistant. Each one left empty falls back to its weekday equivalent.',
  weekend_weekday_color: 'Weekend Weekday Color',
  weekend_day_color: 'Weekend Day Number Color',
  weekend_month_color: 'Weekend Month Color',

  heading_today: 'Today',
  // On Month's page, whose small month marks two days with an ink of their own.
  'heading_today.month_note':
    'In a small month, the month’s name beside a 1st takes the ink of today’s date tile or of the selected day, not Today’s Month Color.',
  today_date_scale: "Today's Date Scale",
  'today_date_scale.helper': '1.25 is a quarter larger; 1 leaves it as it is.',
  today_date_font_weight: "Today's Font Weight",
  'today_date_font_weight.option.default.label': 'Same as Other Days',
  'today_date_font_weight.option.light.label': 'Light',
  'today_date_font_weight.option.regular.label': 'Regular',
  'today_date_font_weight.option.medium.label': 'Medium',
  'today_date_font_weight.option.bold.label': 'Bold',
  today_weekday_color: "Today's Weekday Color",
  'today_weekday_color.helper':
    'Left empty, it falls back to the weekend color on a weekend, then to the usual one.',
  today_day_color: "Today's Day Number Color",
  'today_day_color.helper':
    "Left empty, the digits on the date tile take a deeper shade of the tile's color.",
  today_month_color: "Today's Month Color",

  past_days: 'Past Days',
  'past_days.helper': 'For the days before today, when the card starts earlier.',
  past_date_opacity: 'Past Date Opacity',
  'past_date_opacity.helper': '0 to 100%; 100 leaves them as they are.',
  past_date_scale: 'Past Date Scale',
  'past_date_scale.helper': '0.85 is a little smaller; 1 leaves them as they are.',
  past_date_font_weight: 'Past Font Weight',
  'past_date_font_weight.option.default.label': 'Same as Other Days',
  'past_date_font_weight.option.light.label': 'Light',
  'past_date_font_weight.option.regular.label': 'Regular',
  'past_date_font_weight.option.medium.label': 'Medium',
  'past_date_font_weight.option.bold.label': 'Bold',

  today_indicator: 'Today Indicator',
  today_indicator_style: 'Style',
  'today_indicator_style.option.none.label': 'None',
  'today_indicator_style.option.tile.label': 'Date Tile',
  'today_indicator_style.option.dot.label': 'Dot',
  'today_indicator_style.option.pulse.label': 'Pulsing Dot',
  'today_indicator_style.option.glow.label': 'Glowing Dot',
  'today_indicator_style.option.icon.label': 'An Icon',
  'today_indicator_style.option.custom.label': 'An Emoji or Image',
  today_indicator_icon: 'Icon',
  today_indicator_custom: 'Emoji Or Image Path',
  'today_indicator_custom.helper':
    'An emoji, an image path or URL, or any text but tile, dot, pulse and glow, the built-in styles.',
  today_indicator_color: 'Indicator Color',
  today_indicator_size: 'Indicator Size',
  today_indicator_position: 'Indicator Position',
  'today_indicator_position.helper':
    'A pair of percentages, across then down — for example 15% 50%.',

  week_number_mode: 'Numbering',
  'week_number_mode.option.none.label': 'None',
  'week_number_mode.option.iso.label': 'ISO 8601',
  'week_number_mode.option.simple.label': 'Simple',
  'week_number_mode.aliases': 'week numbers',
  'week_number_mode.helper':
    'ISO: week one is the first with four days in the new year. Simple counts from January 1st.',
  show_current_week_number: 'Show The Current Week',
  week_number_font_size: 'Week Number Font Size',
  week_number_color: 'Week Number Color',
  week_number_background_color: 'Week Number Background Color',

  // --- Events ---------------------------------------------------------------
  'panel.events': 'Event Appearance',
  'panel.events.aliases': 'events',
  event_font_size: 'Event Font Size',
  event_color: 'Event Color',
  accent_color: 'Custom Accent Color',
  'accent_color.helper': 'The bar beside each event.',
  accent_color_mode: 'Accent Color',
  'accent_color_mode.helper':
    'Home Assistant’s color under Settings, Devices & Services, Entities. Calendars without one keep the card default.',
  'accent_color_mode.option.custom.label': 'Custom color',
  'accent_color_mode.option.home_assistant.label': 'Follow Home Assistant',
  vertical_line_width: 'Accent Bar Width',
  day_line_mode: 'Day Line',
  'day_line_mode.option.auto.label': 'Automatic',
  'day_line_mode.option.on.label': 'On',
  'day_line_mode.option.off.label': 'Off',
  'day_line_mode.helper':
    'A line through each day’s events and to-dos, on the accent bars. Automatic draws it while a list shows on calendar days.',
  event_background_opacity: 'Event Background Opacity',
  'event_background_opacity.helper':
    'Tints each event with its accent color. Zero leaves it untinted.',
  past_event_opacity: 'Past Event Opacity',
  'past_event_opacity.helper':
    '0 to 100%. 100% removes the dimming; 0% makes contents transparent, not hidden.',
  title_max_lines: 'Title Line Limit',
  'title_max_lines.helper': 'Zero means no limit. A truncated title ends in an ellipsis.',
  scroll_long_titles: 'Scroll Long Titles',
  'scroll_long_titles.helper':
    'Keeps a long title on one line and scrolls it, overriding Title Line Limit. Never animates under reduced motion.',
  allday_badge_position: 'All-Day Badge',
  'allday_badge_position.helper':
    'On the time row it replaces the all-day label; on the title it wraps the event name.',
  'allday_badge_position.option.off.label': 'Off',
  'allday_badge_position.option.time.label': 'Around The All-Day Label',
  'allday_badge_position.option.title.label': 'Around The Event Title',
  allday_badge_style: 'All-Day Badge Style',
  'allday_badge_style.helper':
    'How much weight the badge carries, from a quiet wash to a solid block of color.',
  'allday_badge_style.option.outline.label': 'Outline',
  'allday_badge_style.option.subtle.label': 'Subtle',
  'allday_badge_style.option.tinted.label': 'Tinted',
  'allday_badge_style.option.filled.label': 'Filled',
  allday_badge_color_mode: 'All-Day Badge Color',
  'allday_badge_color_mode.helper':
    'The accent gives each calendar its own; the row text color matches the row it sits on.',
  'allday_badge_color_mode.option.accent.label': 'Calendar Accent Color',
  'allday_badge_color_mode.option.text.label': 'Row Text Color',
  'allday_badge_color_mode.option.custom.label': 'Custom Color',
  allday_badge_color: 'Badge Color',
  event_icon_vertical_alignment: 'Icon Alignment',
  'event_icon_vertical_alignment.option.top.label': 'Top',
  'event_icon_vertical_alignment.option.middle.label': 'Middle',
  'event_icon_vertical_alignment.option.bottom.label': 'Bottom',

  time: 'Time',
  show_time: 'Show Time',
  time_position: 'Time Position',
  'time_position.helper':
    'Puts the time on the title’s line, without its clock. Title Line Limit 1 or Scroll Long Titles keeps both on one line, which needs a wide event row.',
  'time_position.option.below.label': 'Below the title',
  'time_position.option.title.label': 'Beside the title',
  show_labels: 'Show Calendar Labels',
  'show_labels.helper':
    'Off hides the label each calendar draws beside its events. The calendar’s name stays in the Calendar Filter, the search and Event Details.',
  show_end_time: 'Show End Time',
  show_duration: 'Show Duration',
  'show_duration.helper':
    'Such as “(1 hr, 45 min)”. A split event shows its whole length on each day.',
  show_single_allday_time: 'Show Time For All-Day Events',
  'show_single_allday_time.helper': 'Multi-day all-day events have their own setting below.',
  'month.show_single_allday_time': 'Show Time For All-Day Events',
  'month.show_single_allday_time.helper':
    'Month splits a multi-day all-day event into its days, so this covers each of them.',
  show_multiday_allday_time: 'Show Time For Multi-Day All-Day Events',
  'show_multiday_allday_time.helper':
    'Their time row reads “All day, until …” or, on a later day, “Day 2 of 3”.',
  time_two_digit_hours: 'Pad Hours To Two Digits',
  time_font_size: 'Time Font Size',
  time_color: 'Time Color',
  time_icon_size: 'Time Icon Size',
  time_max_lines: 'Time Line Limit',

  location: 'Location',
  show_location: 'Show Location',
  show_location_allday: 'Show Location For All-Day Events',
  location_country_mode: 'Country Names',
  'location_country_mode.option.keep.label': 'Keep Them',
  'location_country_mode.option.builtin.label': 'Remove Well-Known Ones',
  'location_country_mode.option.custom.label': 'Remove Ones I Name',
  location_country_pattern: 'Countries To Remove',
  'location_country_pattern.helper': 'Only a name at the end of the location is removed.',
  location_font_size: 'Location Font Size',
  location_color: 'Location Color',
  location_icon_size: 'Location Icon Size',
  location_max_lines: 'Location Line Limit',

  description: 'Description',
  show_description: 'Show Description',
  show_description_allday: 'Show Description For All-Day Events',
  description_font_size: 'Description Font Size',
  description_color: 'Description Color',
  description_icon_size: 'Description Icon Size',
  description_max_lines: 'Description Line Limit',

  progress: 'Countdown & Progress',
  'progress.helper':
    'How long until an event starts or since it ended, and how far through it we are.',
  show_countdown: 'Show Countdown',
  'show_countdown.helper': 'Such as “in 2 days”, and “2 days ago” for a finished event.',
  countdown_max_days: 'Count Down Only Within Days',
  'countdown_max_days.helper':
    '0 is today alone, 7 a week either way. Left empty, every event gets one.',
  show_countdown_allday: 'Count Down To All-Day Events Too',
  countdown_once_per_day: 'Leave Out Repeated Countdowns',
  'countdown_once_per_day.helper':
    'Leaves out a countdown that repeats the one above it. Minutes and hours always show.',
  countdown_exact_days: 'Count In Days Only',
  'countdown_exact_days.helper':
    '“in 30 days” rather than “in a month”, “in 1 day” rather than “tomorrow”.',
  show_time_left: 'Show Time Left',
  'show_time_left.helper': 'Such as “47 min left”, on an event that has started.',
  show_progress_bar: 'Show Progress Bar',
  'show_progress_bar.helper':
    'In List and Day Cards, an event lasting a day or longer shows a day counter, such as “Day 2 of 3”, instead.',
  show_now_indicator: 'Show Now Indicator',
  'show_now_indicator.helper':
    'Puts a green “Now” before the time of events that are happening right now and are shorter than a full day.',
  now_color: 'Now Color',
  'now_color.helper':
    "The color of an event that is happening right now, and of grid view's now line. It is drawn a shade darker on a light theme and lighter on a dark one, so it stays readable.",
  progress_bar_color: 'Progress Bar Color',
  progress_bar_height: 'Progress Bar Height',
  progress_bar_width: 'Progress Bar Width',

  // --- Separators -----------------------------------------------------------
  // Grid alone gathers horizontal rules — the hour lines and the band edge — beside the
  // vertical day, week and month ones, so "Separators" describes only half of what the
  // panel holds there. The field labels in it already say "Rule".
  day_separator_width: 'Day Rule Width',
  day_separator_color: 'Day Rule Color',
  'day_separator_width.helper':
    'Unset, lanes are parted by a quiet rule and other layouts by none. 0 removes it.',
  week_separator_width: 'Week Rule Width',
  week_separator_color: 'Week Rule Color',
  week_separator_label: 'Week Dates',
  'week_separator_label.helper':
    'The week’s dates over its first day, such as “Jan 4 – 10”. They bring a thin line along and leave out the month’s name, unless you set those yourself.',
  'week_separator_label.aliases': 'week range, week heading, week header, week start',
  month_separator_width: 'Month Rule Width',
  month_separator_color: 'Month Rule Color',
  month_separator_label: 'Month Name',
  'month_separator_label.helper':
    'Over the first day of a month. The line after it is drawn only once Month Rule Width is more than 0.',
  month_separator_label_color: 'Month Name Color',
  'month_separator_label_color.helper': 'Week Dates have it as well, once you choose one.',
  month_separator_label_font_size: 'Month Name Font Size',
  'month_separator_label_font_size.helper': 'Week Dates have it as well.',
  lane_separator_width: 'Lane Rule Width',
  'lane_separator_width.helper': 'The line between two lanes, the whole way through. 0 removes it.',
  lane_separator_color: 'Lane Rule Color',
  // The rule's own explanation moved onto the width field when the collapsible around it
  // became a sub-heading. A heading carries no helper, so leaving the text on the group
  // key would have deleted it from the editor rather than relocated it.
  'column.day_header_separator_width': 'Day Header Rule Width',
  'column.day_header_separator_width.helper':
    'It sits inside the day header gap, so switching it off does not move the events.',
  'column.day_header_separator_color': 'Day Header Rule Color',
  'time_grid.day_header_separator_width': 'Day Header Rule Width',
  'time_grid.day_header_separator_width.helper':
    'The rule between the date row and the all-day band. 0 removes it.',
  'time_grid.day_header_separator_color': 'Day Header Rule Color',

  // --- Weather --------------------------------------------------------------
  //
  // `entity` and `position` are spelled bare because the block they sit in nests the
  // configuration without drawing a heading, and Home Assistant only qualifies a label
  // key with a group that *has* one. They are the only two generic names in the table,
  // and `computeLabel` tries the qualified key first, so a future field of the same
  // name inside a titled group would resolve to its own string rather than to these.
  'panel.weather': 'Weather',
  entity: 'Weather Entity',
  // One entity for every layout: choosing it on a layout's page turns the forecast on there.
  'entity.helper':
    'Shared by every layout. Choosing one in a layout turns its forecast on there; clearing it removes the forecast everywhere.',
  position: 'Show The Forecast',
  'position.option.none.label': 'Nowhere',
  'position.option.date.label': 'In the Day Header',
  'position.option.event.label': 'Beside Each Event',
  'position.option.both.label': 'In Both Places',

  'weather.date': 'In the Day Header',
  'weather.date.helper': "The day's forecast, shown once per day.",
  'date.show_conditions': 'Show Conditions Beside Days',
  'date.show_high_temp': 'Show High Temperature',
  'date.show_low_temp': 'Show Low Temperature',
  'date.show_low_temp.helper': 'The UV index takes this place on days it is shown.',
  'date.show_uv_index': 'Show UV Index Beside Days',
  'date.uv_index_threshold': 'UV Index Threshold Beside Days',
  'date.uv_index_threshold.helper': 'Hide the index below this value. Zero always shows it.',
  'date.icon_size': 'Icon Size Beside Days',
  'date.font_size': 'Font Size Beside Days',
  'date.color': 'Color Beside Days',

  'weather.event': 'Beside Each Event',
  'weather.event.helper': "The forecast for each event's own start time.",
  'event.show_conditions': 'Show Conditions Beside Events',
  'event.show_conditions.helper':
    'On a line of its own, as in Day Cards and Grid, the icon always shows and this adds the condition in words.',
  'event.show_temp': 'Show Temperature',
  'event.show_uv_index': 'Show UV Index Beside Events',
  'event.uv_index_threshold': 'UV Index Threshold Beside Events',
  'event.uv_index_threshold.helper': 'Hide the index below this value. Zero always shows it.',
  'event.daily_forecast_fallback': 'Fall Back to the Daily Forecast',
  'event.daily_forecast_fallback.helper':
    'For an all-day event, or one further ahead than the hourly forecast reaches.',
  // List's; Columns and Grid always draw it so.
  'event.own_line': 'On a Line of Its Own',
  'event.own_line.helper': 'Under the time, as in Day Cards and Grid.',
  'event.icon_size': 'Icon Size Beside Events',
  'event.font_size': 'Font Size Beside Events',
  'event.color': 'Color Beside Events',
  'event.max_lines': 'Weather Line Limit',
  'event.max_lines.helper':
    'Zero means no limit. Only a forecast on a line of its own can reach a second line.',

  // --- Actions & Refresh ----------------------------------------------------
  tap_action: 'Tap Action',
  hold_action: 'Hold Action',
  // The card's own two, on Taps & Refresh, named for it: an event's and a day's run first.
  card_tap_action: 'Card Tap Action',
  'card_tap_action.helper': 'An event\u2019s or a day\u2019s own tap action comes first.',
  card_hold_action: 'Card Hold Action',
  'card_hold_action.helper': 'An event\u2019s own hold action comes first.',
  // Home Assistant names its own actions; this is the one the card adds, and both
  // dropdowns resolve it through the same key. See `hass-localize.ts` for how it reaches
  // HA's action editor at all.
  //
  // Wording carried over verbatim from the hand-rolled v3 editor, which offered this
  // action and had it translated into all nine languages. Inventing a shorter English
  // label here would have been an invitation to guess nine translations; this one was
  // written by the people who speak them. It also says what the action does, which a bare
  // "Expand" does not — and Home Assistant now contributes a `Toggle` of its own two rows
  // below, for toggling an entity rather than the card.
  'card_action.option.expand.label': 'Toggle Compact/Expanded View',
  // The card's other action: load the events again now, as the toolbar's refresh button does.
  'card_action.option.refresh.label': 'Refresh Events',
  // And its third: open a new event, on the day the press landed on.
  'card_action.option.add-event.label': 'Add Event',
  // Its fourth: what the toolbar's reset button does, named for the docs' "Resetting the Card".
  'card_action.option.reset.label': 'Reset Card',
  // Its fifth: the card opened full size over the dashboard, as the Full-Size Settings page sets it.
  'card_action.option.overlay.label': 'Open Full Size',
  // Its sixth: back to the page before this one, as Home Assistant's own back arrow goes. Each
  // translation takes the word its language's back buttons carry.
  'card_action.option.back.label': 'Go Back',
  // Home Assistant's action editor, as for an event: the day's own two, Add Event, the card
  // action's label, then Home Assistant's own actions, which run with the tapped day filled in.
  // Open Day is the button at the Day Panel's end too (`openDay` in the card's strings).
  // `card-tap` is the row's alone, never stored: with no line of its own a day takes the card's tap
  // wherever that does something, and opens where it doesn't, as Toggle does nothing in Grid.
  'card_action.option.card-tap.label': 'Same as Card Tap Action, Else Open Day',
  'card_action.option.open-day.label': 'Open Day',
  'card_action.option.day-panel.label': 'Open Day Panel',
  day_tap_action: 'Day Tap Action',
  'day_tap_action.helper':
    'Open Day shows the tapped day by the hour, inside the card. Add Event opens a new event when you tap an empty spot of a day; its date still opens the day. In Grid you can also hold and drag to draw one. Home Assistant\u2019s own actions can use the tapped day\u2019s date and time.',
  // Home Assistant's action editor, as for the card's two. `details` is the one action only an
  // event takes, labeled as the dropdown's other card actions are; "Show Event Details" is the
  // wording the event's own two-choice dropdown carried before, in every language.
  'card_action.option.details.label': 'Show Event Details',
  event_tap_action: 'Event Tap Action',
  'event_tap_action.aliases': 'open event, tapping an event, event details',
  'event_tap_action.helper':
    'Home Assistant’s own actions can use the tapped event’s title, times, location and description.',
  event_hold_action: 'Event Hold Action',
  'event_hold_action.helper':
    'Home Assistant’s own actions can use the held event’s title, times, location and description.',
  // Shown only while neither event action does anything of its own, directly under them. The
  // views it reaches are the applicability note's to say (`VIEW_SCOPE`): grid draws no links.
  open_links: 'Open Links in Events',
  'open_links.helper':
    'Web addresses in locations and descriptions open in a new tab. Tapping one follows it.',
  // Shown only while the event tap or hold action is `details`, directly under them, so "the
  // event's details" needs no introduction. Each ends on the calendar because that is the
  // question a user with the switch on and no Edit button is asking: these can only take away.
  allow_event_edit: 'Allow Editing Events',
  'allow_event_edit.helper':
    'Lets you change an event in its details, on calendars that support it.',
  allow_event_delete: 'Allow Deleting Events',
  'allow_event_delete.helper': "Offers Delete in an event's details, on calendars that support it.",
  // How the card answers the pointer, after what a press opens and what it may change. Each names
  // Home Assistant's own cards, which answer the same way, so turning one off reads as a choice
  // rather than a repair. The keyboard's focus ring is neither, and always shows.
  hover_highlight: 'Hover Highlight',
  'hover_highlight.helper':
    'Shades events, to-dos, days and buttons under the mouse, as Home Assistant’s own cards do.',
  press_animation: 'Press Animation',
  'press_animation.helper':
    'Shades what you tap or click while it is pressed, as Home Assistant’s own cards do.',
  // Every time field the card draws, an event's start and end and a to-do's due time. The picker's
  // minute column follows it in Firefox, and Chrome and Edge from 156, on a computer; iOS and
  // Android pickers show every minute, which the docs say and the helper leaves to them.
  minute_step: 'Minute Steps',
  'minute_step.aliases': 'time step',
  'minute_step.helper':
    'The minutes a time picker offers when adding or changing events and to-dos. Any minute can still be typed.',
  'minute_step.option.1.label': '1 minute',
  'minute_step.option.5.label': '5 minutes',
  'minute_step.option.10.label': '10 minutes',
  'minute_step.option.15.label': '15 minutes',
  'minute_step.option.30.label': '30 minutes',
  // Return to Start: when a card nobody touches goes back to how it is set up. Which devices is
  // never picked for anyone, so the line under it says that nothing happens until it is.
  'heading.idle_return': 'Return to Start',
  'idle_return.minutes': 'Return After',
  'idle_return.minutes.aliases':
    'idle, inactivity, timeout, wall tablet, shared screen, kiosk, start over, reset by itself, minutes, five minutes, visitors, guests, back to today',
  'idle_return.minutes.helper':
    'How long nobody touches the card before it goes back to how you set it up, in whole minutes. A reload starts it over too.',
  // Under Return After while there are minutes and no device, beside a press of Every Device.
  'idle_return.minutes.waits': 'Nothing starts over yet: no device is chosen.',
  'idle_return.to': 'What Returns',
  'idle_return.to.helper':
    'View is the layout, how it is drawn and the sidebar. Date is the days the card opens with. Filter is the calendars shown.',
  'idle_return.to.option.view.label': 'View',
  'idle_return.to.option.today.label': 'Date',
  'idle_return.to.option.calendars.label': 'Filter',
  'idle_return.to.kept': 'One Has to Return',
  'idle_return.to.none': 'Nothing goes back until you check one.',
  'idle_return.devices': 'On Which Devices',
  'idle_return.devices.helper':
    'A user means every device signed in as that user, a phone included. A second condition, such as screen size, narrows it.',
  'idle_return.devices.option.all.label': 'Every Device',
  'idle_return.devices.option.some.label': 'Only Some',
  'idle_return.devices.unpicked': 'Nothing starts over until you pick one.',
  'idle_return.devices.phones':
    'With Every Device, phones that show this card go back to the start too.',
  'idle_return.devices.no_condition': 'Nothing starts over until you add a condition.',
  'idle_return.devices.no_limit':
    'These conditions leave no device out, so every device goes back to the start, phones included.',
  'idle_return.devices.mark':
    'Home Assistant marks a condition that isn’t met on the device you are editing on. The wall may differ.',
  refresh_interval: 'Refresh Interval',
  'refresh_interval.helper': 'How long the card keeps its cached events before fetching again.',
  refresh_on_navigate: 'Refresh On Navigation',
  'refresh_on_navigate.helper': 'Fetch again whenever the dashboard view is opened.',

  // --- Applicability --------------------------------------------------------
  //
  // Phrased as what the option *does* apply to, never as "this does nothing".
  // A column card renders as a list on a card too narrow for its fewest columns, so a
  // list-only option on a column card is still the live control for what that card shows there.
  'scope.column_list_only': 'Applies to List and Day Cards, not to Grid or Month.',
  'scope.column_list_only.split_multiday_events':
    'Grid and Month derive daily coverage themselves. All-day events span the days they ' +
    'cover; timed events are drawn on each day they touch.',
  'scope.column_list_month_only':
    'Applies to the list, column and month layouts, not to the time grid.',
  'scope.column_grid_list_only': 'Applies to every layout but the month.',
  'scope.column_grid_list_only.days_to_show':
    'Applies to every layout but the month, which always shows six whole weeks.',
  'scope.column_grid_list_only.show_empty_days':
    'Applies to every layout but the month, which always draws every day of its weeks.',
  'scope.column_grid_list_year_only': 'Applies to every layout but the month.',
  'scope.column_list_year_only': 'Applies to List, Day Cards and Year, not to Grid or Month.',
  'scope.grid_month_only': 'Applies to the time grid and month layouts.',
  'scope.list_month_only': 'Applies to Agenda, Month and Year, not to Day Cards or Grid.',
  'scope.month_year_only': 'Applies to the month and year layouts.',
  'scope.grid_list_only': 'Applies to the list and time grid layouts.',
  'scope.list_only': 'Applies to the list layout, which this card also uses on narrow screens.',
  'scope.list_only.today_indicator_position':
    'Applies to List — Day Cards places the indicator for you.',
  'scope.list_only.compact_events_to_show':
    'Applies to the list layout. Capping events per card would empty columns rather ' +
    'than shorten the card.',
};

/**
 * Renders `{placeholder}` substitutions in a string.
 *
 * @param template - String possibly containing `{name}` placeholders
 * @param values - Replacements, keyed by placeholder name
 * @returns The string with every matching placeholder replaced
 */
export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
