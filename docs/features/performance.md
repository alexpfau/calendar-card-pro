# Performance & Caching

Calendar Card Pro keeps the events it loads in your browser and draws them the moment a
dashboard opens. On Home Assistant 2026.5 or later, Home Assistant then tells it of every change
to its calendars, so it never polls; on older versions it asks again whenever its events are due
for a refresh.

```yaml
# Cache and refresh options
refresh_interval: 30 # Minutes between refreshes
refresh_on_navigate: true # Load again in the background when the card appears
```

## 📡 Live Updates

On Home Assistant 2026.5 or later, an event added, moved or deleted anywhere, on the card, in
Home Assistant, on a phone or in the calendar's own app, appears on every open dashboard as soon
as Home Assistant knows of it, with no refresh in between. The card subscribes to each calendar
it shows, and Home Assistant sends that calendar's events again whenever they change.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_live_updates.mp4#t=0.001" width="800" height="509" loop muted playsinline controls preload="auto" aria-label="Two screens side by side, a phone with a two-day list on the left and a tablet with a four-day grid on the right: a finger taps the add button on the phone, types Vet visit and adds it on Anna's calendar for Wednesday from 14:00 to 15:00, and the grid shows it a moment later without being touched; then the phone deletes it, and it leaves the grid too"></video><br>

The phone adds Vet visit to Anna's calendar, and the tablet shows it a moment later without being touched; when the phone deletes it, it goes from both.

How soon Home Assistant knows depends on the calendar's integration:

| Calendar                                               | A change appears                                 |
| ------------------------------------------------------ | ------------------------------------------------ |
| Local calendars, and those an integration keeps itself | within seconds                                   |
| Google Calendar, CalDAV                                | at the integration's next sync, every 15 minutes |
| Remote calendars (an iCal address)                     | at the integration's next refresh, once a day    |

- **No polling while live.** `refresh_interval` applies only where live updates are not
  available: on Home Assistant before 2026.5, and for a calendar whose integration could not
  read its events, until it can again.
- **After an integration reload.** Reloading a calendar's integration, changing its options or
  signing in to the calendar again replaces the calendar in Home Assistant, and its updates stop
  until the card subscribes again: within 30 seconds for a card on screen, and when it comes back
  for one that was not, as while you were in Home Assistant's settings.

::: details Older Home Assistant & Several Cards

- On Home Assistant before 2026.5 the card asks again at most every 30 minutes whether it can
  subscribe, in case Home Assistant was only starting up.
- Cards on one page showing the same calendar over the same dates share its updates, so a second
  card costs Home Assistant nothing more.

How the subscriptions work, and what they cost Home Assistant, is described for contributors
under [Live Updates](/architecture-data#live-updates).
:::

## ⚡ Loading & Refreshing

- **Cached events first.** When the card appears, on a page load, when you open a
  dashboard or when you switch back to a dashboard view, it draws the events it last loaded, up to
  24 hours old, without waiting for Home Assistant.
- **A background refetch on appearing.** With `refresh_on_navigate` on, which is the
  default, the card then loads its events again and swaps in the answer, unless its data
  is less than 5 seconds old or a calendar is failing to load and waiting for its next
  retry. Where another card on the page already receives a calendar's
  [live updates](#live-updates), the answer comes from those and asks Home Assistant for
  nothing. Turn it off to keep using the cached events until they are due; a load that found no
  events at all is due again after 15 seconds.
- **Where live updates are not available, a refresh every `refresh_interval` minutes**,
  counted from when the data was loaded.
  Cards showing the same calendars over the same dates share one cache, so one card's
  refresh serves the others.
- **All calendars at once.** Every calendar is requested in parallel, so a load takes as
  long as the slowest calendar rather than the sum of all of them. When the card has nothing
  to draw yet, on its first load or on dates it has not shown before, such as a month you page
  to, it draws each calendar as it answers, so one slow calendar no longer holds back the rest. A card already showing
  saved events for those dates keeps them until every calendar has answered. While it loads dates
  it has nothing drawn for, a calendar that has not answered after 2 seconds is named in a quiet
  line at the bottom of the card, such as "Still loading: Ben", until it answers or
  [fails to load](#when-a-calendar-fails-to-load).
- **At once after a change made on the card.** Adding, editing or deleting an event through
  the card's [event popover](/features/actions#the-event-popover) refetches straight
  away, on that card and on every other Calendar Card Pro card on the page that shows the
  changed calendar. A card that is not on the page, on
  another view or dashboard, loads the changed calendar again the next time it appears, even
  with `refresh_on_navigate` off, and so does the card itself after a reload.
- **Just after midnight.** A card whose dates move with today, with no `start_date` or a
  [relative one](/features/start-date-offset), loads the new day's events just after midnight
  rather than at its next refresh.
- **When you ask.** The toolbar's [refresh button](/features/header-toolbar#refreshing-the-events),
  or a [`refresh` tap or hold action](/features/actions#refreshing-from-a-tap-or-hold), asks Home
  Assistant for every calendar now, however recent the events the card holds.

```yaml
# A wall tablet that should not refetch every time its dashboard is opened
refresh_interval: 15
refresh_on_navigate: false
```

### What the Card Keeps

The card keeps three sets of events, each for its own purpose, and each device remembers the
choices made on its toolbar:

- **The events it last loaded,** up to 24 hours old, in the browser's storage. They are what the
  card draws the moment it appears, and what it keeps showing for a calendar that
  [fails to load](#when-a-calendar-fails-to-load).
- **Pages the [date navigation](/features/header-toolbar#paging-through-dates) reaches,** in
  memory only. Each is loaded the first time it is shown and kept, shared by the cards on the
  page, for the 16 most recent pages while the dashboard is open. Paging back to a recent page is
  instant and an older one is loaded again. None is written to the browser's storage, so a tablet
  paging all week leaves nothing behind.
- **Two years for [search](/features/header-toolbar#searching-the-card),** in memory only,
  for that card while the dashboard is open; see [How Search Loads](#how-search-loads).
- **The layout and the hidden calendars a device chose,** with the
  [layout switcher](/features/header-toolbar#switching-between-layouts) and the
  [calendar filter](/features/header-toolbar#showing-hiding-calendars), in the browser's
  storage, for that card, also after an edit; see
  [What Each Device Remembers](/features/header-toolbar#what-each-device-remembers). Two cards with
  identical configurations share them. Nothing is stored until someone chooses something. From then on
  the browser also keeps short fingerprints of how the cards on a dashboard are set up, to know a card
  again after an edit; no name, no action and no condition can be read from them. It keeps at most 100
  cards and drops the ones not seen for longest first. A browser that refuses storage keeps the
  choices only while the page stays open.
- **What v7.3 noted for the upgrade** is read once and removed.

### How Search Loads

The first time the toolbar's search panel opens, the card loads each of its calendars' events
over the whole two years and keeps them in memory for that card. Typing asks for nothing more.

Later openings search the same events until one of the card's calendars changes, the card's
`refresh_interval` has passed or a new day has begun, and then load them again. A change while
the panel is open loads them again at once, keeping what you typed and the result you were on
wherever it is still there.

How long the first load takes depends on the integration:

- **Local Calendar and Remote Calendar** answer from memory, quickly.
- **Google Calendar** answers from its own copy of the calendar, which holds only about 90 days
  of past events that do not repeat, so older ones may be missing from the results. A Google
  calendar set up with a search filter, or with free/busy access only, asks Google each time
  instead.
- **CalDAV** asks its server each time the card loads the two years, and the server expands
  recurring events over all of them: the one case where the first results can take a while.

## 🖥️ Redrawing

The card redraws only when something it shows has changed: one of its calendars' events, a
label's person or entity, its weather entity, or your language, theme or Home Assistant
settings. A light switching in another room costs it nothing.

Some of what the card shows changes with time alone, and it redraws for that on its own:

- when an event starts or ends, and when `allday_expires_at` retires an all-day event;
- once a minute while a countdown to something later today, or a progress bar, is on screen;
- just after midnight, which moves the mark of today, even on a card whose dates are fixed.

## ⚠️ When a Calendar Fails to Load

A calendar can fail to load because its integration returns an error, because Home
Assistant is restarting, or because it does not answer within 30 seconds in all, its wait for a
first [live update](#live-updates) included. The card then:

- names it in a line at the bottom of the card, such as "Couldn't load: Ben", by its
  [`name`](/features/core-settings#naming-a-calendar-in-the-card) on the card, else its name
  in Home Assistant, else its entity id. Where Home Assistant does not know the calendar at
  all, the entity id stays in the line, after the name if it has one, as in "Couldn't load:
  Ben (calendar.bne)";
- puts a **Retry** button beside the name, which asks for the events again at once. Each calendar
  that failed has a line of its own; where none of the card's calendars loaded, as while Home
  Assistant restarts, one line names them all;
- in List and Column view with [lanes](/features/lanes), says so in the calendar's own lane instead:
  "Unavailable · Retry" beside its name. The lane's place in each day is shaded while nothing is
  known of it, and its to-dos stay. A lane that another calendar still fills keeps the line at the
  bottom, and so does one named after somebody other than the calendar's profile;
- keeps showing that calendar's last loaded events, for up to 24 hours;
- draws the days of the calendars that did answer, empty ones included. No day reads as free
  meanwhile: an empty one says "No events from the calendars that loaded", in place of your own
  `empty_day_text` too, and a day of Month's grid is not announced as empty. Where no calendar answered, or only one the
  [calendar filter](/features/header-toolbar#showing-hiding-calendars) hides, the card shows the
  line alone, unless the days would still show an event it kept: one that has not ended yet, one
  that has where past events are shown, as Grid and Month show them by default, or one only
  unfolding the card shows. Days holding a [to-do](/features/todos#on-calendar-days) are drawn
  beside the line too, since the card's to-do lists load apart from its calendars. Where the days
  stay visible though no shown calendar answered, their dates and controls do so without any
  notice on an empty one;
- lets no one change or delete those events, which may be a day out of date, and never
  preselects that calendar for a [new event](/features/actions#add-event-button) (see
  [Editing & Deleting Events](/features/actions#when-the-card-leaves-them-out));
- tries again after 1 minute, then after 2, 4, 8 and so on, up to `refresh_interval`.

A calendar that has never loaded, for example because of a typo in its entity id, is named
straight away. A calendar hidden with the toolbar's
[calendar filter](/features/header-toolbar#showing-hiding-calendars) is still loaded, and
still named when it fails. The line uses your theme's error color, and card-mod can style it
through the `.fetch-error` class.

### What to Check

1. **Does Home Assistant know the calendar?** An entity id in parentheses after the calendar's
   name, as in "Ben (calendar.bne)", means it does not. A bare entity id says less: Home
   Assistant may not know the calendar, or know it without a name. Compare the id with the
   calendar's entity in Home Assistant and correct it under the card's `profiles`.
2. **Is the calendar working in Home Assistant?** The card knows only that the calendar failed to
   load, not why. Check the calendar's entity, and its integration under
   **Settings → Devices & services**. If the cause is not shown there, look in
   **Settings → System → Logs** for an error from the integration.
3. **Try again.** Once the calendar works in Home Assistant, the card picks it up at its next
   retry. To try at once, press **Retry** beside its name or the toolbar's
   [refresh button](/features/header-toolbar#refreshing-the-events), or run a
   [`refresh` action](/features/actions#refreshing-from-a-tap-or-hold). After you reload the
   integration, a card on screen also subscribes to [live updates](#live-updates) again within 30
   seconds.

These are the `refresh_interval` and `refresh_on_navigate` options — see [Cache & Refresh in the configuration reference](/reference/configuration#cache-refresh).

For styling the card with card-mod and CSS variables, see [Theming & Card-Mod](/features/theming).
