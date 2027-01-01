# Installation

Calendar Card Pro is in the catalog Home Assistant installs custom cards from, so it installs and
updates like any other. On Home Assistant 2026.11 or later that catalog is **Settings →
Marketplace**; on older versions it is HACS. Manual installation is available too. Coming from an
older version? Read [Upgrading & Going Back](/guide/upgrading) first.

## 🛒 Marketplace Installation (Recommended)

From Home Assistant 2026.11, HACS ships with Home Assistant as the **Marketplace**, so there is
nothing else to install first.

1. Open **Settings → Marketplace** and search for **Calendar Card Pro**.
2. Open it and select **Install**.
3. **Reload** Home Assistant in your browser, and clear the browser cache if an older version
   still shows.

The card's **⋮** menu there offers **Install another version**, to pick a release, and
**Include pre-releases**, to be offered betas as updates.

## 📦 HACS Installation

On Home Assistant 2026.10 or earlier, install the card through
**[HACS (Home Assistant Community Store)](https://hacs.xyz/)**. It is listed in the HACS default
repositories, so there is no custom repository to add.

[![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=alexpfau&repository=calendar-card-pro&category=plugin)

### Steps

1. Ensure **[HACS](https://hacs.xyz/docs/use/download/download/)** is installed in Home Assistant.
2. Open **HACS** and search for **Calendar Card Pro**, or use the button above.
3. Open it and select **Download**.
4. **Reload** Home Assistant in your browser, and clear the browser cache if an older version still shows.

## 📂 Manual Installation

<details>
<summary>📖 Click to expand manual installation instructions</summary>

### Steps

1. **Download** these three files from the latest release:  
   👉 [calendar-card-pro.js](https://github.com/alexpfau/calendar-card-pro/releases/latest/download/calendar-card-pro.js),
   [dialogs.js](https://github.com/alexpfau/calendar-card-pro/releases/latest/download/dialogs.js) and
   [editor.js](https://github.com/alexpfau/calendar-card-pro/releases/latest/download/editor.js)

   If your card or Home Assistant is in any language but English, also download the card's file
   for that language from the
   [latest release](https://github.com/alexpfau/calendar-card-pro/releases/latest), such as
   `calendar-card-pro-de.js` for German, or all of them.

   If you use the visual editor in German, Basque, Estonian, Italian, Japanese, Korean,
   Latvian, Lithuanian, Norwegian, Polish, Slovak, Spanish or Swedish, also download that
   language's file from the
   [latest release](https://github.com/alexpfau/calendar-card-pro/releases/latest), such as
   `editor-de.js` for German, or all of them.

   If the card shows to-do lists, also download [todos.js](https://github.com/alexpfau/calendar-card-pro/releases/latest/download/todos.js).

   Also download [zone.js](https://github.com/alexpfau/calendar-card-pro/releases/latest/download/zone.js),
   which the card loads only when it shows a time zone other than the device's, and
   [year.js](https://github.com/alexpfau/calendar-card-pro/releases/latest/download/year.js), which it
   loads only for [Year](/features/year-view).

2. **Put the files** into a folder of their own: in the folder that holds `configuration.yaml`,
   create `www/calendar-card-pro/` and copy them there. If you just created `www`, restart Home
   Assistant once; it serves that folder only if it was there at startup.

3. **Add the resource:** open **Settings → Dashboards**, choose **Resources** in the ⋮ menu at
   the top right, then **Add resource**. Enter the URL
   `/local/calendar-card-pro/calendar-card-pro.js` and choose **JavaScript module**.

   If your resources are in YAML (`resource_mode: yaml`), list it there instead:

   ```yaml
   url: /local/calendar-card-pro/calendar-card-pro.js
   type: module
   ```

4. **Refresh** your browser. After a later update, clear its cache as well, or the old version can stay loaded.

::: warning Three Files, In Their Own Folder
Keep `calendar-card-pro.js`, `dialogs.js` and `editor.js` together, in a folder of their own, and
add only `calendar-card-pro.js` as a resource. All three have to come from the same release.

Without `dialogs.js` beside it, the card draws normally, but nothing opens from it: a press on an
event, on "+N more", on search, on the date or on full size only shows "Couldn't load: dialogs.js". The card's messages, such as
Undo after a drag, are Home Assistant's own then.
Without `editor.js`, the card cannot be configured: opening the visual editor reports that a file
is missing. Use a subfolder rather than `/config/www/` itself, where another file called `editor.js` can take
its place and stop the editor from opening.

A language file goes beside them too: the card's, without which the card draws in English, and
the editor's, without which the visual editor opens in English.

So does `todos.js`, which only a card with to-do lists loads. Without it, those lists say they
couldn't load, and the rest of the card works. And `zone.js`, which a card loads only to show
[a time zone other than the device's](/features/start-date-offset#which-time-zone-the-card-uses),
usually Home Assistant's. Without it, that card shows the device's time zone.

`year.js` is loaded by a card that shows Year. Without it, Year says it couldn't load, and every
other layout works.
:::

::: details Compressing the Files Yourself
Home Assistant serves a pre-compressed `.gz` beside a file when it finds one. HACS writes one
for every file it installs; a manual install has none, so the card transfers at its full
size of about 1662 KB, its language file at up to 17 KB, the editor at 1075 KB, an editor language
file at up to 118 KB, the to-do file at 531 KB and the dialogs at 185 KB, once per version before
the browser caches them.
`year.js`, which only a card that shows Year loads, is 139 KB.

For a smaller transfer, create the `.gz` files beside the originals:

```bash
gzip -9 -k *.js
```

That brings the card to about 504 KB, its language file to at most 5 KB, the editor to 323 KB, an
editor language file to at most 30 KB, the to-do file to 155 KB and the dialogs to 58 KB. Delete
or regenerate the `.gz` files with every update: Home Assistant serves a stale `.gz` in preference to a newer `.js`.
Compressed, `year.js` is 44 KB.
:::

</details>

## 🧭 Browser Support

Calendar Card Pro runs in any current browser and in the Home Assistant Companion apps. The
minimum versions are:

- **On an iPhone or iPad,** iOS or iPadOS 15 or later, on the last update the device offers:
  15.8 for one that stops at iOS 15, and 16.7 for one that stops at iOS 16.
- **On Android,** what counts in the Companion app is the version of the Android System
  WebView, numbered like Chrome. The card has been tested from Chromium 92 onward, and is
  confirmed on a Shelly Wall Display, an Android 7 panel whose WebView stops at Chrome 119, and
  in the headless Chromium 119 of a screenshot add-on.
- **The visual editor** needs Chrome 98 or later.
- **Calendar lanes** in List and Day Cards need Chrome 117 or Safari 16. An older browser
  draws those layouts without lanes.

::: details Colors in Older Browsers
Older versions draw some colors more simply. Before Chrome 125 and Safari 18 the today tile and
the green of an event under way use a simpler mix. Before Chrome 111 and Safari 16.2 the tile is
a solid color, and text set to a calendar's color, an all-day pill's label and the time of an
event under way are in the main text color, and so are the card's focus rings. The search's
selected result is drawn in the solid accent there, and a filled all-day pill is the calendar's
color itself. A
profile's chip or row in the filter is gray, ringed in its color. The toolbar's buttons stay
gray under the pointer, when pressed and after a refresh, an event or a day you press washes
gray, a to-do's circle lights up gray, and the wash of an all-day pill, the progress bar's track
and the loading spinner are gray.
A calendar that takes the theme's color tints its events gray there, and the week number's pill,
a week separator, and the grid's lines and weekend shading are gray too.

On Safari 16.4 and 16.5, a color set to `currentColor`, or to a mix of it, can crash the page,
whether in one of the card's color options or in a theme color such as `--primary-color`. Safari
16.6 fixed that, and every device on those versions can update to it.
:::
