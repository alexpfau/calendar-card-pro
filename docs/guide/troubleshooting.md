# Something Isn't Right

Troubleshooting for the usual cases: the card looks broken, a setting is not working, events are missing, somebody sees too
much or too little, and how to report a bug.

## 🤷 An Option Does Nothing

A setting that is not working is most often in the wrong place, or for another layout:

1. **Open the card in the [visual editor](/features/editor).** If a line can't work where it stands, or has
   a typo inside a layout's block, the overview says so under
   [Options the Card Ignores](/features/editor#options-the-card-ignores). A typo at the top of your YAML it can't tell, so
   compare the name with the [reference](/reference/configuration).
2. **Does this layout read it?** A setting for another layout, or another way to draw it, has no effect. See
   [What Each Layout Leaves Out](/reference/configuration#what-each-layout-leaves-out).
3. **Does the layout have a value of its own?** A line in `month:` or `time_grid:` wins over one at the top. See
   [Per-View Options](/features/layouts#per-view-options).
4. **Does your card have `config_version: 8`?** Without it, the card may read your YAML as an older version did.
   Don't add the line to an older card to try it: that changes how all of it is read. See
   [Why Every Card Says 8](/reference/configuration#why-every-card-says-8).
5. **Did the browser load the new version?** After an update, reload the page and clear its cache. In the app, close it and
   open it again.

## 🔍 The Card Shows Less Than Expected

Something is missing, though the calendar has it:

| What is missing                       | Look here                                                                                                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One person's or one calendar's events | The [calendar filter](/features/header-toolbar#showing-hiding-calendars): somebody may have hidden them on this device                                         |
| A few events                          | The calendar's [filters](/features/filtering#event-filtering), or [duplicates](/features/filtering#filtering-duplicate-events)                                 |
| What was earlier today or this week   | [Past events](/features/event-content#past-events-display), which a List and Day Cards leave out                                                               |
| Days, on a phone or in a narrow place | [Grid](/features/grid-view#fitting-narrow-cards) and [Day Cards](/features/column-view#showing-fewer-columns-on-narrow-cards) show fewer there                 |
| Events further down a List            | [Compact mode](/features/list-view#compact-mode-event-limits), where a [press can expand](/features/actions#expandable-calendar-card) the card, if you set one |
| Events early or late in the day       | [The hours Grid shows](/features/grid-view#choosing-the-hours-the-card-shows)                                                                                  |
| Appointments in Year                  | Year draws [what takes a day or longer](/features/year-view)                                                                                                   |
| An all-day event the calendar has     | Its end. Without a valid one, the card leaves it out. A timed one stands at its start                                                                          |
| Everything from one calendar          | A line such as "Couldn't load: Ben". See [When a Calendar Fails to Load](/features/performance#when-a-calendar-fails-to-load)                                  |

**Show all** in the calendar filter's menu brings hidden calendars back. For all a device remembers, give the card a
[reset button](/features/header-toolbar#resetting-the-card), which a card doesn't have by itself:

```yaml
toolbar:
  show: true
  reset: true
```

## 👥 When Somebody Should Not See a Calendar

What a card shows can differ from person to person. How much that hides differs too:

- **To hide a calendar from your partner, a child or a guest** on this card, give its profile
  [Who Sees It](/features/people#who-sees-a-profile).
- **They must not be able to read it at all:** the card can't do that. Whoever can open the calendar in
  Home Assistant can read it there, and the browser of each device that shows the card
  [keeps its events](/features/core-settings#keeping-a-calendar-private).
- **If they see another layout or other calendars than you,**
  [each device remembers](/features/header-toolbar#what-each-device-remembers) what was chosen on it.

### Hide Titles From Others

Make the calendar [private](/features/core-settings#keeping-a-calendar-private): they see that you are busy, and not why. You can
[keep your own titles](/features/core-settings#private-for-everyone-but-you).

## 🕰️ Changes or Times Are Off

What is new or old, early or late:

- **A new event takes a long time to appear:** how soon it does [depends on the calendar](/features/performance#live-updates).
- **All times are off by some hours:** the card goes by
  [the time zone in your profile](/features/start-date-offset#which-time-zone-the-card-uses).
- **The forecast is old or missing:** see [When the Forecast Stops Updating](/features/weather#when-the-forecast-stops-updating).
- **The card is broken, or a red box stands in its place:** reload the page and clear its cache first. After a manual
  installation, check that [every file](/guide/installation#manual-installation) is there, all from the same release.
- **The card looks different since an update:** [Upgrading & Going Back](/guide/upgrading) lists each change, and the line
  that undoes it where there is one.

## 🐞 Reporting a Bug

If none of this helps, [report it](/contributing#reporting-a-bug), with your YAML and what the browser's console says.
