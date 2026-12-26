# Contributing & Roadmap

Calendar Card Pro is community-driven. Whether you want to report a bug, propose a feature, translate the card into your language or work on the code itself, this page covers how to get involved and where plans are tracked.

## 🚀 How to Contribute

Contributions of all kinds are welcome, from **bug fixes and performance work** to **new features**.

### Getting Started

1. **Fork this repo** and clone it locally.
2. **Install dependencies**:
   ```sh
   npm install
   ```
3. **Start development**:
   ```sh
   npm run dev
   ```
   This emits the card, `calendar-card-pro-dev.js`, and its editor, `editor-dev.js`, into `dist/`,
   with a file for each language besides English, `todos-dev.js` for to-do lists and `zone-dev.js` for
   time zones. Install all of them in the same folder when you try a development build.
4. **Verify before you push.** These are every gate CI runs, so a green local run should
   mean a green pull request:
   ```sh
   npx tsc --noEmit      # typecheck — deliberately not an npm script
   npm run lint
   npm run check:format  # prettier across the whole repo, docs included
   npm test
   npm run check:i18n    # translation wiring
   npm run check:docs    # docs and config parity — gates every PR, not only docs changes
   npm run docs:build    # compiles the docs site; catches pages check:docs cannot parse
   npm run build
   npm run check:bundle  # after the build; it reads dist/
   ```
5. **Open a Pull Request** against the `dev` branch.

💡 For detailed contribution guidelines, see [CONTRIBUTING.md](https://github.com/alexpfau/calendar-card-pro/blob/dev/CONTRIBUTING.md).

### Reporting a Bug

Report a bug as a [new issue on GitHub](https://github.com/alexpfau/calendar-card-pro/issues/new/choose),
after checking that you are on the latest version, that a refresh with a cleared browser cache
does not fix it, and that it has not been reported yet. The bug form asks for:

- what happens, what you expected, and the steps that reproduce it
- your card's YAML configuration
- your browser, Home Assistant version, Calendar Card Pro version and device
- the browser console output, which usually identifies the cause immediately

Remove anything private from the YAML and the console output before you post them. For
questions rather than bugs, use the
[community forum thread](https://community.home-assistant.io/t/calendar-card-pro-a-beautiful-high-performance-calendar-card-for-home-assistant/863711).

Released builds log errors only. To see their warnings, open your browser's developer console
and run:

```js
window.calendarCardProLogLevel = 1;
```

Then reproduce the problem **without reloading the page**, because a reload turns the warnings off
again. Switch to another dashboard view and back, so the card starts anew, and include the
resulting console output in your issue.

The warnings name each setting the card could not use and what it fell back to, such as an invalid
`start_date`, an option written for a layout that doesn't read it or a name nothing knows. The card
fetches its editor's file for that check, so it takes a moment the first time.

If that file is missing or left over from another version, settings can't be checked, and one line
in the console says so with both versions. Reload the page without its cache, or reinstall the card
in HACS, then try again. If it stays that way, include the line in your issue; the card's other
warnings and errors still appear.

::: details More Detail, in a Development Build
What the card loads, keeps and measures is logged by a development build alone (`npm run dev`),
which prints all of it but the check of the configuration, which there too runs only where a level
is set. Set one with `window.calendarCardProLogLevel`: `0` errors only, `1` adds
warnings, `2` information, `3` everything. In a released build, `2` and `3` and
`window.calendarCardProDebug = true` print what `1` does.
:::

## 📅 Roadmap & Planned Features

Requests and plans are tracked in the project's
[GitHub issues](https://github.com/alexpfau/calendar-card-pro/issues). Feature requests carry the
[`enhancement`](https://github.com/alexpfau/calendar-card-pro/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement)
label, and those planned for a release also carry its version label, such as `version:v8.0`.
What has shipped is listed in [What's New](/guide/whats-new).

Got a feature request? Search the open issues first, and if yours is already there, add your
use case to it. Otherwise open one with the **Feature Request** form, which asks for the
problem it solves and how you would use it.

Translations into more languages are always welcome: [Adding Translations](#adding-translations)
explains how, for the card and for its editor.

## 📖 Developer Documentation

For those interested in contributing code, I maintain detailed **[architecture documentation](/architecture)**
in five parts:

- **[Overview](/architecture)** – how the code is organized, which module owns what, the design
  principles, and a checklist for adding an option.
- **[Data Loading & Caching](/architecture-data)** – how events are fetched, cached and kept up to
  date, and what keeps the card fast.
- **[Rendering & Views](/architecture-rendering)** – how the list, column and grid layouts are drawn.
- **[Interaction & Event Writes](/architecture-interaction)** – taps, the popover, and how events are added, changed and deleted.
- **[Toolbar & Navigation](/architecture-toolbar)** – the header toolbar and paging through dates.

## 🌍 Adding Translations

Adding a language to the card takes one JSON file of strings and a few registrations; the
[visual editor](#translating-the-editor) can be translated too, in part or in full. These are
the languages **Calendar Card Pro** currently supports:

::: details Supported Languages

- **Arabic** (`ar`)
- **Basque** (`eu`)
- **Bulgarian** (`bg`)
- **Catalan** (`ca`)
- **Chinese (Simplified)** (`zh-cn`)
- **Chinese (Traditional)** (`zh-tw`)
- **Croatian** (`hr`)
- **Czech** (`cs`)
- **Danish** (`da`)
- **Dutch** (`nl`)
- **English** (`en`)
- **English (British)** (`en-gb`)
- **Estonian** (`et`)
- **Finnish** (`fi`)
- **French** (`fr`)
- **German** (`de`)
- **Greek** (`el`)
- **Hebrew** (`he`)
- **Hungarian** (`hu`)
- **Icelandic** (`is`)
- **Italian** (`it`)
- **Japanese** (`ja`)
- **Korean** (`ko`)
- **Latvian** (`lv`)
- **Lithuanian** (`lt`)
- **Norwegian Bokmål** (`nb`)
- **Norwegian Nynorsk** (`nn`)
- **Polish** (`pl`)
- **Portuguese** (`pt`)
- **Romanian** (`ro`)
- **Russian** (`ru`)
- **Serbian (Cyrillic)** (`sr`)
- **Serbian (Latin)** (`sr-latn`)
- **Slovak** (`sk`)
- **Slovenian** (`sl`)
- **Spanish** (`es`)
- **Swedish** (`sv`)
- **Thai** (`th`)
- **Turkish** (`tr`)
- **Ukrainian** (`uk`)
- **Vietnamese** (`vi`)

:::

To add a new language:

1. **Create a new file** in `src/translations/languages/[lang-code].json`
2. **Copy the structure** from `en.json` and translate all values (never change the keys).
   The file must contain **every top-level** key present in `en.json`, and nothing else:
   the editor's strings go in [their own file](#translating-the-editor).
3. **Create its to-do strings** in `src/translations/todos/[lang-code].json`, with every key of
   `todos/en.json`, and register them in `src/translations/todos/registry.ts`: an `import` and
   an entry in `TODO_LANGUAGE_STRINGS`, under the same lowercase key. See
   [Translating the To-dos](#translating-the-to-dos).
4. **Register it in `src/translations/registry.ts` and `language-codes.ts`** — three edits:
   - add the `import` for your JSON file
   - add an entry to the `CARD_LANGUAGE_STRINGS` map. **The key must be lowercase**
     (e.g. `'en-gb'`, `'zh-cn'`).
   - add the same lowercase code to `CARD_LANGUAGES` in
     `src/translations/language-codes.ts`. `npm run check:i18n` fails if the list and the
     files disagree.

   The build writes the language's card and to-do strings into a file of their own,
   `calendar-card-pro-[lang-code].js`, which a card loads only when it is drawn in that
   language. It adds how Day.js words relative times such as "in 3 days" in the language, found by
   its code. The registry is what the tests read; the card never imports it.

5. **Add your language to the supported list above** on this page, in alphabetical order.
6. **Verify** with `npm run lint`, `npm run check:i18n` and `npm run build`
7. **Submit a Pull Request** with your changes

::: details Regional & Script Variants

- A code with a second part, such as `zh-tw`, also goes into `mapLocale()` in
  `src/translations/dayjs.ts`, which otherwise reads it as its base language.
- Check which script Day.js writes your language in. It names its Serbian Latin locale `sr` and
  its Cyrillic one `sr-cyrl`, the opposite of what Home Assistant and the browser mean by `sr`. A
  language Day.js knows by another name needs an entry in `DAYJS_LOCALE_NAMES` in
  `scripts/compact-payloads.mjs`.

:::

::: details Words From the Browser

A few words come from the browser's `Intl` rather than from your file: "Now", the countdown's
"tomorrow" and hours, the month and "Today" in the toolbar, the date in a multi-day event's
end, and the "and" or "or" that joins names in the editor. Check that Chromium carries your
language by running `Intl.RelativeTimeFormat.supportedLocalesOf(['xx'])` in Chrome's console,
with your code in place of `xx`. If it answers `[]`, those words read in English there. Where
your readers also read a language Chromium does carry, as Nynorsk readers read Bokmål, add that
pair to `INTL_FALLBACKS` in `src/translations/intl-locales.ts` and they read in that language
instead. Every `Intl` call takes its locales from `intlLocales` in that file, which is what
keeps the rule the same everywhere; `tests/intl-fallback.test.ts` fails on one that does not.

Other relative times, "in 3 days" or "a month ago", are Day.js's. Where Day.js words your
language wrongly, as it wrote "za 21 dana" in Croatian for "in 21 days", compare its output with
`new Intl.RelativeTimeFormat('xx').format(21, 'day')` and add your language to `INTL_WORDED` in
`src/translations/dayjs.ts`. The browser then words them, for the unit and count Day.js chose.

:::

::: details Dates in a Sentence

A multi-day event's end names its last day, as in "until Monday, Jan 5 at 17:00". Your browser
writes that date in the card's language, so its order, its punctuation and the form of its
month are your language's own: "do pondělí 5. ledna", "eddig: jan. 5., hétfő", "~ 1월 5일
월요일". Where your language shortens a month to a number ("5. 1."), the card names it in full
instead. `months` names the months in the date column, and stands in for the browser's month
only where the browser has no data for your language, as Chromium has none for Icelandic.

The weekday in that date is yours: `fullDaysOfWeek`, put where your language puts the weekday.
Write each day the way your language writes it there: in lower case if it writes weekdays that
way inside a date, and in whatever form `multiDay` asks for. Polish `do` takes the genitive, so
its days read "do poniedziałku", not "do poniedziałek", and Estonian `kuni` the terminative,
"kuni reedeni". A day that takes an article carries it too: Greek writes "έως την Παρασκευή"
but "έως το Σάββατο", so each of its days has its own. Where every day takes the same article,
it can end `multiDay` instead, as in Spanish "hasta el viernes". If your word for "until"
follows the date instead of preceding it, use your word for "ends", the word your `endsToday`
begins with, and the card sets it off with your `separator` as it does `endsToday`: Finnish writes
"päättyy maanantaina 5. tammikuuta". A label works the same way: Turkish writes "bitiş: 5 Oca
Pazartesi".

`daysOfWeek` is different. Those are the short day names beside each date, and they take a
capital wherever a label would.

`npm run check:i18n` warns about a capitalized day your language writes in lower case. It
cannot check the ending, so check that yourself.

:::

::: details Times in a Sentence

`at` puts an event's end time in a sentence: after `endsToday` or `endsTomorrow`, as in "ends
tomorrow at 0:30", and after a date, as in "until Friday, Oct 23 at 17:00". The card writes
`at`, a space and the time. Two placeholders let a language write it its own way:

- `{time}` in `at` is where the time goes, for a language that marks a time with a suffix
  rather than a word before it. Hungarian's `at` is `{time}-kor`, so a date ends "okt. 23.,
  péntek 17:00-kor". Korean's is `{time}` alone, since a time after a date takes nothing there,
  and so are Lithuanian's and Chinese's, which write a date and its time side by side as CLDR
  does: "penktadienio 17:00", "10月23日星期五 17:00".
- `{at}` in `endsToday` and `endsTomorrow` is where the time goes, written with `at`, for a
  language that puts it inside the phrase. Hungarian's `endsTomorrow` is
  `holnap {at} ér véget`, so its card reads "holnap 0:30-kor ér véget". An all-day event has
  no time, and reads the phrase without it: "holnap ér véget". Anything written onto `{at}`
  with no space between goes with it, so Korean's `내일 {at}에 종료` reads "내일 0:30에 종료",
  and "내일 종료" all day. Chinese sets the time off with a space on each side, and both go
  with it between two Chinese characters: `明天 {at} 结束` reads "明天 0:30 结束", and
  "明天结束" all day.

`untilTime` writes a time alone after "until", with `{time}` where it goes: "until 1:35", the last
day of a timed event a card draws a day at a time, and a month's later day of an overnight event.
It is a string of its own, apart from `multiDay`, because a time often takes a different word
than a date does: Spanish writes "hasta el viernes" but "hasta las 1:35", French "jusqu'au
vendredi" but "jusqu'à 1:35". Where yours takes the same word, write `multiDay` and `{time}`, as
German does with "bis {time}".

No other string takes a placeholder. `npm test` fails if one is left in an event's time.

`separator` joins two parts of an event's time where English writes ", ": the all-day label and
what follows it, "All day, ends tomorrow", and a start time and the phrase saying when it ends,
"22:30, ends tomorrow at 0:30". Write what your language puts between two clauses there. Most
write ", ". Chinese writes "，", with no space, since the mark carries its own: "整天，明天结束".
Thai writes a space alone: "ตลอดวัน สิ้นสุดพรุ่งนี้". `npm run check:i18n` fails on a separator
holding a word, a tab or two spaces in a row. It warns on one the next word would touch, and
where your separator and CLDR disagree about your language writing ", ".

Where only the word before a time changes with the hour, write the one most hours take, as CLDR
and Home Assistant do: Ukrainian `at` is "о", though 11:00 reads "об одинадцятій", and Spanish
is "a las", though 1:00 is "a la una".

Where a time's ending changes with the number, no single string can carry it: Turkish writes
"0:30'da" but "17:00'de". Write the end as a label instead, as Turkish does with `bitiş: yarın`
and `saat`, which reads "bitiş: yarın saat 0:30".

:::

::: details Example: Adding German

1. Create `src/translations/languages/de.json`
2. Copy the structure from `en.json` and translate all values (not keys)
3. Create `src/translations/todos/de.json` the same way from `todos/en.json`, and add
   `import de from './de.json';` and `de: de,` in `src/translations/todos/registry.ts`
4. Add `import deTranslations from './languages/de.json';` and `de: deTranslations,` in
   `src/translations/registry.ts`,
   and `'de',` to `CARD_LANGUAGES` in `language-codes.ts`
5. Add a ``- **German** (`de`)`` entry to the list above

:::

### Translating the Editor

The visual editor's strings are optional and live separately, in
`src/rendering/editor/translations/[lang-code].json`. The editor is available in 15 of the
41 languages: English, which lives in code, and the fourteen with a file here — thirteen translated
in full, plus British English, which carries only the strings where it differs from US
English. The other 26 render the editor in English, which is fully supported.

Keep the editor's strings out of `src/translations/languages/`; `npm run check:i18n` fails if
they are there. English lives only in `src/rendering/editor/strings.ts`, and a translation file
uses the same keys, holding only the ones its language translates.

A partial translation is safe to ship. Each key falls back on its own, so anything you
leave out simply renders in English rather than looking broken. Register a new file with an
`import` and an `EDITOR_LANGUAGE_STRINGS` entry in `translations/index.ts`, using the same
lowercase key as the language itself, and add that key to `EDITOR_LANGUAGE_FILES` in
`translations/files.ts`. The build ships each language as a file of its own, `editor-<code>.js`,
which the editor loads only when it is drawn in that language.

A key ending in `.aliases` is never shown. It lists, separated by commas, the words people type
into the editor's search when looking for that setting, such as `12h` for Time Format. Write the
words your language's users would type rather than translating the English list, and leave the
key out where they would be the same, so the English words are searched instead.

### Translating the To-dos

The strings of [to-do lists](/features/todos) live in `src/translations/todos/[lang-code].json`,
apart from the card's, because only a card with lists needs them: they ship in `todos.js`, every
language in that one file. Every card language has one, holding every key of `todos/en.json`.
`viewTodos`, the To-dos view's name in the layout switcher, is the one to-do string in the card's own
file, since the switcher draws it before `todos.js` arrives.

A string that counts, such as `{count} overdue`, holds a form for each plural category your
language reaches for the counts 0 to 999, as `Intl.PluralRules` names them, and `other` always: Polish
has `one`, `few`, `many` and `other`, Japanese `other` alone. `npm run check:i18n` names any form
missing or extra.

Use Home Assistant's own words where its frontend has them, such as its words for a to-do list, a
due date and completed items, so the card reads like the rest of the dashboard, and the card's own
words for an event and for to-dos.

## 🏆 Acknowledgments

- **Original design inspiration** from [Calendar Add-on & Calendar Designs](https://community.home-assistant.io/t/calendar-add-on-some-calendar-designs/385790) by **[@kdw2060](https://github.com/kdw2060)**.
- **Interaction patterns** inspired by Home Assistant’s [Tile Card](https://github.com/home-assistant/frontend/blob/dev/src/panels/lovelace/cards/hui-tile-card.ts), which is licensed under the [Apache License 2.0](https://github.com/home-assistant/frontend/blob/dev/LICENSE.md).
- **Material Design ripple interactions**, originally by Google, used under the [Apache License 2.0](https://github.com/material-components/material-components-web/blob/master/LICENSE).

Calendar Card Pro is released under the [MIT License](https://github.com/alexpfau/calendar-card-pro/blob/main/LICENSE). Full third-party attributions are listed in [NOTICE](https://github.com/alexpfau/calendar-card-pro/blob/main/NOTICE).
