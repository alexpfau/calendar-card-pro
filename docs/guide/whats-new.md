# What's New

**➡️ View the [Full Release Notes](/RELEASE_NOTES) for a complete list of features.**

Each entry below covers a whole minor release line — the `X.Y.0` release plus every
patch that followed it — so this page reads as the card's progression from the first
public release in January 2025 to today.

## Latest Release: v7.3

- ☑️ **One To-do List at a Time**: with the [List Switcher](/features/todos#the-list-switcher) on, a row of round pictures stands above the lists in the to-do sidebar. Press one to see all of its open to-dos beside your calendar, swipe from one to the next, and press **All** to bring every list back
- 🗂️ **A Person's Lists, Each on Its Own**: press a person who has several lists and [each list shows](/features/todos#each-list-on-its-own) under a small title, with a line at the bottom that names a list with something overdue further down
- 📅 **A Calendar for Choosing Dates**: press the month at the top of the card and [choose a day](/features/header-toolbar#paging-through-dates), with days large enough for a finger. The same calendar opens for the dates of events and to-dos, where the browser's date picker used to
- ⏱️ **A Time Picker of the Card's Own**: [choose a time](/features/actions#choosing-a-time) with two presses, the hour and the minute, or type it. Your [Minute Steps](/features/actions#minute-steps) now hold on phones and tablets too, and an end shows how long the event lasts
- ➕ **To-dos in Grid**: where a press on an hour adds an event, a card with a to-do list now offers [a to-do too](/features/todos#adding-events-to-dos), due at that hour if its list stores times, and draws it on its day while you type. What wasn't done today, you can [drag to tomorrow](/features/grid-view#moving-to-dos-by-drag)
- 🔁 **Safer Changes to Repeating Events**: choose **Only this event** or **This and all future events** first, and [nothing changes until you press **Save** or **Delete**](/features/actions#saving-discarding)
- 🏷️ **Words, Colors & Labels to Pick**: under [Label & Color by Words](/features/editor#label-color-by-words) in the visual editor, type each word on its own line and pick the color and label. A profile takes [a color you type](/features/editor#colors) under **Custom…**, and [Grid's hours](/features/grid-view#choosing-the-hours-the-card-shows) have time fields
- 👆 **A Card in a Stack**: [Pick From Preview](/features/editor#pick-from-preview) and the previews of each layout now work on a card inside a Home Assistant stack, grid or conditional card
- ⚠️ **Changes to Existing Cards**: Grid's [line for the current time](/features/grid-view#the-now-line) is thinner and runs over events, and an event's details say "Tomorrow, 13:00 – 14:00" in place of the full date. The [release notes](/RELEASE_NOTES#calendar-card-pro-v730) have the rest
- 🐛 **Previews in a Stack**: [Quick Setup](/features/editor#quick-setup) and Split This Calendar no longer change a card inside a stack before you apply them
- 🐛 **The Faint Line in Grid**: on other days, the line for the current time no longer disappears behind events that overlap
- 🐛 **Grid on Older iPads**: on iPadOS 15, [Grid](/features/grid-view) no longer draws its all-day events on top of the dates
- 🐛 **Long To-do Titles Scroll Too**: with [Scroll Long Titles](/features/event-content#scrolling-long-titles) on, a long to-do title on a calendar day stays on one line and scrolls, like an event's
- 🐛 **Ready for Home Assistant 2027.1**: the card's own actions keep their names in the editor's dropdowns, and [who sees a profile](/features/people#who-sees-a-profile) keeps its visual editor

## v7.2

- 🪪 **Profiles**: put a person's or a place's calendars and to-do lists [under one name](/features/people), and they share one color, one picture and one button in the calendar filter. Link a Home Assistant person and the profile takes their name and picture
- 🙂 **A Face Before Each Title**: on a card with two or more profiles, every event and to-do starts with [its profile's avatar](/features/people#avatars-before-a-title), a small round picture, icon, emoji or initials
- 👁️ **Who Sees It, & What Needs No Button**: [**Who Sees It**](/features/people#who-sees-a-profile) on a profile's page shows everything under it only to the people or at the times you choose, and turning off [**Show in Calendar Filter**](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) keeps one, such as a shopping list's, out of the filter
- ☑️ **Assigned To & Priority**: [assign a to-do to one or several people](/features/todos#assignees-priority), staff with no calendar of their own included, and mark it low, medium or high. Both are kept in the to-do's notes, on lists whose to-dos can have them
- 🎯 **Only**: open the calendar filter's menu and [press **Only** beside a name](/features/header-toolbar#showing-one-profile-with-only) to see just that person's calendars and to-dos, or press **Not assigned** for the to-dos nobody has yet. The new [Coffee Shop](/guide/coffee-shop) story is built on it
- 🏷️ **Labels & Colors by Words**: [rules on a calendar](/features/filtering#labels-colors-by-words) give an event a label, a color or both by the words in its title, and the editor offers to turn a calendar added once per word into one. [**Match Words**](/features/filtering#matching-whole-words) can look for whole words, or only at the start of a title
- 🕰️ **Your Home's Time Zone**: with **Time zone** set to **Use server time zone** in your Home Assistant user settings, under **Localization**, [every day and time on the card](/features/start-date-offset#which-time-zone-the-card-uses) is your home's, on a device in any zone
- 🔍 **A Page for the Day You Tap**: a card can [start on the date in its page's address](/features/start-date-offset#starting-on-the-day-in-the-page-url), so a tap on a day in your month opens a dashboard page with just that day
- 🖥️ **Full Size Over the Whole Screen**: the card opened full size can [cover everything](/features/actions#opening-the-card-full-size), Home Assistant's sidebar and header too, and it opens on the day you pressed
- 📆 **Week by Week**: the arrows of a Monday-to-Friday card [go from one Monday to the next](/features/header-toolbar#paging-through-dates)
- ➕ **One Event, Several Calendars**: check more than one under **Calendar** in a new event and [each gets a copy](/features/actions#adding-to-several-calendars). With **Filter Duplicates** on they show as one event, whose details open each calendar's copy
- ⚙️ **An Editor Built Around Profiles**: [**Add**](/features/editor#adding-a-profile) offers matching people, calendars and lists and can create a new list or calendar in Home Assistant, and [**All Calendars & Lists**](/features/editor#all-calendars-lists) drags them from one profile to another
- 🚀 **Starting a Card**: a to-do list picked under **By entity** now [offers cards too](/guide/usage#your-first-card), named in your language, and a card without a calendar or list says how to choose one
- ↔️ **Names That Scroll**: the filter's buttons [scroll sideways](/features/header-toolbar#showing-hiding-calendars) where they don't all fit, and fold into one button only on narrower cards
- ⚠️ **Changes to Existing Cards**: your cards keep working, but the first change you save in the visual editor stores a card in a format v7.1 can't read, so [copy your whole dashboard first](/guide/upgrading#upgrading-to-profiles-in-v72). Calendars without a color get one, a label that is one picture, icon or emoji becomes a round avatar, and a new to-do from **+** has no date. The [release notes](/RELEASE_NOTES#calendar-card-pro-v720) list every change
- 🐛 **Panels on a Zoomed Page**: after zooming in with two fingers, details, menus and search open where you are looking rather than off screen
- 🐛 **When a Calendar Fails**: the card no longer draws empty days beside "Couldn't load" where it has nothing left to show, and [keeps the days that hold to-dos](/features/performance#when-a-calendar-fails-to-load)
- 🐛 **High Contrast & Safari**: colored dots, the filter's buttons and the selected layout stay visible in Windows' high contrast, and a one-line to-do sits in the middle of its row in Safari

## v7.1

- ✏️ **Edit a To-do Where It Is**: in the To-dos view a press on an open, editable to-do [opens its row for editing](/features/todos#editing-in-place), title, notes and date as far as the list stores them; leaving the row saves and Escape throws the change away
- ↕️ **Sort Each List**: a list's **Sort by** button orders the open to-dos on its page [by due date, alphabetically or in your own order](/features/todos#sorting-a-list), which can be dragged and is saved in Home Assistant, and `default_sort` sets where every list starts
- ↔️ **A Sidebar as Wide as You Need**: drag the edge of the sidebar or the To-dos view's rail, or hold it with a finger, and the width [stays on that browser](/features/todos#sidebar-width); `sidebar_width` sets where it starts
- 🫙 **Hide a List While It Has Nothing Open**: [`hide_when_empty`](/features/todos#hiding-an-empty-list) takes a list off the card while it is empty and keeps it in the toolbar's **+** form, so its first to-do can still be added from the card if the toolbar's **+** is enabled
- 📋 **A Compact To-dos View**: a card of lists without a toolbar has no bar above All, [`all_min_rows`](/features/todos#to-dos-per-list-in-all) sets the fewest to-dos each list shows there, the list cards show [notes](/features/todos#notes-under-the-title), and [Today's sections](/features/todos#today-in-sections) sit side by side from about 960 px
- 🎨 **Calendar Colors That Change With Your Home**: a calendar's `accent_color` and `label_icon_color` take [a template](/features/title-templates#dynamic-calendar-colors), such as a bin's icon turning red on pickup day
- 🏷️ **Labels in Some Layouts Only**: [`show_labels: false`](/features/event-content#hiding-calendar-labels) hides labels beside events and to-dos on the card or in one layout
- 🎂 **Ages From Calendars You Cannot Edit**: [`year_pattern`](/features/event-content#reading-birth-years-from-a-read-only-calendar) reads a birth year in the provider's own format, from the description or the title
- 🕑 **Grid Shows What Time It Is**: [a pill beside the hours](/features/grid-view#the-now-line) reads the time, with a line faint across every day and solid across today
- 🗓️ **A Second Calendar's Date**: [`secondary_calendar`](/features/layout-appearance#a-second-calendar) draws each date a second time, Hebrew, Islamic, Persian, Chinese or Korean, beside List's day number and in every layout's day headers
- 🖱️ **Everything Lights Up in Its Own Color**: events answer the pointer and a press in their calendar's color and to-dos in their list's, the popovers' buttons are pills, and [`hover_highlight` and `press_animation`](/features/actions#hover-press-feedback) turn the shading off
- 🌍 **Arabic & Basque**: the card speaks [41 languages](/contributing#adding-translations) with Arabic and Basque, the visual editor 15 with Spanish and Basque, and twelve-hour times use [your language's words](/features/event-content#time-location-information) for AM and PM
- ⚠️ **Changes to Existing Cards**: a press on an open, editable to-do in the To-dos view edits it, hovers take each thing's color, Grid's now line is a pill, a card following an Arabic or Basque profile draws in it, and the named groups of the v7.1 betas are left out. The [release notes](/RELEASE_NOTES) list every change
- 🐛 **A Slow Calendar Says So**: when the card loads dates it hasn't drawn yet, it [names a slow calendar](/features/performance#loading-refreshing) after 2 seconds, and at the deadline draws the days of the calendars it shows that answered rather than a blank card; where none answered, the error notice stands alone
- 🐛 **Right to Left & the Keyboard**: to-do times and list labels stay whole and in place on right-to-left cards, Tab reaches every card with to-do lists, and Safari scrolls a card by keyboard
- 🐛 **Hovers That Fit**: a day's hover fits the lines around it in every layout, scrolling lanes included, and a to-do's hover no longer cuts through its ring

## v7.0

- ☑️ **To-do Lists Beside Your Events**: [`todo_lists`](/features/todos) puts your Home Assistant to-do lists on the card beside your calendars, a local shopping list or the lists of CalDAV and Google Tasks alike, each in its own color and label. Add one in YAML, or with **Add To-do List** in the [visual editor](/features/editor#to-do-lists)
- 📅 **To-dos on Their Days**: a to-do with a due date appears [on its day](/features/todos#on-calendar-days) in List, Columns, Grid and Month, a ring you can check off, at its minute in Grid, and [a day line](/features/todos#the-day-line) runs through today in List and Columns. A to-do is overdue from the day after it was due, marked ⊙, and today can count what is overdue from earlier days, such as **⊙ 2**
- 🗂️ **A Sidebar & a To-dos Layout**: the toolbar's ◧ opens [a sidebar](/features/todos#the-sidebar) beside the calendar where it fits, with Today or every list and a swipe between them, and the switcher gains [a To-dos layout](/features/todos#the-to-dos-view) with Today in sections, each list as a board, Scheduled [by day, month and year](/features/todos#scheduled-completed-in-sections), Completed by when, where the list says, and a to-do's [notes](/features/todos#notes-under-the-title) under its title
- ✅ **Add, Check Off, Edit & Move**: one form [adds an event or a to-do](/features/todos#adding-events-to-dos); check a to-do off wherever it appears, change it in its details, or [move it](/features/todos#moving-a-to-do) to another list, also [by dragging](/features/todos#drag-drop). [This Weekend](/features/todos#adding-from-a-list) is the weekend your calendar shades
- 👥 **A List for Each Person**: [`link_calendar`](/features/todos#putting-a-list-with-a-calendar) gives a list its calendar's face, color and [lane](/features/lanes#to-do-lists-in-a-lane), the calendar filter gives each person one chip, and a wall tablet can be [locked](/features/todos#locking-a-wall-tablet) against changing or deleting to-dos. A card can also hold [lists alone](/features/todos#a-card-of-to-do-lists-alone)
- 🎬 **Motion That Says Where You Went**: a [layout](/features/header-toolbar#switching-between-layouts) or [page](/features/header-toolbar#paging-through-dates) you turn to slides in from the side you chose, a choice with no side fades in, and the toolbar's menus grow open; with reduced motion on, none of it moves. A swipe across the view switcher turns to the next layout, and where lanes or crammed days scroll sideways, a swipe past the end turns the page
- 📱 **Columns Stay Columns on a Phone**: with date navigation, Columns [drops down to one day](/features/column-view#showing-fewer-columns-on-narrow-cards) before it draws a list, where a list stands in, a switcher that offers List marks it, and [`cramp`](/features/column-view#when-even-the-fewest-columns-will-not-fit) keeps each day `min_day_width` wide and scrolls the days sideways
- ⏱️ **Minute Steps**: the popover's time fields step by 5 minutes, and [`minute_step`](/features/actions#minute-steps) sets 1, 10, 15 or 30
- 🧩 **Starting a New Card**: the card picker previews a list of your calendars with events on, offers three starters for a calendar you pick, Simple Agenda, Today & Tomorrow and Everything, and the editor preview's switcher [tries another layout](/features/editor#the-overview) without changing the one the card starts in
- ✨ **Smaller Changes**: Month's [Day Panel](/features/month-view#the-day-panel) stays open under an event's details, which now close with ×, Grid's banners and Month's bars show their calendar's label, Grid's [all-day band](/features/grid-view#all-day-events) ends in "+N more" when it is full, a long title wraps in the popover, and the calendar filter draws each calendar's color in its checkbox
- ⚡ **Only Your Language Loads**: each card language but English and British English is a file of its own, and a card fetches only its own, waiting for it briefly before it first appears
- ⚠️ **Changes to Existing Cards**: time fields step by 5 minutes, a manual install needs the card's [language file](/guide/installation#manual-installation) for any language but English, Grid's banners and Month's bars show labels, Columns keep down to one day, and `cramp` scrolls rather than narrowing the days. [Upgrading From v6.2 to v7](/guide/upgrading#upgrading-from-v62-to-v7) lists every change
- 📖 **The Example Stories Show To-dos**: the Family Hub, Small Card, Big Picture, Today & Tomorrow and Hallway Agenda gain to-do lists where they answer the story's question, and [Chores & Shopping](/guide/chores-and-shopping) is a new story of lists alone. See [Example Stories](/reference/examples)
- 🐛 **The Editor Saves Only What You Apply**: in the card's own editor, an unapplied Quick Setup or Split This Calendar preview no longer reaches the YAML when you switch to the code editor, and a change made outside the editor no longer moves an open calendar's page onto another calendar
- 🐛 **Readable Month, Popover & Focus Rings**: Month's dates from neighboring months, past events' times, and the popover's labels and prompts read clearly on the default themes, and every keyboard focus ring takes one color that stands out on what it sits on
- 🐛 **Typing Dates & Times**: in Safari, Save appears as soon as a typed date or time is whole, in Chrome and Edge a typed year no longer lands in the 1900s, and moving an event's date across a clock change keeps its length
- 🐛 **Refreshing, the Forecast & Clock Changes**: a calendar without live updates keeps refreshing beside ones that have them, a forecast no longer raises a page error as a dashboard loads, and days where the clocks change at midnight, as in the Azores and Chile, keep their events in place
- 🐛 **Lanes That Hold Still**: List's lane header no longer jitters in the Home Assistant app on iPhone and iPad, Columns' header band stays whole as the days scroll under it, and a new page of scrolling lanes opens at the first lane

## v6.2

- 🏊 **A Lane for Each Calendar**: [`lanes: true`](/features/lanes) gives each calendar a fixed place on every day: a column beside the dates in List, under a header with each calendar's picture or label, a row across the days in Columns, and a slice of every day's hours in Grid. [`lane`](/features/lanes#one-lane-for-several-calendars) puts several calendars in one lane, a layout's own block can turn lanes on [for that layout alone](/features/lanes#lanes-in-some-layouts-only), and a narrow List [scrolls its lanes or draws the plain list](/features/lanes#how-narrow-a-lane-may-be)
- 💤 **A Calendar That Starts Hidden**: [`hidden_by_default`](/features/header-toolbar#starting-a-calendar-hidden) starts a calendar hidden in the calendar filter, such as one whose events drive automations, and its chip shows it when it is needed
- ⏳ **Countdowns for One Calendar**: a calendar can set [its own countdown options](/features/event-content#countdowns-for-one-calendar), so a card counts down to bin days and not to every appointment
- ⌛ **Time Left on a Running Event**: [`show_time_left`](/features/event-content#time-left-on-a-running-event) says how long an event under way has left, such as "47 min left", beside its progress bar
- 🏷️ **A Calendar's Label Inside the All-Day Pill**: with `allday_badge: title`, a calendar's [icon, picture, emoji or name](/features/event-content#a-calendars-label-inside-the-pill) now sits inside the pill, ahead of the title, an icon in a circle of its own
- ⚠️ **Changes to Existing Cards**: inside the pill, `label_icon_color` and `label_image_size` no longer reach a calendar's label, and a calendar's [`color`](/features/core-settings#available-options-for-entity-configuration-objects) now reaches Grid's banners and the wide Month's bars too. The [release notes](/RELEASE_NOTES) list every change
- 📖 **The Example Stories, Reviewed**: the [Family Hub](/guide/family-calendar) draws a lane per person on the wall, Now & Next shows time left, Small Card, Big Picture opens on the coming four weeks, and Today & Tomorrow and House Log gain a variation each
- 🐛 **Countdowns in Seven More Languages**: Croatian, Lithuanian and Chinese countdowns, and some counts in Icelandic, Latvian, Romanian and Serbian, now read the way those languages write them
- 🐛 **Event Limits After an Edit**: a calendar listed twice keeps each entry's `compact_events_to_show` after an edit, instead of showing one event for the whole calendar
- 🐛 **Grid Shows What Fits**: a block's [location and description](/features/grid-view#what-a-block-shows) show wherever a line of them fits rather than only from 72px tall, its forecast wherever it fits whole, and a one-hour event on the hour keeps its time
- 🐛 **Phones & Search**: a press answers once, with the control's own wash, [search](/features/header-toolbar#searching-the-card) reads clearly and its ✕ clears the field, and a sheet's handle closes it on a drag down
- 🐛 **Full Size & the Forecast**: panels opened over [the full-size card](/features/header-toolbar#opening-the-card-full-size) scroll again, and a forecast missing after a Home Assistant restart arrives once it can
- 🐛 **Typing in Other Scripts**: the Return that confirms a word in Japanese, Chinese or another input method no longer saves the event in Safari

## v6.1

- 🖥️ **The Card, Full Size**: [`tap_action: { action: overlay }`](/features/actions#opening-the-card-full-size), the same in `hold_action`, or the toolbar's [Open Full Size button](/features/header-toolbar#opening-the-card-full-size) opens the same card full size over the dashboard, in Grid on seven days where they fit, with every layout a press away, on the dates the card shows. It closes back to where it was, and [Full-Size Settings](/features/editor#full-size-settings) in the editor says what it opens with. The new Example Story [Small Card, Big Picture](/guide/small-card-big-picture) is a card built around it
- ⏩ **Month Shows the Coming Weeks**: [`month: { start: week }`](/features/month-view#the-coming-weeks) starts Month on the current week rather than the week of the 1st, and `weeks` shows one to six of them, taller in the wide month the fewer they are. The arrows page a whole page at a time
- 📏 **A Height for a Compact List**: [`compact_card_height` and `compact_card_max_height`](/features/list-view#compact-expanded-heights) size a list card while it is compact, so it can sit at a fixed size above other cards and fill the screen once expanded
- 🏷️ **Larger Pictures & Labels of Several Parts**: [`label_image_size`](/features/core-settings#sizing-a-picture-label) draws a calendar's picture label larger, and [`label` as a list](/features/core-settings#combining-a-picture-an-icon-text), such as a face and an icon, draws each part before the title
- 🌦️ **An Event's Forecast on Its Own Line in List**: [`own_line`](/features/weather#weather-in-the-list-layout) gives an event's forecast the line under its time, as Columns and Grid draw it, with room for the condition in words
- 👆 **A Tap on a Day Runs Your Own Action**: [`day_tap_action`](/features/actions#running-another-action-from-a-day) takes Home Assistant's own actions, such as your own script, with the day you tapped as `{date}`
- 🎨 **Date Colors From Your Theme**: a theme can set [the date's colors](/features/theming#date-colors-from-your-theme) for every card that leaves them unset
- ⚠️ **Changes to Existing Cards**: a `day_tap_action` holding one of Home Assistant's own actions, which the card read as `none`, now runs it, and a theme or card-mod rule that sets the date's colors now reaches the date. The [release notes](/RELEASE_NOTES) list every change
- 🐛 **A Tap Opens Only the Full-Size Card**: v6.1.1 stops a tap or a hold that [opens the card full size](/features/actions#opening-the-card-full-size) on a touch screen from also opening the event the full-size card draws under the finger
- 🐛 **Add & Save Answer the First Press**: v6.1.1 makes the first press on Add or Save in [the event popover](/features/actions#the-event-popover) count after typing in an event's description or changing its location, rather than doing nothing

## v6.0

- 📅 **Month View**: [`view: month`](/features/month-view) lays the card out as a wall calendar, six weeks at a glance with every event on its day, and on a phone draws [a narrow month](/features/month-view#the-narrow-month) with the chosen day's events listed underneath. The toolbar pages it a month at a time, and switching layouts keeps the date in view
- ✏️ **A Rebuilt Visual Editor**: the editor opens on [an overview of the card](/features/editor#the-overview) with pages for the whole card and for each layout, and says in words what every setting is set to and where that comes from. [Search](/features/editor#search) reaches every setting, [Pick From Preview](/features/editor#pick-from-preview) opens one when you point at the card, [Undo & Redo](/features/editor#undo-redo) take back any step, and [Stored Settings](/features/editor#stored-settings) lists what the card sets. It loads only your language, and now speaks Japanese
- 🔒 **Private Calendars**: [`private: true`](/features/core-settings#keeping-a-calendar-private) shows when a calendar's events are and whose they are, and nothing they say, on the card and in the popover alike
- 🌦️ **Weather Per Layout**: one [`weather_entity`](/features/weather#weather-per-layout), and each layout's own `weather:` decides whether and where it shows the forecast
- 📏 **One Height in Every Layout**: [`card_height` and `card_max_height`](/features/layout-appearance#card-dimensions-scrolling) size the whole card, title and toolbar included, so a card keeps its height as it switches layouts, and the headers of Grid, Columns and the wide month stay put while the events scroll
- 🕓 **Events That Start at Certain Hours**: [`starts_after` and `starts_before`](/features/filtering#showing-events-that-start-at-certain-hours) keep only the timed events of a calendar that start within those hours
- 📍 **One Shared Event, Every Location**: [`filter_duplicates: merge_locations`](/features/filtering#filtering-duplicate-events) draws an event several calendars carry once, at every calendar's location
- 🏷️ **Smaller Additions**: [`month_separator_label`](/features/layout-appearance#naming-the-month-on-its-rule) names the month on its rule in a list, [`toolbar: { size: large }`](/features/header-toolbar#larger-arrows-chips) draws larger arrows and chips for touch screens, the [view switcher](/features/header-toolbar#switching-between-layouts) folds into one button on a narrow card, and the card speaks Japanese
- ⚠️ **Changes to Existing Cards**: a tap on an event now opens it, in every layout, and the popover shows a location or description a calendar hides in its rows, so use `private: true` where that matters (`event_tap_action: { action: none }` keeps a card as it was). Only Save keeps a change in the popover, Columns give way a day at a time on a narrow card, the view switcher offers Month, and the editor upgrades an older card as it opens. [Upgrading & Going Back](/guide/upgrading) lists every change and how to return to v5.3
- 🐛 **Muted Colors Keep Their Hue in Chrome & Edge**: text in a muted calendar color, as grid view draws its events, the all-day badge's wash and a muted today tile no longer turn pink or mauve there
- 🐛 **Chinese & Restarts**: a Home Assistant set to Chinese draws the card in Chinese rather than English, and the [forecast](/features/weather#when-the-forecast-stops-updating) comes back by itself after Home Assistant restarts

## v5.3

- 👥 **Each Calendar for the Right People**: a calendar's [`visibility`](/features/core-settings#showing-a-calendar-under-conditions) takes the conditions a card's own Visibility tab sets in Home Assistant, so one card can show each person their own calendars, drop a work calendar on holiday or keep one off a small screen. Each calendar's panel in the editor holds Home Assistant's own Visibility editor
- 📜 **A Calendar Kept as a Log**: with `show_countdown` on, a finished event [says how long ago it ended](/features/event-content#counting-up-from-past-events), such as "13 days ago", and [`event_order: latest_first`](/features/list-view#event-order) reads a list card newest first, its event limit keeping the most recent entries. The [House Log](/guide/house-log), a seventh Example Story that Quick Setup offers, puts the two together
- ⏳ **Countdowns That Say What You Need**: [`countdown_exact_days`](/features/event-content#counting-in-days) counts in days, "in 36 days" rather than "in a month", [`countdown_max_days`](/features/event-content#countdown-range) shows a countdown only as an event draws near, and [`show_countdown: once_per_day`](/features/event-content#repeated-countdowns) says "tomorrow" once for two bins going out together
- 🔢 **Which Day of a Long Event It Is**: with `show_progress_bar` on, an event that lasts a full day or longer and runs into a second date reads ["Day 12 of 45"](/features/multi-day-events#day-counter) in list and column view, instead of a bar that barely moved
- 🗓️ **Long Timed Events as Banners**: grid view draws a timed event that lasts a full day or longer and runs into a second date, such as an on-call week, as [one banner above the hours](/features/grid-view#long-timed-events-as-banners) instead of a block on every day it covers
- ⏱️ **How Long an Event Lasts**: [`show_duration`](/features/event-content#event-duration) adds each event's length after its time, in the card's language, such as "(30 min)" or "(1 day, 8 hr)"
- 🔉 **A Quieter Calendar**: [`text_scale`](/features/core-settings#scaling-one-calendars-text) draws one calendar's events smaller or larger, and [`show_weather: false`](/features/weather#turning-weather-off-for-one-calendar) leaves the forecast out beside them
- 📅 **Today Stands Out, Past Days Fade**: [today's date can be drawn larger and bolder](/features/layout-appearance#today-past-days), and past days' dates fainter
- ⏭️ **A Second Card That Carries On**: [`skip_first_events`](/features/list-view#continuing-a-list-on-a-second-card) leaves the first events off a list card, so a second card continues where the first one stops
- 🔎 **Search by the Words You Use**: the editor's [search](/features/editor#search-customized-only) finds a setting by the words people use for it, such as `AM/PM` for Time Format or `newest first` for Event Order, and [Essentials Only](/features/editor#essentials-only) now keeps every setting a card sets
- ⚠️ **Changes to Existing Cards**: an event that runs a full day or longer into a second date no longer shows "Now", grid view draws long timed events as banners by default (`multiday_banners: false` keeps the blocks), and on a card with countdowns, finished events say how long ago they ended. The [release notes](/RELEASE_NOTES) list every change
- 🐛 **Event Text Is Back on Older iPhones & iPads**: since v5.2, Safari 15.4 to 16.x drew each day's date but no event text; it draws it again, as on [every supported browser](/guide/installation#browser-support)
- 🐛 **A Restart No Longer Freezes the Dashboard**: a card taking its colors from Home Assistant could freeze the browser tab for good when it appeared while Home Assistant was restarting; it now waits and tries again

## v5.2

- 🪄 **Quick Setup**: start a card from [one of four Example Stories](/features/editor#quick-setup), the Family Hub, Now & Next, Today & Tomorrow or Birthdays & Holidays, and answer only what a story cannot know about your home: the title, your calendars, your weather, the toolbar and what a tap should do. The preview follows each answer, and Cancel puts the card back as it was
- 🧰 **An Easier Editor**: [Essentials Only](/features/editor#essentials-only) cuts the editor down to about twenty settings most cards need, and an option written [where the card does not read it](/features/editor#options-the-card-ignores) is listed at the top, with where it works and, where that place is free, an offer to move it there. On Home Assistant 2026.6 or later, the card picker's interactive cards show your forecast where Home Assistant has one weather entity
- 👁️ **Show All & Hide All**: two buttons head [the calendar filter's menu](/features/header-toolbar#showing-hiding-calendars), so one person's week is a Hide all and a single tick away
- 🙈 **A Calendar That Stays Out of the Filter**: [`show_in_legend: false`](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) leaves a calendar that is on the card only to be seen out of the chips and the menu
- 📍 **Today's Column, Shaded**: [`time_grid → today_background_color`](/features/grid-view#shading-today) tints today's column in grid view from just under the date row down, as weekend shading tints a weekend
- 🎉 **A Holiday Two Calendars Share, Drawn Once**: [`filter_duplicates: ignore_location`](/features/filtering#filtering-duplicate-events) matches copies on their title, start and end alone, for holiday calendars that write their own name into every location
- ⚠️ **Changes to Existing Cards**: a long title beside the time ([`time_position: title`](/features/event-content#time-beside-the-title)) now wraps instead of scrolling, and `title_max_lines: 1` keeps it on one line. The [release notes](/RELEASE_NOTES) list every change
- 🐛 **Dates & Scripts in Every Language**: the end of a multi-day event reads the way each language writes a date, which changes it in 36 of the card's 38 languages; Thai, Vietnamese and other scripts no longer lose the marks above and below their letters in events, chips and the month; and times keep their order where the card's language runs the other way from the dashboard
- 🐛 **Older iPhones & iPads**: Safari 16.4 and 16.5 no longer crash on a tinted event, and Safari before 16.2 draws the colors it had lost. [Browser Support](/guide/installation#browser-support) lists the versions the card runs on
- 🐛 **The Popover Stays in Reach**: Add no longer slips below a short screen, the popover stands on a phone's keyboard, and its lists are readable in dark mode on Windows and Linux

## v5.1

🎬 See v5.1 at work in the Family Hub, [on a kitchen wall](/guide/family-calendar#see-it) and [on a phone](/guide/family-calendar#across-different-screens), and in the [Family Agenda](/guide/one-calendar-many-purposes#see-it), on a hallway tablet.

- 💬 **The Card's Own Event Popover**: [`event_tap_action: details`](/features/actions#the-event-popover) now opens a popover that belongs to the card instead of Home Assistant's dialog, beside the event on a wide screen and as a sheet on a phone. [Change an event](/features/actions#editing-deleting-events) where it is shown and it saves when the popover closes, move it to another of the card's calendars, or delete it; a repeating event asks which occurrences you mean. A location gets a [map or a pin](/features/actions#maps-locations), and links in the description open. What a calendar allows depends on [its integration](/features/actions#what-each-integration-allows): a Local Calendar does everything, Google adds and deletes, CalDAV only adds
- ✍️ **Add & Move Events the Way a Calendar App Does**: [`day_tap_action: add-event`](/features/actions#tapping-a-day-to-add-an-event) adds an event on a day you tap, and in grid view a tap adds one at that quarter hour while a hold and drag [draws it](/features/actions#drawing-an-event-in-grid-view) across hours and days. A timed event within one day also [moves by drag](/features/grid-view#moving-events-by-drag) to another time or day, where the popover can change it
- 🔍 **Search the Card's Events**: a magnifier in the toolbar [searches the card's events](/features/header-toolbar#searching-the-card) a year back and ahead by title, location or description, whatever the case and the accents, and a pick pages the card to the event and rings it where that page can show it. It is on wherever the toolbar shows its date navigation; `search: false` takes it away
- 👆 **Swipe, Tap & Hold**: a swipe across the days [pages](/features/header-toolbar#paging-through-dates) on a touch screen, `event_hold_action: details` opens an event on a hold, `event_tap_action` takes Home Assistant's own actions with [the event's fields](/features/actions#using-the-events-fields-in-an-action) such as `{title}` and `{location}`, and `add-event`, `reset` and `back` join the card's own actions
- 🧰 **Your Own Toolbar Buttons**: [`toolbar → buttons`](/features/header-toolbar#your-own-buttons) adds an icon and an action of your own after the add button, folding into one ⋮ menu on a narrow card
- 🔗 **Links in Event Rows**: [`open_links`](/features/actions#links-in-events) turns web addresses in a location or description into links in list and column view, on cards whose events have no tap or hold action of their own
- 🏷️ **A Name for Each Calendar**: a calendar's [`name`](/features/core-settings#naming-a-calendar-in-the-card) now names it in the toolbar's chips and menu, the couldn't-load notice, the grid for screen readers and the popover
- ⏱️ **The Time Beside the Title**: [`time_position: title`](/features/event-content#time-beside-the-title) puts the time on the title's line in list and column view; it needs a wide event row, about a 360 px list card or a 280 px column
- 🧩 **Interactive Starting Points**: on Home Assistant 2026.6 or later, the card picker's By entity tab now [offers Interactive List and Interactive Time Grid first](/guide/usage#adding-the-card-to-your-dashboard), with the toolbar, the popover and tap to add already on
- 📡 **Live Updates**: on Home Assistant 2026.5 or later the card [subscribes to each calendar](/features/performance#live-updates), so a change made anywhere shows on every open dashboard as soon as Home Assistant knows of it, with no polling. On a cold load each calendar is drawn as it answers, and the card no longer redraws for state changes that touch nothing it shows
- ⚠️ **Changes to Existing Cards**: a toolbar with date navigation gains the search button, Home Assistant actions set in `event_tap_action` now run, colors mix in Oklab, the list's `pulse` today indicator sits centered, and the editor keeps lines you wrote at their default value. The [release notes](/RELEASE_NOTES) list every change
- 🐛 **Back on Android 7 Wall Panels**: Chromium 119, in Android 7 wall displays and some headless screenshot add-ons, crashed on the card's color formulas; they now wait for Chrome 125, and the running event's green no longer turns gold on Chrome 125 to 131. [Browser Support](/guide/installation#browser-support) lists the versions the card runs on
- 🐛 **Right-to-Left Dashboards Mirror**: the list's dates, separators, today dot, progress bar and loading ring now sit where a right-to-left reader expects them, 12-hour times and labels read in order, and icons and countdowns keep their space beside the text
- 🐛 **Midnight, Outages & Storage**: a card following today shows the new day's events at midnight, events deleted while another calendar is down disappear, and a calendar that emptied no longer refills itself where browser storage fails
- 🐛 **Broken HTML Can No Longer Freeze a Dashboard**: a description with tags that never close took seconds to draw every time; it now takes milliseconds

## v5.0

🎬 Smart-Live has the exclusive first video review of v5, in German: [Calendar Card Pro 5: Endlich ZEITRASTER für deinen Familienkalender in Home Assistant](https://youtu.be/ptXdis8WHXo)

- 🗓️ **Grid View**: Set [`view: grid`](/features/grid-view) and days become columns against a shared hour axis, each event drawn at its real start time and sized by how long it runs — the week view a calendar app gives you, in a Lovelace card. An event that starts inside a longer one is drawn on top of it, the way your calendar app draws a day, and when more events start together than will fit side by side the rest collapse into a counted `+N` block. All-day events span their included dates in a band above the axis, while timed multi-day events stay on the hour grid
- 🕒 **A Line Across Today**: [`show_now_line`](/features/grid-view) marks the current time on today's column only, and only while it falls inside the hours you draw, running over the event under way and under its text
- ⚙️ **An Axis You Set, and a Grid That Gives Way**: `start_time`, `end_time`, `hour_height`, `slot_minutes` and `axis_width` decide which hours are drawn and how they are ruled, while `min_day_width`, `min_days_to_show` and `min_days_fallback` decide how narrow the grid may get before it sheds a column, and what happens when even that will not fit
- 🎚️ **Grid Defaults You Can Edit Directly**: filled event blocks, empty days kept, past events kept, a hairline between columns and a full-width progress bar. The [Grid workspace](/features/editor#view-exceptions) shows the effective values and their sources; editing writes an override, while untouched defaults stay out of YAML
- 🧰 **A Toolbar on the Card**: [`toolbar: { show: true }`](/features/header-toolbar) adds two rows to the card's header: the actions, then the month on screen. [Page through the dates](/features/header-toolbar#paging-through-dates) with arrows and a home button, or jump with the date picker; switch between List, Columns and Grid; [show or hide each calendar](/features/header-toolbar#showing-hiding-calendars) from a menu or as color chips; and [refresh](/features/header-toolbar#refreshing-the-events) now. Each device remembers its layout and hidden calendars until the card is edited, and `reset: true` adds a button that [puts a shared screen back](/features/header-toolbar#resetting-the-card) in one press
- 📏 **A Different Number of Days in Each Layout**: `days_to_show` can be set in `list:`, `column:` or `time_grid:`, so a card can look two weeks ahead as a list and show this week on the grid, and [switching still loads nothing](/features/layouts#showing-a-different-number-of-days-in-each-layout)
- 👆 **Add, Open, Change & Delete Events**: the toolbar's [add button](/features/actions#add-event-button) opens Home Assistant's own new-event dialog, and [`event_tap_action: details`](/features/actions#tapping-an-event) opens a tapped event with its full description, offering Edit and Delete wherever the calendar's integration allows them. `allow_event_edit: false` and `allow_event_delete: false` take them away on a wall tablet
- 📍 **Today on a Tile, Now in Green**: today's day number sits on a [soft tile](/features/layout-appearance#today-indicator) in your theme's color by default, and in list and column view an event under way gets a [filled clock and "Now ·"](/features/event-content#the-now-indicator) in green. `today_indicator: false` and `show_now_indicator: false` bring back the v4 look
- 🎨 **Your Theme's Accent**: calendars without a color of their own, the today tile, week-number pills and week separators [follow your theme's primary color](/features/layout-appearance#visual-styling-colors) instead of a fixed blue, and the accent bar beside each event has rounded ends in every view
- 📅 **Today, Even When It Is Empty**: [`show_empty_today`](/features/event-content#showing-today-when-it-is-empty) keeps today's row, reading "No events", while the other empty days stay hidden
- ↕️ **Room Between Events**: [`event_gap`](/features/layout-appearance#gaps-between-events) holds each event of a day apart from the next in list and column view, each with its own accent bar
- 🎛️ **Edit the Layout You Mean**: [Card Displays and Editing Settings For](/features/editor#options-for-the-selected-view) separate the card's layout from the workspace you configure. All Layouts edits shared values; List, Columns, and Grid write their own blocks. Controls show effective values and individual resets. An editor transition to Grid preserves authored shared choices, including after reopening; fresh Grid defaults are not saved
- ↔️ **Scrolling Long Titles**: [`scroll_long_titles`](/features/event-content#scrolling-long-titles) keeps a too-wide title on one line and scrolls it sideways, when and only when it actually overflows. Visible titles travel at one steady pace and set off together rather than each running as its own ticker, it respects the system reduce-motion setting, and it replaces `title_max_lines` while it is on
- 🖍️ **Event Text in Each Calendar's Color**: Write `accent` into [`event_color`, `time_color`, `location_color`, `description_color` or `progress_bar_color`](/features/event-content#event-text-in-calendar-colors) and that field follows the calendar its event came from. The five stay independent, so `time_color: accent` tints only the time. Grid starts all five at `accent`; list and column accept it but leave it off
- 🌍 **Weekends That Match Where You Live**: the card answered Saturday and Sunday for everybody, which is wrong in Israel and much of the Arab world, in Iran, and in India. The [country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only) decides it now, whatever language Home Assistant runs in, with the language standing in only when no country is set. Weekend colors, the `days_of_week` filter and Grid's [weekend shading](/features/grid-view#shading-the-weekend) all agree. Nothing changes for a Saturday–Sunday household with its country set
- 🌗 **Set How Faded Finished Events Look**: [`past_event_opacity`](/features/event-content#past-events-display) replaces the fixed 60% dimming with anything from 0 to 100, and takes a value per view — `100` keeps finished events at full strength, which a calendar kept as a log has wanted for a while, and `0` makes them transparent without removing the row
- 📆 **Per-Calendar Splitting in Column View**: a calendar's own [`split_multiday_events`](/features/core-settings#available-options-for-entity-configuration-objects) now applies in column view and wins over the card-wide choice, so a Column card that already sets it to `false` on a calendar shows that calendar's multi-day events once instead of in every column they cover
- 📚 **Example Stories**: [six complete cards](/reference/examples), each built for a real place in a home and the question it answers there: a [family's wall tablet](/guide/family-calendar), a [hallway agenda](/guide/one-calendar-many-purposes), a [now-and-next tile](/guide/now-and-next), [today and tomorrow by the hour](/guide/family-calendar#today-tomorrow-by-the-hour), [birthdays and holidays](/guide/birthdays-and-holidays) and [bin day](/guide/bin-day). Each gives you its YAML to copy and says what each part adds
- ⚡ **Your Events the Moment the Dashboard Opens**: the card draws the events it last loaded straight away and checks with Home Assistant in the background, asks every calendar at once, and [names a calendar that fails to load](/features/performance#when-a-calendar-fails-to-load) at the bottom of the card while keeping its last events. `refresh_on_navigate` now refetches whenever the card appears, as it always said it would
- 🌐 **Korean**: the card's 36th language, with the visual editor in part
- ⚠️ **Breaking**: the accent bar is now [`.event-accent-bar`](/features/theming), an element of its own, so a card-mod rule setting `border-left` on `.event` no longer reaches it
- 🐛 **Refreshes on Time**: the card refreshed at twice its `refresh_interval`, so the default 30 minutes behaved as an hour, and a calendar that never answered could stop it refreshing altogether
- 🐛 **Empty Days Say Something True**: the default message dropped "upcoming" in every language, because a day already behind you is not waiting for anything — and a finished day's notice now fades along with the events around it instead of sitting bright among them
- 🐛 **A Limited Weather Line Stayed Whole**: setting `weather → event → max_lines` pushed the condition onto a row of its own, so a line meant to read `28° · Cloudy` showed `28°` above `· Cloudy` at any width in column view. It clamps without breaking the line now
- 🐛 **Sizes That Hold the Layout**: a space before the unit, as in `today_indicator_size: 6 px`, blew icons up to 300px and could give the date column half the card, and a relative font size such as `1.5em` was applied twice to titles and countdowns. Sizes are repaired or fall back to their default now, and every valid font size means what it says
- 🐛 **A Reminder Shows Its Time Once**: an event that starts and ends at the same moment read `9:41 - 9:41`. It reads `9:41` now
- 🐛 **A Card With No Actions Behaved Like a Button**: with `tap_action` and `hold_action` both at their `none` default, the card still showed a hand cursor and ripple, took keyboard focus, and dispatched the empty action on every tap, Enter and Space. Those affordances now appear only when an action is configured
- 🐛 **A Second Finger Could Steal a Hold**: a second touch took over an active hold, so releasing it could trigger an action begun with the first finger, and a hold disc already drawn could stay on the dashboard until the page was reloaded
- 🐛 **A Card Off Screen Could Start Itself Again**: switching dashboard tabs disconnects a card without destroying it. Disconnecting stopped its refresh timer and title template, but a configuration change or a queued repaint arriving afterwards restarted them on the detached card, with nothing left to stop them
- 🐛 **Back on iOS 15 and 16**: v5.0.1 stops the card from crashing the Home Assistant app on iOS and iPadOS 16, where the colors of the today tile, the all-day badges and accent-colored text took Safari down, and lets it load again on iOS 15. The [installation guide](/guide/installation#browser-support) now says which iPhones and iPads can run it
- 🌍 **Serbian**: v5.0.1 adds Serbian, in Cyrillic and Latin script, with dates, relative times and weather conditions in the script Home Assistant uses

## v4.2

- 🧑 **A Shared Event Shows Every Calendar's Label**: With duplicates filtered, an event two calendars hold kept one row and one label — so a lunch you and your partner both have showed one of you. The row now draws [the label of every calendar it came from](/features/filtering#labeling-coloring-shared-events), both faces instead of one, with identical labels drawn once. Colors are unchanged, and nothing changes unless you both filter duplicates and label your calendars
- 🎨 **A Color for Events Two Calendars Share**: [`duplicate_accent_color`](/features/filtering#labeling-coloring-shared-events) accents every merged event in a color of its own, so joint events are findable at a glance while the labels say who each of the others belongs to. Only fires across different calendars, and unset it changes nothing
- 🐛 **Countdowns No Longer Skip Calendar Days**: Timed events on consecutive dates could read "in 2 days" and "in 4 days." [Countdowns now follow local calendar dates](/features/event-content#countdown-display): localized "tomorrow" for the next date, date-based relative wording thereafter, and clock units only for starts later today. Distant dates retain the previous natural month/year wording. Existing countdown-enabled cards use this automatically, including all-day and split multi-day rows
- 🐛 **A Blocklist No Longer Disappears Behind an Allowlist**: [Both filters now apply](/features/filtering#filtering-by-event-name), so an event must match the allowlist and escape the blocklist. An invalid pattern no longer disables the other filter. Existing cards using both may show fewer events after upgrading; clearing the blocklist restores the previous result

## v4.1

- 🏷️ **All-Day Events, as a Pill**: [`allday_badge`](/features/event-content#the-all-day-badge) draws a rounded pill in the calendar's own color — around the event title, the way Google and Apple Calendar do, or beside the clock in place of _All day_. `allday_badge_style` offers four shapes, and `allday_badge_color` draws them in each calendar's own color, the row's own text color, or one you name
- 🎨 **Follow Home Assistant's Calendar Colors and Icons**: Set `accent_color` to `home-assistant` and each calendar takes [the color Home Assistant holds for it](/features/core-settings). Set its `label` the same way for [that calendar's icon](/features/core-settings#following-the-icon-from-home-assistant), so changing either in Home Assistant changes it here
- 🧑 **A Person's Photo in Front of Their Calendar**: Set a calendar's `label` to a person entity ID and the card shows [that person's picture](/features/core-settings#showing-a-persons-picture) — faces instead of words on a household dashboard, with a person picker in the editor
- 🗂️ **Split One Calendar by Event Type**: [`event_type`](/features/core-settings) takes `all`, `timed` or `all_day`, card-wide or per calendar — list one calendar twice, once each way, for a color on each, and [**Duplicate** in the editor](/features/editor#per-calendar-panels-actions) builds it for you
- ⚙️ **Clearer Editor Layout**: The panels deciding what the card shows now group their settings under sub-headings, and both order them the same way
- 🗑️ **All-Day Events That Clear During the Day**: [`allday_expires_at`](/features/filtering#retiring-all-day-events-during-the-day) moves the moment one calendar's all-day events count as past earlier into the final day, so a bin emptied this morning stops sitting on the card until midnight
- 🐛 **Finished All-Day Events Stayed on the Card**: with past events hidden, an all-day event that had already ended kept its row on any card whose window reached backwards, while timed events beside it were correctly gone
- 📅 **A Calendar on Weekdays Only**: [`days_of_week`](/features/filtering#showing-a-calendar-on-weekdays-only) takes `weekdays` or `weekends` for a single calendar, judged on the day each row lands on, while every other calendar keeps its weekend
- 🎂 **Ages on Birthdays, Counts on Anniversaries**: Write `YEAR=1976` in a birthday event's description and the card appends the age to the title — [nothing to configure](/features/event-content#birthday-ages-anniversary-counts), and it stays right every year
- 💬 **Teams Meetings Get the Teams Icon**: online meetings show [the Teams logo in place of the map pin](/features/event-content#the-location-icon) automatically, in any language Teams writes them in, and the per-calendar `location_icon` names a different icon for any calendar
- 🔍 **Filter on the Location or Description**: [`filter_field`](/features/filtering#matching-the-location-or-description-instead) points `blocklist` and `allowlist` at an event's location or description instead of its title, so a Zoom URL in a location field can finally be filtered on
- 🔤 **A Today Indicator That Can Be Words**: [`today_indicator`](/features/layout-appearance#today-indicator) takes any text, so today can be marked `KW 34` or `Sprint 12` rather than a dot — raise `today_indicator_size` when you do, since it ships at `6px`
- ✏️ **Rewrite What an Event Says**: [`replace_pattern`, `replace_with` and `replace_field`](/features/filtering#text-replacement) rewrite one field of a calendar's events as the card draws them, leaving the calendar untouched — strip a `Birthday of ` prefix, or show `Busy` in place of every title

## v4.0

- 🗓️ **Column View**: Lay the days [side by side, one column each](/features/column-view), instead of stacking them — the same agenda, rotated, with its own per-view overrides and a responsive fallback to the list layout
- ⚙️ **Rebuilt Visual Editor**: Nine panels built on Home Assistant's own form components, with a [search box that finds any setting by name or YAML key](/features/editor#search-customized-only), a customized-only filter, per-calendar settings, and [per-view exceptions](/features/editor#view-exceptions)
- ⚡ **41% Smaller to Download**: The editor moved into a file the card fetches only when you open it, taking it and all its translations off the path every dashboard pays for
- ⚡ **Fewer Round-Trips on Every Page Load**: One card load asked Home Assistant for the same events up to four times; requests are now deduplicated, and two display-only switches no longer discard a valid cache entry
- 🌍 **Eleven Editor Languages**: Nine newly translated in full — German, Estonian, Italian, Latvian, Lithuanian, Norwegian Bokmål, Polish, Slovak and Swedish — alongside US and British English, with per-string fallback so a partial translation still renders
- 📏 **Per-Field Line Limits**: Cap the lines used by a title, time or location with [`title_max_lines`, `time_max_lines` and `location_max_lines`](/features/event-content#limiting-lines-per-field)
- 🌦️ **Weather in Column View**: A row of its own beneath the time, optionally [stating the condition in words](/features/weather#weather-in-the-column-layout) in your language
- 🐛 **Dates, Clocks and Week Numbers**: [Week numbers](/features/layout-appearance#week-numbers-visual-separators) were wrong for one date in seven outside UTC, the clock format disagreed with Home Assistant's own locale data for 33 of its 64 languages, and `first_day_of_week: system` returned Monday to everyone
- 🩺 **Diagnosable Released Builds**: Turn the card's full logging back on from the browser console when [reporting a bug](/contributing#reporting-a-bug)
- ⚠️ **Breaking**: Manual installs now copy [two files](/guide/installation#manual-installation), `event_icon_vertical_alignment` defaults to `top`, and weather badges are styled through [custom properties](/features/theming#weather-custom-properties) instead of inline styles

## v3.6

- 📚 **A Documentation Site**: The full manual moved to its own searchable site — a page per feature, a [complete configuration reference](/reference/configuration) listing every option with its type and default, and [ready-made examples](/reference/examples). The README is now a landing page that points at it
- 🐛 **One Stray Line of YAML Broke the Card**: A bare `-` left in the `entities:` list parses to null, which threw before the card rendered and replaced the whole calendar with a red error box; malformed entries are now discarded
- 🐛 **Per-Calendar Settings Applied Late**: Editing a per-calendar label, colour or toggle did nothing until the cache expired, because the cache key described only what had been fetched. The raw calendar payload is now cached and reprocessed on every read
- 🐛 **Titles Ellipsised When Nothing Was Truncated**: Event titles gained a trailing `…` at certain widths despite losing no characters, and ate real ones at narrower widths
- 🐛 **Words Clipped Mid-Character**: Description, location and time rows could shrink below their own longest word and cut it mid-glyph with no ellipsis to signal it; long words now wrap
- 🐛 **Multi-Day Countdowns Disagreed Row to Row**: Each row of a [split multi-day event](/features/multi-day-events) counted differently, reading `in 3 days / in 5 days / in 6 days / in 6 days`; every row now counts whole calendar days to its own date
- 🐛 **Silently Ignored Options**: The five options removed in v3.0.0 were dropped without comment for anyone configuring in YAML, and are now reported in the console alongside the option that replaces them

## v3.5

- 🫥 **Empty State Control**: [Remove the card entirely](/features/event-content#calendar-events-display) when there are no upcoming events, or replace "No upcoming events" with [your own wording](/features/event-content#custom-empty-day-text)
- 📅 **Flexible Start Dates**: [Anchor the view to the week or a weekday](/features/start-date-offset#start-date-configuration) with `start_of_week`, `saturday`, and composable offsets like `start_of_week+7`
- 🏷️ **Templated Titles**: Render the card title from a [Home Assistant template](/features/title-templates), updating live from sensors or the current date
- 🔎 **Suggested in the Card Picker**: Home Assistant 2026.6+ offers the card under **Community** when you [add a card by entity](/guide/usage#adding-the-card-to-your-dashboard) and pick a calendar
- 🐛 **Card Title Sizing**: Titles rendered as plain body text after Home Assistant dropped the Polymer font variables; they are back at their intended size and weight
- 🐛 **Failed Calendars No Longer Look Empty**: An unreachable calendar now shows an error instead of claiming there are no events — which could silently hide the card

## v3.4

- ⏳ **All-Day Countdown Control**: Hide countdowns on all-day events while keeping them on timed ones with [`show_countdown_allday`](/features/event-content#countdown-display)
- 🌤️ **Weather Across the Full Range**: Timed events beyond Home Assistant's hourly forecast horizon now [fall back to the daily forecast](/features/weather#weather-configuration-options) instead of showing nothing
- 🧭 **Compact Mode Guidance**: The visual editor warns about compact configurations that silently do nothing
- 🐛 **All-Day Countdowns Off By One**: Now measured in whole calendar days instead of from the current instant
- 🐛 **Cleared Number Fields**: Emptying a numeric field in the editor no longer blanks the card
- ⚡ **Faster Rendering**: Color resolution is cached, removing hundreds of forced layouts per refresh on large calendars

## v3.3

- 🌍 **Two New Languages**: British English and Latvian (35 total), with editor translations for Italian, British English, and Latvian (11 total)
- 🐛 **HA 2026.5+ Visual Editor**: Restored the text input fields, which vanished entirely after Home Assistant removed `ha-textfield`
- 🐛 **`event_color` Fix**: No longer ignored when no per-entity color is configured
- 🐛 **Catalan & Romanian Relative Times**: Fixed silently falling back to English

## v3.2

- 📝 **Event Description Display**: Show event descriptions with [configurable line clamping](/features/event-content#event-description-display), HTML stripping, and full styling control
- 🌤️ **UV Index in Weather**: Display [UV index in weather forecasts](/features/weather#weather-configuration-options) with configurable visibility threshold
- 🎨 **Event Icon Alignment**: Control the [vertical alignment of event icons](/features/layout-appearance#spacing-alignment) for time, location and description rows
- 🏷️ **Label Icon Color**: Customize [label icon colors](/features/core-settings#entity-configuration) per entity with `label_icon_color`
- ↔️ **RTL Support**: Full right-to-left support for event borders and accent lines
- 🔄 **Improved Loading UX**: Events stay visible during refresh; a subtle spinner replaces the full-screen loading state
- 🌍 **Three New Languages**: Estonian, Lithuanian, and Turkish (33 at the time), with editor translations for Polish, Estonian, and Lithuanian
- 🐛 **HA 2026.3+ Compatibility**: Migrated editor dropdowns to the new WebAwesome API
- 🐛 **Weather WebSocket Leak**: Subscriptions are now cleaned up instead of accumulating

## v3.1

- 🌍 **Four New Translations**: Bulgarian interface, plus Norwegian Bokmål, German, and Swedish editor translations
- 🎨 **Tomorrow CSS Class**: New `tomorrow` HTML class for [card-mod styling](/features/theming#card-mod-examples) of tomorrow's events
- 🐛 **Zero Temperature Fix**: `0°` no longer disappeared from the weather low temperature
- 🐛 **Grid Layout Fix**: Resolved card overflow when `grid_options.rows` is set

## v3.0

- ⚙️ **Visual Configuration Editor**: New [visual editor](/features/editor) for easy, guided configuration, with smart validation and auto-upgrade of deprecated settings
- 🌦️ **Weather Integration**: Display [weather forecasts](/features/weather) alongside your events
- 🕒 **Improved Time Format Detection**: Automatically detects and respects all Home Assistant time format settings (12h, 24h, language-based, and system-based)
- ⚠️ **Breaking Changes**: Parameter renames: `vertical_line_color` → `accent_color`, `max_events_to_show` → `compact_events_to_show`, `horizontal_line_width` → `day_separator_width`, `horizontal_line_color` → `day_separator_color`

## v2.4

- 🌟 **Today Indicator**: Highlight today with a [customizable dot, pulse, glow effect, emoji, or custom icon](/features/layout-appearance#today-indicator)
- 🎨 **Today's Date Styling**: Customize the [appearance of today's date](/features/layout-appearance#date-column-customization) with dedicated color options (`today_weekday_color`, `today_day_color`, `today_month_color`)
- 🚦 **Event Progress Bars**: Visualise how far a running event has progressed with optional [progress bars](/features/event-content#progress-bar-display)
- ✂️ **Split Multi-Day Events**: Display [multi-day events on every day they cover](/features/multi-day-events#split-multi-day-events)
- 🧠 **Enhanced Compact Mode Controls**: More precise control over [what appears in compact vs expanded mode](/features/list-view#compact-mode-event-limits)

## v2.3

- ⏳ **Countdown Display**: [Show how much time remains](/features/event-content#countdown-display) until an event starts with `show_countdown`
- 🌅 **Weekend Day Styling**: [Style weekend days](/features/event-content#weekend-day-styling) differently with dedicated color options
- 📆 **Relative Date Offsets**: Define a [floating start date](/features/start-date-offset#dynamic-start-date-with-relative-offsets) relative to the current day instead of a fixed date
- 🔤 **Automatic Hyphenation**: Long compound words wrap more elegantly, especially in German
- 🐛 **Blank Cards After Updates**: Version-aware cache keys stop incompatible cached data from blanking the card after a HACS update

## v2.2

- ⚙️ **Advanced Event Filtering**: Include or exclude specific events with [`blocklist` and `allowlist` patterns](/features/filtering#filtering-by-event-name) per entity
- 🔄 **Filter Duplicate Events**: [Remove redundant events](/features/filtering#filtering-duplicate-events) that appear in multiple calendars
- 🌍 **Smart Country Filtering**: Precise control over [country name display in locations](/features/event-content#time-location-information)
- 🏷️ **Enhanced Calendar Labels**: Beyond emojis and text, labels can now use [Material Design icons and custom images](/features/core-settings#entity-configuration)
- 🎨 **Customizable Empty Day Styling**: Control how [empty days appear](/features/event-content#calendar-events-display) with `empty_day_color`

## v2.1

- 📅 **Week Numbers & Visual Separators**: Better visual organization with [week number pills and customizable separators](/features/layout-appearance#week-numbers-visual-separators)
- 📊 **Per-Calendar Event Limits**: Control how many events appear from [each calendar separately](/features/list-view#entity-level-vs-global-event-limits)
- 📏 **Fixed Height Control**: Set an [exact card height](/features/layout-appearance#card-dimensions-scrolling) with improved scrolling behavior

## v2.0

- 🏗️ **Complete Rewrite**: A new rendering engine built on the standard `ha-card` structure, so [card-mod and custom themes](/features/theming#theming-card-mod) work exactly as they do on Home Assistant's built-in cards
- 🌈 **Custom Styling Per Calendar**: Add [accent colors and opaque backgrounds](/features/layout-appearance#visual-styling-colors) to create visual hierarchy
- 🏷️ **Calendar Labels**: Add [emoji or text identifiers](/features/core-settings#entity-configuration) for each calendar source
- 🔧 **Advanced Display Controls**: [Per-calendar time and location settings](/features/event-content#time-location-information)
- 📆 **Custom Start Date**: View calendars from [any date](/features/start-date-offset#start-date-configuration), not just today
- 📱 **Maximum Height with Scrolling**: Set a [maximum card size](/features/layout-appearance#card-dimensions-scrolling) with scrollable content
- ⚠️ **Breaking Changes**: `row_spacing` → `day_spacing`, and `time_location_icon_size` split into `time_icon_size` and `location_icon_size`

## v1.2

- 🌍 **Multi-Language Support**: Grew from 2 languages to 24 over this release line, driven almost entirely by community contributions
- 📅 **Language-Aware Date Formats**: Dates follow each language's convention — `17. Mar` in German, `Mar 17` in English, `17 Mar` in most others
- 🐛 **Event Limits Fixed**: `max_events_to_show` now limits individual events across all days rather than dropping whole days
- 🐛 **12-Hour Format on Multi-Day Events**: `time_24h: false` is now honoured by multi-day events too

## v1.1

- 🌐 **Automatic Language Detection**: The card follows your Home Assistant system language, falling back to English — no `language` option required
- 🗓️ **Ongoing Multi-Day Events**: Events that started before today now appear on every day they are active, with "Ends Today" and "Ends Tomorrow" labels

## v1.0

- 🎉 **First Public Release**: A performance-focused calendar card for Home Assistant, designed along Material Design principles
- 📆 **Multi-Calendar Support**: Display several calendars in a single card, each with its own color
- 🔄 **Compact & Expandable Views**: Toggle between a space-efficient summary and the full list
- ⚡ **Built for Performance**: Smart caching, progressive rendering, and minimal API calls from the very first release
- 🐛 **All-Day Events West of UTC**: All-day events displayed on the wrong day for users in western timezones
