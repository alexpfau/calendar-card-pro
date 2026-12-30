---
title: Data Loading & Caching
---

# Data Loading & Caching

This page is for contributors changing what the card fetches, how long it keeps it, how live
updates and timers reach the screen, how a write makes stored data stale, or how to-do lists are
subscribed. For the map of the whole card, start at the [architecture overview](/architecture).

## 🔀 Event Data Flow

Every load runs one pipeline in `utils/events.ts`; the load modes below differ only in whether
they draw what is stored first and when they ask Home Assistant.

1. **Request.** `resolveRequest` fixes the cache key, the first weekday and the window, half-open
   from local midnight on the first day to local midnight after the last. The window spans every
   view the card can show (`ViewConfig.loadConfig`): the longest `days_to_show` from the shared
   start (`loadedDaysToShow`), and where Month is reachable its six weeks: the month holding
   `start_date`, or today's for Tomorrow and Start of Week (`ViewConfig.monthHomeDay`), as one
   span with the other views' days. So
   switching views at home never fetches. A page's load holds the weeks of the month its first day
   falls in, the month Month draws for it, so a switch that carries a page's day draws from the
   same load wherever the next view's days lie in those weeks. The key names the window as configured
   (`ViewConfig.loadIdentity`), so home's stays put while Month's weeks move with the months; an
   entry stored for a window that has since moved is refetched into the same key (`isEntryDue`).
2. **Stored window.** `readEventSnapshot` reads and processes the stored payload synchronously, so
   an entry up to 24 hours old is on the first frame.
3. **Fetch.** Calendars are asked in parallel, each with a timeout, from a live subscription where
   one exists and over REST otherwise. Requests for the same query and window share one round trip.
4. **Process.** `processEvents` drops malformed payloads without discarding valid neighbors, keeps
   a timed event with a missing or backwards end as an instant at its start, and stamps `_source`,
   `_matchedConfig` and `_entityLabel`.
5. **Group.** `groupEventsByDay` builds display copies per day for the effective view. List and
   Column split multi-day events (`processMultiDayEvents`). Grid derives its daily coverage
   (`splitGridEventByDay`) before any per-day filter or empty-day omission, keeping timed segments
   timed and each all-day occurrence's source interval (`_gridSource`) for banner identity and
   final-day expiry. Anniversary counts read the source start (`_sourceStart`, `_gridSource`),
   never the display date, while countdowns and expiry stay per day. Duplicates are resolved after
   the per-calendar date and expiry filters, by source signature, so identical daily slices of
   distinct events never merge. List view's `event_order: latest_first` reverses the days and
   each day's events before any limit or empty-day fill, so every one of them keeps from the top
   (`listsLatestFirst`). Each calendar's cap runs next, then `skip_first_events`, then the day and
   event limits. Once the rows are settled, `stampDayRows` tells each day of a split event a day or
   more long what it says (`Types.DayRow`): List's first row of an event names its end and keeps its
   details, its later ones are short. The empty-day fill starts where the skip stopped
   (`continueFrom`).
6. **Present.** `buildEventPresentation` runs at render (see
   [Rendering & Views](/architecture-rendering)).

`_source` is the event exactly as Home Assistant returned it, taken before `keepWellFormedEvents`
repairs an end. The popover and event actions read it, so a save never writes a repaired end or
display text back.

::: warning Classify Before Splitting
The List splitter rewrites a timed event's middle days as all-day (`start: { date }`), so anything
that filters on event class must run before `processMultiDayEvents`, as `event_type` does in
`processEvents`.
:::

::: warning Two Hand-Written Field Lists
`normalizeEntities` in `config/config.ts` copies each calendar entry through one field list, and
`groupEventsByDay` builds its display copy through another. A per-calendar option missing from the
first fails `tsc`, which checks that list against `EntityConfig`. An event field missing from the
second fails it too, checked against `CalendarEventData` less the few fields the copy leaves out on
purpose (`LeftOffDisplayCopy`, each with its reason). Both checks see whether a field is there, not
whether its value is the right one.
:::

## 🗃️ Load Modes

Every load names one of seven modes (`LoadMode`, documented on `updateEvents`). Every mode but
`reload` joins a matching request already in flight.

| Mode        | Used by                                                                                     | Draws the stored window        | Asks Home Assistant when                                                 |
| ----------- | ------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| `navigate`  | the card appearing, or configured before it first loaded                                    | anything up to 24 h old, first | nothing stored, the entry due, or `refresh_on_navigate`                  |
| `page`      | turning to another page with the date navigation, or back home (`PagesController.loadPage`) | anything up to 24 h old, first | nothing stored, or the entry due                                         |
| `cache`     | the refresh timer, a returning tab, the midnight timer, the grid day rollover               | only if not due                | nothing fresh is stored                                                  |
| `reprocess` | a per-calendar edit                                                                         | anything up to 24 h old        | nothing is stored at all                                                 |
| `network`   | a later configuration change, going home after a calendar changed while away                | no                             | always, joining a matching request under way                             |
| `reload`    | `refreshEvents()`: after a write, the refresh button and the `refresh` action               | no                             | always, never joining a request from before the write                    |
| `live`      | a live subscription holding other events than those drawn (`_syncLive`)                     | no                             | as `network`; a calendar without a live subscription only once it is due |

A card-level change to an option in `PROCESSING_TIME_KEYS` reprocesses like a per-calendar edit
(`hasEntityProcessingChanged`).

## 💾 What the Browser Stores

Each store has one owner and one scope. Only the `localStorage` stores outlive a reload.

| Store         | Where                                      | Holds                                                            | Kept                                                                        |
| ------------- | ------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Event cache   | `localStorage`, `utils/events.ts`          | the home window, its failures and deadlines                      | due after `refresh_interval`, or once refreshed since; drawn until 24 h old |
| Held entries  | memory, the 16 used last (`heldEntries`)   | windows `localStorage` refused                                   | as the event cache; expired by any later write                              |
| Page store    | memory, the 16 used last (`pageStore`)     | windows away from home                                           | dropped on read if fetched before a write                                   |
| Search load   | memory, on the card's `SearchSession`      | a year back and a year ahead                                     | see [Search](/architecture-interaction#search)                              |
| Card memory   | `localStorage`, `utils/card-memory.ts`     | what viewers chose on each card, and the cards of each dashboard | until its setting is edited; `MAX_CARDS`, `MAX_PLACES`                      |
| To-do lists   | memory, `todos/store.ts`                   | each list's last snapshot, per connection                        | while a card holds the list, then `LINGER`                                  |
| To-do cache   | `localStorage`, `todos/cache.ts`           | each list's last snapshot, per instance and user                 | rewritten at every snapshot; drawn until 24 h old                           |
| Live support  | `localStorage`, `utils/live-calendars.ts`  | that a Home Assistant pushes calendar changes                    | until its URL or version changes, or it answers `unknown_command`           |
| Place lookups | `localStorage`, `interaction/event-map.ts` | a location's coordinates                                         | 30 days, a miss 7 days, a failure an hour; 300 names                        |

No Home Assistant calendar searches text, or limits how many days it is asked for, so the search
load asks for its whole window, one request per calendar, and the card searches the events itself.
That is why its cost is the integration's: CalDAV asks its server and expands recurring events over
the two years, while Google Calendar answers from its own copy, which keeps about 90 days of past
one-off events.

### Event Cache

- **Key.** `getBaseCacheKey` covers only what shapes the request: the calendars, the loaded span,
  the `start_date`, the card version and, for a week-relative start, the first day of the week.
  An ISO timestamp is keyed by the calendar day it resolves to in the card's time zone.
  Where Month is reachable, home's key names the span as configured rather than the six weeks'
  dates, with that Month is reachable, alone or beside other views, and the first day of the week
  (`ViewConfig.loadIdentity`), so one entry serves as the months pass. Render-side options are
  applied again on every read, so toggling one re-renders from the cache.
  The key begins with the card's query identity (`PagesController.instanceIdForPage`), which counts the first day
  of the week by the same rule (`firstDayKeyPart`), resolved from the profile as it is now, so cards
  asking for one window share one entry and a profile that moves the week starts a new query.
- **Lifetime.** A calendar is due one `refresh_interval` after its last successful load. A
  live update that carries a polled calendar's events forward does not restart its clock.
  An entry where every calendar answered empty is fresh for up to 15 seconds on appearance
  (`EMPTY_RESULTS_CACHE_DURATION_SECONDS`); that shorter lifetime does not schedule polling.
- **Cleanup.** The page's first persistent cache load removes malformed entries and entries at
  least 24 hours old, including keys for earlier versions and configurations no card uses now.
  Stale entries still eligible to draw are kept.
- **Failures.** Each entry records which calendars failed and when to retry, so every card sharing
  it follows one backoff: 1 minute, doubling up to the refresh interval. A failing calendar keeps
  its last loaded events for up to 24 hours from its own load, while the calendars that answered
  are drawn as they answered; where the cache cannot carry it, `_keepFailedCalendars` does, and
  keeping it again never makes its events younger. Where no entry exists yet, the card's own count
  stands in (`_failureCountHint`), and only for the query it was counted for.
- **`refresh_on_navigate`.** An appearing card refetches in the background only with it on, no
  calendar failing, and data at least 5 seconds old.
- **One writer.** Only the newest request for a key writes the cache. It releases its sequence
  when it settles; an older request is not allowed to write afterward.

::: warning Two Freshness Guards
The cache's one-writer rule does not protect a card. Each card also discards a response its own
newer request superseded (`_eventRequestGeneration`), so a page passed by, or a query the
configuration has moved on from, never reaches the screen. A new load path needs both.
:::

Pages away from home stay in the page store, so a tablet paging all week leaves nothing in storage
shared with Home Assistant. A card that heard of a write while paged away fetches home on the way
back (`_homeStale`).

### Choices Across an Edit

`utils/card-memory.ts` is what a device's choices are kept in, all of them in one entry, so that an
edit of the card takes only the choice about the setting that was edited. `utils/device-choices.ts`
says what can be chosen, and is all the rest of the card talks to.

- **One table.** Each choice is a row in `TABLE`: its name, what it may hold, and the author's
  setting it answers to in a configuration in v8's shape. A new choice adds a row, and nothing else
  decides whether an edit forgets it. The table reads no `hass` and no element, since it speaks for
  every card on the dashboard, and it is what makes a stored value a choice: anything else in the
  storage counts as none, and can never keep a card from drawing.

- **Where it was made** says which of the author's settings that is (`Place`). Full size's layouts are
  named apart, `full.` and the name, and answer to the configuration it is composed of. One picked on
  a card narrow enough to start as `narrow` says answers to that start: its setting begins with
  `narrow.`.
- **A record per card, a list per dashboard.** Home Assistant gives a card no identity, and an edit
  changes its fingerprint. So the store also notes which cards each dashboard held. Where one is
  gone and one much like it has appeared, `card-pairing.ts` takes the second for the first, edited
  (`settleDashboard`). It settles a whole dashboard at once, so load order decides nothing. A card
  nobody chose anything on has a record too; without one, an edit of it would take its neighbor's
  choices.
- **The id is evidence, not an identity.** The editor writes `card_id` with its first change to a
  card (`rendering/editor/card-id.ts`). An id that stands once before and once now settles which card
  is which after an edit, so a card that takes another's place and its id is that card; and two with an
  id each and not the same one are never a pair (`pairCards`), so of two editors opened on a card
  before it had one, the later save wins. No choice is kept under it, since a duplicate carries it
  too, and it is no part of a fingerprint, v7's included (`choice-carry.ts`), or of an outline, or the
  save that first writes it would look like an edit. So two cards equal in all but the id share their
  choices, as two equal cards do. The dashboard's list holds it beside each card's place.
- **In doubt, forget.** A pair has to be nearer than every rival of either card by more than one
  changed value, or by one where both stand at the same place (`LEAD`, `LEAD_IN_PLACE`). A choice
  forgotten is made again; one handed to another card could show or hide the wrong calendar.
- **One choice, one setting.** A choice keeps the author's value it was made against (`Reference`).
  A default that a new version of the card changes is not the author's doing, and neither is a line
  that says what applied without it, so what is compared is what applies. A dropped choice is
  kept for a day, unread, and comes back if the edit is undone.
- **In doubt, a calendar stays hidden.** One hidden by itself, inside its profile, is kept by its own
  id with the profiles it was hidden in and those that held it (`HiddenSource`). It is hidden in every
  profile that came to hold it since, and everywhere once one it was hidden in let it go. A profile
  hidden as a whole stays that profile's choice.
- **What v7.3 noted.** v7.3 leaves a note of how each dashboard's cards were written
  (`utils/dashboard-note.ts`), since the first save in v8 changes a card before other devices are
  back. A dashboard this version has not seen starts from how it was noted, in one
  write (`leftBy`, `settleDashboard`). Each noted card is one of its own by v7's fingerprint, though the
  note may say the same of two, and then neither is found again. A card with choices of v7's own under
  its present form is paired with none, so a newer choice wins over an older note. What v7 kept is
  forgotten only for a card this version holds by then. This version writes no note, and leaves one of
  a later version alone. A dashboard's part goes once it was used, and all of it once none of v7's
  choices is left.
- **An outline tells no secret.** It is taken of the configuration as v7.3 noted it (`reduced`): of an
  action its kind, of conditions nothing. `reduced` has to stay what v7.3's was, or a noted card is
  not recognized; `tests/dashboard-note.test.ts` holds it to that.
- **An older page changes nothing.** Each state of a dashboard has an age, from when the page first
  saw it (`since`). A tab left open settles nothing over a newer state, and its Reset holds for what
  the card has become. What two tabs can still do to each other, and what else is not promised, is
  at the top of `card-memory.ts`.
- **Only what changed is read.** A card is known by its configuration as written, so before the
  first draw only the edited ones are upgraded, which costs far more than all the rest.
- **Fingerprints by `hashText`.** `hashString` gives `calendar.an` and `calendar.c0` the same value,
  and `configFingerprint` with it, which would make two cards one here.
- **One reader of `lovelace`.** `dashboard-around.ts` alone reads the dashboard's configuration off
  Home Assistant's elements, which is no public interface. A card that cannot find itself there,
  as one made by a view's strategy or a template card, forgets everything on an edit, and says why
  once in the browser's log.

### Where the Card Reads and Writes Them

`_syncDeviceChoice` reads a card's choices once per configuration (`chosenOn`), and the layout, the
filter, the sidebar and `todos.js` start from them. An unchanged configuration handed over again
reads nothing.

- **The dashboard is settled once per state, not once per card,** by whichever card asks first. A card
  this device doesn't know, on a dashboard it does, may be an edited one, so it settles before it
  first draws, in this page's memory alone (`draftAround`). `SETTLE_DELAY` after a card was put on the
  page, `settleAround` looks again and writes it down; a first look at a dashboard, which upgrades
  every card on it, waits until then too. A card configured before it was put on the page reads its
  choices again there if a dashboard was settled since (`timesSettled`).
- **Nothing is written before the card has drawn,** nor for a preview or while the dashboard is edited:
  a preview may be told that it is one only after it was put on the page. A viewer's choice made
  sooner writes the draft first and itself on top. Where the storage refuses, the draft stays, and the
  page shows it.
- **A choice shows whether or not it was stored.** Where the storage refuses it, or another tab has
  settled a newer state of the card, the card holds it until the page goes (`_holdsChoices`), and
  reads nothing over it. Reset clears the screen the same way.
- **What v7 kept shows until it is written down.** Where v8 has nothing on a card, `chosenOn` reads
  v7's record (`choice-carry.ts`) and changes nothing, so it shows on a full storage too. It moves
  after the draw, or with the viewer's next choice, the new record written before the old one goes,
  and a Reset takes both. An older card saved in v8's shape has the same fingerprint, so the save
  changes nothing.

| Choice                                      | Its setting                                   |
| ------------------------------------------- | --------------------------------------------- |
| `view`, `surface` (calendar or To-dos)      | `view`                                        |
| `mode.<layout>`                             | `<layout> → mode`                             |
| `filter.<key>`: `hidden` or `shown`         | that profile's `hidden_by_default`            |
| `filter.source:<calendar>`                  | none: hidden by itself, wherever it goes      |
| `sidebarOpen`, `sidebarMode`                | `todos → sidebar`, `sidebar_mode`             |
| `width.<path>`                              | `todos → sidebar_width`                       |
| `listSorts.<list>`                          | `todos → default_sort`                        |
| `only`, `sidebarList`, `destination`, `add` | none: they stay while what they name is there |

- **Two readers of the to-do choices.** The card reads two before `todos.js` arrives, with
  validators of its own (`utils/todo-choice.ts` › `EAGER_MEMBERS`); `todos.js` reads the rest through
  `TODO_CHOICE_MEMBERS` (`todos/choice.ts`), so the eager file carries none of their validators.
- **Written on a choice only.** `rememberTodos` stores every member a choice changes in one write,
  and only on a viewer's explicit choice: never while the card is edited or in the overlay
  (`_storeTodoChoice`). Where storage refuses a write, the card keeps the choice for the session, all
  but the add form's mode, which the form reads from storage each time it opens (`sharedAdd`). The
  sidebar's mode is held on the card itself (`_heldSidebarMode`, read through
  `Session.sidebarMode`), because the sidebar that chose it is disposed whenever it is not drawn: the
  To-dos view, a layout or width without one, ◧, a reconnect. It is read from the device, or in the
  overlay from the opener, once per configuration, and a press changes it, so it holds where storage
  refuses or stops answering and in the overlay, which stores nothing. A new configuration reads it
  afresh; Reset holds the author's, so neither the opener's mode nor a stored one the device would
  not forget comes back.

### Cold Loads

While no event is drawn yet on any of a load's days, each calendar is drawn as it answers
(`_schedulePartialCommit`), judged by the render's own test (`Render.drawsEvent`), not by event
dates. Once an event is drawn, a load keeps the drawn events until every calendar has answered.

### Start Date

`utils/start-date.ts` parses the relative grammar (`today+7`, `start_of_week+mon`). It takes `now`
as a parameter and returns `ok`, `error` or `nomatch`, so `getTimeWindow` can tell a malformed
expression from a date. `first_day_of_week` is a required parameter of `getTimeWindow`, resolved
once per request in `resolveRequest`, so no call site can leave it out.

## 📡 Live Updates

On Home Assistant 2026.5 and later every calendar shown is subscribed to over
`calendar/event/subscribe`, and while all of them are live the refresh timer is not armed.

- **The card.** `_syncLive` holds the subscriptions for the window on screen. One holding other
  events than the card drew (compared with `EventFetchResult.raw`, not the shared cache) starts a
  `live` load. `reload` closes the subscriptions and asks REST, so nothing from before a write is
  drawn.
- **The subscriptions.** `utils/live-calendars.ts` keeps one per calendar and window per
  connection, reference counted across every card on the page, and never writes the cache or draws.
- **Support.** `unknown_command` means polling on that connection, asking again after 30 minutes
  (`PROBE_AGAIN_AFTER`), since Home Assistant also answers it while the calendar integration is
  loading. While support is unknown, the first subscription is a probe and every other waits for
  its answer, a round trip later. A yes is remembered in the browser (`LIVE_SUPPORT_STORAGE_KEY`),
  keyed by the URL the frontend signed in to and Home Assistant's version, read once per
  connection, so the next page of the same instance at the same version sends every subscription
  at once. Another instance, an upgrade or a downgrade probes again; `unknown_command` forgets what
  is held for that URL at any version. Once a connection comes back, support is unknown again
  whatever it was: the next subscription probes, nothing remembered stands in, and no yes is
  remembered on that connection, since the `hass` naming a new version can reach the card after
  its first subscriptions.
- **Change counts.** A push saying the same as the last (`fingerprintEvents`) notifies nobody.
  `changeCount` counts every change, first pushes included; `eventChanges` counts real changes only,
  and is what search reads. Such pushes are common: Home Assistant sends a calendar's events again
  when one of them starts or ends, and some integrations at every sync, every minute for some.
- **Cost.** Each subscription reads its calendar's events once when it starts and again at every
  change Home Assistant sends, so a calendar that changes often is read as often. A card appearing
  costs one read of each calendar, as a REST refresh on appearing did, unless another card on the
  connection already holds that calendar and window: `load` then answers from the live
  subscription at once. A card that leaves the page releases its subscriptions after
  `DISCONNECT_LINGER`.
- **Times.** A push carries times in the event's own zone, so `inZone` rewrites them into Home
  Assistant's zone, as REST writes them, and `{start}` and the popover see the same strings from
  either source.

::: details Websocket Library Workarounds
The websocket library Home Assistant shipped up to 2026.10 never settles a command sent while the
connection is down, drops a failed resubscription silently, and can resubscribe a closed command
or reuse an old id on reconnect. Hence `ANSWER_TIMEOUT`, `RECONNECT_TIMEOUT` and unsubscribing only
after a push. `STATE_PUSH_TIMEOUT` remakes a subscription that stays silent after its calendar's
state changed (`observeStates`), because one stays bound to an entity its integration replaced.
:::

The visibility-condition subscriptions (`utils/core-conditions.ts`) send a new request on
`ready` instead of relying on automatic resubscription. Each keeps its last answer until the new
socket pushes an answer or explicitly refuses the request; an unsubscribe from the old socket
never runs on the new one.

## ☑️ To-do Lists

To-do lists never enter the event pipeline. `todos/store.ts` subscribes to each list a card shows
and keeps what Home Assistant pushes, with no cache, no REST read and no refresh timer, and a card
of lists alone loads no events and arms no refresh timer either. One store serves every card that
loaded the same `todos.js` (`createTodoStore`, made once by `install`), with a registry per connection holding each list's
last snapshot, that connection's write coordinator and its check-off ledger.

- **Leases.** Each host holds a `TodoConsumer` and calls `update` with its `hass` and list ids on
  connecting, on every change of its lists and on every `hass`. A list is subscribed over
  `todo/item/subscribe` while any consumer holds it, once its entity has a state, and unsubscribed
  `LINGER` after the last lets go, so a card drawn again on the same page keeps the subscription. A
  replaced `hass.connection` moves every lease to the new connection.
- **Snapshots.** `normalizeItems` reads either payload shape, keeps provider order and ignores a
  malformed snapshot with a warning. An item can be written only where its uid is present and
  appears once in its list (`identity`); one without is drawn read-only, keyed by its place. A
  due keeps its shape (`due.ts` › `parseDue`): a date-only due is a civil date, never parsed as UTC
  midnight.
- **Freshness.** A list is `fresh` once its current lease has a snapshot: its subscription's
  delivery, or the fallback read below. Four generations
  decide what a snapshot or a result may prove: the connection's, the list's lease, the snapshot's
  sequence and each write's operation id. A lease's first snapshot is a baseline, answering a
  request sent before any write, so it confirms none (see
  [To-do Writes](/architecture-interaction#to-do-writes)).
- **Fallback read.** An available list still without a snapshot `FALLBACK_READ` after subscribing
  is read once with `todo/item/list`, kept as a baseline only if nothing arrived meanwhile on the
  same connection. Once that read supplies the baseline, the first push can confirm a write.
  If the read fails while the list is still loading, the list shows its normal load error.
  Refresh starts a new subscription, and a late push from the existing one can also recover it.
- **Reconnects.** On the connection's `ready` its generation moves and every reservation ends
  (`TodoOps.invalidate`). Each subscription's next push is a baseline, and one still silent
  `RECONNECT_TIMEOUT` later is subscribed afresh, as `live-calendars.ts` does; a list that had
  failed is subscribed again at once. An integration reload silences a subscription with no error,
  so a `last_changed` that moves with no push within `RELOAD_WINDOW` resubscribes the list, once.
  Refresh subscribes every list the card holds afresh (`TodoConsumer.refresh`).
- **Day boundaries.** One timer per store, at the next local midnight or open due instant
  (`armBoundary`, `due.ts` › `nextBoundary`), tells every consumer, so overdue and due-today flags
  move with no snapshot; a tab coming back tells them at once.

A list's name, feature bits and availability come from its state on `hass`, which the card watches
because `hass-relevance.ts` › `configEntityIds` walks every entity id the configuration names; the
merged configuration is never stripped of `todo_lists` for that reason.

### List Status & the Version Floor

Each list a card reads carries a status (`TodoListStatus`), which every surface says in its place.

| Status         | When                                                                            |
| -------------- | ------------------------------------------------------------------------------- |
| `loading`      | subscribed, no snapshot yet, and none kept from an earlier page                 |
| `ready`        | the current lease has a snapshot, pushed or read, or one is kept (not `fresh`)  |
| `unavailable`  | its state is `unavailable` or `unknown`; it counts nowhere until it comes back  |
| `notFound`     | it has no state, or was refused as `invalid_entity_id` or `not_found`           |
| `needsVersion` | refused as `unknown_command` on a Home Assistant known to be older than 2023.12 |
| `notSetUp`     | refused as `unknown_command` on any other, the to-do integration not loaded     |
| `failed`       | any other refusal, or a failed fallback read for a loading list                 |

A `failed` or `notFound` list is subscribed again when its state changes, and every refused list
when the connection comes back.

A list new to the page starts from the snapshot the last page kept (`todos/cache.ts`), so a card
draws its to-dos with its events. The cache follows the event cache's rules: one entry per list
under `cache_todos_`, the Home Assistant's URL, the signed-in user's id, the entity id and the card
version, the first two because to-dos are personal and an origin may serve two instances; nothing older than `MAX_STALE_HOURS`
drawn; a malformed entry removed; a write counted only when read back, and the entry before a
refused write removed, so the next page never draws a snapshot older than one already shown. It holds the items as Home
Assistant sent them, read through `normalizeItems` as a push is. Such a list is `ready` but not
`fresh`, so every write waits for its subscription's first push (`listGate`, `itemGate`), and that
push, a baseline over the kept items, tells the cards only what changed meanwhile; a check-off
pressed before it, refused as loading, clears with it. A list Home Assistant does not have, with no
state when a page first reads it, whose state goes, or refused as not found, is forgotten: its
items and its kept snapshot, so an entity made again under the same id starts afresh. A list the
viewer's visibility conditions hide is not subscribed by that card, and so nothing of it is kept;
one that shows again, as a time or a screen condition turns, is taken up before the card draws it
(`Session.model` syncs first), from its live subscription where the page still holds one, for
another card or within `LINGER`, else subscribed again from what was kept while it last showed. `todos.js` keeps its own copy of the two cache constants, since it
imports nothing of the card; `tests/todo-store.test.ts` holds them equal.

`todos/version.ts` holds two floors: `READS_FROM`, 2023.12, when `todo/item/subscribe` arrived, and
`WRITES_FROM`, 2024.1, the first release that clears a due or notes with `null`. `parseVersion`
reads `hass.config.version` as year, month and patch, and `atLeast` compares them as numbers, never
as text, where `2024.10` would sort before `2024.9`. Reads ask for no version first: the
subscription is tried, and the version only names a refusal. Writes need `canWrite`: a version
known to be 2024.1 or later, and a way to send (`callWS`, else `sendMessagePromise`). An unknown or
unreadable version reads but never writes, so the floor fails closed. The editor reads the same
floors for its hints (`rendering/editor/todo-list.ts`).

::: warning Test Fakes Refuse the Subscription
A fake `hass.connection.subscribeMessage` that resolves `todo/item/subscribe` and never pushes
leaves every list loading. Unless a test is about to-dos, refuse it with
`Promise.reject({ code: 'unknown_command' })`, which the card reads as to-do lists not set up;
`tests/helpers/todo-fakes.ts` has a fake that pushes snapshots and answers writes.
:::

## ⏱️ Timers

The card arms one refresh timer (`startRefreshTimer`) and reconciles four display timers in
`updated()`; `disconnectedCallback` stops all six. The display timers exist because
`shouldUpdate` skips renders for unrelated `hass` updates, so nothing else repaints on time.

- **Refresh.** At the deadline of the data on screen, unless every calendar is live; a `cache` load.
- **Now line** (`GridController.syncNowLineTimer`). As each minute begins while grid draws its now line, since its
  pill reads the time, with a `cache` load on a new day. Armed again from the clock after each tick
  rather than repeated, so a throttled tab skips the minutes it slept through.
- **Midnight** (`_syncMidnightTimer`). After local midnight while the window follows today or shows
  fewer days than configured, with a `cache` load. The now line and midnight timers claim the day
  (`_claimRollover`), so only the first loads.
- **Next day** (`NextDayController.watchNextDay`). Grid's step to the next day under
  `time_grid → next_day_at`: repaints at that time by the card's clock, or once nobody is at the card
  (`IdleReturnController.quietIn`). Never loads, since home's load reaches that far all day
  (`ViewConfig.loadConfig`).
- **Event boundary** (`_syncNowBoundaryTimer`, `nextEventBoundary`). In list, column, month, and grid
  without its now line, and in Year on a card with an `allday_expires_at`: repaints at the next start or end of a timed event, or the moment
  `allday_expires_at` retires an all-day one, which is gone or dimmed from then on
  (`EventUtils.allDayOverAt`). Never loads. An open search has a timer of its own for that moment,
  since it finds events of days the card doesn't show (`SearchSession.timePassed`). In Grid such events also fold into "+N more" where that
  saves a row (`layoutBand` in `rendering/grid.ts`), which makes the band lower, so not while
  somebody is at the card: `GridController.decideBand` asks `IdleReturnController.quietIn`, as the
  step to the next day does, keeps the band at the last moment it was laid out for, and has this
  timer ask again.
- **Clock** (`_syncClockTimer`). Without a now line: repaints for countdowns, time left, progress
  bars and the day change, asking each event's own countdown options
  (`Presentation.movingCountdownWords`), so a calendar's setting starts or stops the minute tick.
  Never loads.

The now-line, event-boundary and clock timers stop while the tab is hidden; a returning tab re-arms
them and repaints at once where a now line or an event boundary is drawn
(`_handleVisibilityChange`). A tab returning more than five minutes after the last full load also
runs a `cache` load. Timers set during sleep keep the delay they had left, so the midnight,
boundary, clock and next-day timers are set again on every render.

## ✍️ After a Write

Every write, from the popover or a drag, ends in `_refreshAfterWrite` on the card that made it. The
rule it protects: **a refresh for a write never accepts work started before the write.**

1. `expireStoredCalendars` marks every stored window holding an affected calendar as due, and every
   request in flight for one as unjoinable (`isJoinable`), since no card refreshes a window it is
   not drawing. A card paged away marks home stale.
2. `advanceWriteGeneration` advances the page's write generation once.
3. `refreshEvents()` runs with that generation and joins only a request started since the write,
   which is why the write path never uses a `network` load.
4. `calendar-changes.ts` announces the change with the generation, so every other card showing the
   calendar refreshes the same way, and an open search is told (`calendarsChanged`).

The popover closes once Home Assistant has saved, without waiting for the refresh. Grid's temporary
block is replaced only by a complete, current load started since the write that has an answer
from the destination calendar. A slow or failed answer there keeps the block; a failure elsewhere
does not. If a cached draw supersedes a refresh before it commits, it still asks for an answer
or waits for the destination's scheduled retry. If the connection drops before Home Assistant
acknowledges Add, the popover offers Close only and the card requests a refresh, since repeating
the write could create a duplicate.

The generation lives on `globalThis` under a registered symbol, because a development build
and a release on one dashboard each have their own copy of `events.ts`.
