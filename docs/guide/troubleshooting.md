# Something Isn't Right

Troubleshooting for the usual cases: an option that does nothing, a card that shows less than you expect, somebody who sees
too much or too little, and how to report a bug.

## 🤷 An Option Does Nothing

1. **Open the card in the [visual editor](/features/editor).** If a line can't work where it stands, or its name has a typo,
   the overview says so under [Options the Card Ignores](/features/editor#options-the-card-ignores).
2. **Does this layout read it?** A setting for another layout, or another way to draw it, has no effect. The page of each
   [layout](/features/layouts) lists what it doesn't read.
3. **Does the layout have a value of its own?** A line in `month:` or `time_grid:` wins over one at the top. See
   [Per-View Options](/features/layouts#per-view-options).
4. **Does your card have `config_version: 8`?** Without it, the card may read your YAML as an older version did. See
   [Why Every Card Says 8](/reference/configuration#why-every-card-says-8).
5. **Did the browser load the new version?** After an update, reload the page and clear its cache. In the app, close it and
   open it again.

## 🔍 The Card Shows Less Than Expected

| What is missing                       | Look here                                                                                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| One person's or one calendar's events | The [calendar filter](/features/header-toolbar#showing-hiding-calendars): somebody may have hidden them on this device                         |
| A few events                          | The calendar's [filters](/features/filtering#event-filtering), or [duplicates](/features/filtering#filtering-duplicate-events)                 |
| What was earlier today or this week   | [Past events](/features/event-content#past-events-display), which a List and Day Cards leave out                                               |
| Days, on a phone or in a narrow place | [Grid](/features/grid-view#fitting-narrow-cards) and [Day Cards](/features/column-view#showing-fewer-columns-on-narrow-cards) show fewer there |
| Events further down a List            | [Compact mode](/features/list-view#compact-mode-event-limits), which shows them once the card is expanded                                      |
| Events early or late in the day       | [The hours Grid shows](/features/grid-view#choosing-the-hours-the-card-shows)                                                                  |
| Appointments in Year                  | Year draws [what takes a day or longer](/features/year-view)                                                                                   |
| An all-day event the calendar has     | Its end. Without a valid one, the card leaves it out                                                                                           |
| Everything from one calendar          | A line such as "Couldn't load: Ben". See [When a Calendar Fails to Load](/features/performance#when-a-calendar-fails-to-load)                  |

To bring a device back to how you set the card up, press its
[reset button](/features/header-toolbar#resetting-the-card).

## 👥 When Somebody Should Not See a Calendar

- **Your partner, a child or a guest shouldn't see a calendar on this card:** give its profile
  [Who Sees It](/features/people#who-sees-a-profile).
- **They may see that you are busy, but not why:** make it
  [private](/features/core-settings#keeping-a-calendar-private).
- **They must not be able to read it at all:** the card can't do that. Everybody with a login can open the calendar in
  Home Assistant, so keep it out of there.
- **They see another layout or other calendars than you:**
  [each device remembers](/features/header-toolbar#what-each-device-remembers) what was chosen on it.

## 🕰️ Changes or Times Are Off

- **A new event takes long to appear:** how soon it does [depends on the calendar](/features/performance#live-updates).
- **All times are off by some hours:** the card goes by
  [the time zone in your profile](/features/start-date-offset#which-time-zone-the-card-uses).
- **The forecast is old or missing:** see [When the Forecast Stops Updating](/features/weather#when-the-forecast-stops-updating).
- **The card looks different since an update:** [Upgrading & Going Back](/guide/upgrading) lists each change and the line
  that undoes it.

## 🐞 Reporting a Bug

If none of this helps, [report it](/contributing#reporting-a-bug), with your YAML and what the browser's console says.
