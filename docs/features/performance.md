# Performance & Caching

The card shows its events as soon as a dashboard opens, from what it loaded last, and hears of every change from Home
Assistant. There is usually nothing to set.

## 📡 Live Updates

An event added, moved or deleted anywhere, on the card, a phone or in the calendar's own app, shows on every open dashboard as
soon as Home Assistant knows of it.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_live_updates.mp4#t=0.001" width="800" height="509" loop muted playsinline controls preload="auto" aria-label="Two screens side by side, a phone with a two-day list on the left and a tablet with a four-day grid on the right: a finger taps the add button on the phone, types Vet visit and adds it on Anna's calendar for Wednesday from 14:00 to 15:00, and the grid shows it a moment later without being touched; then the phone deletes it, and it leaves the grid too"></video><br>

When that is depends on the calendar:

| Calendar                           | A change made elsewhere appears |
| ---------------------------------- | ------------------------------- |
| Local calendars                    | within seconds                  |
| Google Calendar, CalDAV            | within 15 minutes               |
| Remote calendars (an iCal address) | within a day                    |

It needs Home Assistant 2026.5. Before that, the card asks again every `refresh_interval` minutes.

## ⚡ Loading & Refreshing

```yaml
refresh_interval: 30 # minutes, where there are no live updates
refresh_on_navigate: true # load again when the card appears
```

- **When the card appears,** it draws the events it kept, up to 24 hours old, and loads new ones behind them. With
  `refresh_on_navigate: false` it keeps those until they are due, or 15 seconds if there were none.
- **A slow calendar** doesn't hold back the others where the card has nothing to show yet. After two seconds the card names
  it, such as "Still loading: Ben". Days already on screen change once every calendar has answered.
- **After a change made on the card,** every card on the page that shows the calendar loads again at once.
- **When you ask:** the toolbar's [refresh button](/features/header-toolbar#refreshing-the-events) or a
  [`refresh` action](/features/actions#refreshing-from-a-tap-or-hold).

### What the Card Keeps

In your browser, on this device:

- the events and to-dos it loaded last, for up to 24 hours;
- the layout and the calendars [chosen on the toolbar](/features/header-toolbar#what-each-device-remembers).

What you page to, and the two years that search reads, are kept only while the dashboard is open.

### How Search Loads

The first search loads two years of every calendar, which can take a while with CalDAV. After that it answers at once,
until an event changes or `refresh_interval` has passed; the next search then loads them again. Google Calendar gives Home Assistant only about 90 days of the past, so older events that don't repeat may be missing.

## 🖥️ Redrawing

The card redraws when something on it changes, and not when a light goes on elsewhere. Countdowns, progress bars and the change
of the day keep themselves up to date.

On a dashboard with several of these cards, one well out of view keeps its place, its title and its toolbar, and its days are
drawn again as you scroll toward it. That keeps a long dashboard smooth to scroll, in Safari above all. A page kept racing for
seconds may show a card's heading before its days. Searching the page with Ctrl+F or ⌘F looks through every card, and so does a
screen reader; **Find on Page** in a phone's menu may find only what is near the screen.

## ⚠️ When a Calendar Fails to Load

The card names it at its foot, such as "Couldn't load: Ben", with a **Retry** button. With [lanes](/features/lanes), the
calendar's own lane says so instead, in Grid only where none of its events are known.

- **Its last events stay,** for up to 24 hours. They can't be changed or deleted meanwhile.
- **An empty day** says "No events from the calendars that loaded", so that no day looks free by mistake. Where none
  loaded, it says nothing; only the list of a day in Year names the calendars, since it covers the card's own line.
- **The card tries again** after a minute, then after two, four and so on, up to `refresh_interval`. Year
  doesn't: press **Retry** there.
- **A to-do list** says so where its to-dos would be, in the sidebar and the To-do view, with a **Retry** of its own.

### What to Check

Go through these in order:

1. **Is the name right?** An entity ID, as in "calendar.bne" or "Ben (calendar.bne)", means Home Assistant doesn't know such a
   calendar. Correct it under `profiles`.
2. **Does the calendar work in Home Assistant?** Check its integration under **Settings → Devices & services**, and
   **Settings → System → Logs** for an error.
3. **Press Retry** once it does.

**→ [Refresh in the configuration reference](/reference/configuration#refresh)**
