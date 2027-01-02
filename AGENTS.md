# AGENTS.md

Instructions for AI coding agents working in this repository.
Human contributors should read [CONTRIBUTING.md](./CONTRIBUTING.md) — this file is the
agent-facing summary plus the things that are easy to get wrong.

## Project

Calendar Card Pro is a custom Lovelace card for Home Assistant, written in TypeScript
with Lit 3 and bundled with Rollup into five ES modules — the card, its dialogs, its editor, the to-do
lists' file and the time-zone engine. It is distributed via HACS.

There is **no runtime framework beyond Lit** — no React, no state library. Keep it that
way; bundle size is a design constraint.

That constraint is about **shipped bytes**, so it governs `dependencies`, not
`devDependencies`. Build, docs and test tooling that never reaches `dist/` is not covered
by it. Adding one still needs a reason, but "bundle size" is not the argument against it —
measure the bundle instead. The Vitest suite below was added this way and moved the
production bundle by 3 bytes, all of which were a bug fix.

## Build commands

These are the npm scripts. Do not invent others — add one only when a command is run often
enough that people will otherwise get it wrong.

| Command                | Output                                                                       | Element names                                           | Logging |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- | ------- |
| `npm run dev`          | `dist/calendar-card-pro-dev.js` + `dist/editor-dev.js` + `dist/todos-dev.js` | `calendar-card-pro-dev`, `calendar-card-pro-dev-editor` | verbose |
| `npm run build`        | `dist/calendar-card-pro.js` + `dist/editor.js` + `dist/todos.js`             | `calendar-card-pro`, `calendar-card-pro-editor`         | silent  |
| `npm run lint`         | — (eslint, `--fix`)                                                          |                                                         |         |
| `npm run format`       | — (prettier, `--write`)                                                      |                                                         |         |
| `npm test`             | — (vitest, single run)                                                       |                                                         |         |
| `npm run check:format` | — (prettier, `--check`)                                                      |                                                         |         |
| `npm run check:i18n`   | — (translation wiring check)                                                 |                                                         |         |
| `npm run check:docs`   | — (docs/config parity check)                                                 |                                                         |         |
| `npm run check:bundle` | — (emitted-file check)                                                       |                                                         |         |

`lint` covers **`src/`, `tests/` and `scripts/`**; `format` and `check:format` cover the
**whole repo**. `scripts/` was outside both until v4 — 220 KB of logic that gates every PR,
watched by nothing, which is how three of those files drifted out of prettier style
unnoticed and how a typo'd global shipped in a gate. It is linted under a **second, weaker
config block**, because
these are plain Node ESM rather than TypeScript: prettier plus a handful of core correctness
rules, no type-aware rules, and deliberately **no `no-undef`** — the scripts legitimately use
Node globals, and declaring them would mean depending on a package that is not a direct
devDependency. So a typo in a global reads as valid in `scripts/` where `tsc` would have
caught it in `src/`.

**`check:format` is the only step that actually gates formatting**, and it exists because
the obvious-looking enforcement was never real. `prettier/prettier` is an eslint _error_
rule, but `lint` runs with `--fix`: in CI a misformatted file is rewritten in the throwaway
checkout and the step exits 0. Meanwhile eslint never saw markdown, YAML or JSON at all.
Both holes were open until v4, by which point ten documentation files had drifted — the
README and the release notes among them. Run `npm run format` before committing; the gate
fails the PR if you forget. `wrangler.jsonc` is the one deliberate exclusion, for the reason
recorded in `.prettierignore`.

Three further scripts build the documentation site (see _Documenting a change_):
`docs:dev` (dev server), `docs:build` (static build into `docs/.vitepress/dist/`, the
command Cloudflare runs), and `docs:preview` (serve the built output).

**The card ships as five bundles, a time-zone engine and a file per language.**
`rollup.config.mjs` exports an **array of six configs**, so each build emits the files named in
the table above, `dialogs.js`, `year.js` and `zone.js` (`dialogs-dev.js`, `year-dev.js` and `zone-dev.js` in a dev build).
The dialogs are fetched by every card once it has drawn (see _The dialogs' file_ below). The editor is fetched only when
someone opens it — which keeps it off every dashboard load — `todos.js` only by a card with to-do
lists (see _The to-do file_ below), `year.js` only by a card that shows Year (see _Year's file_ below), and `zone.js` only by a card drawing in a time zone other than
the browser's (see _Time zones_ below). The editor build also writes each editor translation but British English into a file
of its own, `editor-de.js` and so on (`editor-dev-de.js` in a dev build), and the editor
fetches only the language it is drawn in. The card build does the same for each card language
but English and British English, `calendar-card-pro-de.js` and so on, holding the card's strings
and the to-do strings, and the card fetches only the language it is drawn in. Every file has a stable, human-readable name.
`hacs.json` names the card and needs no change; HACS downloads every asset attached to a
release, and `filename` only selects which one becomes the Lovelace resource. Five
consequences worth holding on to: **no emitted file may import another**, **every emitted
file must sit directly in `dist/`** because HACS fetches no subdirectories, **`import.meta`
must survive into the output** (below), **both bundles stamp the same version** so the card
can warn when a stale editor is paired with a fresh card, and **each language file carries
the version and a fingerprint of the English keys**, so the editor or the card refuses a stale
one and shows English instead. `todos.js` keeps the first three, carries the card's version and its own
kit version, and the card refuses it on either mismatch. `npm run check:bundle` enforces all
of that, and also that no
translation is left inside `editor.js`, the card or `todos.js`, and no Day.js locale anywhere but in
the card's language files, one each. Nor is Day.js itself inside the editor: any editor import that
leads to `utils/format.ts` brings it, which is why `entities.ts` › `resolvedLabel` mirrors the card's
resolver by hand.

**The report on a configuration** (`config/v8/report.ts`), which names every setting the card could
not use, is in the editor's file. A released card prints errors alone, so it was 3 KB gzip -9 on every
dashboard for nobody. The card loads `editor.js` for it (`_reportConfig`) only where somebody set
`window.calendarCardProLogLevel` or `calendarCardProDebug` (`utils/log-level.ts`), in a dev build
too, asked at every draw, since Home Assistant keeps the cards of a view that is left. `docs/contributing.md` tells a bug reporter how. Import it
from nothing the card loads: `check:bundle` reads one such warning from the built pair.

**A released build holds no `Logger.debug` or `Logger.info` call** (`dropQuietLogs`, 3.5 KB gzip
-9); only a dev build prints those. A message someone needs for a bug report is a `Logger.warn`,
which a released card prints at level 1: one line naming no event, entity or template, and said once
through `warnOnce` (`utils/warn-once.ts`), which counts it only when it prints, since the level is
mostly set on an open page. The build fails on a dropped call holding more than plain values and the
calls and getters known to change nothing (`PURE_IN_LOGS`, `READ_IN_LOGS`: add one only after
reading it), and on a logger imported or used under any name but `Logger`, whose calls would stay.

**The dialogs' file.** What a press opens over the page is `dialogs.js`: the event popover, the Day
Panel, search, the date and time pickers, full size and their shell, and the card's messages. It is about 58 KB gzip -9 that no first
paint waits for. The card imports the types of those modules and never a value, and opens one through
`_showDialog` or `_withDialogs`, which hold a press until the file is there. A dialog may import
anything of the card's: the build turns such an import into the kit, so **add the name to `cardKit`
in `src/utils/dialogs-loader.ts`**, or it fails and says which. A new module of the dialogs' own goes
in `DIALOGS.modules` (`scripts/file-kits.mjs`). Both files carry a stamp of the dialogs' sources and
the card refuses any other file, so there is no kit version to raise. Tests have the dialogs from the
start (`tests/setup/dialogs.ts`); `tests/dialogs-file.test.ts` takes them away. 🚨 **The dialogs
extend Lit's element from another file than Lit's**, so a member terser shortened there can land on
one of Lit's own short names and break every dialog, in production alone. The build reserves those
names, and `check:bundle` runs the built card and opens every dialog (`scripts/run-built-card.mjs`).

**Year's file.** The layout Year is `year.js`, its sources in `src/year/`. A card fetches it when it
first shows Year (`src/utils/year-loader.ts` › `loadYear`), never when idle, so a card that doesn't
show Year loads nothing more. It is built as the dialogs are, by the same functions: a module there
imports the card's as any module does, **a name it takes goes into `cardKit` in `year-loader.ts`**, and
a new module of its own into `YEAR.modules` (`scripts/file-kits.mjs`). Both loaders fetch through
`src/utils/kit-file.ts`. What the card and Year call on each other crosses two files that are shortened
apart, so those names are never renamed (`YEAR_SOURCES` in `rollup.config.mjs`).

**The to-do file.** Everything a card with to-do lists needs beyond the eager seams lives in
`todos.js`: its stylesheet, its English strings, the store and the write
coordinator (`src/todos/store.ts`, `ops.ts`), and, as later landings add them, the views and the
sidebar. The card imports it once per page, by a URL it
computes beside its own (`src/utils/todos-loader.ts` › `todosModuleUrl`, query copied as for the
editor), and hands it Lit and the logger through a kit (`src/todos/kit.ts`), so it carries no
Lit runtime and defines no element. The build fails if anything outside `src/todos/` and
`src/translations/todos/` reaches its graph (`rollup.config.mjs` › `todosGraph`). What it needs of
the card's own code comes through the kit too, as the very function: its `Intl` calls take their
locales from `src/todos/intl-locales.ts`, which the kit fills with the card's `intlLocales`, and
`tests/intl-fallback.test.ts` fails on a call that does not, or on a binding that is not the
card's. It asks the card's `supportsColorMix` the same way before writing a mix into a style, and reads
every day and wall clock through the card's time-zone layer, which the kit hands
`src/todos/zone.ts` (see _Time zones_); `tests/zone-todos.test.ts` fails on a binding that is not
the card's.
A card without lists never asks for it, and `tests/todo-zero-impact.test.ts` holds every such
card's DOM and activity byte for byte.

**Why a language is a file of its own.** The translations were half the editor: 539 KB of
1,040 KB raw, measured on a production build of cd58d4ac, and every editor open downloaded
all eleven.
A language file is the same positional vector the editor already decoded, so each costs about
14 KB gzip -9 and opening the editor in German downloads about 161 KB rather than 297 KB.
Nothing changes for a dashboard, which never loaded the editor, or for what HACS stores, which
is every release asset. Three alternatives were weighed: grouping languages saves file count
and makes every user download someone else's; JSON is fetched rather than imported, and HACS
writes a `.gz` beside `.js` files only, so it transfers four to six times more; and a keyed
map instead of a vector is 40% larger per file. The editor draws nothing until its language
settles (`_language` in `element.ts`), because labels, helpers and the search index are kept
by language; drawing in German before German arrived left Quick Setup in English for good.
Tests hold every language from the start (`tests/setup/editor-languages.ts`);
`tests/editor-language-files.test.ts` takes that away to test the loading.

**The card's languages are files of their own too, behind its first draw (backlog item 686).**
The card's 39 tables and `todos.js`'s 39 were 41 KB gzip -9 of `todos.js` and 13 KB of the card,
paid on every cold load whatever the language. Each card language but English now ships as
`calendar-card-pro-<code>.js`, about 1.5 KB gzip -9, holding the card's table (`k`, `s`) and the
to-do table (`t`, `d`); the card and `todos.js` keep English as the per-key fallback. One file
per language, not one per surface: a card with lists would otherwise fetch two, and the to-do
strings are a kilobyte. The editor's files stay apart, because folding them in would charge
every German dashboard for an editor it rarely opens. The difference from the editor is that a
dashboard must not draw piecemeal. A file the card asks for resolves only once the dashboard's
own work leaves the main thread free, after the card's first paint even from cache, so the card
holds that paint for it (`_holdFirstPaint`, `FIRST_PAINT_HOLD`), under the one hold and timeout
`todos.js` already had: a German card appears once, in German. It asks as soon as the language is
known, from `language:` in `setConfig` or the first `hass`, even one set while the draw already
waits for `todos.js`; the hold waits only for the language last asked for, never past its one
timeout. A language changed later keeps the old one drawn until the new file is in
(`_adoptLanguage`). `todos.js` reads its table through the kit (`todoLanguage`) and checks its own
fingerprint (`todos/strings.ts`); a language whose table is missing or refused shows its to-dos in
English, never in a neighboring language, as the card's own strings do. The language's Day.js
locale is in the same file (`r`), cut to its relative times: the 39 together were 6 KB gzip -9 of
the card. The card keeps each as it loads (`relative-grammar.ts`) and hands it to Day.js as an object,
so nothing is registered, and a card whose file failed writes "in 3 days" in English like the rest.
Tests hold every language from the start (`tests/setup/card-languages.ts`, through `vi.mock` so a fresh module
holds them too); `tests/card-language-files.test.ts` takes German away to test the loading and the
hold.

**Why three builds and not one build with code-splitting.** Rollup, given one entry and a
dynamic `import()`, puts the modules the card and editor share into a chunk that the
editor imports _back from the card_. That is the one thing which cannot work here: the
import would read `./calendar-card-pro.js` while HACS had loaded that very file as
`./calendar-card-pro.js?hacstag=…`, and a browser treats those as two different modules.
The card evaluates twice, the second `customElements.define` throws, and the editor is
dead — possibly the card too. Three entries remove the trap at its root rather than working
around it: no emitted file imports another at all, so there is nothing for the query to
be dropped from. The card names the editor and `todos.js` through URLs it computes at runtime
(`src/utils/editor-url.ts`, `src/utils/todos-loader.ts`), which are invisible to the module
graphs.

The cost is that the shared modules are **duplicated into the editor** — measured at
+16.8 KB gzip, paid only by people who open it. Two things make that acceptable rather
than merely tolerable. The eager path got _smaller_: a split entry has to export its
shared modules, and exported symbols resist mangling and inlining, so collapsing the card
into one self-contained file saved 1.1 KB gzip on the file everyone loads. And the
duplicated module state is inert — the card never reads a string the editor registered,
the editor resolves its own; `CURRENT_LOG_LEVEL` is a build-time constant and identical in
both; and the once-per-session banner flag is only ever touched card-side. One piece of
mutable state is shared on purpose: the avatar picture holder (`rendering/picture.ts` ›
`holdPicture`, backlog item 850) is the card's, and `getConfigElement` hands it to the editor
element it makes, as the kit hands it to `todos.js`. The editor's own copy stays as the fallback
for an editor no card handed one, so a stale pairing holds a picture twice rather than not at all.
Check that this still holds before moving anything shared and mutable across the boundary.

🚨 **Quote the compression level with any gzip figure, or the number is not comparable.**
Two sessions reported the eager chunk at 56,792 and 56,932 bytes gzip and both were right —
the file was byte-identical, `sha256:9d5724202bbb…` in both cases. The same bundle measures
three ways:

| tool                             | bytes  |
| -------------------------------- | ------ |
| `gzip -9 -c`                     | 56,792 |
| `node zlib.gzipSync` (default)   | 56,907 |
| `gzip -c` (level 6, the default) | 56,932 |

A 140-byte spread is the same order as several real optimizations recorded in this file, so
an unqualified figure can manufacture a regression or hide one. **Raw size plus a hash is the
comparison that cannot drift**; gzip is for reporting, and only against another figure taken
the same way. Note also that equal raw sizes do not prove identity — hash them.

**And the build variant is a second axis, which is easier to get wrong than the first.**
The dev bundle is what a session has to hand; the production bundle is what users load.
Same source, the nine full editor translations of the time, four legitimate answers for one
chunk:

|                 | `gzip -6` | `gzip -9` |
| --------------- | --------: | --------: |
| `editor-dev.js` |    82,772 |    81,979 |
| `editor.js`     |    82,768 |    81,975 |

Two sessions reported 81,979 and 82,768 for the same commit, and both were right. Say
which build and which level, or the number is only comparable to itself.

**Cache-busting is by query propagation, not by content hash.** `/hacsfiles/**` is served
`max-age=2678400` — one month — and HACS appends `?hacstag=` to the _registered resource
only_, so a sibling file gets no cache-buster of its own. `getConfigElement()` therefore
copies the card's own query onto the editor's URL, making the editor bust exactly when the
card busts. It is strictly better than the content hashes it replaced, which never
responded to the dev deploy's `?v=` bump at all: a hash only changes when the editor
itself changes, so a shared-module change reloaded the card and left a stale editor. The
editor passes the query on to its language file in turn (`languageFileUrl`), so all three
bust together.

🚨 **`import.meta` compiles to `{}` under any esbuild target below `es2020`.** That makes
`import.meta.url` `undefined` and the editor unloadable, and it is invisible to every
other gate — it typechecks, builds, lints and tests clean. The target is `es2021` since
v5, which keeps it as written, but it was `es2017` for years and survived only because
`supported: { 'import-meta': true }` in the `esbuild()` options declared it. That flag
stays as the guard against the target ever dropping again, and `check:bundle` asserts the
result. Do not remove either.

**Why `es2021` and no lower or higher.** The esbuild plugin transforms our own TypeScript
only; Lit 3 arrives untransformed and already uses `??=`, so ES2021 is the bundle's real
floor whatever the target says. Lowering our code beneath it cost bytes and bought no
browser, and a higher target would let our own code raise the floor. `tsconfig.json`
stays at `ES2017` on purpose: the plugin hands it to esbuild, which derives
`useDefineForClassFields` from its `target`, and Lit's decorated properties need the
assignment semantics an `ES2017` target implies. Raising that one is a different change
with a different risk.

**The two builds are not interchangeable.** `rollup.config.mjs` switches on `NODE_ENV`
and rewrites both output filenames _and_ the custom element names, so a dev build
registers as `calendar-card-pro-dev` / `calendar-card-pro-dev-editor` and emits
`-dev`-suffixed files. This is deliberate: it lets a dev build run side by side with the
HACS-installed release in the same Home Assistant instance. Never hand someone a
`npm run build` artifact for local testing — they need the `-dev` one. The editor filename
the card names follows the same `replace()` mechanism as the element names; a mismatch
there is a dead editor that builds perfectly and 404s only when someone opens it.

`npm run dev` runs `rollup -c --watch` and does not exit. For a one-shot dev build in
automation, use `npx rollup -c` (same config, no watcher). Either way the build first
removes anything in `dist/` it will not itself write — not the whole directory, because
the watcher rebuilds only the config whose inputs moved and a wipe would delete the editor
on every card-only edit. What it is guarding against is the _other_ variant's output: dev
and production files have different names, so without it a `npm run build` after a
`npm run dev` would leave the dev files behind for `release.yml`'s `dist/*.js` glob to
publish.

There **is** a test suite — Vitest with happy-dom, in `tests/`. It does not aim at coverage;
it pins the things that have actually broken (the translation wiring, config normalization)
and the rendered list-view DOM, so a refactor that changes output fails loudly. Validate
changes with:

```bash
npx tsc --noEmit   # typecheck — not exposed as an npm script
npm run lint
npm run check:format
npm test
npm run check:i18n
npm run check:docs
npm run docs:build
npm run build
npm run check:bundle   # after the build — it reads dist/
```

Those nine are every npm gate CI runs, so a green local run should mean a green PR —
**provided you run them on the Node version in `.nvmrc`.** CI reads that file, and results
that pass through zlib or npm are not portable across majors. A gate reconciling the gzipped
transfer sizes documented in `docs/guide/installation.md` was written and proven green on
Node 25, then failed in CI on Node 22, the pin at the time: the two runtimes compress with
different zlib builds, so identical bundle bytes compressed to 57,860 and 58,448 — a ~1%
spread that happened to straddle a kilobyte. Nothing was wrong with the bundle or the figure.
`nvm use` first, or run the gate under the pin without switching:

```bash
npx -y -p node@24 node scripts/check-bundle.mjs
```

This is the same class of failure as the `.nvmrc` / `.node-version` drift described under
_Docs site deployment_, arriving from the other direction: there the two pinned files
disagreed, here the developer disagreed with both. Byte counts are reproducible and can be
asserted exactly; anything a compressor or a package manager produces needs either the
pinned runtime or a tolerance.

**Matching the major is not always enough.** `.nvmrc` pins only the major, and `setup-node`
resolves it to the newest patch at run time — so a gate whose oracle is data bundled _inside_
Node can disagree between two runtimes that are both honestly on the pinned major. It
happened on Node 22, the pin before Node 24. `tests/first-day-of-week-locale.test.ts` reads
week-start data from the runtime's own CLDR
via `Intl.Locale`, and CLDR 48 moved Iceland from Monday to Sunday: Node 22.18.0 ships CLDR
47 and fails, Node 22.23.2 ships CLDR 48 and passes, on identical source. A reviewer running
22.18.0 reported the suite red on a tip where CI was green and proposed deleting the correct
`is: 0` entry — a change that would have turned CI red and shipped the wrong week start to
Icelandic users. The command above is written as `node@24`, not an exact patch such as
`node@24.21.0`, precisely
because the floating form resolves the same way CI does; pinning an exact patch reintroduces
the problem it looks like it is solving. When a local gate disagrees with a green CI run on
the same commit, suspect the runtime before the code.

`check:docs` is the one that
surprises people: it is described under _Documenting a change_ below, which makes it look like a
docs-only concern, but it gates **every** PR. A change touching no `src/` file at all can
still fail it. Adding a config option without a reference-table row fails it too — which is the
point.

`docs:build` is not redundant with it. `check:docs` reads the Markdown as text; `docs:build`
compiles it, so it is the only gate that sees a page VitePress cannot parse. A stray `{{ … }}`
in prose — easy to write in a Home Assistant card's docs, where that is Jinja rather than Vue —
passes `check:docs` and fails the build. Check 20 in `check-docs.mjs` reconciles this list
against `ci.yml`, because it silently went stale once when `docs:build` was added to CI.

Two things to know before trusting it. `tests/list-dom.test.ts` snapshots serialized DOM, so
an intentional markup change means **reading** the snapshot diff and committing it, not
deleting the file. And the suite is built from **default config**, which means an option
defaulting to `false` renders nothing and is invisible to it unless a test sets it — four
branches were missed that way, including two the suite existed to protect. When you add a
config option, add a test that turns it on.

🚨 **`tests/todo-zero-impact.test.ts` is the proof that to-do lists cost a card without them
nothing**, and it is read the same way. For each no-list configuration it records the card's
and the editor's DOM, line per node, and everything they did: `hass` reads, messages, fetches,
timers, observers, listeners, stylesheets and storage, bytes included. The records were taken
on the tree before any to-do code existed. A diff there means a card without lists changed,
whatever the change was for; read it, and fix the code rather than the record. One case,
`reconfigured-from-a-list`, is a card that had lists, so it is compared through a rule
(`beyondRebuild`) that allows its one rebuild and its release of the lists' leases and nothing
else; a test beside it proves the release finishes.

**A default that changes for every card changes those records on purpose**, and from then on they
say what changed, no longer that none of it is the to-dos'. The control in the same file says that
from one build alone, with nothing stored (`tests/helpers/no-list-control.ts`): a ledger, that a
card without lists crosses none of the boundaries to-do work has to cross, whatever the function is
called and wherever it lives; and a relation, that of two cards which differ in to-do options alone
the one does exactly what the other does. Neither moves with a default. So read such a diff as
before, and never take a new record while the control fails. Three failures ask for a decision
rather than a fix: a walk over every state of `hass`, which reads the lists too, so a case that
walks for another reason says so (`walks`); a module of `src/todos/` the card's own file now
imports, or a new `import()` of a URL; and a function a card with lists brings that nothing names
as the to-dos' (`TODO_CALLERS`). **What it can't see** is something every card does alike that
crosses no boundary and names no to-do, such as an unmarked wrapper or an idle timer: both cards of
a pair have it, so only the records or a reader finds it. The editor is held to the ledger alone,
since its pages name to-dos on purpose.

🚨 **A fake `hass.connection.subscribeMessage` must refuse `calendar/event/subscribe`.** Since
v5.1 the card subscribes to every calendar it shows (`src/utils/live-calendars.ts`). A fake that
resolves any subscription and never pushes leaves each calendar waiting
`FIRST_PUSH_TIMEOUT` for a first push before it falls back to REST, so the card sits in its
loading state and the test fails for a reason it never names. Nineteen tests in three files
failed that way at once, and a fourth fake passed only by accident, its weather payload read as
a failed calendar. Unless the test is about live updates, answer it as Home Assistant before
2026.5 does, with `Promise.reject({ code: 'unknown_command' })`; `tests/live-updates.test.ts`
has a fake that pushes.

🚨 **A card with to-do lists waits for `todos.js` before it first draws, and its lists remember
their last snapshot.** The wait is `FIRST_PAINT_HOLD` (`scheduleUpdate`), so a test whose
`loadTodos` never settles waits that much fake time on every mount and its `updateComplete` never
resolves; set the hold to 0 for the file, as `tests/todo-seams.test.ts` does. The snapshots live in
`localStorage` (`src/todos/cache.ts`), so a list a later test in the same file holds starts `ready`
with an earlier test's items unless the file clears storage between tests, as
`tests/todo-store.test.ts` does.

The card also subscribes with `subscribe_condition` for each visibility condition only Home
Assistant can judge (`src/utils/core-conditions.ts`). A fake that resolves it and never pushes is
harmless there, as such a calendar stays hidden until an answer comes, which is what a test of
those conditions expects anyway; to make one show, push an answer, as `withCore` in
`tests/visibility-card.test.ts` does.

**The same holds for `todo/item/subscribe`.** A card with to-do lists subscribes to each
(`src/todos/store.ts`), and a fake that resolves the subscription and never pushes leaves every
list loading. Unless the test is about to-dos, refuse it with
`Promise.reject({ code: 'unknown_command' })`, which the card reads as to-do lists not set up;
`tests/helpers/todo-fakes.ts` has a fake that pushes snapshots and answers writes.

🚨 **A configuration is never changed once it has been resolved, and neither is the answer.**
`resolveEffectiveConfig` remembers its answer per configuration object and view, and
`resolveViewOption` reads it, so an edit made in place afterwards is never seen: the next caller
gets the answer for a configuration that no longer exists. Build a new object instead, as every
caller in `src/` does. `tests/setup/freeze-remembered.ts` freezes every remembered configuration,
the view blocks it holds and its answer for the whole suite, so code or a test that edits one
throws where it does. Seven tests edited one when the memo arrived, and one of them failed on the
stale answer.

🚨 **A test that walks a table's own keys cannot notice a key leaving it.** The idiom
`for (const key of Object.keys(TABLE)) expect(somethingAbout(key)).toBeDefined()` reads
like coverage and is not: delete an entry and the loop runs one fewer time, so the suite
stays green while the table quietly shrinks. This has been found three times — 24 of 54
`COLUMN_OVERRIDE_KEYS` entries, 2 of 6 `VIEW_SCOPE` entries and 4 of 5
`DEPRECATED_CONFIG_MAP` entries were each removable with every gate passing. The damage is
always silent, because these tables describe what the card tells the user rather than what
it renders: an editor field stops saying an option is inert in this view, or a removed
option stops being reported at all. **Pin the whole table by value** (`toEqual` on a
normalized copy) or reconcile it against a second surface, so both directions — a dropped
entry and an unexplained new one — fail. When sweeping for this, blank one line at a time,
run `npx tsc --noEmit` first as a cheap kill, and restore with `cp` from a backup, never
`git checkout --`.

🚨 **The same trap one level down, on the options a dropdown offers — and this family is
now enforced by `check:i18n` rather than by the suite.** Measured across every card-wide
option table: **9 of 15 lose an entry with the whole suite green**, `time_format` losing
`12` and `start_date_mode` losing `offset` among them, which takes a documented setting out
of the editor while its control, its helper text and its translations all stay put. Only 6
were pinned, and one of those (`view`) only because `VIEWS` drives the renderer as well.

`checkEditorOptions` closes it in both directions, and the interesting part is how it gets
the key. It is not modeled: **three** shapes are live — the node's own name (`view`, or
`week_number_mode`, the synthetic field standing in for `show_week_numbers`), its
group-qualified name (`column.min_days_fallback`), and the per-calendar prefix
(`entity.show_time`) — and nothing stops a fourth, a control labeled through a key that is not
its name at all. Until v5 the per-view exception picker did exactly that: `unionPickerField`
labeled a node _named_ `show_week_numbers` through `week_number_mode.option.*`, a key the built
schema had thrown away. So the schema is built under a sentinel language
that echoes every key back instead of resolving it, and each option's `label` is then
literally the key the editor asked for. Reconciling on **keys** rather than on per-control
sets of values is also what removes the need for an exception list: card-wide `event_type`
deliberately offers no `inherit` where the per-calendar one does, and the two never meet
because they resolve through `event_type.option.*` and `entity.event_type.option.*`.

Two things to know before touching it. The sentinel is registered in
`EDITOR_LANGUAGE_STRINGS` and removed in a `finally` — insurance, not a live guard, because
`checkEditorTranslations` reconciles the entries it parses out of the index module's
_source_ rather than the runtime object's keys, so a leaked entry is invisible to it, at 0
errors when planted. And an option whose label is **not** an option-label key is an error
rather than a skip — a dropdown labeled outside the string table is untranslatable, and
treating it as out of scope is how a gate silently stops covering the thing it was written
for.

### The suite runs as six projects, and the split is load-bearing

`vitest.config.mjs` defines a `projects` array, so `npm test` runs the same files under
more than one timezone:

| Project        | `TZ`               | Files                                                      |
| -------------- | ------------------ | ---------------------------------------------------------- |
| `unit`         | `UTC`              | `tests/**/*.test.ts`, **excluding** `*.dst.test.ts`        |
| `dst-berlin`   | `Europe/Berlin`    | `tests/**/*.dst.test.ts`, `*.zone.test.ts`                 |
| `dst-sydney`   | `Australia/Sydney` | `tests/**/*.dst.test.ts`, `*.zone.test.ts`                 |
| `dst-new_york` | `America/New_York` | `tests/**/*.dst.test.ts`, `*.zone.test.ts`                 |
| `dst-azores`   | `Atlantic/Azores`  | `tests/**/*.dst.test.ts`, `*.zone.test.ts`                 |
| `dst-santiago` | `America/Santiago` | two `.dst` files of its own, named below, `*.zone.test.ts` |

The UTC pin on `unit` is deliberate and must stay — without it a date renders one way
locally and another in CI. But UTC is also the **only zone with no DST transitions**, so any
arithmetic that assumes every day is 24 hours long is unconditionally correct there and can
be wrong everywhere else. Both week-number functions shipped broken that way for every
release up to v4: wrong on roughly one date in seven under real zones, with a green suite
and a dedicated `tests/column-week-numbers.test.ts` that was structurally incapable of
seeing it.

Hence the four extra projects, and **each is required for a different reason**. Berlin and
Sydney cover the hemispheres: the drift is negative north of the equator and positive south
of it, so `Math.floor` and `Math.ceil` fail in _opposite_ hemispheres. Berlin alone proves
nothing about a `ceil`; Sydney alone proves nothing about a `floor`. Reverting either fix in
`src/utils/format.ts` turns exactly one of those two projects red and leaves the other, and
`unit`, green.

New York covers the **offset sign**, which the other two cannot. Berlin and Sydney are both
_ahead_ of UTC, so parsing a date-only string as UTC midnight rather than local midnight
still lands on the correct local calendar day in both — the exact one-line "simplification"
that would render every all-day event a day early for every user in the Americas. Planting
it fails `tests/all-day-parse.dst.test.ts` twice under Berlin, twice under Sydney, and
**seventeen times** under New York, while all of `unit` stays green.

Azores covers **a transition at local midnight**, which none of the other three has. There
the spring-forward day has no 00:00, so its local midnight is 01:00, and its offset crosses
from behind UTC to UTC itself, so UTC midnight lands on different local days at the two ends
of an event. Splitting all-day events was wrong three ways there in every release from
v2.4.0 to v5.0.0, with the other three zones green: a one-day event read as two days, a two-day
one as one, and an event running past the spring change lost its last day.
`tests/all-day-multiday-split.dst.test.ts` pins them, and planting either fix's revert fails
only `dst-azores`. When you add a zone, say which failure mode it is the only one able to see.

**Santiago repeats 23:xx rather than an hour earlier in the day.** Of the `.dst` files it runs
only two, which the general projects exclude. `tests/list-repeated-evening.dst.test.ts` is the List split
regression: in the repeated hour, constructing the first day's end as local 23:59 selects its
first occurrence, before an event that started in the second.
`tests/grid-move-midnight-change.dst.test.ts` is a grid drop late on the day the clocks go back:
there a two-hour event dropped at 22:30 ends in the second 23:30, before the next midnight, which
a drop measured against a 24-hour day clamps to 22:00 (backlog item 903). It runs each case in
the browser's own zone and again on a card reading Santiago from a UTC browser. The other projects do
not repeat that hour and cannot expose either defect.

**Every general `.dst.test.ts` file runs under Azores, so write its zone tables and guards for it.**
Its summer offset is zero, so a fixture meant to read differently from UTC belongs in January,
where every zone here is off UTC; a June one proves nothing there. Its spring day has no 00:00,
so a "midnight" is the day's first moment, 01:00 on that day, and a helper that steps a `Date`
by `setDate` keeps whatever hour the last step landed on. Ten files written before the project
existed broke one of those two ways and were excluded from it until v5.1. One of them,
`tests/grid-geometry.dst.test.ts`, also found a real case: a grid block carried over into the
spring day started an hour down. Planting the revert of that fix fails only `dst-azores`.

So: **name any timezone-sensitive test `*.dst.test.ts`** and it picks up all four zones
automatically. Give it a guard test asserting the January and July offsets differ, so it
fails loudly instead of silently proving nothing if it is ever run under UTC —
`tests/week-number-dst.dst.test.ts` has one to copy. The `exclude` on the `unit` project is
what stops those files running a fifth time under UTC; do not drop it.

🚨 **The transition is the famous exposure; the plain offset is the bigger one, and it
was uncovered until v4.1.** Everything above is about DST _transitions_, which touch two
days a year. Under `TZ=UTC` a local clock reading and a UTC one are the **same number**
on every day of the year, so any code reading `getHours()` is equally untested — and
`formatTime`, which prints the time on every timed event, had no `.dst.test.ts` at all.
Rewriting it to `getUTCHours()`/`getUTCMinutes()`, and rewriting `formatEventTime`'s
single-day-versus-multi-day test to compare UTC calendar days instead of local ones, each
left the **whole suite green** while misprinting the time for every user outside UTC.
`tests/event-time-zone.dst.test.ts` closes that; the first now fails 5 assertions in each
zone and the second 1–2.

Two things that file is worth copying. Its oracle is `Intl.DateTimeFormat`, **not**
`Date.prototype.getHours` — the code under test is built from the `Date` getters, so an
expectation derived from those same getters restates the implementation instead of
checking it. And it says plainly that **no zone is uniquely required there**: all three
catch both mutations and any non-UTC zone would, which is a weaker claim than the
week-number file's and the honest one. Do not assert a zone is the only one able to see a
failure without planting it in the other two.

**A snapshot diff you did not intend is usually a whitespace error, not a rendering
change.** The serializer normalizes whitespace _between tags only_; whitespace adjacent to
a text node survives verbatim, so the literal source indentation inside an `html` template
is part of the oracle. Moving a template therefore means **preserving its original absolute
indentation**, even where that looks wrong at the new nesting depth — which is why
`leaves.ts` carries function bodies indented as though they were still nested.

**Prettier _does_ reformat inside `html` tagged templates, and it will fight you here.**
An earlier version of this file claimed the opposite, and that claim was wrong: run
`npm run format` on a single-line template and it reflows the embedded HTML, re-indenting
and breaking lines. The reason the claim survived so long is an asymmetry worth knowing —
**Prettier preserves significant whitespace it already finds, so most existing templates
round-trip unchanged** (since 3.9, one shape does not; see below), and it breaks as
`</span\n><span` so no new text node appears
between inline elements. But a template deliberately written to have _none_ gets the
indentation put back. **Deliberate whitespace needs `// prettier-ignore`**; `leaves.ts`
uses it at **nine** sites, most of them under a comment naming the whitespace it protects; the
original three were each added after `npm run format` reintroduced the exact spaces a fix had
just removed and turned five tests red. Two more directives there are the Prettier 3.9 ones described below.
Locate them with `grep -n "prettier-ignore" src/rendering/leaves.ts` rather than by line
number; they move whenever someone edits a comment above them. If you find one and
wonder whether it is still needed, run the experiment rather than reasoning about it —
delete it, **run `npm run format`**, then `npm test`. The format step is the whole
experiment: without it the directive's removal changes nothing and the whole suite still
passes, which reads as "safe to delete" and is not.

🚨 **Run it per site, because the nine do not answer the same way.** This section once
listed three sites and said all three were load-bearing, and both halves went stale. Measured
one at a time on the v5 tip, each with the format step, against an unmutated control that
passed every test:

| site, by the symbol it guards                  | on removal + `npm run format`                |
| ---------------------------------------------- | -------------------------------------------- |
| day-header weather badge (`renderDateWeather`) | 6 tests fail                                 |
| title (`title`)                                | 30 tests fail                                |
| summary row (`renderEventTitle`)               | 27 tests fail                                |
| event weather badge (`renderEventWeather`)     | 4 tests fail                                 |
| title pill (`titleContent`)                    | **suite stays green**                        |
| split time (`timeValue`)                       | **suite stays green**                        |
| all-day badge (`allDayBadgeEl`)                | **suite stays green**; Prettier changes none |
| folded time/countdown spans (`timeText`)       | **suite stays green**                        |
| Now run (`timeContent`)                        | **suite stays green**; Prettier changes none |

A green row does not make a directive dead, and deleting one on that result alone would be the
trap this section is about arriving from the other side. Prettier _does_ reformat three of the
five, and the folded spans show how: `<span class="time-text"\n  >`, breaking **inside** the
tag, which is the `</span\n><span` asymmetry two paragraphs up doing its job. No text node
appears, so the DOM is identical and no snapshot moves. What the directive buys there is the
source reading as the single line the browser sees, instead of the `>`-on-its-own-line form
that is exactly what the comment above it is warning against. The all-day badge's and the Now
run's directives change nothing today, because Prettier leaves those templates as they are;
they are there for a version that would not. Keep them; they are documentation that happens to
also be a guard, and the four red rows prove the guard is real.

🚨 **Since Prettier 3.9, a template with a multi-line `${…}` in it does not round-trip.**
3.9 puts such an interpolation on lines of its own (Prettier PR 18380), which
re-indents every template nested inside it by two spaces. The `${` and `}` are JavaScript
and add no text, but the nested template's indentation is text. When the bump landed,
`npm run format` reflowed five templates, and the per-site experiment above split them
three ways:

| template                                | on reflow + `npm test`                 | kept as                         |
| --------------------------------------- | -------------------------------------- | ------------------------------- |
| `renderDateContent` (`leaves.ts`)       | 27 fail: the list and column snapshots | `// prettier-ignore`            |
| `renderEventContent` (`leaves.ts`)      | 1 fails: the source-shape guard        | `// prettier-ignore`            |
| `renderEvent` (`render.ts`)             | 1 fails: the same guard                | `// prettier-ignore`            |
| `renderMainCardStructure` (`render.ts`) | suite green                            | reformatted; ignored since (\*) |
| exception panel (`element.ts`)          | suite green                            | reformatted                     |

The guard is _"preserves no-output idioms at extraction seams"_ in `tests/list-dom.test.ts`,
which pins `: ''}` directly before the next `${…}` in the source; the directive keeps that
shape rather than loosening the guard. Each of the three carries a comment naming Prettier
3.9, which tells them apart from the whitespace sites above. A green suite was not taken as
proof for the other two, since `renderMainCardStructure` has no snapshot at all: each was
rendered before and after the reflow and compared with the normalizer below, which found
them equal and caught a planted text change as the control. The cost of the directives is
that those three templates are no longer formatted by anything, so match the surrounding
style by hand when editing inside them.

(\*) `renderMainCardStructure` took a directive later, for a reason that has nothing to do with
3.9. Its header binding sits on a line of its own, so a card without a toolbar keeps the
whitespace either side of its title byte for byte; once v5's two-row header shortened that
binding, `npm run format` pulled it onto the `<div>`'s line, because Prettier treats the space at a
block element's edges as insignificant. The snapshots normalize exactly that whitespace, so only
the tests pinning the toolbar-off header's markup saw it. Its comment names the header, not 3.9.

**Never resolve a snapshot failure with `vitest -u`.** It launders the change past review,
and the gate's entire value is that it is the one artifact the person doing the refactor
does not get to edit. Fix the indentation, or — if the markup genuinely changed — read the
diff line by line and commit it deliberately.

**If you believe a snapshot diff is whitespace-only, prove it in one line rather than by
eye.** The serializer touches whitespace _between tags only_, which makes the claim
falsifiable:

```js
const norm = (s) => s.replace(/>\s+</g, '><');
norm(before) === norm(after); // true  =>  inter-tag whitespace and nothing else
```

Because that collapses only what the serializer already normalizes, a `true` proves there
is no text change, **no text-adjacent indentation change**, and no attribute, class or
element change — across the whole file, not just the hunks you looked at. Do **not**
substitute `replace(/\s+/g, '')`: stripping _all_ whitespace also discards the significant
kind, so it will call a real text-adjacent regression clean. Check the entry count too
(`^exports\[`), since `-u` prunes as well as rewrites and a silently dropped case looks
like nothing at all.

One deliberate exception, and it is not a typo to fix: `tests/column-dom.test.ts` carries
**two independent normalizers**, one per comparison — neither calls the other.
`serialize()` uses `>\s+<`, as `list-dom` does, and backs the strict default-config
comparison where no placement fires and the stronger assertion costs nothing.
`eventContentsAtCommonPlacement()`, which folds the column's progress-bar row back to the
inline position, does its own marker-stripping and its own `>\s*<` — wider by one character
because reattaching a node leaves it flush against its new closing tag where the list view
has a newline, so zero whitespace has to compare equal to some, which `\s+` will not do.
Both are correct; the difference is the point, and the reasoning is at the helper's
docblock.

🚨 **A Lit iterable binding does not disturb the DOM, and assuming it does will cost you a
worse design.** The intuition is that `${items.map(...)}` makes Lit create a nested part with
markers of its own, so routing a single value through a one-element list would move every
snapshot. That is false here and was measured: swapping the ordinary single-label binding in
`renderEventTitle` for `[renderLabel(...)]` left **the whole unit suite green**, snapshots
included.

It matters because the false version is load-bearing in the wrong direction. Believing it
argues for keeping a plural field beside a singular one "so the common path is untouched",
which is a permanent wart bought with an imaginary risk. The honest reason to keep such a
branch is behavioral — `mergedLabels` is `undefined` unless there are two labels to draw, so
a merge whose winning calendar has no label renders as it always has — and that reason is
testable, whereas the marker story is not. State which one you are relying on; only one of
them survives contact with the suite.

`node_modules` is absent in a fresh worktree; run `npm ci` first. `dist/` is gitignored.

### Parallel runs share the machine, and a leaking test dies alone

Several worktrees often run the suite at once on one machine, and Vitest's run-mode default
of one worker per core but one lets each run claim all of it. Measured on an 18-core
machine, three runs holding 51 workers between them all failed: Vitest timed out starting
workers and dropped test files without running them, so a red run did not even list every
file. Separately, a test process once grew to 368 GiB, nearly all of it compressed memory
beyond anything V8's heap limit governs, and macOS killed some 1,500 processes to recover.
Two modules imported by `vitest.config.mjs` now guard against both, with Vitest's default
process pool; a threads pool shares one process, so the guard stands down and sharing cannot
see it.

**`scripts/vitest-limits.mjs` sizes each run.** It counts the other runs that have workers
and takes an equal share of a budget of cores less two: 12 alone (the ceiling, about 10%
slower than 17 and a quarter less memory), 8 beside one other run, 5 beside two, never fewer
than 2, and otherwise never past twice the budget across all runs. Elevated macOS memory
pressure takes it to 2, critical to 1. Nothing waits for another run. It prints one
`[vitest-limits]` line saying what it chose and why. `CI`, `VITEST_MAX_WORKERS` and
`--maxWorkers` bypass it, the last two through Vitest itself. With three runs started three
seconds apart it finished all three in 192 s with every run complete, against 225 s and
three failed runs at Vitest's default. A run decides once, at start: it cannot see a run
whose workers have not started yet, a watch-mode run keeps its count when it resumes, and on
Windows, which has no `ps`, every run sizes itself as if alone.

**`scripts/vitest-guard.mjs` kills a process that holds more than 4 GiB**, the Vitest main
process and each fork alike, in CI as well; the heaviest file here peaks near 1.2 GiB. Forks
also get a 3 GiB V8 heap limit, so a heap leak ends with V8's own out-of-memory message.
Buffers escape that limit and compressed pages escape RSS, which is why the guard reads V8's
heap-plus-external count on the process's own thread and RSS from a worker thread that runs
while a test is stuck in a synchronous loop. Under macOS memory pressure, when pages are
being compressed, the main process also reads its own and its forks' physical footprint from
`top`; at normal pressure it does not, since that read costs half a second of system time.
On macOS and Linux a fork whose Vitest has died ends itself too; one used to live on with
pid 1 as its parent. The forks get the guard through `NODE_OPTIONS`, from which Vitest
builds every fork's environment whatever `execArgv` a run is given; Node processes a test
starts inherit the heap limit with it, unless `NODE_OPTIONS` already sets one. Each fork
pays about 3 ms to start the guard and 16 MiB to hold it.

What that means when you work here:

- **Iterate on the files you are changing** (`npx vitest run tests/x.test.ts`)
  and run the whole suite once before you push. A full run costs every other session a
  share of the machine for a minute or more.
- **A `[vitest-guard]` line naming a cap, or V8's heap out-of-memory, is a leak to fix.**
  Never raise `VITEST_MEMORY_CAP_GB` to make a test pass. Lowering it is the safe way to
  reproduce a leak (`VITEST_MEMORY_CAP_GB=1`), and reproduce one only through Vitest, where
  the guard runs; a bare `node` script has no cap.
- **Set `VITEST_MAX_WORKERS` only to measure**, and never to a large number while other
  sessions are testing; it opts that run out of sharing.
- **A timeout under load is load until proven otherwise.** Contended runs time out tests
  that pass in a fraction of their limit when the machine is quiet; rerun the file alone
  before treating it as a regression.

### CI runs the suite in six jobs, and no file may outlast a job's share

On CI, `npm test` runs in six jobs at once, each on its share of the suite (`VITEST_SHARD`
in `ci.yml`), beside a seventh that runs every other gate; `lint-build`, the job `main`'s
ruleset requires, waits for all of them. In one job the test step took 950 to 1,400 s, as one
runner's three workers worked through about 2,260 s of test files, and a run took 18 to 26
minutes; in four, each test step took about 230 to 360 s, and a run about six and a half. The
suite has grown since: by Dec 31 it was about 15,600 s of test files on a median runner, 22
minutes of testing in each of four jobs, and 18 to 32 by the runner a job met. So there are six
now, of about 14 to 15 minutes on a median runner. No table shortens that; only more jobs or
cheaper tests do, and more jobs would gain nothing before `todo-dock-month.test.ts`, about 860 s
on its own, is split.
Three things make the split work, and each constrains new tests:

- **`scripts/vitest-sequencer.mjs` deals the files out by what they cost.** Vitest's own
  sharding hashes file names into equal counts, which would have put 721 s of work in one job
  and 351 s in another; and without a cache, which CI never has, it starts the largest files
  by bytes first, so `editor-reachability.test.ts`, one 210 s test in a small file, started
  736 s into a 946 s run and ended it. The sequencer weighs each file by `WEIGHTS`, CI's
  measured seconds for every file over 10 s, deals the costliest first to the job holding the
  least, and starts the costliest first in every run, locally too, where Vitest's own cached
  durations take precedence. A file missing from the table still runs; it only counts as
  1 s, so balance drifts as files grow. **Add a file to `WEIGHTS` once it takes 10 s on CI**,
  reading the files from the `lint-build` job's summary, which lists every one that took 10 s
  or more on every run, measured the way the table is: from a file's start to its end.
- **A job cannot end before its longest file, and a file's tests run one after another.** So
  a corpus walk too long for one job's share runs in files of its own:
  `editor-warm-up-corpus-<n>.test.ts` (twelve), `editor-reachability-<n>.test.ts` (three),
  `editor-field-index-walk-<n>.test.ts` and `editor-field-index-lift-<n>.test.ts` (five each,
  one per workspace, since a check of each needs a workspace whole), identical files that read
  their shard from their own name (`tests/helpers/file-shards.ts`). A width sweep splits the
  same way: `todo-dock-month-press-<n>.test.ts` (four) each press ◧ at every fourth width from
  720 to 1,000 px, so each still grows the card across the whole range. Where each width has to be
  reached from the one before it, the cards are split instead, each at every width:
  `grid-overflow-strip-sweep-<n>.test.ts` (four).
  A walk over pairs splits by what each starts from: `view-motion-walk-<n>.test.ts` (six).
  A walk over cards by chance splits by card: `list-columns-walk-<n>.test.ts` (four), which as one file
  with `list-columns-card.test.ts` came to its heap's limit, since a run keeps every card it drew.
  Each walk's main file keeps what needs the whole corpus at once, and checks that every
  shard has its file and that the shards take each state once, so a deleted or renamed shard
  fails rather than leaving states unwalked. Split a new long walk the same way; shards as
  tests of one file, as the warm-up's were, run one after another and save nothing. A test
  nearing its time limit on a slow runner is split the same way, never given a longer limit. The
  default is 15 s on CI already (`testTimeout` in `vitest.config.mjs`).
- **`lint-build` fails unless the shares add up to the suite.** Each job deals out the same
  files and keeps its own share, so a job missing from the matrix, or a deal that dropped a
  file, would leave files run nowhere while every job that ran is green.
  `scripts/check-shards.mjs` compares what each job's JSON report says it ran with
  `vitest list --filesOnly`, file by file. `tests/vitest-sequencer.test.ts` checks the deal
  itself on the suite's own files, for one to eight jobs.

Two things the split cannot fix, both measured. **Runners differ in speed, by a quarter or more,
in no fixed pattern**: the nine warm-up corpus files do the same work, and on Dec 1 one took
64 to 103 s by the runner it met, with one, two or three of a run's four runners then on the slow
side. So the slowest job is its runner's rather than the deal's, and `WEIGHTS` takes the lower
of two runs, picked by their corpus files so that between them every job met a fast runner;
otherwise it learns a slow runner as a heavy file. And **a worker on every core is slower than
Vitest's own count**, one per core but one: with four workers on the four cores, every heavy
file took 20 to 45% longer and two tests hit their 180 s limit, so `ci.yml` leaves the count to
Vitest.

Shard with care if you change any of this: `shard` and the JSON reporter are set in
`vitest.config.mjs` from `VITEST_SHARD` and `VITEST_REPORT`, not passed as arguments, so that
every job runs `npm test` itself, the command Check 20 in `check-docs.mjs` requires every gate
list to name. `npm test` with neither set, as anywhere but CI, runs and reports as before.

### `scripts/`

Eighteen files and a folder, and only three are reachable through `package.json`, so the rest are
easy to mistake for leftovers. They are not. What each one is:

| Script                      | Kind           | How it runs                          |
| --------------------------- | -------------- | ------------------------------------ |
| `check-bundle.mjs`          | gate           | `npm run check:bundle`               |
| `check-docs.mjs`            | gate           | `npm run check:docs`                 |
| `check-i18n.mjs`            | gate           | `npm run check:i18n`                 |
| `check-shards.mjs`          | CI check       | `ci.yml`'s `lint-build` job          |
| `compact-payloads.mjs`      | build library  | imported by `rollup.config.mjs`      |
| `extract-release-notes.mjs` | release        | `release.yml`, stdout → release body |
| `generate-en-gb.mjs`        | generator      | by hand — see below                  |
| `file-kits.mjs`             | build library  | imported by `rollup.config.mjs`      |
| `run-built-card.mjs`        | gate           | run by `check-bundle.mjs`            |
| `kit-shape.mjs`             | proof          | by hand — see below                  |
| `editor-glossary.mjs`       | data           | imported by the i18n gate            |
| `en-gb.mjs`                 | data           | imported by gate + generator         |
| `load-editor-schema.mjs`    | library        | imported by the i18n gate            |
| `l10n-oracle.mjs`           | authoring tool | by hand, needs an HA frontend wheel  |
| `l10n-handoff.mjs`          | authoring tool | by hand, needs an HA frontend wheel  |
| `vitest-guard.mjs`          | test library   | `vitest.config.mjs` and every fork   |
| `vitest-limits.mjs`         | test library   | imported by `vitest.config.mjs`      |
| `vitest-sequencer.mjs`      | test library   | imported by `vitest.config.mjs`      |
| `v7-oracle/`                | proof          | by hand and in tests — see below     |

**`v7-oracle/` holds v7.3's configuration reader, frozen as a test fixture,** and the comparison
that holds v8.0's to it: every existing card has to go on drawing what it draws today, and that
reader is what defines it. `node scripts/v7-oracle/freeze.mjs <ref>` freezes it again from any
commit since v7.2.0-beta.2 and says for which cards the answers changed; `node scripts/v7-oracle/compare.mjs
<candidate>` compares another reader, on the corpus or on a private dashboard kept outside the
repository, and with `--gate` holds a finished one to everything. Its [README](./scripts/v7-oracle/README.md) has the interface a candidate implements.
Never edit `tests/fixtures/v7-oracle/reader.mjs` or run a formatter over it, and never add a rule to
`changed-defaults.mjs` to silence a difference: a rule names a change v8.0 makes on purpose, by its
number, and explains only the value that change gives.

`compact-payloads.mjs` cuts each language's Day.js locale to the card's relative-time-only API
for its language file (`relativeGrammarSource`), refuses a locale in any bundle (`guardDayjsUsage`),
and packs the editor's English and translated string maps behind one shared key vector,
writing each translation but British English as a language file of its own
(`emitEditorLanguages`). All are build-only representations; keep the authoring files and the i18n gate's independent
loader unchanged. New Day.js APIs require revisiting the subset, not bypassing its source
guard. The emitted equivalence tests run through the real Rollup plugin chain under UTC and
the DST projects. Incremental builds must regenerate every language vector when English keys
change. See _Compact Payloads, Readable Sources_ in `docs/architecture.md`.

All three builds also collapse the indentation in every `css` template in `src/`
(`rollup.config.mjs` › `collapseCssWhitespace`), the card's stylesheets above all. That
constrains nothing: a stylesheet's own whitespace is never drawn, and quoted strings, such as
a `content` value or `grid-template-areas`, are kept as written. The card's `html` templates
lose only the indentation inside their tags, between attributes and outside quotes, which never
reaches the DOM; whitespace beside a text node there is part of its snapshots and is kept.
`tests/card-template-whitespace.test.ts` parses every template in `src/` both ways. How tight a
stylesheet gets depends on what its interpolations stand for, which the build reads from the same
file or through a named import by a relative path (`compact-payloads.mjs` › `interpolatedCss`), so a
shared fragment may live in any file. A re-export or an `unsafeCSS()` costs its sheet the one-line
spaces after it. One thing does change: a value holding `var()` keeps its source whitespace in CSSOM, so its
`cssText` in a built card reads as one line where the source has several.

The editor's and the to-do file's builds go further: each collapses the indentation in its own
`html` templates too (`rollup.config.mjs` › `collapseHtmlWhitespace`, over
`src/rendering/editor/` and `src/todos/`). That changes what is drawn only where a template's
static text holds a line break inside an element drawn under `white-space: pre`, `pre-wrap`,
`pre-line` or `break-spaces`, so the build refuses exactly that (`preTextViolations` in
`scripts/compact-payloads.mjs`). It reads which classes every stylesheet in `src/` draws that
way, adds `<textarea>` and `<pre>`, and fails on such a break inside one of them, in its
descendants, or in a template of the same file interpolated into it. A template imported from
another module is not followed, so keep the text an element under those classes draws in the
file that draws the element. A rule that keeps whitespace on a selector naming no class or
element, such as `:host`, fails the build too, since the gate cannot tell what it reaches.

The editor build also renames the undecorated `private` and `protected` members of
`element.ts` and its `@state()` fields (`rollup.config.mjs` › `editorPrivateMembers`), so never
read one by its name as a string; the build refuses to start if one appears as a whole string
literal in `src/`. A `@state()` field's decorator hands Lit its name as a string, which
`keyEditorStates` marks for terser to rename with the member, and `check:bundle` fails on an
editor in which one survives: Lit and the element would disagree on the name and the editor would
stop redrawing for that state, with nothing thrown. The
editor's and the to-do file's tests import source, so neither step is visible to them; compare a
built bundle when changing either.

A production build renames the card's own members too (`rollup.config.mjs` ›
`cardPrivateMembers`), by rule rather than by list, so a member is covered the day it lands:
every undecorated `private` or `protected` member whose name starts with `_`, in every class
outside the editor, unless `src/` uses that name anywhere a rename cannot follow. That means
declared public or with a decorator, declared in an interface or a type, written as an object
literal's or a destructuring key, or read off anything but `this`.

What the card and a view's controller call on each other is renamed too, without an underscore
(`controllerMembers`). A controller is a class whose constructor takes `private readonly _host:
XHost`, an interface in its own file, as `rendering/month-controller.ts` does. Its public members and
the interface's are renamed where nothing else in `src/` uses the name, as a property, a key, a
member or a string. So give such a member a name of its own (`monthSelection`, not `selection`): one
shared with anything else ships in full wherever it is called. Before this rule, moving Month's and
Grid's parts out of the card cost about 1.7 KB gzip -9; with it, about 0.75 KB. What is left is the
host's functions and the calls through them, so a controller is worth its bytes only where it holds
state or work of its own.

In both cases, for the card and for every controller, the one thing to avoid is reading a member
by its name. Every build, dev included, refuses to start on a string naming a renamed underscore
member outside a type (`CalendarCardPro['_pointerMoved']` is fine, `changed.has('_pointerMoved')`
is not) and on a template binding such as `._pointerMoved=`. A string naming a controller's plain
member keeps that member's name instead. A name put together at runtime is seen by neither rule
and breaks in the production build alone. Decorate a member Lit has to see by name. A
dev build renames nothing, so its members stay readable when inspecting a card in Home
Assistant. `check:bundle` reads the production card for a renamed name left as a property or
named in a string; the suite imports source and sees none of this.

**`generate-en-gb.mjs` is the one with a trap in it.** `src/rendering/editor/translations/en-GB.json`
is generated, not maintained — `en-gb.mjs` holds the substitution list, the generator writes
the file, and `check:i18n` recomputes the same data and fails on any difference. Nothing runs
the generator for you. So editing `strings.ts` in a way that touches a substituted spelling
fails the i18n gate, and the fix is not to hand-edit the JSON the error points at:

```bash
node scripts/generate-en-gb.mjs   # then re-run npm run check:i18n
```

The two `l10n-*` tools are deliberately outside CI. They need `HA_FRONTEND_TRANSLATIONS`
pointed at an unpacked, pinned `home-assistant-frontend` wheel, which is why they are run by
hand and why neither has an npm script. `l10n-oracle.mjs` gathers the evidence a glossary
decision cites; `l10n-handoff.mjs` writes per-language starting files for editor translation
work into a gitignored `l10n-handoff/`. Absence from `package.json` is the design, not an
oversight — do not "fix" it by wiring them into the gates.

**`kit-shape.mjs` is how a toolchain change is told from a contract change.**
`tests/todos-bundle.test.ts` records the hash of the contract `src/todos/kit.ts` promises, per kit
version, and an entry already written never changes. The hash is a reader's, and the reader is
TypeScript plus `tests/helpers/kit-shape.ts`, so it can move with a toolchain change that leaves the
contract alone. The reader hashes each declaration as a tree of node kinds and names, never as the
printer's text, so a new printer, quote or line break moves nothing; TypeScript 5.9.3 and 6.0.3 read
the kit identically. The reader also hashes local reference targets and inferred types, keeps
overloads in declaration order, and reads the members a mapped type selects from an excluded type.
When a Dependabot bump or a change to the helper still moves it:

```bash
node scripts/kit-shape.mjs <base>   # a commit, branch or tag from before the change
```

It reads the base's kit with this tree's reader. The same hash means the toolchain moved and the
contract did not: **append** the printed hash to the version's entry in `KIT_SHAPES`, never change
a reading already there. CI runs `node scripts/kit-shape.mjs --check-history HEAD^1` on the pull
request's merge result and requires every base entry to remain an unchanged prefix. A different
contract reading from the base lists the declarations that
differ, and that is a new kit version instead. Do not use this to wave through a contract change
made in the same PR: the base is the commit before it, so such a PR reads differently and the
script says so.

## Branch model

- **`main`** — production. Each release is tagged `v*`. This is the GitHub default branch.
- **`dev`** — integration branch. All work lands here first.
- **Feature branches** — branch from `dev`, PR back into `dev`.

**All pull requests target `dev`, never `main`.** The only PR that targets `main` is the
periodic release PR from `dev`. `main` is protected by a ruleset requiring a PR and
passing status checks; `dev` only blocks deletion.

**The one exception is a new manual workflow.** GitHub offers _Run workflow_ only for a
`workflow_dispatch` workflow whose file is on the default branch, so a workflow that has to
be runnable before the next release reaches `main` in a PR carrying that file alone. Branch
it from `origin/main`, never from `dev`, or the PR carries every unreleased commit with it.
Then bring `main` back into `dev` straight away (see _`dev` must never fall behind `main`_);
`dev` has commits of its own by then, so that is a normal `main` → `dev` merge rather than
the fast-forward. `docs-preview.yml` arrived this way.

External contributors frequently open PRs against `main` by mistake. Retarget them to
`dev` (`gh pr edit <n> --base dev`) rather than merging into `main`.

**Never name a branch so that it ends in `tags`** — `validate-hacs` fails on it, and the
failure accuses the repository rather than the name. HACS reads `hacs.json` and the README
over the network from `raw.githubusercontent.com/{repo}/{ref}/{file}`, and
`custom_components/hacs/base.py` strips `tags/` out of that URL unconditionally, to
normalize release refs like `tags/v1.2.3`. A branch called `fix/void-element-end-tags`
therefore requests `…-tags/hacs.json`, HACS rewrites it to `…-hacs.json`, and both fetches 404. The two content checks then report _"invalid 'hacs.json' file"_ and _"does not have
images in the Readme file"_ while the six metadata checks pass, because those need no file
fetch — **that 6-pass/2-fail split is the signature**, and the generic wording is the second
tell, since a genuinely malformed `hacs.json` produces a humanized schema error instead.
Both files were byte-identical to `main` throughout. Ten hypotheses were falsified before
the branch name was suspected; the fix is to rename it and re-open the PR. Only reachable
since v4 added the `pull_request` trigger below.

**Run the workflow against `main` before you believe any of that, because a GitHub incident
wears the same costume.** Those two content checks are the only ones that need a network
fetch, so anything degrading `raw.githubusercontent.com` fails exactly what the branch name
fails. On 2026-08-17 — _"archive downloads and raw repository content downloads … approximate
50% error rate"_ — `validate-hacs` reported _"Repository structure for `<branch>` is not
compliant"_ on a pull request touching only `src/`, `tests/` and `docs/development/`, none of
which HACS reads.

```bash
gh workflow run hacs-validate.yml --ref main
```

`main` is the ref HACS ships from, so it cannot be structurally non-compliant; if it reports
the same thing, the problem is not your branch. During that incident it did — _"…for
`refs/heads/main` is not compliant"_ — and one run settled what retrying had not.

**Retrying is the obvious discriminator and it is not good enough.** This document said
"re-run once" for about ten minutes, until the job failed **three times running** on one
unchanged commit — at a 50% error rate, two consecutive failures are a one-in-four
coincidence, so "it failed twice, it must be real" is worth nothing. That matters because the
remedy above is self-confirming under an outage: rename, re-open, watch it pass, and the
rename takes credit that belonged to the weather.

**When several branches feed one integration branch, "merged" has to name which branch.**
Merging the integration branch _into_ your own, or merging your work into a peer's, leaves
a local state indistinguishable from being integrated: `git status` is clean, local equals
remote, your commit is in your own history, and the log reads correctly. Across one evening
of nine parallel branches feeding `feature/column-view-v4`, that produced **eight** reports
of work as merged while it sat unintegrated — by three different sessions, each honestly.
Only ancestry against the integration branch answers the question — and **the `git fetch` is
the load-bearing line, not boilerplate**. `origin/feature/column-view-v4` is a _local_
remote-tracking ref that moves only when you fetch, so the right command against a stale ref
returns an honest count of a reference from an hour ago, and nothing in the output says
which. That was the mechanism behind all eight reports: the command was correct every time.
**`ahead` and `pushed` are different questions**, and a report that answers only the first
reads as finished either way: a merge commit sitting unpushed gives `ahead: 0` with the work
nowhere anyone else can see it. That surfaced twice in three checks once the fetch was added,
so it belongs in the command rather than in the habit.

```bash
git fetch origin
git merge-base --is-ancestor <sha> origin/feature/column-view-v4 && echo merged
git rev-list --count origin/feature/column-view-v4..origin/<branch>   # 0 == nothing outstanding
git rev-list --count @{u}..HEAD                                      # 0 == nothing unpushed
```

And **check the content, not only the count**: the count going to zero proves the merge
happened, while a grep for the thing you actually cared about proves it survived the
conflict resolution. Those came apart twice here — once where a cell-wise union was needed
because two branches had filled different columns of the same table, and once where a
paragraph was restored that had been superseded in code.

Because `main` is the default branch, `Fixes #123` in a PR merged to `dev` will **not**
auto-close the issue — closing keywords fire only on the default branch, and GitHub
evaluates the keyword against the PR's _own_ base. What the release PR carries into `main`
is the individual **commit messages**, and those do fire, all at once, the moment it merges.

🚨 **How much that closes is a convention rather than a mechanism, and it changed under
this document — so do not trust either extreme.** Through v4.0.0 the paragraph here was
right that nothing closed itself: 1 of the 574 commits in the v4 range carried a closing
keyword, and 25 of 1,277 in the project's whole history. The v4.1.0 range then used them
routinely — **13 of its 116 commits, naming exactly the 13 issues that closed** the second
`dev` merged to `main`. A session that had just read the old wording went to close 24
issues and found 13 of them already done.

**That does not retire step 8.** An auto-close is _silent_: the requester gets a bare state
change with no comment naming the release or linking the docs, which is the one thing the
step exists to provide. So it changes shape instead — **comment on every issue in _Related
Issues_, and close only those still open.** Do not reopen an auto-closed one to close it
"properly"; that spends two more notifications to arrive where it already was.

The audit still matters too, because **the auto-closed set is whatever somebody remembered
to write a keyword for, which is not the set the release resolved.** In v4.1.0 the two
differed by 11 — 24 resolved, 13 carrying a keyword. Both directions cost something: an
issue the release resolved but no keyword named stays open until step 8 finds it, and an
issue a keyword closed but _Related Issues_ never listed is closed silently and never gets
a comment at all. The second is the easier one to miss, because reading the open list
cannot show it. Enumerate the keyword set directly and reconcile it against the notes:

```bash
git log <previous-tag>..<tag> --format=%B \
  | grep -oiE '(clos(e|es|ed)|fix(e[sd])?|resolv(e|es|ed))[[:space:]]+#[0-9]+' \
  | grep -oE '[0-9]+' | sort -un
```

See step 8 of _Release process_; v4.0.0 shipped with six resolved requests still open, the
column-view epic among them.

### `dev` must never fall behind `main`

**Invariant: `dev` may be ahead of `main`, never behind it.** `dev` is the branch every
feature branches from, so the moment it drifts behind, each new feature branch silently
starts from stale history.

The `dev` → `main` release PR is merged with a **merge commit** (`gh pr merge --merge
--admin` — see _Release process_), and that merge commit is created **on `main` only**.
`dev` never receives it, so every release leaves `dev` exactly one commit behind even
though the file trees are byte-identical. This is why GitHub can show a branch as "merged
into main" and "N commits behind main" at the same time — the gap is the merge commits
themselves, not missing content.

So **immediately after merging the release PR, fast-forward `dev` back onto `main`**:

```bash
git fetch origin
git merge-base --is-ancestor origin/dev origin/main   # must pass — proves it is lossless
git push origin origin/main:dev                       # fast-forward, no force, no rewrite
git rev-list --count origin/dev..origin/main          # expect 0
```

Skipping this is what produced a four-commit gap across releases v3.5. Never "fix" the
gap with a force-push; if `--is-ancestor` fails, `dev` has real unique commits and needs
a normal `main` → `dev` PR instead.

To check the true state of a branch, compare **tree** SHAs rather than trusting the
GitHub branches page, which caches aggressively and keeps showing deleted branches:

```bash
git rev-parse origin/dev^{tree} origin/main^{tree}    # identical = no content missing
```

## Documenting a change

User-facing documentation lives on the **documentation site**,
<https://calendar-card-pro.alexpfau.com> — VitePress, built from the Markdown in `docs/`,
deployed by Cloudflare on every push to `main`. `README.md` is now only a landing page:
badges, overview, installation, a quick-start example, What's New, and contributing.
Everything else moved to `docs/`.

**A spec is working state, not a deliverable, and never reaches `dev`.** Design documents —
a specification, an implementation plan, the reasoning behind a large change — live under
`docs/development/` for the life of the feature branch that needs them, and are **deleted
there before the single PR into `dev` is opened**. One finished feature, one PR, no working
notes inside it. A spec is reviewed on its branch; it does not get a PR of its own.

Verify the deletion rather than remembering it:

```bash
git diff --name-only origin/dev...HEAD | grep '^docs/development/'
```

No output is the passing case. Nothing else will catch this: `docs/development/` is
`srcExclude`d from the VitePress build and exempt from the docs-coverage checks, so a spec
that slips through never appears on the site and simply ships as a repository file
describing work as though it were still pending.

The screenshots under `.github/img/` are **not** captured by anything in this repo. They
come from a Home Assistant instance only the maintainer has, so they cannot be regenerated
from a PR. Two consequences: a change that alters how the card renders by default — spacing,
alignment, what a row shows — silently invalidates them, so **say so in the PR** rather than
assuming someone will notice; and they are referenced by `main`-branch raw URLs, so a
replacement is only live once it reaches `main`. The same holds for the clips and journey
videos there: name any whose frames or steps a change alters.

**In a feature or fix PR** (targeting `dev`), document the change in `docs/`, not the README:

- the **config table** row in `docs/reference/configuration.md` for any new or changed
  option — name, type, default, description
- a **prose section** on the relevant `docs/features/*.md` page, or a sentence in the
  nearest existing one, with a real YAML snippet. A table row alone is not documentation:
  `show_countdown_allday` shipped in v3.4 as a table row only, and was undiscoverable.
- for an option a layout does nothing with, its `VIEW_SCOPE` entry (or its row in
  `config/v8/layouts.ts`) **and** its name in the reference's _What Each Layout Leaves Out_. Check 32
  reconciles the two, a list per layout.
- **a layout's own option has its row at the path the card reads it at**, `agenda → day_cards →
arrange`, and Check 16 holds every such row to `config/v8/layouts.ts` in both directions.
- **every YAML example is one the card reads as it stands**, and a whole card says
  `config_version: 8`: `tests/docs-yaml.test.ts` parses each block in `docs/` and the README, lays a
  part on a small card, and fails on an option the card doesn't have there or a line from v7. An
  example of a line that does nothing says `# ignored here`.
- for a new language: the supported-languages list in `docs/contributing.md` **and all
  three hardcoded counts**. Derive them rather than incrementing by hand — they were wrong
  for four consecutive releases before `check:docs` grew a gate for them, which reconciles
  every published count against the files on disk:

  ```bash
  ls src/translations/languages/*.json | wc -l                            # card languages
  echo $(( $(ls src/rendering/editor/translations/*.json | wc -l) + 1 ))  # editor languages
  ```

  **The `+ 1` is not a rounding error, and the editor count is the one that keeps going
  wrong.** US English has no file — it lives in `src/rendering/editor/strings.ts` — so
  counting the directory undercounts by one. `en-GB.json` is a _delta_ of a few dozen strings
  rather than a full translation, so it is easy to skip as well, and the eleven complete
  files are easy to mistake for the whole set. All three are languages the editor renders
  in, and the total is **13**: US English in code, British English as a delta, and eleven
  translated in full. Do not write "eleven editor languages" — that is the count of the
  files that happen to be complete, not the count of languages a user can get.
  `docs/contributing.md` states the breakdown correctly; check against it. `check:docs`
  reconciles that breakdown too, there and on the editor page, the languages named in full
  included. "In full" is `check:i18n`'s call (`FULL_TRANSLATION_SHARE`, 90% of the strings,
  because no complete file carries the punctuation formats and language names that read the
  same in every language); its coverage lines mark each file in full or in part.

Run `npm run docs:build` before pushing. `ignoreDeadLinks` is deliberately **off**, so an
internal link to a heading you renamed fails the build instead of shipping broken.

**Leave `README.md` alone in a feature PR** unless the change affects installation or the
quick-start example. Links from the README into the docs site must be **absolute URLs**
(`https://calendar-card-pro.alexpfau.com/...`) — the README also renders on GitHub and in
HACS, where relative docs paths do not resolve.

The README's quick-start YAML block is the one **deliberate** duplicate in the project: it
is the HACS landing page, so it has to show a working config without sending the reader
elsewhere first. `check:docs` pins it byte-for-byte to the first example in
`docs/guide/usage.md`. Do not resolve that failure by deleting either copy — edit both.
Anything that _teaches_ (multiple calendars, per-calendar colors, compact mode) belongs
only in `docs/`, never in the README.

### The two "What's New" surfaces

There are **two** of them and they follow **different rules**. Updating only one is the
most likely way for a release to drift:

|           | `README.md` `## 4️⃣ What's New`            | `docs/guide/whats-new.md`          |
| --------- | ----------------------------------------- | ---------------------------------- |
| Purpose   | highlights reel for the HACS landing page | the card's full history            |
| Span      | current major only, capped at 8 entries   | **every** minor line, back to v1.0 |
| Selection | ruthless — relevance only                 | fuller, but still curated          |

**Do not touch either in a feature PR.** They are organized by release, so a feature
branch cannot know which version it will land in, and concurrent branches conflict in them.

**In the release PR** (`dev` → `main`), update **both** alongside `docs/RELEASE_NOTES.md`.
In each, rename the previous `Latest Release: vX.Y` heading to plain `vX.Y` and add a new
one condensed from the release notes. Then:

- **README** — apply the retention rule: keep the current major version's minor releases,
  newest first, capped at 8, topping up from the previous major only if that leaves fewer
  than 4.
- **docs page** — never drop an entry; it is the archive. `check:docs` fails if a minor
  line present in `RELEASE_NOTES.md` has no `## vX.Y` heading here, and vice versa.

A **patch** release folds into the existing `vX.Y` entry on both surfaces rather than
adding a new heading — each entry covers its whole minor line.

When linking **into** the docs page, mind the anchor: the site's `slugify` strips dots, so
`## v2.1` anchors as `#v21`, not `#v2-1`. These links are written as absolute URLs to the
live site, so VitePress's dead-link check — which only resolves relative links — cannot
see them; check 29 in `check-docs.mjs` resolves every absolute
`https://calendar-card-pro.alexpfau.com/…` link, fragment included, against the real
headings instead. It covers the README and `CONTRIBUTING.md` as well as `docs/`, because
those two _must_ use absolute URLs — they also render on GitHub and in HACS, where a
relative docs path does not resolve.

The README list is a **highlights reel, not a changelog** — the full notes are linked
directly above it, so anything left out is one click away. Select on relevance rather than
on whether something is a feature or a fix: a Home Assistant compatibility break or a bug
that made the card look empty belongs there; a narrow styling option, an editor validation
nicety, or a rare edge-case fix does not. Never write a catch-all "🐛 Key Bug Fixes" bullet.
Three honest bullets beat six padded ones, and older entries may be trimmed further as they
age. Deep-link each bullet to the relevant docs page where one exists.

## Docs style

These conventions are **enforced by `npm run check:docs`**, so this section is a
reference for _why_, not a checklist to police by hand. Run it before pushing docs
changes; CI runs it too.

🚨 **Never write a real person into an example. Not the maintainer, not his family, not
anyone.** Every name, entity id, birth year, address, photo and calendar name in the
documentation, in code comments, in test fixtures and on the demo dashboards must be
invented. Use plain fictitious **first names** — `Anna`, `Ben`, `person.anna`,
`calendar.anna`. Not full names, not joke placeholders like `Max Mustermann`, and above
all not whoever happens to be in the calendar the feature was developed against.

This is the one rule here with a consequence that cannot be taken back. Everything else
in this file describes something that ships wrong and can be fixed in the next release;
this ships someone's name and date of birth to a public documentation site, a public
repository and every clone of it, and no later commit un-publishes that.

It is an easy mistake to make. A feature is often documented against whatever calendar it
was developed on, and if that calendar holds real names, entity ids or birth years they
flow straight into `docs/`, `RELEASE_NOTES.md`, `whats-new.md` and source comments without
anything objecting — it is all valid prose in valid files, and no gate can tell a
plausible fake name from a real one.

So the discipline has to be at the point of writing, and it is a specific habit rather
than general care: **when documenting a feature you developed against live data, change
the names before you write the sentence, not after.** Copying a real event into a doc as
a first draft and intending to anonymize it later is exactly how real data slips in.
The same applies to fixtures created on the demo calendars and to any card added to a
screenshot dashboard, because both end up in published images.

Two things are deliberately **not** covered by this. `@author Alex Pfau` in
`src/calendar-card-pro.ts` is authorship attribution, and `github.com/alexpfau/...` URLs
are the repository's own address; both stay. The rule is about example _data_, not about
the project's identity.

🚨 **Never name, link to or measure this card against another card.** No third-party Home
Assistant card appears anywhere in the repository — not in the docs, the release notes,
code comments, tests, fixtures, scripts or this file. That is the maintainer's rule, and it
holds even where a comparison would be the quickest way to make a point: explain a design
on its own terms, by saying what a choice costs rather than who else made it. The release
shapes described under _Release process_ are the worked example.

Three things are outside the rule. Home Assistant's own cards, its Calendar panel and its
frontend components are not third-party. Themes and plugins that are not cards are not
covered — card-mod above all, which the theming docs depend on. And the design credit in
`README.md`, `docs/index.md`, `NOTICE` and the header of `src/calendar-card-pro.ts` names
the card the original design was built with; that is attribution, and it stays as written.

`check:docs` enforces this as Check 33, over the path of every file git tracks or would add
and the contents of every text one but the lockfile. It rejects a listed card's name
written as a slug, words joined by a hyphen or underscore in any case, or as a name in
prose, every word capitalized except perhaps a closing `card`, even where it wraps onto the
next line inside a comment. A phrase with a lowercase word in it is description rather than
a name and passes, and so does a one-word name, a name run together into one word, or one
split by a blank line. A few names whose prose form is ordinary English, or the name of one
of Home Assistant's own cards, are matched only as slugs, so in prose they are on you, and
a slug inside one of Home Assistant's own `hui-` element names never counts. The check also
rejects a `custom:` type and a GitHub repository whose last word is `card` (card-mod's
wrapper aside), and a few wordings that rank this card against others. The names are kept
as SHA-256 digests, so the gate does not itself name what it forbids; `node
scripts/check-docs.mjs --digest "<name>"` prints the entry for a new one, and a self-test
on a made-up name proves the matchers before the scan runs. The credit is exempt only on
its own line, pinned by a digest of that line and by its count, so a mention anywhere else
fails and so does an edit to the credit; the error lists every mention off that line with
its line digest, so an intended edit can be pinned again. Pull request bodies and commit
messages are outside every gate, and generic wordings are too varied to list, so the rule
applies there by hand.

**Headings — plain h1, emoji h2, plain h3.** The h1 becomes the page `<title>`, so an
emoji there ends up in the browser tab, bookmarks, share previews and search results.
Two pages shipped `<title>⚙️ Visual Configuration Editor | Calendar Card Pro` before
this rule existed. h2 emoji never leave the page body and are a large part of why these
docs scan well, so they are required, not merely allowed. Reuse the feature page's emoji
for the matching section in `reference/configuration.md`, so the reference reads as a
visual key back to the features. Emoji never affect anchors — the site's `slugify`
strips them — so an emoji change can never break a link.

`guide/whats-new.md` is exempt: its h2s are version identifiers (`## v3.4`), not topics,
and an emoji per release would be arbitrary noise.

**Also in headings:** use `&`, not "and"; no trailing colons. Title Case too, though that
one is on you — it is too ambiguous to check without false positives.

**Every page opens with prose.** An h1 followed straight by an h2 puts a configuration
table in front of the reader before they know what the page is for. One or two sentences.

**A section shows what it is for before it explains how.** In this order:

1. One or two sentences: what it does and what it is good for, naming the option.
2. The clip or picture, if the section has one.
3. The smallest YAML that turns it on, and its option table.
4. What a user needs to use it well, in short paragraphs or bullets: each fact once per
   page, linking to its home elsewhere.
5. Edge cases a user may still hit, last, in a `::: details` box titled for what is inside.

Design rationale, mechanism, history and pixel arithmetic do not go on a user page at all.
They belong in the commit message, the architecture pages, or nowhere. A typical h3 fits on
one screen before its details box; too short fails too, so a section an anchor visitor cannot
act on (no default, no accepted values) gets expanded. Before v5.1 shipped, every page was
rewritten to this shape: sections had grown to a thousand words, with the clip after five
hundred of them. Check 34 enforces the part a script can see: a section's first clip or
picture comes within its first 80 prose words, and a clip comes before the section's first
code block. A picture may follow its YAML when it shows what the YAML makes.

**Trim by deleting explanation, never facts.** The first draft of every trimmed section in
that rewrite lost something a user needed: an explicit default, the example that taught a
rule, a second way to cancel, what takes a thing's place when it is absent. Have each trimmed
page compared against its original by a reviewer who was not told what was cut.

**Callouts are titled VitePress containers** (`::: tip Title`), never GitHub alerts
(`> [!TIP]`) and never a bare bold blockquote. GitHub alert syntax renders as a plain
blockquote on the docs site — it only works in files GitHub itself renders, i.e.
`README.md` and `CONTRIBUTING.md`. Title Case the titles; that part is not checked,
because `Pair This With show_past_events` would trip any rule strict enough to be useful.

**A container title is not repeated inside the box.** `::: tip Visual Editor` followed by
a body starting `**Visual Editor:** …` renders the label twice. This is the residue left
behind when a bare bold blockquote is converted to a titled container and the old inline
label is not removed — it shipped on three pages that way. The title already labels the
box, so drop the lead-in and let the sentence start the body. A bold lead-in that says
something _different_ is fine and is left alone.

**Option tables** are `Option | Type | Default | Description`. Include the Default column
even when every value is `-`; a missing column reads as an oversight. `core-settings.md`
documented no defaults at all for its ten per-entity options, and because the harness
reconciles defaults against the code for `reference/configuration.md` only, nothing
caught it — check 13 now catches the shape even where it cannot check the values.

**Cross-link both ways.** Every section of `reference/configuration.md` ends with a
`**→ [Feature page](/features/…)**` footer, and every feature page closes by naming the
reference section its options live in. One-directional linking is how
`show_countdown_allday` once ended up documented in one place and undiscoverable from
the other.

**Links are markdown, root-absolute** (`/features/weather#…`) — no raw `<a href>`, no
inline `style=`. VitePress's own dead-link check resolves markdown links only, so a raw
anchor tag is unvalidated; `check:docs` resolves both, including the fragment, against
the real headings.

**US spelling** (`color`, `customize`, `behavior`) — the config options themselves are
US-spelled, so British spelling in the prose around them reads as inconsistent.

**One word for a config key: _option_.** Not parameter, setting, variable, property or
field. The same key was a "parameter" on one page and an "option" on the next, which
makes the docs look like they describe two different things. Check 15 enforces this only
where a backticked name is followed by the wrong noun (`` `start_date` parameter ``),
because that is the one construction where the meaning is unambiguous. These stay as they
are and are not flagged:

- **CSS/theme variables** — `var(--primary-color)` genuinely is a variable.
- **Action parameters** — those belong to Home Assistant's action API, not to this card.
- **"Core Settings" / "Display Settings"** — these mirror the editor's own section labels
  in `src/translations/languages/en.json`. Renaming them in the docs would make the text
  disagree with the UI the reader is looking at.
- **Event properties** — an event's all-day status and timing are properties of the
  event, not options of the card.
- **`whats-new.md` and `RELEASE_NOTES.md`** — a record of what was announced at the time;
  not rewritten.

## Release process

1. Bump `version` in `package.json` — it is the single source of truth. Rollup
   substitutes it into the bundle header and into `constants.ts` via `@version
vPLACEHOLDER` / `CURRENT: 'vPLACEHOLDER'` replacements.

   Then regenerate the lockfile so its **two** version fields follow — `.version` and
   `.packages[""].version`:

   ```bash
   npx npm@11 install --package-lock-only
   ```

   `npm ci` validates dependencies but never the root version, and exits 0 on a mismatch,
   so bumping `package.json` alone passes lint, tsc, the tests and the build. That is how
   8 of the 10 releases from v3.0.1 through v3.4.0 shipped with a stale lock version — 31
   of 37 tags overall. `ci.yml` now checks all three, so skipping this fails the release PR
   rather than shipping quietly.

   **When the bump lands.** Historically 0–48 h before the tag, because a minor release is
   prepared and cut from `dev` in one sitting. A major developed on a long-lived
   integration branch is the exception and the bump lands early by necessity — the release
   notes, the two "What's New" surfaces and the docs all name the version, so they cannot
   be written against a placeholder. `feature/column-view-v4` carried `4.0.0` for two days
   and 146 commits, which is the same lead time v3.2.0 had. Do not file this as premature:
   the version's only consumers are the event cache key (a change self-heals), the
   card↔editor mismatch warning (both halves are built from the same value) and the logger
   banner. A review pass raised it as a finding purely because this paragraph did not exist.

2. Update `docs/RELEASE_NOTES.md`, the README's `## 4️⃣ What's New` section, **and**
   `docs/guide/whats-new.md` — see _The two "What's New" surfaces_ for the differing rules.

   **A fix belongs in the notes only if the defect it fixes was ever released.** Check each
   one against the previous tag with `git show <tag>:<path>` — not against the diff, and
   never against the commit message, which was written mid-branch and describes its bug as
   live because to its author it was. Two conditions must both hold: the defective code
   existed in the released tree, _and_ a user of that release could reach it with a
   configuration that release supported. The second is what disqualifies a fix to code that
   only a new feature can reach. Two shapes fail it, and a long-lived branch produces both —
   a defect introduced and repaired inside unreleased work, and a fix that already shipped,
   which happens whenever a release is cut from `dev` while the branch is open and its tag
   becomes an ancestor (`git merge-base --is-ancestor <tag> HEAD`). The v4.0.0 draft listed
   37 fixes and **16 failed this**; six of them re-announced v3.6.0 fixes, one under a
   heading identical to the one in the section below it. No gate catches this.

   Two editorial rules the v4 draft also needed. **Open a feature on what it does for the
   reader, then earn the mechanism** — the editor section led with `<ha-form>` and schemas
   and reached the point three sentences later. Fixes are the exception and stay
   symptom-first, because there the symptom _is_ the value. And **weigh the sections against
   each other before shipping**: the v4 draft put 5,971 words into 🐛 Bug Fixes against 1,943
   into 🎉 New Features, in the release headlined by two features, with single bullets at 350
   words against a 113-word high in v3.5/v3.6. A fix needing 300 words is carrying its own
   post-mortem; that belongs in the commit message, not the notes.

   **Write the notes for a reader who has never seen the feature.** Explain a thing by what
   the reader sees on screen, and where to find it, before using the card's own word for it:
   chip, lane, profile and every button name mean nothing at first mention. Give the visual
   editor's way before the YAML, and put anything a reader must do in numbered steps. Before
   review, have readers who see only the rendered notes retell them in their own words, and
   rewrite what they get wrong, and any guess that could make someone do the wrong thing or
   miss something on their own card. Compare the rewrite with the old text and the code, since
   readers cannot report what went missing.

   `check:docs` now reads `package.json` and requires all three to name that exact
   version: a `# Calendar Card Pro vX.Y.Z` section in the release notes, a `## vX.Y`
   entry in the archive, and `vX.Y` somewhere in the README's What's New. Before this
   existed, nothing tied the release docs to the shipped version — a bump could leave
   every surface describing the _previous_ release, and the only thing that would ever
   notice was `extract-release-notes.mjs` failing the release workflow after the tag was
   already pushed. So step 1 and step 2 are now a single commit whether you like it or
   not; bumping the version alone fails the PR.

3. **Review every Example Story against the release's new features.** First ask whether a
   headline feature needs a story built around it, new or reshaped, whose stills show it at
   work; a new story has to serve an audience no other one serves. Then go through the stories
   one at a time. A story shows a realistic setup for its audience, never an overstuffed card:
   breadth comes from the set of stories, so a new feature belongs in a story only where it
   means something there, an addition should replace something, and leaving it out is as valid
   an answer as adding it. Decide for each feature the release adds, with a reason, and record
   the result in the release PR body, one short list per story.

   Get every story a blind realism-and-relevance check on another model family, with the story
   pages, their YAML and stills and that principle, never your verdicts, and turn what it finds
   into trim proposals: fewer profiles, calendars, demo items or options. A Quick Setup story is
   code too (`stories.ts` and `tests/quick-setup-stories.test.ts`), and a dropped section breaks
   the links other pages make to it. When the release changes how a card is written, as profiles
   replaced `entities:`, also audit the docs: parse every YAML block for the old shape, search the
   prose for the old model's words, and look hardest at keys that change meaning or are silently
   ignored in the new shape.

   Story and docs changes land in PRs into `dev` first, and recaptures after them, since a story
   change can change what a still or a journey must show. Then go through every published clip
   and journey video the same way: one whose frames or steps the release changes is recaptured in
   a PR into `dev` before the release PR opens, and the PR body says which were recaptured and
   which are still current.

   Then the landing surfaces, every release, whatever the diff touched: the README hero and its
   docs `og` crop, the _Every Layout, One Card_ gallery with its switcher WebP and tour poster,
   the README's _Features_ and _Requirements_, and the docs home. A stale still is recaptured, a
   headline feature the gallery does not show gets a tile, and stale text is rewritten, in a PR
   into `dev` before the release PR opens. Nothing else owns them: a feature PR leaves the README
   alone, and step 2 rewrites only What's New, which is how v7.0.0 first shipped with a v6
   landing page.

4. Open a PR from `dev` into `main` and merge it. `main`'s ruleset requires an approving
   review that you cannot give yourself, so this needs `gh pr merge <n> --merge --admin`.

   **This merge is also the docs deploy.** The moment it lands, the site and the README
   advertise the new version and — since the split into multiple files — tell manual installers to
   download the new release's files "from the latest release", while `releases/latest` still resolves
   to the _previous_ release, which may not carry every file the docs now name. Steps 4–7 are therefore one
   operation rather than a merge now and a publish when convenient: the gap between them
   is a window in which the published install instructions describe a release that does
   not exist yet.

5. **Fast-forward `dev` back onto `main`** — `git push origin origin/main:dev`. The merge
   commit from step 4 exists only on `main`; without this, `dev` starts the next cycle a
   commit behind. See _`dev` must never fall behind `main`_.
6. Tag `main` with `vX.Y.Z` and push the tag. It has to be `main`: the workflow triggers
   on any `v*` tag, so it now refuses to build unless the tagged commit is an ancestor of
   `origin/main`. Tagging `dev` — which carries the same bumped version and therefore
   passes the tag/`package.json` check — would otherwise have produced a complete,
   publishable draft release built from code that never went through the release PR.
7. `.github/workflows/release.yml` builds and creates a **draft** GitHub release. It
   attaches `dist/*.js` and nothing else — `calendar-card-pro.js`, every
   `calendar-card-pro-<code>.js`, `dialogs.js`, `editor.js`, every `editor-<code>.js`, `todos.js`,
   `year.js` and `zone.js`, a set
   `check:bundle` has already asserted. Publish it manually.
8. **Answer the issues the release resolved.** The merge to `main` closes whichever ones a
   commit message named with a closing keyword, and leaves every other one open — see
   _Branch model_. So part of this now happens for you, silently, and the part that
   matters does not. v4.0.0 shipped with six still open, including the epic it was named
   after.

   Start from the notes' _Related Issues_ section, but do not stop there: an issue is
   linked only if whoever wrote the feature remembered to link it, and the ones nobody
   remembered are exactly the ones that stay open. **Read the open list against what the
   release actually shipped.** #290 asked for a dashboard-path picker; v4 delivered one as
   a side effect of rebuilding the editor on HA's own selectors, and appeared in no commit
   message, no PR body and no release note — it was found by diffing the editor against
   the open issues, months late.

   ```bash
   gh issue list --state open --limit 100
   # still open — one call comments and closes
   gh issue close <n> --comment "Shipped in [vX.Y.Z](https://github.com/alexpfau/calendar-card-pro/releases/tag/vX.Y.Z) …"
   # already closed by the merge — comment only, and do not reopen it to close it again
   gh issue comment <n> --body "Shipped in [vX.Y.Z](https://github.com/alexpfau/calendar-card-pro/releases/tag/vX.Y.Z) …"
   ```

   Answer with a comment that names the release and deep-links the docs page, so the
   author gets one notification that resolves their request rather than a bare state
   change. Where a release answers only part of a request, comment and leave it open —
   #300 asked for columns _and_ a time grid, and got the first. And add anything you find
   this way to _Related Issues_ in `docs/RELEASE_NOTES.md`, so the next person auditing
   the same release does not have to rediscover it.

   **A half-served issue goes in that list too, marked so it is not closed.** The list is
   read at release time _as a close-list_, so the two mistakes it can produce are opposite
   and both silent: an issue left out is forgotten, and an issue left in is closed on a
   request the release only partly answered. Neither is visible afterwards, because a
   wrongly-closed issue looks exactly like a correctly-closed one. End the entry with "so it
   **stays open**" and say which half shipped — #251 asked for all-day _and_ multi-day
   filtering and got the first, and would otherwise have been closed by anyone working
   the list mechanically. The list is published, so write it for the reader: what shipped
   and what did not, never what to do with the issue. Until v5.1 entries read "**do not
   close**" and "Already closed, so comment only", which put the maintainer's checklist on the
   docs site; whether an issue is already closed is `gh`'s to say, not the notes'.

   🚨 **Write the audit's own reasoning without live issue references, because a mention is
   indistinguishable from a promise.** The v4.1.0 release PR recorded which open requests had
   been checked and ruled out, in the form _"Checked #368, #346, #151 and #321; none are
   resolved by v4.1.0."_ Every one of those four got a cross-reference, and GitHub renders it
   on the issue as a bare _"mentioned this in Release v4.1.0"_ with none of the surrounding
   sentence. The author of #151 read that as his four-year-old request having shipped and
   asked which release note covered it. Nothing was wrong with the audit; the notification
   simply carried the opposite of what the line said.

   So write those numbers as plain text — `368`, or `issue 368` — rather than `#368`, and
   keep `#`-prefixed references for _Related Issues_, where a cross-reference is exactly the
   signal you want. A backtick is not enough on its own to rely on; in that PR `#251` appeared
   both backticked and bare, so which form suppressed the reference was never established.

### Beta releases

A beta is a GitHub prerelease, cut from an integration branch before the release PR exists so
users can test the next version early. Only users who ask for it get it, but anyone who asks
does, invited or not:

- **Home Assistant 2026.11 and later** ship the Marketplace, the successor to HACS, built in.
  On the card's page (Settings → Marketplace → Calendar Card Pro), the ⋮ menu has **Include
  pre-releases**, which makes betas arrive as updates, and **Install another version**, which
  lists every release with betas marked Pre-release. Read on 2026.11.2.
- **Older installs with the HACS integration** do the same through **Redownload → Need a
  different version?**, or through a Pre-release switch entity HACS creates per repository,
  disabled until enabled. That path is read from the HACS source and was not tried in a running
  Home Assistant.

1. Bump nothing and commit nothing for a beta. `package.json` holds the last stable version, or
   the version the beta is of once release prep has bumped it on the integration branch.
2. Tag a commit on `dev` or a `feature/*` branch `vX.Y.Z-beta.N`, N counting from 1, and push
   the tag. **The commit has to be newer than the last stable release's**, or Home Assistant
   doesn't offer the beta (see below); merging `main` into the branch first makes one that is. A tag runs the `release.yml` of its own commit, so the beta path exists only on
   commits that carry it. The workflow checks the commit is reachable from `origin/dev` or an
   `origin/feature/*` branch, that `X.Y.Z` is not older than `package.json`'s version and not
   yet tagged, stamps the beta version into `package.json` and both lockfile fields of its
   throwaway checkout, runs lint, `tsc`, the build and `check:bundle`, checks every file carries
   the version, and creates a **draft** prerelease with the `.js` files and a placeholder
   body.
3. Put the notes in the draft with `gh release edit vX.Y.Z-beta.N --notes-file <file>`, then
   publish it. Beta notes stay out of `docs/RELEASE_NOTES.md`, which records what shipped.
   Write them for a reader who has never seen the feature, as step 2 of _Release process_ asks,
   and have one such reader retell them before the draft is published.

Any other tag shape fails the job at its first step; delete such a tag with
`git push origin :refs/tags/<tag>`. Stable tags take the path described above, unchanged.

Both decide what to offer the same way: the Marketplace in Home Assistant core
(`homeassistant/components/marketplace/repositories/base.py` and `utils/version.py`, read at
2026.11.2, with frontend 20261028.6) and the HACS integration (`repositories/base.py`, read at
hacs/integration 8a543828).

- They walk releases newest first, take the first prerelease they meet, and stop at the first
  stable one. **A stable release published after a beta hides that beta**, so while a beta
  cycle runs, follow any stable patch with a new beta.
- **A beta cut from a commit older than the last stable release's is never offered**, even if it
  was published later. GitHub's API lists releases by the date of their commit, its `created_at`,
  and the HACS integration walks that list as it comes, as does the Marketplace up to Home
  Assistant 2026.12.2. v7.3.0-beta.1 stayed invisible that way: published four minutes after v7.2.0,
  from a commit of the day before. From 2026.12.3 the Marketplace sorts by publication date
  instead, so a beta has to be the newer of the two in both. Once it is published,
  `gh api repos/alexpfau/calendar-card-pro/releases --jq '.[0].tag_name'` has to name it.
- Versions compare with AwesomeVersion: `6.0.0-beta.1` < `6.0.0-beta.2` < `6.0.0`, and
  `-beta.10` sorts above `-beta.9`. Testers get the stable release as an ordinary update when it
  ships.
- Only a higher version is offered as an update, so turning pre-releases off on a beta offers
  nothing; the Marketplace's own confirmation says an installed pre-release stays until a newer
  stable version is out. Going back is **Install another version** (or Redownload) with the
  stable version picked, and the beta notes have to say so.
- `releases/latest` ignores prereleases, so the installation docs keep pointing at the stable
  release.

`hacs.json` pins the distributed filename to `calendar-card-pro.js` — do not rename it.
HACS downloads every asset attached to a release, so it gets the editor without being told
about it; `filename` only selects which asset becomes the Lovelace resource.

**Every asset you attach is downloaded by every HACS user. Price a new one that way
before adding it.** This is the constraint that shapes the whole release, and it is
asymmetric: an asset that helps a minority is paid for by everyone.

**Manual installers must copy three files, and nothing in the tooling enforces that** —
only the documentation does. Copying only `calendar-card-pro.js` into `www/` yields a card
that renders perfectly and then reports a missing file the first time someone presses an event
(`dialogs.js`) or opens the visual editor (`editor.js`), a failure that appears nowhere near the
omission that caused it. So `README.md` and `docs/guide/installation.md` both name the three files
and the folder of their own in as many words. If the file layout ever changes again, those two pages are the fix;
there is no packaging step to lean on. A language file is optional by design: without it the
editor opens in English, and logs which file it could not load. Both pages say so, and that a
manual installer needs only the language they use. `todos.js` is optional the same way: only a
card with to-do lists loads it, and without it those lists say they could not load. So is `year.js`,
for a card that shows Year.

**The convenience zip was removed, deliberately, before v4 shipped.** Up to that point the
release also attached a flat `calendar-card-pro.zip` holding the same two files plus a
`.gz` beside each. It was genuinely useful — it made "extract both" the path of least
resistance, and the `.gz` siblings are why a hand-copied card could cost 57 KB and 82 KB
over the wire instead of 190 KB and 293 KB, Home Assistant serving a pre-compressed file
when it finds one and never compressing on the fly. It was dropped anyway, because HACS
downloaded it too: ~274 KB into every user's `www/community/calendar-card-pro/` that
nothing ever loads. Waste for the many against convenience for the few, and the few can be
served by prose. Do not re-add it without re-making that trade explicitly; the cost side
has not changed.

**Note which way round the gzip benefit runs, because this file stated it backwards from
v4.0.0 through v4.2.0.** HACS writes a `.gz` beside every `.js` it installs: `dowload_repository_content`
in `custom_components/hacs/repositories/base.py` saves each downloaded file — release assets
included — through `async_save_file` in `custom_components/hacs/base.py`, whose
`# Create gz for .js files` branch gzips it at Python's default level 9. Home Assistant's
`http` component serves static files through aiohttp's `FileResponse`, which picks a `.gz`
sibling when the browser accepts gzip. So **HACS users get the compressed transfer for every
file, automatically**, and always did. Manual installers get it only by creating the `.gz`
files themselves, which `docs/guide/installation.md` explains; the zip's `.gz` siblings only
ever helped them. This paragraph used to say the opposite — that HACS has no compression
logic and its users never got a compressed transfer — and `installation.md` repeated it, both
written in #426 as the correction of an earlier claim that had in fact been right. Read the HACS
source before repeating either direction. One practical consequence: replacing a
HACS-installed `.js` by hand also needs its `.js.gz` deleted, or the browser keeps receiving
the old file.

**A HACS plugin release can take three shapes, and only a code-split build has to choose
between them.**

- **One bundled file.** A single asset, so there is nothing to choose. Splitting the editor
  out is what took this card off this shape.
- **Attach every chunk and absorb the cost.** This card's shape: the card, one file per card
  language, its editor, one file per editor language, the to-do file, the dialogs and the time-zone
  engine. Every HACS user downloads all of them, used or not, and nothing in
  `hacs.json` narrows that (see below), so the cost is simply paid. Splitting the languages
  out cost HACS nothing to speak of, because it stores the same bytes as before in more files;
  what it bought is the browser fetching one language rather than all of them.
- **Deliver through the repository tree and attach nothing.** Commit `dist/` and publish
  releases with **zero** assets. `gather_files_to_download()` appends assets then returns
  `if files:` — _conditionally_ — so a release with no assets falls through to the tree
  path, which for a `plugin` walks `dist/` and downloads every file in it with no
  extension filter.

That third route was once weighed as the way to put `.gz` files in front of HACS users,
since the tree path does not filter by extension. It is not needed for that: HACS writes its
own (see above). It costs a committed `dist/`, zero release assets, and a clumsier manual
download — GitHub offers no way to fetch one folder. It was considered and not taken; reopen
it only with those three costs in hand.

**Never add `content_in_root` to `hacs.json`.** Its absence is load-bearing, and the
failure it prevents is invisible from the manifest — which is why this warning lives here
rather than as a comment in the file, JSON having nowhere to put one. Today HACS reaches
`gather_files_to_download()` with releases in play, appends _every_ asset and returns, so
every `.js` file arrives. Setting `content_in_root: true` makes `update_filenames()` skip
the release-asset branch entirely and resolve `filename` against the repository tree, and
the download narrows to that one file. `editor.js`, `dialogs.js` and `todos.js` would stop being delivered. The card
would still render for every HACS user; it would 404 only when someone presses an event or opens
the visual editor, so the break would look like an editor bug and not a packaging change.

**No manifest option can narrow what HACS downloads.** The full schema is
`content_in_root`, `country`, `filename`, `hacs`, `hide_default_branch`, `homeassistant`,
`manifest`, `name`, `persistent_directory`, `render_readme`, `zip_release` — there is no
asset filter among them, and the release branch of `gather_files_to_download()` appends
every asset and returns without consulting any of them. The only lever is the `files:`
list in `release.yml`, which is why that list is the whole story and why the comment above
it is long.

`zip_release: true` is not the escape hatch it appears to be, so do not reach for it if a
bundled download is ever wanted again. It does make HACS download a single archive and
extract it — but only when `filename` ends in `.zip`, and `filename` is the same field
`generate_dashboard_resource_url()` builds the Lovelace resource from. The registered
resource would become `…/calendar-card-pro.zip?hacstag=…`. That option is built for
categories that do not register a JS resource; for a `plugin` it is unusable. A bundled
download would have to live outside the release assets entirely.

## CI

- `ci.yml` — every npm gate on every PR to `main`, `dev` or a `feature/**` branch, in three
  jobs: `gates` runs all but `npm test`; `test` runs `npm test` in six shares at once (see
  _CI runs the suite in six jobs_); and `lint-build` waits for both, checks that the test
  jobs ran every file between them, and fails unless every job succeeded. 🚨 **`lint-build`
  is the status check `main`'s ruleset requires, by that exact name**, so never rename it, and
  keep it `if: always()`: GitHub counts a required job that was skipped as passing, and a job
  skipped because one it needs failed would otherwise let a red release PR merge. A newer push
  to the same PR or branch cancels a run still going (`concurrency`), since each run holds eight
  of the twenty jobs the account's plan runs at once. `gates` also guards the two
  release-infra drifts nothing else can see: `package.json` disagreeing with either version
  field in `package-lock.json`, and `.nvmrc` disagreeing with `.node-version`. Both run before
  the install, so they fail in seconds. It also runs `docs:build`, so the site's own build
  command is exercised on a pull request rather than first on `main` — see _Docs site
  deployment_.

  **A bigger runner is not on offer, which is why the suite is split instead.** Larger
  GitHub-hosted runners need a Team or Enterprise plan and are billed by the minute even for a
  public repository, while standard ones are free here and run side by side; a self-hosted
  runner would run pull requests from forks on a machine of our own. A standard Linux runner
  has four cores and 16 GB, and the suite is far more work than that holds; six of them side
  by side give it twenty-four cores for nothing.

- `hacs-validate.yml` — HACS validation on the same PR branches, plus `main` and nightly.
  Everything it validates is decided before a merge, so running it only on `main` meant a
  packaging mistake could only be found once `main` already carried it.
  **A pull request from a fork is validated as this repository at `refs/pull/<n>/head`**,
  not as the fork. `hacs/action` validates a pull request's head repository, and a fork has
  no releases, so until v5 every outside contribution failed with _"Repository structure …
  is not compliant"_ whatever it changed. The fork path only runs for a fork; to exercise it
  without one, `gh workflow run hacs-validate.yml --ref <branch> -f pull_request=<n>`.
- `release.yml` — tag-triggered draft release: `vX.Y.Z` from main, or a `vX.Y.Z-beta.N`
  prerelease from `dev` or a `feature/*` branch (see _Beta releases_).
- `docs-preview.yml` — manual only (`workflow_dispatch`); publishes the docs preview
  described under _Docs site deployment_. Its Cloudflare credentials are secrets on the
  `docs-preview` environment, not the repository; only `main` may deploy to that environment,
  and only the deploy step of the `deploy` job receives them.
- **Every workflow states its token permissions.** The repository's default `GITHUB_TOKEN`
  is read-write, so a workflow with no `permissions:` block silently gets write access to
  everything. `ci.yml`, `hacs-validate.yml` and `docs-preview.yml` are `contents: read`;
  `release.yml` alone has `contents: write`, which `softprops/action-gh-release` needs to
  create the draft. Give a new workflow its block from the start — CodeQL reports a missing
  one as `actions/missing-workflow-permissions`, but only once it reaches `main`.

## Dependabot and CodeQL

Neither has a workflow file, so neither shows up in `.github/workflows/`.

- **Dependabot version updates** are configured in `.github/dependabot.yml`: monthly PRs
  into `dev`, with runtime minor/patch bumps in one group, tooling minor/patch bumps in
  another, each major on its own, and actions in a third group. **The file is read from
  `main` only**, so an edit to it takes effect when it ships, not when it lands on `dev`.
- 🚨 **Leave "Dependabot security updates" off in the repository settings.** Security-update
  PRs always target the default branch and ignore `target-branch`, so turning them on opens
  PRs straight into `main`. Alerts are on; act on one through `dev` like any other change.
- **Version updates cover direct npm dependencies only.** A transitive advisory needs a
  lockfile refresh by hand, on the npm the docs build uses:

  ```bash
  npx npm@11 audit fix --package-lock-only   # never --force
  ```

- **Dependabot rewrites `package-lock.json` with npm 11**, the major it picks for a v3
  lockfile, which is why the toolchain moved from Node 22 to Node 24. Its first PR, written
  by npm 11, dropped vitest's nested `esbuild` tree and then failed `npm ci` on Node 22's
  npm 10 with the #404 error. If `.nvmrc` and Dependabot's default npm ever land on different
  majors again, pin Dependabot with `"packageManager": "npm@<version>"` in `package.json`,
  which it installs through corepack, rather than repairing its PRs by hand.
- **TypeScript is held at 6.x until `typescript-eslint` supports 7.** TypeScript 7's package
  entry (`"."` → `lib/version.cjs`) no longer exports the classic compiler API that
  `typescript-eslint` parses through, and its peer range stops at `typescript <6.1.0`.
  Dependabot was told `@dependabot ignore this major version` on #641; that condition lives
  in Dependabot, not in `dependabot.yml`, so nothing in the repository shows it. Revisit once
  the command below admits 7. Upgrading to 7 by hand lifts the ignore by itself; so does
  reopening #641, or commenting `@dependabot unignore typescript` on an open Dependabot
  group PR:

  ```bash
  npm view @typescript-eslint/typescript-estree peerDependencies
  ```

  TypeScript 6 also stopped including every `@types` package by default, so `tsconfig.json`
  names `node`. Keep it: besides the Node globals the tests use, `@types/node` is what brings
  ES2019 and ES2020 lib types (`flatMap`, `Object.fromEntries`, `Promise.prototype.finally`)
  into a program whose own `lib` stops at ES2017, and `src/` uses them.

- **The `overrides` entry in `package.json` moves vitepress onto vite 6, and it goes once
  vitepress 2 is stable.** JSON has no comments, so this bullet is that entry's comment.
  vitepress 1.6.4, the current `latest`, depends on `vite ^5.4.14`; vite 5 and its nested
  esbuild 0.21 carry advisories that `npm audit fix` cannot clear without `--force`. vitepress
  1 does not officially support vite 6, so the override was checked when it was added. Once
  content hashes were normalized, all 23 built pages matched the vite 5 build. The only CSS
  difference was 75 rules for six default-theme components the site never renders (team
  page, sponsors), which vite 6 no longer ships. `docs:dev` rendered pages with a clean
  console. The floor is 6.4.6 because every vite 6 before it lets a crafted request run code
  on a development server exposed to the network (GHSA-p4f5-76q4-ffq7). `docs:dev` listens on
  127.0.0.1 only, so **never give it `--host`**. From 6.4.5 to 6.4.6 all 46 built pages
  matched once content hashes were normalized; the search index chunk differs between two
  builds of one tree, in order only, so compare its contents rather than its bytes. When
  `latest` below reads 2.x, bump vitepress, delete the override, and re-run `npm audit`:

  ```bash
  npm view vitepress dist-tags
  ```

- **A bump to anything that reaches `dist/` can fail `check:bundle`**: `lit`, `dayjs`,
  `@mdi/js`, and the bundler chain. The gate reconciles the sizes `docs/guide/installation.md`
  quotes against the build, within 5% so that parallel branches rarely touch them, so correct
  the figure in the Dependabot PR rather than loosening the gate. It also fails on a regular expression lookbehind in any emitted file, which Safari before
  16.4 cannot parse; a pattern built at runtime is read only in its fixed parts, and the success
  line says how many were. `tests/regex-lookbehind.test.ts` keeps `src/` free of them, so one
  there came in with the bump. The same holds for syntax: each file must parse as ES2022 (acorn)
  with no class static block, which is what Safari 15 parses, and build no `RegExp` whose fixed
  flags hold `v`, or whose pattern and flags the source fixes entirely and ES2022 cannot
  compile. `src/` is lowered to ES2021, so a failure there points at the bumped package too, or
  at a regular expression literal in `src/`, which esbuild passes through as written, and turns
  into `new RegExp(…, "v")` when it carries that flag.
- **CodeQL default setup** is enabled in the repository's code-security settings. It scans
  pushes to `main` and same-repository pull requests into it, so the release PR is the first
  scan a change gets. **`dev` is not covered**: its deletion-only ruleset makes the branches
  API report it as protected, but default setup did not scan a push to it.
- **One CodeQL alert was dismissed rather than fixed**: js/incomplete-multi-character-sanitization
  on the `HTML_MARKUP` regex in `src/utils/format.ts`. That regex is gone from `src/`: it took
  quadratic time on markup that never closes, and the `removeMarkup` scanner replaced it,
  removing exactly what it removed. **Whether the alert closes is not yet known** — confirm it
  on the release PR's CodeQL scan, the first one to see the change. The reasoning behind the
  dismissal still holds for the scanner, and the docblock on `removeMarkup` carries it: the
  function is not a sanitizer; its output is plain text by contract, which the card draws only
  through Lit bindings (as text, and in an `href` attribute only as an `http` or `https`
  address: an anchor's once `safeHref`'s scheme allowlist accepts it, one in the text as
  `BARE_URL` matches it) and never parses as HTML; and scanning until nothing changes would be
  a regression. The regex survives verbatim as the oracle in
  `tests/strip-html-tags.test.ts`, applied through `matchAll` rather than `replace`, and CodeQL
  may flag it there; read that file's docblock on it before acting on an alert that names it.
- **The `minimatch` alerts are cleared by the lockfile.** Four packages nest a `minimatch` 11
  of their own: `eslint`, `@eslint/config-array`, `@typescript-eslint/typescript-estree` and
  `eslint-plugin-import-x`. All four resolve 11.0.33, past alerts 41 (GHSA-p9q2-3w37-w9wr,
  patched in 11.0.25), 42 (GHSA-2mvf-44v5-7m6v, 11.0.11) and 43 (GHSA-49wm-jrhm-7jr8,
  11.0.12), which close once the lockfile reaches `main`. `@eslint/eslintrc` keeps a
  `minimatch` 3, outside all three. Every copy is development-only and none reaches `dist/`.
  They match the globs in `eslint.config.mjs` and on the lint command line, never input from a
  user, so none of the three could be exploited here: one needs a hostile pattern, the other
  two hostile options. Refresh them by name:

  ```bash
  npx npm@11 update minimatch --package-lock-only
  ```

  Do not name `vite` there as well. That moves the top-level vite 8 and its whole Rolldown
  tree, while vitepress's copy follows the override: raise its floor, then run
  `npx npm@11 install --package-lock-only`.

  The audit can list more than GitHub's open alerts, because GitHub dismisses some
  development-only ones by itself (`auto_dismissed` in the alerts API).

  `eslint-plugin-import-x` 4.18 and later compares `../x` and `./x` as whole strings in
  `alphabetize`, which puts parent imports before sibling ones in a `['sibling', 'parent']`
  group, the reverse of this repository's order. Left alone, that is hundreds of
  `import-x/order` warnings, and `npm run lint` (which runs `--fix`) would rewrite hundreds
  of files. `eslint.config.mjs` therefore pins the order: a shared `PARENT_AFTER_SIBLING`
  path group ranks every `../` import just after the sibling group, so siblings first, each
  group alphabetized, stays valid. Fourteen files do not fit that order, in two blocks. Six
  (five schemas and `views/quick-setup.ts`) put every parent before any sibling: their block
  ranks `./` imports just after the parents, so `alphabetize` still checks them, externals
  included, and none of their imports moves. The other eight (`schemas/card.ts`,
  `schemas/separators.ts` and six tests) mix parents and siblings, so no single sorted order
  accepts them; their block keeps group order and the blank lines between groups but drops
  `alphabetize`. Reordering those eight and deleting that block is the cleaner end state. The
  shared path group is a brace list of five `../` depths, because a bare `../**` pattern left
  121 warnings.

  Check the audit with npm itself, on the npm the docs build uses; a transitive advisory is
  refreshed in the lockfile alone, never with `--force`:

  ```bash
  npx npm@11 audit --package-lock-only
  ```

## Docs site deployment

<https://calendar-card-pro.alexpfau.com> is a Cloudflare **Workers Build**, configured in
the Cloudflare dashboard rather than in a workflow file. It runs `vitepress build docs`
and serves `docs/.vitepress/dist` as static assets.

- **It builds only on push to `main`.** Pushing to `dev` produces no Workers check run at
  all, so nothing on `dev` is ever live. **Merging the `dev` → `main` PR _is_ the deploy** —
  there is no separate publish step and no tag involved.
- **Previews are a second Worker, published by hand.** `docs-preview.yml` builds a branch or
  tag of this repository, `dev` by default, and deploys it to the Worker
  `calendar-card-pro-preview`, which serves <https://dev.calendar-card-pro.alexpfau.com>. It
  never runs on push, so it spends no Workers Builds minutes. Run it from the Actions tab or with
  `gh workflow run docs-preview.yml -f ref=dev`. The build is the production one with three
  differences, all confined to that run. `DOCS_PREVIEW=1` makes `config.mts` label the title
  "(Preview)", add a robots meta tag, and point the docs' raw.githubusercontent.com image
  URLs from `main` at the commit being built, so images that exist only on that ref render.
  A generated `_headers` file sends `X-Robots-Tag: noindex, nofollow`. The release notes'
  absolute links are rewritten to the preview host. It runs as two jobs split on trust:
  `build` runs the ref's code and holds no secret, and `deploy` holds the Cloudflare token,
  never checks out or installs the ref, and publishes only `build`'s artifact. **`build`
  resolves the name against this repository's own branches and tags and checks out that
  exact commit, refusing a fork's pull request ref or a bare commit id**, and it keeps no npm
  cache. Started on the default branch, as documented, it can write to that branch's Actions
  cache, which CI and the release build restore, so it must never run code from outside the
  repository. That is what CodeQL alerts 8 and 9 (`actions/cache-poisoning/poisonable-step`)
  were about. Do not widen the input back to arbitrary refs. The resolved commit is passed on
  as an output named `oid` on purpose: CodeQL's untrusted-checkout heuristic flags a checkout
  `ref` whose field name contains head, sha, commit, ref or branch, so a different name would
  report again, and the alerts clearing proves only that the heuristic no longer matches. The
  resolver is the protection. The Wrangler
  config in that artifact is generated from `wrangler.jsonc` with only the name, hostname and
  asset path replaced; `build` refuses to write one that would land on the production Worker
  or hostname, and `deploy` checks it again against an allowlist before deploying. **Never
  publish a preview with `--name` or an `env` block instead:** `routes` is an inheritable key,
  so both carry the production custom domain with them. Wrangler is pinned in the workflow,
  where Dependabot cannot see it; bump it by hand.
- **`ci.yml` runs `docs:build` so a pull request exercises the deploy's own command.** It
  did not always, and the gap was invisible: a broken `docs/.vitepress/config.mts` passes
  `check:docs`, `lint` and `tsc --noEmit` — `docs/` sits outside the tsconfig include — so
  every check went green, the PR merged, and the Cloudflare build was the first thing to
  run it. The two docs checks are complementary rather than redundant, and each catches
  what the other misses: a link to a heading that does not exist fails `check:docs` and
  builds cleanly under VitePress, while a config error fails only the build. Keep both.
- `wrangler.jsonc` defines the Worker: no `main` script, `assets.directory` pointing at the
  VitePress output, and the custom domain declared as a route so the hostname binding stays
  in version control.
- The Node version is pinned by **both `.nvmrc` and `.node-version`** (kept in sync), and
  `ci.yml` reads `.nvmrc` via `node-version-file` so CI and the deploy run the same runtime.
  Keep it that way — `ci.yml` now fails when the two files disagree, because their agreement
  is the whole reason a green CI run predicts a successful deploy. When they drifted — CI on
  Node 24, the build image on Node 22 — npm 11 in CI accepted a `package-lock.json` that npm
  10 on the build image rejected with `EUSAGE … Missing: esbuild@… from lock file`. CI was
  green on every PR while the deploy failed and the site quietly served stale content.
- **A lockfile that installs locally is not a lockfile that installs on the build image.**
  Merging branches that each touched `package-lock.json` can produce a file that is
  internally inconsistent but still satisfies a newer npm. To check against the deploy's
  npm rather than yours:

  ```bash
  mkdir /tmp/lockcheck && cp package.json package-lock.json /tmp/lockcheck/
  cd /tmp/lockcheck && npx npm@11 ci --dry-run
  ```

  A non-zero exit here means the next merge to `main` will fail to deploy. Fix it with
  `npx npm@11 install --package-lock-only` and commit the result.

- **`.npmrc` pins the public registry, and must never hold anything else.** npm writes the
  registry it resolved from into every `resolved` URL, so a machine-wide `registry=` setting
  such as a corporate mirror leaks its host into the lockfile. From there it reaches CI, the
  docs build and every contributor's install. That had happened to 208 entries before the
  file existed. Project config overrides the user's `~/.npmrc`, which is the point. The file
  is committed, so never put a token or any other credential in it; per-user auth belongs
  in `~/.npmrc`.

- A green `validate-hacs` check does **not** mean the site deployed. The Workers build is a
  separate check run named `Workers Builds: calendar-card-pro`. Confirm a deploy by
  fetching the live page, not by reading check names:

  ```bash
  curl -s https://calendar-card-pro.alexpfau.com/reference/configuration \
    | grep -o '<title>[^<]*</title>'
  ```

  If the build fails, its log lives only in the Cloudflare dashboard — the GitHub check run
  carries a `details_url` and no log text, and the check-run/check-suite re-request
  endpoints both return 404 for a normal `gh` token. Ask for the log rather than guessing;
  two build cycles were spent inferring a cause the first log line stated outright.

## Adding or changing a translation

This is the most error-prone area of the codebase; the same mistake has shipped
repeatedly. A language is only fully wired up when **all** of these are done:

1. `src/translations/languages/<code>.json` — must contain every **top-level** key present
   in `en.json`. `en.json` is the reference. The language's to-do strings go beside it in
   `src/translations/todos/<code>.json`, imported and registered in
   `src/translations/todos/registry.ts`; `check:i18n` fails on a missing file, a missing
   registration, or a to-do key in `languages/`. The build writes both into
   `calendar-card-pro-<code>.js` (`emitCardLanguages`), read straight from the JSON on disk,
   which the card loads only when it is drawn in that language and hands `todos.js` the to-do
   half of (see _Why a language is a file of its own_). **Card strings only.** An `editor`
   section here is a `check:i18n` error, because a dashboard in that language downloads it.

   English is built into the card and `todos.js`, and British English shares it:
   `BUILT_IN_CARD_LANGUAGES` ships no file for `en-GB`, so `check:i18n` fails if either
   `en-GB.json` differs from its `en.json`, since the difference would never be shown.

2. `src/rendering/editor/translations/<code>.json` — the editor's strings, **optional and
   may be partial**. Twelve of the 40 languages translate the editor; the other 28 have no
   file here at all and the editor renders in English. Both are supported — `lookup()` in
   `src/rendering/editor/localize.ts` resolves each key on its own, falling back
   **requested language → English**, where English is `strings.ts`.

   **There is deliberately no `en.json` here.** English lives in `strings.ts` and nowhere
   else, so the two can never disagree; `check:i18n` errors on an `en.json` in this
   directory. Keys match `EDITOR_STRINGS` exactly, and a key that is not in that table is
   an error too — nothing would ever look it up.

   That per-key chain is deliberate and is the maintainer's stated preference: show the
   language, and fall back to English only for the individual strings it is missing. A
   partial file is safe to ship, so translate as much as you like and leave the rest.
   `check:i18n` reports coverage as an informational line, not as a failure.

   🚨 **`en-GB` is complete at a coverage in the low teens — never gate on coverage without excluding it.**
   `en-GB.json` is a _generated delta_ of a few dozen spelling overrides written from `strings.ts`
   by `scripts/generate-en-gb.mjs`, and `check:i18n` recomputes it and fails on any drift.
   It is complete by construction and already held to a **stricter** standard than
   coverage. Measured against the full editor string table it reads in the low teens, so any "warn below
   N%" rule flags it permanently — and a permanently-red gate is the one people learn to
   ignore, which is the failure such a gate exists to prevent. The eleven hand-maintained
   files are the only meaningful denominator.

   These files are reachable **only** from `src/rendering/editor/`, and they may not go back
   into `languages/`. British English is built into `editor.js` (`translations/held.ts`);
   every other one ships as `editor-<code>.js`, which the editor loads only when it is drawn in
   that language (see _Why a language is a file of its own_). A new file also needs an
   `import` **and** an `EDITOR_LANGUAGE_STRINGS` entry in `translations/index.ts`, under a
   lowercase key naming a language that already exists — a file nothing imports is silently
   never registered — and its code in `EDITOR_LANGUAGE_FILES` in `translations/files.ts`, or
   the build writes its file and the editor never asks for it. `check:i18n` fails on either.

3. `src/translations/registry.ts` — the `import` **and** an entry in the
   `CARD_LANGUAGE_STRINGS` map. **The map key must be lowercase** (`'en-gb'`, `'zh-cn'`),
   because lookups lowercase the configured value before matching. The card does not import
   the registry: it holds English (`localize.ts` › `TRANSLATIONS`) and adds a language there
   once its file loads (`card-language-files.ts`), while the tests hold every language from the
   start (`tests/setup/card-languages.ts`), and `check:bundle` fails on a translated string in
   the card or `todos.js`. The same code goes into `CARD_LANGUAGES` in
   `src/translations/language-codes.ts`, which `getEffectiveLanguage` resolves against and
   which names the files the card asks for. It is a separate module so the editor can resolve
   a language without bundling any card-language table, and **it must import nothing** for
   that reason. The map `satisfies Record<CardLanguage, …>`, so `tsc` fails if the two
   disagree, and `check:i18n` reconciles the list with the files.
4. `docs/contributing.md` — the supported-languages list **and the three hardcoded counts**
   (see _Documenting a change_). `check:docs` reconciles these against the
   files on disk, so a wrong count now fails the build instead of shipping. Count the editor
   languages as files **+ 1**, because US English lives in `strings.ts` and not in
   `translations/`; the answer is 13, not 11 and not 12.

Relative times need no step of their own: the build finds the language's Day.js locale by its code
and fails where Day.js ships none. Until v8 they needed two edits in `dayjs.ts`, and leaving out one
was silent; Catalan and Romanian counted down in English for months.

`npm run check:i18n` catches every one of these wiring mistakes mechanically, and
runs in CI. Run it before you claim a language is done — but note it
verifies **wiring**, not translation quality, and it cannot tell you whether
`pēc 2 dienām` is correct Latvian.

**It also reconciles every dropdown option against the string that names it**, in both
directions and across all 27 option tables, so adding a `select` whose values no string
covers fails the gate rather than shipping a `humanize`d label in twelve languages, and
dropping a value leaves its string orphaned and fails it too. See the table-walk trap under
_Build commands_ for why that is a reconciliation and not a list. The practical consequence
when adding a dropdown: write the `<key>.option.<value>.label` strings in `strings.ts` in
the same edit, and let `check:i18n` tell you the exact keys it asked for.

**A `<label key>.aliases` string is searched and never shown**: the words users type for a
setting whose label says something else (`time_format.aliases` holds `12h`). `check:i18n` holds
it to the key `computeAliases` reads, exactly as it holds a `.helper`, so one filed under a
group, a heading, an option or a control outside the panels fails rather than silently finding
nothing. Two more keys take words: a page's title key, which finds the page (`page.size_spacing`
carries "separators", the title of the panel whose settings it took), and a job of Home
Assistant's own tabs (`search.ts` › `HA_TAB_KEYS`). Words filed under a page's id where its title
key differs (`page.weather` beside `panel.weather`) fail. Aliases are exempt from
the label rules and from the glossary's rejected forms, because they exist to catch the words the
interface chose not to use. Add one only for a word users have used and the search misses, and
none for a British spelling: search reads every label in British English as well, so the
British spelling of color finds every color setting. `tests/editor-search-aliases.test.ts` pins the families by value.

**The editor's termbase lives in [`scripts/editor-glossary.mjs`](./scripts/editor-glossary.mjs).**
It records, per language, the decided form of each UI term and the forms rejected for it,
and `check:i18n` enforces both: a rejected form anywhere in a governed key is an error, and
a key whose English _is_ a term is warned about when it does not use the decided form.
Rejected entries are the stronger statement, because they match at a word start and so
catch compounds — roughly half the terms have no key whose English matches them exactly,
and for those the decided form is documentation only. Every run prints which half is which.
Edit that file when a decision changes; it is data the checker imports, so a shape change
is a load error rather than a check that silently enforces nothing.

`mapLocale()` in `dayjs.ts` reduces a regional variant to its base code (`en-gb` → `en`). `zh-cn`,
`zh-tw` and `sr-latn` are special-cased, because their second subtag changes the script rather than
only the region; a language file with such a code that is not special-cased is never read for
relative times, and `check:i18n` fails on it.

🚨 **A dayjs locale name is not a language tag, and Serbian is where they part.** Day.js
names its Serbian Latin locale `sr` and its Cyrillic one `sr-cyrl`, and ships no `sr-latn`;
`Intl` and Home Assistant read `sr` as Cyrillic and write Latin as `sr-Latn`. `mapLocale()`
returns the language tag, which `Intl` gets as it is and a language's file is named by, and the
build alone renames it, through `DAYJS_LOCALE_NAMES` in `scripts/compact-payloads.mjs`. Passing `sr`
through unchanged gives Cyrillic users Latin relative times. `check:i18n` fails on a language Day.js
has no locale for, but it cannot see a wrong script: that is caught by the script test in
`tests/translations.test.ts`, which compares every language's relative times against the script of its
own day names, and for Serbian by the countdowns `check:bundle` reads from the built card.

Verify a language change by actually resolving it, not by reading the diff:

```ts
getEffectiveLanguage('lv', undefined); // -> 'lv'
getRelativeTimeString(futureDate, 'lv'); // -> 'pēc 2 dienām', not 'in 2 days'
```

## Time zones

Home Assistant's profile can ask for the server's time zone instead of the browser's (#1496,
backlog item 900), and the card draws in whichever zone it resolves to. `SERVER_ZONE.enabled` in
`src/utils/zone-loader.ts` can switch that off, back to the browser's zone whatever the profile
says, and `tests/zone-lint.test.ts` requires `ZONE_PENDING` to be empty while it is on. What binds
new code:

- **Every wall-clock reading and calendar day goes through `src/utils/zone.ts`**: `Zone.hours(d)`
  for `d.getHours()`, `Zone.at(y, m, d)` for `new Date(y, m, d)`, `Zone.setDate(d, n)` for
  `d.setDate(n)`, `Zone.parse(text)` for `new Date(text)`, `Zone.sameDay(a, b)` for comparing
  `toDateString()`s, and `Zone.intl(options)` for the options of an `Intl.DateTimeFormat` that reads
  the wall clock. On the browser's zone each is the native call with the same arguments, so the
  card's output is unchanged byte for byte, which `tests/zone-local-identity.dst.test.ts` holds to
  records taken before the layer existed. Instants (`Date.now()`, `getTime()`, `toISOString()`,
  `getUTC*`, `Date.UTC`) are zone-free and stay as they are.
- **The `zone/local-time` lint rule enforces it by type**, in `eslint.config.mjs`: a local getter,
  setter or `toLocale*String` on anything typed `Date`, the local constructor or a string parse
  through anything typed `DateConstructor`, `Date.parse`, and an `Intl.DateTimeFormat` with no
  `timeZone`. `ZONE_PENDING` lists the files not yet moved onto the layer; it only shrinks, and
  `tests/zone-lint.test.ts` requires it empty once the switch is on. A deliberate exception takes
  `// eslint-disable-next-line zone/local-time -- zone: <why>`, and that test fails on one without
  the reason.
- **`zone.js` is the engine**, `src/zone/`, imported by nothing in the card's graph: the card loads
  it by URL beside its own (`zone-loader.ts` › `zoneModuleUrl`), only for a zone other than the
  browser's. It imports nothing (`zoneGraph`), and `check:bundle` holds it to that, to its version
  and to the card naming the right variant.
- **`*.zone.test.ts` files run under `unit` and every DST project, Santiago included**, so each
  is read from six browser zones. Inside, `tests/helpers/zone-pairs.ts` › `differential` runs a
  function natively in each server zone (`process.env.TZ`, which Node reads at once) and through
  the engine from the browser's zone, each in a fresh module graph, and compares. That suits pure
  functions; a mounted card cannot be re-imported, since its element would be defined twice.
  Before trusting a new zone file, plant a native read in a site it covers and watch it fail.
- **A change of zone is a transition**, run once per card in `updated()` when
  `Zone.currentRevision()` moves (`_zoneMoved`), as a change of the first weekday is: a move or a
  draft ends without writing, the event popover closes itself without writing (a write under way
  finishes first), search and the Day Panel close, the timers forget their day and boundary, the
  forecast is asked for again, the to-do lists read their dues again from the snapshots they hold
  (`todos/store.ts` › `inZone`; subscribing again would end a write under way), and the events are
  worked out again, a paged card's page loaded again though its day key stays. Anything new
  that keeps a day, an hour or a wall-clock reading across updates belongs in that list, or keyed
  by `Zone.key()`, which is empty on the browser's zone so existing keys stay as they were;
  `tests/zone-switch.test.ts` follows a card from one setting to the other and back.
- **Mirror, don't improve, Home Assistant's resolver.** `resolveTimeZone` is Home Assistant's,
  line for line, so the card's days agree with every other card. `isKnownTimeZone` stands in for
  `@vvo/tzdb`'s name list, and `tests/zone-resolver.test.ts` holds it to that list, vendored in
  `tests/fixtures/`.

## Event classification and cache invalidation

Two facts about `src/utils/events.ts` that no gate protects, and that have cost a defect
each.

### Render-time and processing-time options invalidate differently

An option read at **render** time needs no cache invalidation; one read at **processing**
time does. Copying an option's config shape without copying its timing is how you ship a
control that does nothing.

`split_multiday_events` is resolved in `groupEventsByDay`, per view, at render — so a
change reaches the screen on the next render with nothing re-fetched or re-processed.
`event_type` is read in `processEvents`, which runs only on the fetch path, so its value is
baked into `this.events`; a card-level edit then renders stale until the next scheduled
refresh, a reload, or an unrelated entity edit. `PROCESSING_TIME_KEYS` in `config.ts` closes
that gap and `hasEntityProcessingChanged` consults it — **register any new processing-time
option there.**

🚨 **The per-calendar half of such an option works either way**, because any entity edit
changes `serializeEntities` and triggers a reprocess. The defect therefore hides in the
card-level half, and a test table covering only `EntityConfig` is structurally blind to it.
The falsifier, which is also the shape of the fix:

| change                   | `updateEvents` calls |
| ------------------------ | -------------------- |
| card-level, broken       | 0                    |
| card-level, fixed        | 1, with `false`      |
| per-calendar             | 1 — either way       |
| control: `days_to_show`  | 1                    |
| control: `show_location` | 0                    |

Both controls are load-bearing. Without `days_to_show` the harness might be detecting
nothing at all; without `show_location` a zero is indistinguishable from a probe that never
ran. Since v5 the `days_to_show` control needs a card with no per-view counts: a change
refetches only when it moves the loaded span, the longest count among the views the card can
show (`loadedDaysToShow`), so a view's own count that leaves that span alone reads 0.

### A per-calendar option missing from `normalizeEntities` is a compile error

🚨 **`normalizeEntities` in `config.ts` projects each entity through a hand-written field
list, and an option missing from it is dropped before it reaches anything.** Normalization
runs in `setConfig`, so the key never lands in `_matchedConfig` and the option is inert no
matter how carefully the rest of it was wired. Three per-calendar options were written this
way in one PR, with types, editor schema, translations, transform and docs all correct,
because `tsc` could not see it: omitting an optional property from an object literal is legal.

So the literal now ends in `satisfies EveryMember<EntityConfig>`, a type in `types.ts` that
makes every member of `EntityConfig` required while still allowing `undefined`. A key declared
in `EntityConfig` and missing from the projection fails `npx tsc --noEmit`, naming the key; so
does a key the interface does not declare, and a value of the wrong type. Declare the option in
`EntityConfig` first and the compiler names the line you still owe.

Two things about that type are easy to get wrong:

- **It is keyed through `keyof Required<T>`, and the shorter form does not work.**
  `{ [K in keyof EntityConfig]-?: EntityConfig[K] | undefined }` is a homomorphic mapping, and
  its `-?` strips the written `| undefined` along with the optional flag, so it rejects every
  option the YAML leaves unset.
- **It checks presence and type, not provenance.** `label: item.allowlist` compiles, because
  both are strings. The bare-string branch (`'calendar.x'`) is deliberately unchecked: an id
  carries no options.

`tests/entity-config-reprocess.test.ts` is the second line, and a different mechanism rather
than a second copy: it reconciles its option table against `EntityConfig` read from source and
asserts that changing each option reprocesses the payload, which a dropped key cannot do.
The falsifier for the compile check is to add `exclude_from_legend?: boolean` to `EntityConfig`
and run `npx tsc --noEmit`. It must fail with `Property 'exclude_from_legend' is missing`;
before the check existed, the same edit compiled clean.

### There is a second hand-written projection, and it is between grouping and rendering

`groupEventsByDay` builds a **display copy** of every event through its own hand-written
field list — `_entityId`, `_matchedConfig`, `_isEmptyDay`, `_isMultiDaySegment`,
`_splitFromTimedEvent` and the rest. A stamp added to `CalendarEventData` and _not_ added
there used to be dropped silently between grouping and rendering: the value was computed
correctly, survived every intermediate stage, and simply was not there when a leaf renderer
looked for it.

It is easy to miss because the splitter does the opposite: `splitMultiDayEvent` copies with a
spread, so a test that reads the segments it returns sees a new stamp. Grouping then sends
those segments through the same display copy as every other row, so a stamp the copy omits is
gone from split and ordinary rows alike by the time anything draws them, and a test at the
splitter points at multi-day handling rather than at the projection.

So the copy is now checked the way `normalizeEntities` is: the literal ends in
`satisfies EveryMember<CalendarEventData, LeftOffDisplayCopy>`, and a member of
`CalendarEventData` missing from it fails `npx tsc --noEmit`, naming the member. The second
argument lists the members the copy leaves out on purpose, each with its reason beside the
list: Home Assistant's `uid`, `recurrence_id`, `rrule` and `status`, which every reader takes
from `_source`, and `_searchRing`, stamped after grouping. A new stamp goes in the copy unless
the renderer never needs it, in which case it goes in that list with a reason. Writing a
listed member into the copy fails too, and so does a name in the list that `CalendarEventData`
no longer declares.

The falsifier is to add `_plantedStamp?: boolean` to `CalendarEventData` and run
`npx tsc --noEmit`. It must fail with `Property '_plantedStamp' is missing`; before the check
existed, the same edit compiled clean.

**The compiler checks presence and type, not provenance**, as it does for `normalizeEntities`:
`_mergedFrom: undefined` compiles. So the behavioral test for `_mergedFrom` — the record of
which calendars a deduplicated row came from — stays as the second line. Rendering a merged
duplicate and asserting on what is drawn fails if the stamp never arrives. Removing the field
from the projection fails 5 tests in `tests/merged-duplicate-labels.test.ts` — every label and
accent case, because the stamp it carries is what `presentation.ts` reads to resolve both.

### Proximity is not reach — a note about a family should be a reconciliation

🚨 **A hazard documented beside the code that has it is not a defense.** This has now been
found three times, always in the same shape: a comment describes the trap _completely_ and
_correctly_, for the neighboring case, and the next member of the family arrived in a
different pull request weeks later and was never added to it.

- `normalizeEntities`'s hand-written projection against `serializeEntities`'s docblock just
  below it, which argues for being field-agnostic precisely so this cannot happen — and
  protected only itself, until `tsc` was made to check the projection against `EntityConfig`.
- `entityConfigKeys` handling `label_icon_source` and not `accent_color_mode`, the other
  half of the same feature. Substituting two identifiers in that comment yields the defect
  report verbatim.

Neither was carelessness. Both authors understood the hazard exactly. **A note generalizes
only if a reader happens to be looking at it while writing the next case**, and the next
case is written by someone reading a different file.

**So when you write a note about a family of things, ask what the family is enumerated by.**
If the answer is a type, an interface, or a schema the code already walks, the note can be a
**reconciliation** instead — and a reconciliation is the only form that covers members
nobody has written yet. `tests/editor-derived-field-mapping.test.ts` is the worked example:
it walks the rendered schema, reads `EntityConfig` from source, and asserts that any control
whose name is **not** a config key has been explicitly mapped, and that everything it maps
to is a real key. There is no list to keep in step, so it fails on the _next_ derived
control rather than on someone remembering.

Two caveats worth keeping. **Reconcile against the type, not against a second list** — a
second list is one more thing to forget, and the bug is forgetting. And this only works
where the family has an enumeration, at runtime or in a type the compiler can walk with
`keyof`, as `normalizeEntities` and `groupEventsByDay`'s display copy now do; **prose
conventions, term choices and judgment
calls have none**, which is what `scripts/editor-glossary.mjs` is for. Same lesson,
different mechanism: enforce the family where the family is enumerable, and where it is not,
name the members explicitly and gate on them.

### The card holds four disagreeing answers to "is this multi-day?"

For a **timed** event running 23:30 to 00:30:

| asked of                                                       | answer                                                                             |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `isMultiDayEvent` (`events.ts`, drives splitting)              | **yes** — it renders as two rows                                                   |
| `isMultiDayAllDayEvent` (`format.ts`, drives display)          | **no** — `false` for any timed event, deliberately, pinned by a test               |
| `!event.start.dateTime` on a split **middle segment**          | reads **all-day** — `splitMultiDayEvent` rewrites middle days as `start: { date }` |
| `fullDaySpan` (`dates.ts`, drives banners and the day counter) | **no** — a full day or longer on the wall clock, over two or more dates            |

None is wrong for its own caller. The third bites silently: anything filtering on event
class must run **before** `processMultiDayEvents`, or it sees the middle of a three-day
timed meeting as all-day.

The design consequence is larger than the bug. All-day-ness and multi-day-ness are
**independent booleans**, so there are four classes, not three. A control offering
_timed / all-day / multi-day_ is not a partition, and no selection over it can express
"every all-day event one color, every timed event another" — which is why `event_type`
names the all-day axis only, and why a span axis needs the card to **pick** one multi-day
definition before it can offer one. The fourth answer is that pick for what a user sees: a full
day or longer, read on the wall clock. Grid draws a timed event as a banner
(`multiday_banners`), and the day counter counts days, only where it says yes; reuse it rather
than writing a fifth.

### The card renders only for `hass` changes it draws

`shouldUpdate` skips an update whose only change is a `hass` in which nothing the card reads
moved (`src/utils/hass-relevance.ts`). Two consequences for new code:

- **A new `hass` read needs nothing here** as long as it reads a top-level key, or the state
  of an entity the configuration names. Walking every state (`Object.keys(hass.states)`), or
  reading an entity the configuration does not name, silently breaks the rule:
  `tests/hass-relevance.test.ts` records every read across a matrix of views and fails on
  either. Add a case there when a feature reads `hass` in a new way. The one reader of states
  the configuration does not name is a `location` visibility condition: the viewer's person,
  found through the entity registry rather than by walking states, and the zones.
  `watchedEntityIds` adds those for a card that has one; a later reader of that kind goes there.
- **Nothing on screen may rely on `hass` traffic to stay current.** Unrelated updates used to
  repaint every card every few seconds, which kept countdowns, progress bars,
  `allday_expires_at` and midnight moving without anything scheduling it. Text that changes
  with time alone needs a timer: the event boundary (`nextEventBoundary`) or the clock repaint
  (`_nextClockRepaint`). A test that sets `card.hass = { ...card.hass }` to force a render now
  renders nothing; call `requestUpdate()`, or pass time with fake timers.

### A card far out of view has no boxes

On a page with several cards, one more than a window and a half away rests: its body is `display: none`
(`src/rendering/far-cards.ts`). Four consequences for new code:

- **Make a `ResizeObserver` with `watchSizes`** (`utils/rests.ts`, or `todos/rests.ts` in the to-do file),
  never with `new`. It says nothing of an element at rest, whose size would read 0 and be remembered.
  `tests/far-cards-card.test.ts` fails on any other.
- **What measures the body outside a draw and can't wait**, from a timer or an event of the window's, wakes
  the card first (`this._far.wake()`). A draw does that by itself.
- **Ask for a draw that only the passing time needs through `_passTime`** (or `_far.putsOff`), with a function
  that stays the same. A card at rest puts it off until nobody scrolls, and its timer has to be one the
  next draw sets again. What another day changes is never put off: a timer that the draw alone would set
  again has to wait for midnight by itself (`_tickClock`).
- **Measure in a later frame through `measureSoon`** (the same two files), never in a
  `requestAnimationFrame` of your own. The card may have come to rest in between, and what it measures
  then is kept as it wakes: Grid's titles were blank that way until the card's width changed. A pass that
  runs at once from a promise or a window's event asks `onceBoxed` first. And change no text in the card's
  shadow root as it rests, which what watches the titles would measure all of them for at the next wake.

## Editor (`src/rendering/editor/`)

The visual editor is **schema-driven**: each field is an `<ha-form>` of its own, fed a plain
schema object, and a schema names a **selector** rather than an element. That is
the whole point — Home Assistant renames its input components without notice (`ha-textfield`
became `ha-input` in 2026.5 and cost us a runtime-detection shim), and a card that names
selectors is not exposed to it. The element names one Home Assistant component, `ha-form`, plus
two exceptions below; its own icons are inline SVG (`views/icon.ts`), sized by the `--mdc-icon-size`
Home Assistant's own icons read. The last `ha-expansion-panel`, each toolbar button's, became a
row of the editor's own in v6.

**Never name an HA input element in a schema.** If a panel seems to need one, that is the
signal to stop, not to reach for `static-html`.

**The one exception: `ha-card-conditions-editor`, and only behind a guard.** A profile's
visibility conditions are edited in Home Assistant's own Visibility editor, the element under
every card's Visibility tab, because no selector reaches it: the `condition` selector edits an
automation's conditions, which have no `user`, `screen`, `time` or `location`. A calendar's page
and a list's draw none: who sees them is their profile's. It is named in `element.ts` alone,
outside every schema, under a profile's page's Who Sees It, and only where
`customElements.get()` finds it **and** Lit's `elementProperties` on it declare the `conditions`
the editor sets. It is handed `hass` only where it declares that too: up to Home Assistant 2026.12
it does, and from 2027.1 it reads what it needs from Home Assistant's contexts instead, so never
make `hass` part of the guard again. One that takes no `hass` fails without a localizer, so it is
drawn only once Home Assistant has answered for its own (`LocalizerRelay.answersFor`). Anywhere
else, including a Home Assistant that renames or removes it, the page keeps the `object` selector,
a YAML box (`subforms.ts` › `PROFILE_VISIBILITY_SCHEMA`). So a rename costs the nicer editor and
never a dead page; `tests/editor-visibility.test.ts` pins both sides, and
`tests/editor-visibility-contexts.test.ts` the 2027.1 element. The page also tells the element
which calendar it edits against, where the profile holds one, answering Lit's `context-request` for Home Assistant's
key `conditions-entity-context` as Home Assistant's own card dialog does for a card with one
entity; should that key be renamed, nothing answers and the element works without an entity, as
on a card that has none. Two facts it relies on:
Home Assistant's card editor imports it statically to draw the Visibility tab, so it is defined
before this editor opens, and its name and `conditions` have held since 2023.11.

**The second exception: `ha-icon`, in a calendar row's label slot only, and behind the same kind
of guard.** A calendar's label is drawn on its overview row as the card draws it beside an event,
and an icon label (`mdi:…`, or the `home-assistant` sentinel resolved to the calendar's icon) has
no way to draw but Home Assistant's own icon element: the editor's inline SVG holds only the paths
it ships, not the icon set a user picks from. `views/calendars.ts` › `rowLabel` draws `ha-icon`
only where `customElements.get('ha-icon')` finds it, and otherwise leaves the slot empty, so a
rename costs the icon and never the row; `tests/editor-calendar-labels.test.ts` pins both sides.
Labels resolve through `entities.ts` › `resolvedLabel`, a mirror of the card's
`resolveEntityLabel` held to it by the same test: importing `utils/events.ts` for it added about
30 KB to `editor.js`. Do not add a third exception without the same guard and fallback.

Everything except `element.ts`, `styles.ts` and `views/` is free of Lit and of the DOM. That is
load-bearing, not tidiness: it is what lets both the test suite and `check:i18n` import a
schema and read it, rather than scraping the source that produces it. Keep it that way.
`views/` holds the overview's and pages' templates and the DOM helpers behind focus, scrolling
and Escape; what they decide (where Back goes, what Escape does, what each scope stores,
a value in words) lives in DOM-free modules beside the schemas (`navigation.ts`,
`announce.ts`, `summary.ts`, `workspace.ts`) and is tested there, so a template stays a template.

Six things are easy to get wrong:

- **`ha-form` hands back the whole merged data object on every keystroke.** `value.ts`
  narrows it again on the way out. Anything that bypasses `toStoredConfig` writes ninety
  defaults into the user's YAML — the classic failure of an `ha-form` editor, and one that
  moving an existing editor onto `ha-form` tends to introduce rather than remove.
- **The editor's working form is not the YAML.** A configuration gets in through `profiles.ts` ›
  `open`, which runs the card's own upgrade, and out through `toNested`, which always writes v8's
  shape. In between, the pages read and write a block per view (`list`, `column`, `time_grid`,
  `month`), and `layout-lines.ts` keeps v8's lines whole beside them, under a key that is never sent,
  and moves only the lines a page changed. So never send `_rawConfig`, never write from `drawn()`,
  which answers what a layout draws, and name a YAML path only through `yamlLine`. A line no page
  shows, for all of Agenda or for a mode without a page, has to survive every save;
  `tests/editor-layout-lines.test.ts` and `tests/editor-saves-v8.test.ts` hold both over every card
  in the corpus, and `tests/editor-opens-v8.test.ts` that opening a card sends nothing. An edit in
  one mode goes through `one-mode.ts` › `inMode`, never through a path built by hand: seen in a mode,
  the block of its view holds that mode's lines alone, and every rule for a page works on it as is.
- **Minimizing must not eat what the user wrote.** One rule (`value.ts` › `stripBlock`): a line the
  YAML already holds stays exactly as written, an empty or a rejected one included, so a later
  default change cannot move the card; a line the write changed goes only where the card would draw
  the same without it, in every mode it reaches (`layout-lines.ts` › `saysSomething`, which asks the
  card's own resolver). Never compare a layout's line with a shipped default: a mode's line can cover
  one of its layout's. `tests/editor-saves-v8.test.ts` holds a save to the card's own upgrade line
  for line, so a loss nothing draws fails too. That needs the stored YAML as its third argument
  (`_rawConfig`), and every editor write passes it. A new write path that omits it
  compiles, passes every type check, and silently drops `show_month: true` on the next
  edit; `tests/editor-keeps-authored-defaults.test.ts` fails if `_report` does. What a page
  shows and the words it labels a value with read the YAML as stored (`plan.ts` › `storedAt`),
  never the merged configuration or the re-serialized view blocks, so a kept line is never
  shown as inherited.
- **`ha-form` fires one event for the whole form and never says which field moved**, so
  there is no place for a per-field `event.type` guard. Values that are invalid _while
  being typed_ — `start_date_offset` passing through `-` — are held in `synthetic.ts` and
  committed only once they parse. Do not "simplify" that into a direct write.
- **Colors are `text`, not `ui_color`.** HA's color selector emits a theme token that
  cards pass through `computeCssColor()`; this card writes colors straight into CSS
  custom properties and has no such step. See the note in `ha-form.ts`.
- **A calendar's or a toolbar button's write names its owner by key, never by place.** Each
  entry and button carries a key the editor keeps beside its list (`_entryKeys`,
  `_buttonKeys`). An entry's page is keyed by its key, and a button's row is drawn with Lit's
  keyed `repeat` by it, so a removal above either cannot hand it another's forms and listeners.
  Where a configuration from outside the editor changes either list, nothing says which member is
  which, so every key of that list retires instead (`write-frames.ts` › `keysFromOutside`).
  What Home Assistant's Visibility editor last sent is kept by profile id
  (`_emittedConditions`), so a move keeps an open condition open. Its forms write through a frame
  (`write-frames.ts` › `OwnedFrame`) that resolves the key when the change arrives, re-reads the
  owner whole and lays over it only what that form changed. A control the editor draws itself
  writes the same way, through `_writeFieldValue(owner, fieldId, value)`: never through the
  card's write path, which would put a calendar's color at the card's root, and never through
  `writeEntity` or `writeButton` with partial data, which keeps only the keys it is handed.
  A row drawn by key also takes its focused control with it when its owner leaves, so
  Remove puts focus back itself: on the line the removal left, then on the row now in its place
  (`_focusAfterRemove`). `tests/editor-write-owners.test.ts` pins each of these.

**Some fields are drawn as the editor's own controls rather than forms**, by their appearance in
the page registry: the event parts and the toolbar's built-in controls as toggle chips
(`{ chips: 'parts' | 'toolbar' }`, `chips.ts`, `views/chips.ts`), and Start Date's chips as a radio
group with no head row (`'segmented'`). Each writes through `_writeFieldValue`, one undo step, and carries
`data-field` with its field's id, so Undo and a search's jump find it as they find a form; a jump
to a chip focuses that chip, not its group. A chip's name carries its state words, and the line
under the chips holds one Reset for the parts stored in the scope, after Chosen Here.
Drawn alone, as Stored Settings' Edit mounts a line, `_renderField` draws a chip or the
radio group rather than a switch or a dropdown. A chip whose field the scope offers but a gate
withholds is still drawn, `aria-disabled` with its reason ("Needs Time"), and focusable, and it
carries no `data-composed`, since no field is built for it. The test harness reaches the others
through `data-composed` (`toggle` on a chip, `chips` on the radio group) as it reaches every
composed control, with a form standing in that holds the field's own schema: `changeField` presses
a chip where it is not already as asked (true or false only) or picks a radio, and `valueOf`,
`labelOf` and `formOf` read it as they read a form.

**A pressed toolbar control with a choice has a qualifier line under the chips**
(`views/chips.ts` › `qualifier`), drawn alike for each and unlike the chips: native radios or
checkboxes under a legend, in the chips' order, and none while the control is not pressed. Two
exist, and they are one option each, never two:

- **Calendar Filter** (`toolbar.legend`) is a toolbar chip whose value is a form, `menu` or
  `chips`, or `false`. Pressed on, it writes the form last named in the editing session, by the
  YAML the editor adopts or in its line, else `menu` (`chips.ts` › `pressValue`, `_legendForm`,
  set in `_adopt`); its line, **Calendar Filter
  shows**, writes the form. The chip carries `data-field` and its line carries none, so
  `[data-field]` still finds one element. Drawn alone, as Stored Settings' Edit and a
  result's Edit Here mount it, it is the chip and, while pressed, its line
  (`_renderLegendAlone`). The harness's `changeField` takes `off`, `menu` or `chips`, pressing
  the chip and then picking in the line.
- **Layouts in Switcher** (`toolbar.view_switcher_layouts`) is drawn by the same function under a head
  row of its own on Start & Layout Switcher; full size's stays under its chips as **Layout Switcher
  offers**, placed with `{ qualifies: … }`: no head row, no gate line while its chip is off, its facts
  and Reset the Controls' own. It is a checkbox per layout, one for Agenda,
  whose views the list names and whose offered modes only Viewers Can Pick changes
  (`chips.ts` › `layoutChips`, `data-composed="layouts"` and `data-field` on the line, each box's
  layout in `data-value`). A check writes the whole list through `_writeFieldValue`. Two boxes can
  be kept checked, `aria-disabled` but focusable, a click on them changing nothing, with the
  reason after the name and in it: the starting layout's, and the last other one's, so the editor
  never writes a list offering one layout, and never turns the switcher off, which is the Layout
  Switcher chip's alone. Starting Layout keeps to the same rule: a change that would leave the
  stored list offering one layout writes the list too, in the same step, adding the layout it
  leaves (`chips.ts` › `layoutsKeptOnStart`). A list written by hand can still offer the starting
  layout alone; then a line under the checkboxes says no switcher is drawn, and the line's
  `aria-describedby` names it (`switcherAlone`). `changeField` asks for the whole list and clicks
  each box that differs, drawing between clicks. On a card with lists and a calendar, To-do is a
  box after the layouts, which v8's `views` lists like any other: unchecking it leaves full size
  alone, so Offered On then reads Full Size Only, and checking it takes that back.

### The overview's rows explain, they don't report

A row's subtitle says what its page is for, the same whatever the card stores and whichever string it
comes from: never a value, a count, or where something opens. A fact worth knowing goes on the page the
row leads to, once. The one exception is a profile's row, which names its own calendars and lists, a
private one with its lock. Notices and hints beside the rows aren't subtitles and may say what is wrong.
`tests/editor-landing-rows.test.ts` reads every row over the gate corpus and fails on one that differs
between two cards.

### Where the card opens has a page of its own

Start & Layout Switcher (`pages.ts` › `START_PAGES`) holds every answer to what the card opens in, so
the overview picks nothing: a layout's row is one button that opens its page. Every start is one
control, native radios with a picture and a line (`views/overview.ts` › `startList`), a layout's Opens
In and full size's two as well (`START_FIELDS`).
The choices come from `schemas/layout.ts`: `startOptions` for layouts, and `modeOptions` for modes, whose
pictures and lines are the card's own mode menu's (`config/v8/modes.ts`). A new mode brings its line under
`modes.line.*`; `tests/editor-starts.test.ts` holds it to the card's words.
Starting Layout is a synthetic field over `view` (`synthetic.ts` › `starting_layout`) that knows
layouts, not views: `agenda` for either of Agenda's. Never import `workspace.ts` there, which imports
it: the build refuses the cycle, and neither `tsc` nor the suite does. Which of the two starts the
preview draws is one switch, shared with Quick Setup (`_renderWhichStart`).

### Pick From Preview reads the card's class names

Pick From Preview (`pick.ts`, `views/pick.ts`) maps the card's own class names to the page and
heading each part opens, and where a part is one setting, as the layout switcher is Layouts in
Switcher, to that setting (`PickTarget.field`), so those class names are a contract with the
editor. It lives in the editor alone: it finds the card in Home Assistant's dialog by the card's
tag, with `preview` set, in the shadow root holding the editor's host or one shadow root below it
(a sections dashboard previews the card inside a section), and only while a pick is on adds a
style, an outline and capture-phase listeners to the card's shadow root. The card ships no byte
of it. A dashboard's own cards also run with `preview` set while it is edited, so the search must
never reach further.

All of it, the pick, the layout being edited and Quick Setup's and Split's previews, works in a
stack's editor as well, where the preview shows every card of the stack, so there the card is told
by the configuration object it was given
(`views/pick.ts` › `findEditedCard`): the dialog hands its preview the object its outermost editor
holds, and the card keeps its part of it as `given.config`. Which part is edited is told by the slot
each editor in between stands for, a stack's tab or a container's only card, as long as it holds the
very object that editor holds, or an equal one where that object stands nowhere. What this editor
itself was given is no use for it, since card-mod hands every editor a copy without its own key;
test against such copies. A drawn card is never the one because it is equal, not even as the only
one: a sibling not built anew yet can be. Where nothing settles it, nothing is drawn, the pick is not
offered, and no line says what the preview shows. A card further down a stack is scrolled into view
as a pick starts only where the preview sits beside the editor, not below it as on a phone.
A pick hears Escape on the way down at the shadow root the dialog and the card share, since a click
beside the card moves focus to Home Assistant's dialog, which would close and lets no key back up;
anything open on top keeps its own.

A card let go of gets the configuration the editor last sent for it, an Apply Home Assistant has not
built yet, or else the very object Home Assistant gave it, never what the editor holds by then. It
gets nothing once Home Assistant has replaced it or called its `setConfig` again, even with the same
object: each such call makes a new `given`, and that is what is compared (`views/scope-preview.ts`).
Never send a preview through `config-changed`: in a stack nothing can take it back.

Which layout and mode a part opens in is the card's to say, not the page's: its mode button, its
width or a count of one day can draw another than the one edited. `views/pick.ts` › `drawnMode` reads
both off the preview's card, `effectiveView` and the `config` it draws from, so those two are part of
the contract as well. What a page says of the preview, the mode it draws and how many days, is read the
same way (`readPreview`), a moment after the card last drew: never work it out from the width, since a card
keeps its days a little past the width it would first draw them at. A Day with Several Days beside it keeps their count and says so only in
`_shown.atMost`, which a stand-in for the card leaves out: test a pick with the card itself.

`tests/editor-pick-map.test.ts` renders the card in every layout, Month wide and compact, and fails
on a selector that matches nothing, on a drawn leaf that reaches only a catch-all, and on any change to what each
part takes in from inside it, which is pinned by value. So a markup change that renames or adds a
part fails there: map the new class in `PICK_PARTS`, specific before the part that holds it, and
read the pinned table's diff rather than copying it over.

### The editor renders only what it draws

Home Assistant hands an open editor a new `hass` several times a second, so the editor follows
the card's rule above, with four consequences for new code and tests:

- **`shouldUpdate` skips a `hass` whose `editorHassKey` (`hass-key.ts`) is unchanged**: the
  members in `EDITOR_HASS_MEMBERS` and the states of `editorEntityIds`. A test that sets
  `editor.hass = { ...editor.hass }` to force a render now renders nothing; call
  `requestUpdate()`, which the editor carries through a batched `hass` as the card does.
- **Two feeds.** Forms whose schema uses a selector in `LIVE_SELECTORS` get a fresh `hass` on
  every update (`data-hass="live"`); every other form gets `steadyHass`, whose states are stale
  by design. A selector found reading `states` belongs in `LIVE_SELECTORS`.
  `tests/editor-hass-read-set.test.ts` records every `hass` read the editor makes from its first
  render on, through both feeds, and fails on one outside the key.
- **Which fields a layout has is asked without the gate corpus** (`universe.ts`): the corpus is some
  1,250 cards, and it once ran on a user's first press. A gate names what it withholds
  (`Gate.fields`), and only the cards those gates open are built, each as it is needed. So a field
  a fresh card doesn't draw is missing there until its gate names it, or `OPENED` does for one only a
  card with to-do lists draws; `tests/editor-universe.test.ts` holds every workspace to the whole
  corpus. Look a field up rather
  than list them, and use `writersIn` for what each field writes, which builds nothing.
- **A page draws only its own fields, and a toolbar button's row draws its forms only while it is
  open**, in the update its toggle asks for. A test reaches a form as a user does, through
  `tests/helpers/editor-host.ts` by field id and owner: `openPageOf` clicks the overview's row for
  the field's page, or an entry's row for a calendar field (and opens a button's row),
  `openPanels` visits every page and every entry's, and `changeField` does the first for you. A form read off a page the editor has since left is
  kept by the harness and redrawn when the editor changes, so a test may still read it.
  `tests/editor-reachability-<n>.test.ts` walk every present field to its page over the gate
  corpus in every scope, which is what proves no field was lost to a page.
- **The warm-up is load-bearing.** `ha-form` and `ha-selector` import an element the first time a
  form needs it, so a page or a row drawing its forms as it opens would draw them while those
  modules still load, and fill in late. The editor therefore draws one hidden form (`ha-form.ts` ›
  `warmSchema`) holding a node for each element its schemas need that is not defined yet, and a node
  for each value its forms hold in a field whose element draws what that value picks, holding the
  value: a `navigate` or `assist` action draws a form of its own, a `perform-action` a service's
  controls. Beside it, Home Assistant's Visibility editor holds every profile's conditions, whose
  forms load the same way. It is drawn away once a search of everything below it finds no element
  left undefined, or after ten searches or ten seconds. It takes the live feed while it is drawn,
  and holds a value again once Home Assistant's services, or the attributes of an entity the value
  names, move: a service's controls draw a field only for a target that supports it. What a control
  loads for itself once drawn, as the assist pipeline picker loads its pipeline list, no warm-up
  reaches, since Home Assistant keeps it per instance. It reads the element types from the schemas,
  so a new selector type needs nothing here; a selector whose subtree depends on its value goes in
  `VALUE_SELECTORS` (`hass-key.ts`), which nothing can derive. Removing any of it as dead code, or
  leaving such a selector out of that list, brings the late first draws back, and only Home
  Assistant shows them: the test suite cannot see a control fill in late, and its stand-ins draw
  only what they are written to draw.

  Its search ends as the editor is removed (`_endWarmUp`), none starts while it is away, and one
  starts again should it come back. Most test files define no `ha-form`, so every warm-up there
  waits out its ten seconds, and Node's timers outlive the DOM globals happy-dom removes at a file's
  end. Before this, each removed editor stayed in memory for those ten seconds with every page drawn
  for it, about 60 MB, which ran an editor test file out of heap when run alone;
  and a search that woke after the file ended failed CI on `HTMLElement is not defined` with every
  test green. Lit still renders an update asked for before a removal, and a form drawn into a
  removed editor draws nothing, so a search started then would find nothing missing and draw the
  warm-up away unloaded; hence the connection check in `updated`. `tests/editor-warm-up.test.ts`
  pins all three, so keep the run checks before each search and after each wait.

### The calendar list shows entries, grouped by calendar

The overview's Calendars block is the editor's own list (`views/calendars.ts`), drawn from
`calendar-list.ts`, which is DOM-free and tested on its own. It took over both jobs Home
Assistant's calendar picker and the per-calendar panels used to split: **which calendars are on
this card** and **how many entries each has, and what is on them**. A calendar listed once is one
row; a calendar listed twice — the pattern `event_type` needs, and what **Duplicate** creates —
gets a calendar row of its own with its entries indented under it, even where the YAML has another
calendar between them. Each entry opens a page of its own (route `{ kind: 'entry', key }`).

**Every list operation writes `entities` grouped, and nothing reorders the entries of one
calendar.** `groups`, `moveCalendar`, `duplicateEntry`, `removeEntry`, `removeCalendar`,
`addCalendar` and `repointEntry` all return each calendar's entries together, the calendars in
first-occurrence order, and one calendar's entries in their relative order. The two halves of that
rule rest on different facts:

- **Order across calendars is invisible.** `deduplicateEvents`, `fetchEvents`
  (`uniqueEntityIds`) and `getPrimaryEntityId` read each calendar's first occurrence only, so
  `[a, b, c, b]` grouped to `[a, b, b, c]` changes nothing they see. That is why the list may group
  a YAML list that interleaves, and why a move acts on a whole calendar.
- **Order inside one calendar is not.** When two entries of one calendar keep the same event,
  `processEvents` stamps one copy per entry, and with Filter Duplicates on the first entry's copy is
  the one drawn, its color and label included (`groupEventsByDay`'s `firstEligible`). So no
  operation swaps two entries of one calendar, there is no entry-level move, and a re-pointed entry
  joins the **end** of its new calendar's entries. `tests/editor-calendar-list.test.ts` runs the
  card's own pipeline over that case and fails on a planted reversal. An older version of this
  section called within-calendar order invisible too; it was wrong. For drawing order alone,
  `groupEventsByDay` puts a calendar listed more than once back in the order it sent its events
  (`_arrival`) before sorting, so its tied events are drawn as if it were listed once (after the
  title for all-day ones), and Split This Calendar keeps what a card-wide event limit or Skip
  First Events keeps (`tests/split-membership.dst.test.ts`). Which copy of a duplicate wins still
  follows the entries.

**Keys move with their entries.** Every operation takes `{ entities, keys }` and returns both, so an
entry page, which holds a key rather than a place, opens the right entry after a move, a removal
above it or an undo. `_writeList` stores the keys **before** `_report`, because Home Assistant's echo
can arrive before it returns. Quick Setup still rebuilds the list a calendar at a time and carries
the keys through `write-frames.ts` › `carryEntryKeys`, which relies on the same rule: each
calendar's entries keep their order, so the n-th entry of a calendar keeps the n-th key it had.
A configuration from outside the editor, such as YAML edited elsewhere, another tab or Home
Assistant's own Undo, keeps to no such rule and says nothing of which entry is which: an entry moved
cannot be told from two edited in place, nor one entry from another holding the same, and a revert
can hand an entry what another held a moment before. So `keysFromOutside` keeps every key only
for a list left exactly as it was, written the same way; any other change to `entities` gives every
entry a new key, closing an open entry page, and a late edit from it writes nothing. The toolbar's
buttons say no more of which is which, so `toolbar.buttons` takes the same rule, closing every open
button row; until v7.0 a list of the same length kept its keys by place, and a row left open across
such a change wrote to whichever button took its place. Closing a page or a row is always safe;
writing onto an entry or a button it was not opened for is not, so do not match entries or buttons
by place, calendar or content there. A configuration matching an earlier write rather than the
last is a change from outside too, never passed over: it cannot be told from a genuine revert, and
passing a revert over would leave the editor holding what Home Assistant does not, for its next
write to put back.

**A calendar's page belongs to no layout.** Its options are stored once and apply wherever a
layout reads them, so its fields are built for every layout the card can show, plus the one a
search result adds (`field-index.ts` › `entryViews`), and an option only some of them apply carries
"Only in List" (`plan.ts` › `stateOf`). `entrySchemaAcross` is the one builder: the page, search,
the warm-up forms, Stored Settings and the plan all read an entry's fields through it, and one
built by `entrySchema` in a single workspace disagrees with the page the moment the card shows two
layouts. Every one of them builds in the calendar page's own workspace (`element.ts` ›
`_entryWorkspace`: the layout a result added, else the starting one), never in the scope a search
runs in, or a search begun on Layout Defaults drops an option none of the card's layouts applies,
and one begun on another layout's page adds that layout. A calendar option left to follow the card
takes each layout's value, so its Reset names one only where those agree (`resetOutcome`'s
`differs`). `tests/editor-entry-layouts.test.ts` and `tests/editor-search-jump.test.ts` pin it.

**Three options belong to the calendar, not the entry**: `name`, `show_in_legend` and
`hidden_by_default` (`entities.ts` › `CALENDAR_OPTIONS`), which the card reads from a calendar's
first entry that sets them. So Remove leaves them on the entries that remain, Copy Settings does
not carry them, and a re-pointed entry takes the new calendar's where that calendar already has
entries, saying so on its page. The page offers only `name` of the three: the chip's two switches
are the profile's, as are a calendar's lane and who sees it (DESIGN A28). Nor does a paste or Copy
Settings To… carry `private`, or a `lane` or `visibility` written on an entry in YAML: the target
keeps its own either way, so a copy never makes a private calendar public or changes who sees it.

**Removal splits along the same seam.** **Remove** on an entry, from its strip or its page's foot,
drops that entry alone; **Remove** on a calendar row drops every entry the calendar has. Neither
asks for confirmation: the line it leaves where the row was carries Undo, and takes focus.

**Add is one button and one panel, and adds a calendar only once** (backlog item 821, D9). One
**Add** (`data-focus="add"`) replaces Add Calendar and Add To-do List on every card, at the foot
of People & Shared Spaces on a card that has one, else at the foot of Calendars, and opens the
panel in its place. That is the one change the zero-impact records took for it. Its picker finds calendars and lists and leaves out only what the panel holds, since one on
the card can be moved under a person or a shared space. A shared space with exactly one source and
no name or look writes that source alone, as the old Add Calendar and Add To-do List did; there,
a source already on the card shows "Anna is already on the card." with Open Anna instead of enabling
Add. A second entry of one calendar comes only from Duplicate.

**People and shared spaces are written by `people.ts`, never reordered.** It puts an entry or a
list under an identity with `belongs_to` where it stands and appends what joins, so the calendar
list's order rules hold; a calendar with several entries moves an entry at a time, from each
entry's page. An identity's page is routed by its `id` (`{ kind: 'identity', id }`), which the
editor writes once and keeps through renames, so it needs no keys of its own: an outside change
that takes the id away closes the page. A calendar's or a list's page under someone leaves out
the fields its owner gives (`plan.ts` › `PlanCtx.resting`, gated ones too) and keeps their keys
written. The block, the facts and the owner choice draw nothing on a card without identities, and
each sits in a binding the page already had, so beyond Add the zero-impact records move only by
the editor's stylesheet fingerprint.

**Reordering never moves a row in the DOM until it writes.** A calendar has one drag handle, on its
own row (`reorder.ts` decides the order; `views/reorder.ts` draws the handle and follows the
pointer). While the keyboard grab holds a calendar, the list shows the preview order by CSS `order`
on each `[data-reorder]` row, so the focused handle is never detached: a keyed `repeat` moving it
would blur it, and a blur during the grab means focus left the handle, which puts the calendar back.
A pointer drag moves the rows by `transform` for the same reason, and to keep the handle's pointer
capture. Both write once, on the drop, through `_moveCalendar`, which puts focus on the moved
calendar's handle on the overview. Anything else drawn inside `.cal-list` takes the removal line's
`order` (`--bar`), so it does not jump to the top during a grab.

**The entry schema stays declared as the Calendars panel's sub-form** (`schemas/calendars.ts` ›
`calendarsSubforms`), although the panel draws no field of its own now. That is what keeps
`check:i18n` reading the entry schema as searched (`readEditorSchemaKeys` › `collect`): moved into
the chassis, whose sub-forms are not searched, every `entity.*.aliases` string would fail as
unsearchable.

### Headings are the registry's, and they can lie

A heading is drawn by the page that holds it. `pages.ts` names it (`HeadingDef.key`, with
`keyByView` where a layout words it differently) and `views/page.ts` draws it as an element, so
assistive technology announces it as a heading, which a `constant` node never was. **A builder
emits fields and the named scopes that store them, and nothing else.** A heading, a row or a
collapsible in a builder renders nowhere, since a page lifts every field into a form of its own,
while `check:i18n` would keep its strings alive; `tests/editor-layout-structure.test.ts` fails on
any of the three in any panel, workspace or corpus state.

A field whose value nests (`time_grid:`, `weather.date:`) goes in `schemas/common.ts` ›
`blockScope`, never a bare `scope`: a named `grid` nests data and not labels, and `blockScope`
stamps the `titleKey` that keeps the field's string key, and with it every translation, where it
was.

No builder draws a `constant` heading any more. A calendar's panel was the last; since each entry
has a page of its own, its headings are the registry's `ENTRY_GROUPS` like every other page's, and
`schemas/entity.ts` emits fields only. Where a form does hold one, a `constant` node **with no
`value`** renders as a bare bold label, and given a `value` it becomes a `Label: value` data row
instead, which is not a heading, and the filter holds three rules, each preventing a distinct false
statement:

1. **A heading must never be a search hit of its own.** Its text matches like any field's,
   so searching a word that appears only in a heading returned the heading alone,
   captioning an empty section.
2. **A heading whose section the filter emptied must be pruned**, or it strands above the
   next section and relabels someone else's options.
3. **`hasFields` must not count a heading**, or a form reduced to nothing but labels is
   still offered as having content.

On a page, a query naming a heading's title or the line under it brings every field under that
heading with it, as a page's title brings the page; the heading is never shown alone.

Wherever it is drawn, a heading is the one thing that can **actively lie**, because it makes a
claim about what follows it: **a heading over a non-contiguous category is worse than no
heading**. A heading named the same as its only field reads as a stutter, and a DOM probe cannot
see that — only a screenshot can.

### A page shows what applies, and every reset takes one path

**What a page draws is `plan.ts`'s answer, and nothing else decides it.** Every field that
applies here is drawn (the editor always plans with `showEverySetting`), each under a 44 px head
row of its own (`views/shown.ts` › `settingHead`): its name, while folded its value, a chevron and
its ⓘ, the last column on every row, with the setting's facts under the name (`shown.ts` ›
`stateFacts`); a switch takes the chevron's column. A field the plan draws only because every setting is (`why: 'every'`),
at its default and not opened this session, is folded to that head; pressing the head opens Home
Assistant's control below it and adds the field's own key to the added set, which leaving a page
clears. Applies here means the builders built it: they stay the one authority on presence, and
`plan.ts` reads them through the present index. What a gate withholds stays in its place, "Appears
once {when}.", consecutive ones on one condition sharing a line, with any value stored for it all
the same listed at the heading's end with its Reset. `element.ts` draws the plan
(`_renderHeadings`) and never filters a form itself; there are no switches any more that narrow
the editor.

🚨 **Nothing of the editor's sits inside Home Assistant's field box, and nothing in a head moves
when its setting opens.** Home Assistant owns its box: the arrow, the ✕, a number's spinner, a
suffix, the switch. An earlier version overlaid a state pill there and collided with all of them,
and the pill and chevron jumped on opening, so a second press missed. The head is one template in both
states, so its toggle is the same element and keeps focus; a folded head's toggle carries
`data-field`, and the open control's wrapper carries it once open, so `[data-field="id"]` finds
exactly one element either way. A family's members open and fold one at a time, by their own key,
or opening one moves the head of another. Measure a layout change in Home Assistant, not here: the
test suite cannot see an overlap.

**A helper is shown once, behind ⓘ.** A control the editor composes itself (a color, Who Sees It)
draws its own helper only where `show.describedBy` is undefined, i.e. where no head row carries the
ⓘ; a new composed control follows the same rule, or its helper shows twice.

**An open setting's facts go in its name, its helper alone in its description.** Its wrapper is
named through `groupName` (the setting's name, then its facts and "Default", joined as a folded
row's name is) and described through `describedBy` (the helper's id, nothing else). Accessible-name
computation joins the elements an `aria-describedby` names with a bare space, so facts and helper
described together read as one sentence: "Default Large makes them bigger…", as though Large were
the default. A new wrapper uses both; `tests/editor-shown-set.test.ts` checks every open setting
on two pages in each of the 13 editor languages, and on a calendar's page, and
`tests/editor-visibility.test.ts` both of Who Sees It's editors.

**Every ring the editor draws reads `--calendar-card-editor-focus-ring`**, defined on `:host` in
`styles.ts`: the primary and the text color mixed half and half, the text color without
`color-mix()`. Never write a ring in `--primary-color`; on Home Assistant's light theme it measures
2.59:1 on the gray of a strip or a status bar. Nor may a ring touch a color it does not clear: a
ring drawn inside a bordered row goes 4px in, a border drawn with a ring takes the ring's color,
and a swatch's tooltip sits clear of its ring, with a hovered swatch's hidden while the keyboard
is in the color control or on the field that holds it, which Undo focuses. `tests/editor-focus-ring.test.ts` pins every outline, shadow and tooltip rule by
value, with the rules around them; checks the ring against every background and frame the sheet
paints, on the default themes and with each Material primary, a frame in the color that wins and
over each background its element shows; fails on a background or frame it has not been taught;
and makes every ring that reaches its element's edge name the frame it touches (`FRAMES`), since a
stylesheet read as text cannot say what touches what. The guarantee is
the default themes': a custom theme with a mid-gray text color and a light primary can still fall
under 3:1, and no fixed mix, the text color alone included, clears every theme.

**Only what can be pressed looks pressable.** A setting's facts (Set, Whole Card, From All
Layouts, a layout's own value) are words in a form of their kind, never a pill, a link color or a
button; at a default the state is a `visually-hidden` "Default", read but not seen. Reset and
Remove are the one exception: buttons in plain view among the facts, right after Set
(`views/shown.ts` › `factLine`), on the side away from ⓘ, and 16 px below a switch's row, whose
whole label toggles it. A stored setting never folds, so its Reset is always in view.
`tests/editor-shown-set.test.ts` fails on any other pressable among the facts, and on a Reset
anywhere but after Set. **A folded row is never
empty**: where nothing is stored, it names what applies (`unset.ts`: "Same as …" for a setting
that follows another, what it does for any other), and `tests/editor-folded-values.test.ts` walks
every page, scope and entry for an empty one, on a card that stores only its calendars and on one
that opens the gates most settings sit behind. A setting behind a gate is built only once its gate
opens, so the first card alone never folds it; give a new gated setting with no default its words
in `unset.ts`, and open its gate on the second card if that card does not already. Where what
applies depends on the scope, as Grid's Event Color makes an event's weather the calendar's color,
`unsetWord` reads the scope's resolved configuration, so the words follow each layout's defaults.

Four things follow for new code:

- **One appearance draws less than the builders build: `'kept'`**, a setting another has replaced,
  drawn only while the scope holds or inherits a value of its own (`plan.ts` › `leavesKeptOut`). The
  events area's `height` and `max_height`, which Card Height replaced, are the two. A check that
  walks what is built against what is drawn asks `leavesKeptOut` rather than restating the rule.
- **A new field's appearance is a decision.** `'essential'` draws it on every card, so most new
  fields are `'add'`. Placing one is the same question as under _Where a new option goes_ below.
- **A new gate condition on anything but a switch needs a clause** (`Prereq.whenKey` or
  `Gate.whenKey`), written to follow "Appears once". A switch reads "{label} is on" by itself.
  `tests/editor-gate-lines.test.ts` reconciles every condition against the built schema, so a
  dropdown condition without a clause fails there rather than reading "Style is on".
- **A field edited this session stays open**, even once its value is cleared: an edit adds it to
  the added set (`_valueChanged`), so a box emptied to type anew never folds under the cursor. A
  setting's Reset adds it back after the reset retires it, for the same reason.
- **Every Reset and Remove goes through `reset.ts` › `reset`**, applied by `_applyReset`, which
  updates the YAML, the authored root keys, the held text and the added set together, as one undo
  step. Do not delete a key from `_config` for a reset by hand: a root key left among the authored
  ones is written back by the next unrelated edit. **A line of the layouts goes from the YAML
  itself** (`reset.ts` › `layoutLine`, `layout-lines.ts` › `withoutLines`), and every page is read
  again from what is left: the start and the switcher's list are worked out from a layout's `mode`
  and `modes`, so a line taken out of a page's block alone comes back. What Reset says applies then is
  read the same way (`plan.ts` › `withoutLayoutLine`).
  `plan.ts` › `resetAction` decides Reset (the control stays) or Remove (it leaves) by planning
  the state the reset would leave; its one shortcut, Reset for an essential field, rests on
  resetting a field's own line never withholding it, which `tests/editor-shown-set.test.ts`
  checks over the gate corpus. A mode value's own reset can withhold it, so it takes the full
  path.

**Tests read a page as a user sees it, folded settings folded.** A test about every form a page
can draw opens them first with `unfoldAll`, as `openPanels` does on every page it visits, and
`changeField` on a folded setting opens it first, as a user would. A state word is read off the
setting's facts (`stateWordOf`, `factsOf`), and a Reset from its facts, after Set (`lineOf`); `resetButtons` collects them page by page. `openPanels` yields one macrotask before its visit: happy-dom keeps the
targets of `WeakRef`s reached during a job until the job ends, so a long run of microtask awaits
holds every node earlier renders let go of, and the gate corpus ran out of heap without it.

### Where a new option goes is a decision, not a default

**A new field is placed in the page registry, and placing it at the end of a heading is not
placement — it is the absence of it.** A field a builder builds and no page places fails
`tests/editor-page-registry.test.ts` ("built but unplaced"), so the question cannot be skipped;
it can only be answered by accident. Picking the right page and heading is the first half of the
question; the second half is where under that heading it belongs, and with which appearance
(`essential`, `add`, a mode value or a family member), and appending answers both by accident.
This was raised on two consecutive pull requests, both times because a session chose the
category carefully and then appended.

Headings, and the options under each, are ordered coarse-to-fine by **scope**: what qualifies a
whole day, then what qualifies a class of event, then what retires an event, then patterns
matching one event's text, then the budget capping how many survive. That is why
`compact_events_to_show` closes a calendar's filters — it is a budget rather than a predicate,
applied to the result set rather than to an event.

What a layout shows before anyone presses it goes on **How It Opens**, the first page of Agenda, Grid,
Month and Layout Defaults: its modes and which of them viewers get, how many days and from when, Grid's
hours, and lanes with the switch viewers get for them. **Which Events** is for what decides among events. A
setting the starting mode doesn't read says so in its facts, folded too (`plan.ts` › `waitsFor`), so
nothing on that page has to move away for doing nothing yet.

Do **not** order by the pipeline stage the options run in. It is a real ordering and it is
invisible to the reader, who cannot tell which options are resolved at fetch time and which at
render time, and should not have to. `days_of_week` is resolved last of the per-calendar filters
and belongs first, because it is the broadest question a reader asks.

**Month's pages draw one exception, and it is a rule rather than a placement.** Under each heading
a Month page draws the settings its weeks read first, then those it reads only in the Day List and
the Day Panel, the ones marked Day List & Day Panel, each group in the registry's order
(`plan.ts` › `fieldsInDrawOrder`): the wide month is what most Month cards draw. The registry holds
one order for every layout, so moving a shared field there for Month would move it in List and
Columns too. Place a field by the rule above and let Month's split follow;
`tests/editor-month-day-list.test.ts` holds Month's drawn order and every other scope's to the
registry's.

**A layout with modes is edited one mode at a time, by the bar at the top of its topics**
(`modes.ts` › `BAR_SCOPES`: Agenda, Grid and Month). In All, a page edits the line the modes share
(`layout-lines.ts` › `paged`), and a mode's own, `month.day_list.event_gap`, stands under its field as
a link into that mode. The mode is part of the route, and three rules follow. **Read and write a page
through the place it is open in** (`SchemaCtx.place`, `element.ts` › `_seen`, `inMode`): `undefined`
means the open page's, `null` all modes, and a form keeps the place it was drawn for, so a change that
arrives after the bar was pressed still goes to its own mode. **A mode's page draws only what that mode
can hold**; what a single mode reads, such as Weeks' count, is that mode's in All as well. **Pages
without a bar stay as they were, node for node**, so put a new binding only where a bar is drawn.

**Three of Grid's rules are its own.** What one day has no use for, `days_to_show` and the day, week and
month separators, is one line whichever mode's page changes it (`layout-lines.ts` › `readAlone`). How
Grid fits its width (`modes.ts` › `READ_BY_ALL`) is on the page of all modes alone, since it decides which
of them is drawn. And a count of one day leaves Grid only Day, so what Opens In shows can move while the
`mode` in the YAML does not: compare the line, never the word (`writtenBefore`, `seenOut`).

**What a page of all modes says of the card's width asks for the card as drawn** (`layout-lines.ts` ›
`asDrawn`), since the page itself leaves out what the mode has of its own.

**Agenda is one layout built in two workspaces.** Two views draw its modes, `list` (List, Column List and Summary) and
`column` (Day Cards), so its fields are built in both (`workspace.ts` › `workspacesOf`): All draws List's
page with the fields only Day Cards reads placed among them (`element.ts` › `_pageRest`), a mode its
own view's page. A form keeps the workspace its field was built in, so write a field through that one.
Name a layout by `scopeOf`, never by comparing a view with `'list'` or `'column'`; a test fails on that
outside `layout-lines.ts`. Its topics open on one mode where the card says more for the mode it opens in
than for all of Agenda (`layout-lines.ts` › `homeMode`), as every card from before v8 does: on All such
a card's own values would stand under their settings as another mode's.

**Column List takes List's lines before Agenda's** (`config/v8/layouts.ts` › `ModeDef.like`), since it draws
List's rows: the one mode with four places to look instead of three. `resolve.ts` › `nearest` is the only
place that knows, and says so (`from: 'like'`); the editor's "From List" and its Reset follow from that. A
mode that draws rows of its own, as Summary does, takes no `like`.

**Year is a layout with one page of whole-card settings.** It has no block in `VIEW_BLOCKS` and no
workspace: it takes so little of what the other layouts do that its settings are `card:year.*`, in a
`year` block of the working form as Narrow Start's are in `narrow` (`schemas/year.ts`, `value.ts` ›
`yearFormBlock`). `layout-lines.ts` › `YEAR_LINES` says where each stands in the YAML; `start` is
`year.mode` there, and `countdown` is `year.show_countdown`, named apart from the card's own option,
which half the editor looks up by name. Its page has the bar as a layout's topics have it, with the mode
in the route and no scope (`modes.ts` › `placeOn`, `placesOn`): seen in a mode, the `year` block holds
that mode's lines alone, and `layout-lines.ts` › `yearBlock` says what it draws. Name such a mode's
workspace through `Modes.workspaceOf`, never `pageViewOf`, which has none for it. The countdowns, which
Dates alone draws, are one line on both pages, wherever it stands. A calendar's option counts Year among its layouts only where `ENTITY_VIEW_SCOPE` names
it, which `tests/year-calendar-options.test.ts` holds to what Year draws.
`config.view` can be `year`: ask `routing.ts` › `switcherStart` for the start, and `startingView` for the
layout whose pages stand in for it.

**Full size's Layout speaks v8's words, the working form the card's.** `overlay.view` stays a view in
the form; its field shows `agenda` for List and Day Cards (`value.ts` › `overlayFormBlock`), and choosing
it writes `view: agenda` and no mode. Opens In and Viewers Can Pick there are for the layout full size
opens in (`layout-lines.ts` › `fullStart`), resolved as the card resolves them; those written for other
layouts stand under Also Set for Full Size (`audit.ts` › `fullSizeLines`).

**The bar is the one thing in the editor that stays in view**, as `.mode-slot`, by `position: sticky`
where Home Assistant's dialog lets it and by `views/pinned-bar.ts` where it does not: below 900 px the
editor sits in a pane that could scroll and never does. Whatever scrolls to a setting leaves room for
it (`focus.ts` › `underBar`, and the `scroll-margin-top` beside `.mode-slot`).

**Month's pages name what Month draws with four terms, and only these:** the **Wide Month** and
the **Narrow Month**, its two forms; the **Day List** under or beside the narrow weeks; and the **Day Panel**
"+N more" opens in either form. They are glossary terms in `scripts/editor-glossary.mjs`, so write a
new Month string with them rather than "the panel", "a day's list" or "in days". A setting Month
draws in one place only says so by a mark, Day List & Day Panel (`MONTH_DAY_LIST_OPTIONS`) or Wide
Month (`MONTH_WIDE_ONLY_OPTIONS`), and an unmarked one acts in both forms; measure a new one by
rendering each form with the panel open from each before marking it.

Treat a new option's position as needing a stated reason, the same way its name and its default
do. Say in the PR body which page, heading and appearance it took, and why. The approved map in
`tests/editor-page-registry.test.ts` pins every placement by value, so the move shows up there as
a deliberate edit.

**A setting lives in the scope its YAML writes, and a surface it affects draws a reference to
it.** Where a setting decides what another page's surface shows, that page draws a `reference` row
to it, and its home names that surface, with a link where the registry has one (`crossLink`,
`full-size-link`). Never move such a setting to the other surface's page, nor copy it there
editable, unless it writes that page's scope: a setting on Full-Size Settings that is not under
`overlay:` is the mix this rule prevents. Offered On is the worked example. `todos.view_in` takes
the To-dos view off the card itself, so it is the card's and lives on the To-dos page; Full-Size
Settings draws it as To-dos View beside the switcher whose To-dos it decides
(`HeadingDef.referenceLabelKeys`), and the To-dos page leads back with the full-size line.

`npm run check:i18n` reconciles `strings.ts` against the fields the schemas reference and the
strings the page registry names, in both directions, by importing both. A new field with no
string fails it, and so does a heading string no page names any more.

## Style

- Strict TypeScript; keep it strict.
- JSDoc on public functions.
- Run `npm run format` (prettier, whole repo) before committing — `check:format` gates it in
  CI. `npm run lint` uses `--fix`, so it _repairs_ formatting rather than failing on it.
- Match the existing module layout: `config/`, `interaction/`, `rendering/`,
  `translations/`, `utils/`.

**Never turn a config value into a JS number inside `src/rendering/`.** Length options are
documented as CSS length _strings_, so `parseFloat(config.x) + 'px'` silently discards the
author's unit — `day_spacing: 2em` drew its separators at `2px`, and `calc()` parsed to `NaN`
and emitted the literal string `NaNpx`. Both defect sites lived in this directory and both
shipped in v3.6.0, surviving twelve review passes: every default is a px value, so the bug
and the tests agreed with each other. Scale lengths with `ViewConfig.scaleLength()`, which
keeps the unit and hands `calc()`/`var()` to the browser; coerce editor form input with
`Config.toValidNumber()`. A `no-restricted-syntax` rule scoped to `src/rendering/**` now
enforces this, so it fails at lint rather than at review. Genuine _counts_ (`min_days_to_show`)
and deliberate px-only reads (`parsePx`, which compares against a measured pixel width) are
correct and live in `config/` or `utils/`, outside the rule's scope.

**When you add a length option, test it at a non-px unit.** The suite is built from default
config, and every length default is written in px, so a px-only test agrees with a
unit-discarding implementation. `custom-property-mapping.test.ts` pinned only `20px → 35px`,
which is precisely why the bug above survived. Pair every px assertion with an `em`/`rem` one.

**Cite symbols in comments, never line numbers.** A citation into the five-hundreds of
`render.ts` was accurate when it was written and became a pointer into empty space the moment
the v4 refactor cut that file from roughly a thousand lines to five hundred. Six such citations shipped in the test suite, one of them
naming a README line four times past the end of the file, and nothing failed because no tool
reads prose. A symbol name — `renderDateWeather` in `leaves.ts` — is greppable, survives
every edit above it, and tells the reader what to look for rather than where it used to sit.
`check:docs` now flags any comment citation that points beyond the end of the file it names;
citations that quote a released tag, such as `v3.6.0 leaves.ts:324`, are exempt because a tag
is immutable.

**When a planning document is retired, grep for its vocabulary.** `docs/development/column-view.md`
was deleted once the column view shipped — late, under the older workflow that let a spec
reach `dev` at all, where the rule under _Documenting a change_ now retires one on its own
branch — and nineteen references to its phases survived in four test files, still written in
the future tense, still describing work as upcoming that had already landed. Comments that
name a document outlive the document whenever it goes, so deleting one is not finished until
`grep -rn "Phase [0-9]" src tests` comes back empty.

**A JSDoc block touches the thing it documents — no blank line between them.** This is the
one style rule in the project that nothing mechanical enforces, so it is the one that
silently rots. TypeScript still associates a doc comment and its `@param` tags across a
blank line, so hover text and signature help keep working; no ESLint rule governs the gap;
and Prettier does not close it. Every gate stays green while the comments drift away from
the code.

It rots in bulk rather than one comment at a time, because the cause is an automated edit
sweeping a whole file: v4 accumulated **80 detached blocks across 10 files**, with 8 of the
10 detached in their entirety, against zero on `dev`. Reattaching them is a pure whitespace
change — 80 deletions, no insertions.

The exception is a block that documents the file rather than a declaration. A module header
or a section banner is _followed_ by a blank line and then an `import` or another comment,
and that blank line is correct — do not close it. The distinction to apply when in doubt:
if the next non-blank line is a declaration, the comment belongs against it; if it is an
`import` or a comment, the block is a header and the gap stays.

<!-- prettier-ignore -->
```ts
/** Return the card's configured view. */    // ✅ attached to the declaration
export function getView(config: Config): View {

/** Return the card's configured view. */    // ❌ detached — nothing will flag this
                                             //    (blank line here)
export function getView(config: Config): View {
```

**Comment the stylesheets as freely as the TypeScript.** A `css` tagged template's contents
are a string literal, so no minifier looks inside one — comments there used to ship to every
user, and half the stylesheet was comment. That is fixed at build time by the
`strip-css-comments` plugin in `rollup.config.mjs`, which removes them from
`rendering/styles.ts`, its pieces in `rendering/styles/` and `rendering/editor/styles.ts`, and
takes roughly **290 KB raw** off the eager path — nearly all of it the card, since
its stylesheet is where the reasoning lives and the editor's share has held at 860
bytes across every rebase. The indentation left around the rules does not ship either:
`collapse-css-whitespace` runs next and takes about 28 KB raw more off the card. It runs in
both arms of the measurement below, and it leaves comments as written, so the delta is the
comments alone.

🚨 **That figure is deliberately approximate, and writing an exact one here is a mistake the
same author has now made three times, in one session.** It moves with every comment anyone
writes, so it is a reading of the tree at one instant rather than a constant — and the three
went wrong in two different ways. `31,579` was byte-exact when written and simply rotted,
still being quoted once it was ~13.6 KB low. `44,357` was 803 out on the day, drifting to
about 322. `44,255` was 383 out, because the commit fixing it kept adding comments after the
reading was taken. Nothing recomputes any of them, so all three survived review — and the
one that was right on arrival is the most dangerous, because it reads as verified. Mind the
units too: `31,579` was card+editor, the other two card-only. Measure when you need it, and
**take the reading last** — after every comment in your commit is written:

```bash
npm run build && stat -f%z dist/calendar-card-pro.js          # stripping ON
# comment out the bare `stripCssComments,` identifier in rollup.config.mjs, rebuild
npm run build && stat -f%z dist/calendar-card-pro.js          # stripping OFF
```

🚨 **The disabling edit must match `stripCssComments,` as a bare identifier**, indented, not
as a call — an attempt that misses reports a saving of ZERO, which reads as "the plugin does
nothing" rather than as a failed edit. **Assert the two arms differ before believing any
delta**, per the control rule below, and quote the gzip level with any compressed figure.

This is worth stating because the alternative is worse than it looks: without knowing the
plugin exists, the reasonable move is to keep CSS comments terse, and the reasoning in
the stylesheet is exactly where terse comments have already cost this project twice. Write the
explanation. It does not ship.

**The card's one stylesheet is written in pieces, and their order is the cascade.** `PIECES` in
`rendering/styles.ts` lists them, joined into `cardStyles`: the rules every view shares stay there, each view's own are
in `rendering/styles/` (`list.ts`, `column.ts`, `lanes.ts`, `grid.ts`, `month.ts`), and
`day-press.ts` beside them holds a day's button and wash in all of them. Between two rules of the same
specificity the later piece wins, and later does not mean the view's: `listStyles`, the day table
and the date column, comes before the shared `contentStyles`, which refines it, while each view's
main piece comes after. A view's rule that stands among shared ones is a small piece of its own at
that place (`columnReachStyles`), or says in a comment why it is written there. So moving a rule
from one piece to another is a change to check, not a tidy-up, and it moves the stylesheet's
fingerprint in every record of `tests/todo-zero-impact.test.ts`. Tests read `cardStyles`,
whichever file a rule is in, and it cannot show a piece that is missing: a single-backslash `\200B`
in a piece, in a comment even, makes JavaScript cook its whole text to `undefined`, joining drops
it, and what is left still reads as a stylesheet. `tests/stylesheet-structure.test.ts` therefore
checks every template of every file in `styles/` as it is made.

One syntax trap comes with that freedom: **a CSS comment lives inside a template literal, so
a backtick in one ends the literal.** Quoting a property as `` `align-self` `` — the habit
every other comment in the codebase rewards — turns the rest of the stylesheet into
TypeScript and produces parse errors pointing at whatever line the compiler gave up on,
nowhere near the backtick. Write property names bare in CSS comments.

## Reference

- [`docs/architecture.md`](./docs/architecture.md) — the overview: module map, the view
  split, the three-bundle build and a task map into the four pages beside it,
  [`architecture-data.md`](./docs/architecture-data.md) (loading and caching),
  [`architecture-rendering.md`](./docs/architecture-rendering.md) (rendering and views),
  [`architecture-interaction.md`](./docs/architecture-interaction.md) (gestures, actions and
  event writes) and [`architecture-toolbar.md`](./docs/architecture-toolbar.md) (toolbar and
  navigation). Read before making structural changes. The overview's _Four Views, One
  Agenda_ and _One Card, Its Editor & Its Languages_ sections are the current description of the view split
  and the three-bundle build.
- [`docs/features/column-view.md`](./docs/features/column-view.md) — what column view does,
  which options it overrides per view, and which it deliberately ignores. Read before
  touching the rendering pipeline, the view dispatch, or any view-dependent config key.

## Verification

These documents lean hard on the word _verified_, so it is worth saying what it has to mean.
**A claim that no available case could have falsified has not been verified; it has been
untested** — and "verified, not assumed" is the label most likely to end up attached to
exactly that. So say **how** you checked, and prefer a claim that ships with its own
falsifier: _"delete a `prettier-ignore` in `leaves.ts`, run `npm run format`, then
`npm test`"_ cannot go quietly stale the way _"prettier does not reformat templates"_ did.

**A falsifier is itself a claim, and it can rot in two ways.** This one did both. It
cited `leaves.ts:122`, a line that has since become three lines none of which is 122 —
so write the `grep` that finds the site, not the number. And it omitted the `format`
step, so anyone who ran it exactly as written saw the whole suite pass and would
reasonably have concluded the directive was dead. Note that neither sentence quotes a
test count: an absolute total is the same rot-prone citation as a line number, and this
one had already drifted by several hundred before anyone reading it noticed.
**Re-run your own falsifiers before quoting them**; a falsifier that no longer falsifies
is worse than none, because it launders an untested claim as a verified one.

**Four ways a check passes while proving nothing.** Each was found here, twice, against
different artifacts.

| #   | Failure                                                                                                                                                                                                                                         | Falsifier                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | **A metric derived from the fix's own hypothesis cannot falsify it.**                                                                                                                                                                           | Look at the artifact once with the metric switched off.                                                            |
| 2   | **The representative input passes cleanly every time.** Pick the case most likely to _break_ the claim — and note that right language, right script and right class still cleared the rule once, because the property that mattered was length. | Name the input you would least like to run.                                                                        |
| 3   | **A probe can be correct, correctly configured, honestly reported — and measuring the wrong thing.**                                                                                                                                            | Have someone derive it a second way; two independent derivations agreeing is worth more than either being careful. |
| 4   | **A probe whose own structure supplies the finding** — the nastiest, because it yields a _positive claim that looks like evidence_ rather than a null.                                                                                          | Ask what result the probe is incapable of returning.                                                               |

**Rules that follow from those.**

- **A mutation sweep is a probe, so it lies in both directions — and the same session
  produced one of each within an hour.** Row 4 above is the sweep manufacturing a
  _positive_: twelve mutations reported "caught (build error)", uniformly, because
  `execSync` throws on vitest's non-zero exit and the catch never read stdout, so a
  generic `/error/` test relabeled every genuine test failure. The answer happened to be
  right and the evidence was worthless. The **inverse** is nastier, because it reads as a
  gap in the tests rather than a gap in the probe: a mutation that "moves" a template by
  adding an attribute changes nothing observable, reports SURVIVED, and invites you to
  delete or rewrite a test that was working. Both are caught by the same two habits —
  **run an unmutated control that must report a non-zero pass count and zero failures**,
  and **read what each mutation actually did to the source**, not what it was named. A
  sweep whose rows all report the same verdict has usually measured itself; genuine
  detection gives _different_ failure counts per mutation, because different mutations
  break different tests.

- **A null must prove it can be non-zero — and so must a passing control.** Print the
  denominator _beside_ the verdict, not as a separate step: `CONTROL x -> old:true new:true`
  cannot expose a corpus defect, whereas the same line carrying the size of what it looked
  at makes a short count something you catch by reading rather than by luck. Compare
  `ls src/rendering/editor/*.ts` with `find src/rendering/editor -name '*.ts'` for a live
  flat glob that silently drops most of a nested tree. Plant a real violation and confirm
  it is caught _before_ mutating. A mutation that changes no observable behavior is
  evidence about the corpus, not the code.
- **A denominator bounds the corpus, not the search.** "0 of 1,939 lines" is a true,
  well-formed null that still misses every defect its pattern cannot express — a truncation
  probe matching only lines that end in a comma reported zero across the whole tree while
  `resolveLabelType`'s summary ended in the stranded word "what". Enlarging the corpus makes
  such a null more confident without making it more correct, so quote the match set beside
  the count.
- **A gate's normal state is having no instance — judge its pattern against the runtime,
  not the corpus.** "Nothing in the tree violates it today" is what a working validator
  looks like, so applying _no instance ⇒ null_ to one retires the check that would have
  caught tomorrow's regression. Ask instead whether its pattern can express what it claims
  to validate: `check-i18n.mjs` matched placeholders as `/\{[a-z_]+\}/g` while
  `interpolate()` substitutes `/\{(\w+)\}/g`, exempting every `{maxCount}` from validation
  while the corpus sat clean at zero. Widening a gate to the runtime's own class cannot
  yield false positives by construction — a property of the pattern, not of the tree it
  happened to be measured against.
- **A string match is a location, not a verdict.** `grep` tells you which line to read; only
  reading tells you whether the claim holds. Four false conclusions here stopped at the
  match. A _paraphrase_ — `ReadonlyArray<...>` for the source's
  `ReadonlyArray<keyof Types.ColumnOverrides & keyof Types.Config>` — returned zero at a commit
  where the annotation demonstrably existed, and was called invented. A hit on "structurally
  incapable" was called an overstatement without reading its subject — _the parity tests_,
  not the suite — or the bound stated on the next line. And `shallow`, a word lifted from a
  commit _subject_ and never present in the file body it described, returned zero twice:
  once against the wrong file, nearly landing an unneeded commit on a release branch, and
  once against the right one, nearly reporting merged content as lost. Wrong form, wrong
  unit, wrong file, wrong token. Take the file from the commit's own `--stat` and the wording
  from the source — not from a subject line, and not from memory — then verify the sentence
  rather than the token.
- **`grep` exits 1 on no match — read the status, not the count.** `grep -c` saturates at 1
  after flattening; use `grep -o … | wc -l`.
- **Regex a file for its _shape_, import it for its _values_.** And when the machine reads a
  table, ask whether it reads that _field_, and whether that field's consumer can match
  anything at all — read, acted upon, reachable are three different things.
- **Normalize every dimension the writer does not control**, in this order: line-leading
  markup per line, then emphasis and code spans, then whitespace. Flattening first destroys
  the boundary the prefix rule needs. A markup-free fragment does _not_ survive reflow.

  ```js
  const norm = (s) =>
    s
      .replace(/^\s*>\s?/gm, ' ')
      .replace(/[`*_]/g, '')
      .replace(/\s+/g, ' ');
  ```

  Self-test both directions — a sentinel that must not match is blind to the false negative,
  which is the direction that provokes an unnecessary restore.

- **A fix is not finished at the site the report named — grep for the claim's other copies,
  and re-read the neighbors of every line you touch.** Five review rounds on one branch
  found something in the _previous round's fix_ four times running, and mostly not in the fix
  itself: the corrections were right, their edges were not. A false string was corrected in
  the documentation and left standing in three other places, two of them in the source file
  that builds the row — and the correction then disagreed with the fixture directly below it.
  Stale byte figures were purged from the top of a file and left in two comments further
  down, by the commit whose entire subject was stale byte figures in that file. A one-word
  typo fix landed inside a sentence that an _earlier_ commit had already falsified, and did
  not notice. Mechanically: `grep` the exact claim across `src`, `tests` and `docs` before
  committing a correction, and read the five lines either side of every hunk. Every miss
  above is visible in a `git diff` that anyone actually reads to its edges.
- **A number in a comment is wrong either immediately or eventually, and the second kind
  looks verified.** Three successive byte counts in one file needed correcting, in two
  different ways: one was byte-exact when written and then rotted, still being quoted once it
  was ~13.6 KB low; the other two were 803 and 383 out on the day, because the reading was
  taken before the commit stopped changing the thing it measured. **A measurement taken
  mid-commit describes a tree that no longer exists by the time you push**, so take any
  reading last, after every comment in the change is written — or state a magnitude that
  cannot go stale, which is what that file now does. Watch the units too: the first of those
  three was card+editor and the other two card-only, so the series was never comparable.
- **Review-fix commits are the least-reviewed code in the repository.** They arrive after the
  reviewer has reported, they look like tidying, and they are written in the tired half of the
  session. Whatever lands to close a review deserves the same pass as the thing it fixed,
  however small it looks.
- **When you withdraw a finding, grep for its _consequences_, not its wording.** The
  expensive half is every place it was already turned into a rule: an imperative three
  sections away, a parsed table cell, a test that pins it, or the code a document describes.
  A document-to-document audit cannot see the last of those.
- **Independent agreement is evidence about the code both reviewers read, not about the tip.**
  Two reviewers converging is the strongest corroboration available, and it held here — on a
  defect the intervening 47 and 50 commits had already fixed. Convergence localizes _when_,
  not _whether_, so measure the reviewed SHA's distance before the finding and re-measure
  before acting — `git fetch` first, then `git rev-list --count <sha>..origin/<branch>`, never
  against a SHA quoted in a brief. Two passes here did that arithmetic correctly and still
  reported 25 commits of drift where there were 38, because the tip they had been handed was
  itself 13 stale; a worktree sitting at that SHA answers `0` to `<sha>..HEAD` and reads as
  current. A remote-tracking ref goes stale just as silently: a third pass ran the
  `origin/<branch>` form without fetching first, inherited that same tip, and reported 18 where
  there were 33 — having itself noted the newer commit was missing from its fetch. The fetch is
  the load-bearing half, not the ref, and three passes agreeing on a denominator is this
  bullet's own headline one level up: they agreed because they shared a brief, not because they
  measured. Report the figure with both endpoints — `<reviewed>..<tip> = N`, never a bare `N`:
  that staleness took a separate investigation to uncover, and would have stated itself on its
  face as `db91d09..b4eb8bf = 18`. The anchor is what makes a denominator checkable, and it
  binds the corrector equally — the `33` sent in that correction was `34` before it arrived,
  because the session issuing it was itself committing. The cheapest re-measurement is often
  the comment beside the suspected line: a fix written from a real report tends to restate the
  defect in the reporter's own terms, which separates _fixed_ from _still broken_ without a
  probe. Where it does not, the regression test usually carries the reporter's scenario in its
  name.
- **Two derivations agreeing is worth nothing unless the _mechanisms_ differ.** The row-3
  falsifier says to have someone derive it a second way, and the bullet above closes on passes
  that agreed because they shared a brief. Sharing runs deeper than sharing an input, and three
  agreements collapsed in one day, each on a different shared component. Two regexes over one
  file are **one parser**: a config-key count was reconciled at 102 twice because both patterns
  spelled the class `[a-z_]+`, and `time_24h` is the only digit-bearing key in `Config`, so the
  under-count was stably exactly one and never looked noisy. Two copies of a document compared
  with `cmp` are **one instant**: a durable artifact and its off-session backstop reported
  identical twice while the writer was still editing, so the reader was verifying a moving
  target. A reachability trace and a harmlessness verdict are **one call site**: the trace
  reached `widthFallbackDefaults` through the single field absent from `COLUMN_DEFAULTS`, and
  the verdict then generalized from that field to the two that are present, which turn out to
  be immune for unrelated local reasons instead. All three _raised_ confidence rather than
  lowering it. **A runtime enumeration and a source parse are two mechanisms; two greps are
  one.** Name the pair that carried the result, and prefer one that cannot share a parser, a
  clock or a caller. The same failure has a social form — **a relayed claim acquires
  corroboration it never earned**, because a claim passed on unchanged reaches the decider in
  two voices when there was only ever one observation, and nothing in the second voice says it
  is an echo. Relay the provenance with the claim, _"the other pass states X; I have not tested
  it"_: one clause, and one source stays distinguishable from two. None of this is a mechanical
  gate — nothing can detect from outside that two derivations share a parser — which is why it
  sits with the prose conventions rather than with the reconciliations.
- **Before asking whether the probe could be wrong, ask whether there is a probe.** The table
  above is entirely about probes that exist, and the cheapest claim to get wrong is the one
  nobody thought needed measuring. A pass asserted that widening an editor workspace type to
  admit a fourth value would compile clean while `ReadonlySet.has()` silently returned `false`
  for every scoped key — a landmine, reasoned carefully, relayed onward, and never typed into a
  terminal. One command inverted it: the control exited 0 and silent, the widened alias produced
  **11 errors**, and the two lines named with the most confidence were two of them, because
  `.has()` rejects the widened union at the call rather than answering `false`. A claim cheap
  enough to test and obvious enough not to bother is the one that enters the record as reasoning
  and gets cited as fact.
- **Verifying the checkable half of a claim does not verify the claim.** A report that pairs
  code facts with a behavioral result invites you to check the facts, find them exact, and
  carry the result across on that credit. A sibling pass's control-design example cited two
  lines that proved correct to the character, and the asymmetry built on them did not
  reproduce: the constant it described as harmlessly absorbed killed nearly as many tests as
  the expression it described as load-bearing, where its argument required zero. The half
  cheap enough to check is rarely the half doing the work, so reproduce the result or drop
  the example — this document is the wrong place to discover which.
- **"Emitted but undocumented" is a claim about the production call site, not the producer.**
  The natural evidence — the code that emits the thing, plus a test pinning it — can both hold
  while the finding is false, because a test may call the producer directly and supply the very
  condition said to occur. Trace the path production actually takes, and check the released
  branch as well as the tip. A class reported here as a missing theming hook proved gated on a
  parameter no production caller ever set — passed explicitly as `false` on the branch under
  review, and left to its `false` default on the released one — so it had never reached a user
  in any version; the remedy inverted from documenting it to deleting it and the pair of tests
  that were its only caller. Where a remedy is to write documentation, first establish that its
  subject exists for users at all.
- **A surviving mutant means the suite cannot see the code, not that production cannot reach
  it.** The natural inference — delete what nothing pins — fails whenever a sibling branch
  absorbs the mutation, leaving the two mutually masking so that each looks individually dead.
  Disabling the exact-hour lookup in `findForecastForEvent` left the suite green; disabling the
  closest-hour fallback instead left it green; disabling both turned it red. Every fixture's
  event began on an exact hourly key, so neither branch was ever the only one able to answer,
  and deleting either on that evidence would have dropped live behavior. Mutate surviving
  siblings _together_ before concluding anything, and where the pair proves jointly load-bearing
  the remedy is a fixture that separates them — an event whose start hour is deliberately not a
  key — rather than a deletion. With those fixtures added the once-invisible single mutation
  fails 5 of 17, so the same probe that proved the gap now proves it closed.

  🚨 **The same masking is worse when it does _not_ go green, and that case is not a mutation
  sweep at all — it is costing a proposed change.** A green result invites the suspicion this
  rule is built on; a small non-zero result invites confidence, because it reads as a complete
  measurement of a cheap change. Pricing a candidate fix to `resolveViewOption` gave **2 of
  4,354** failing, which was reported as the whole blast radius. `resolveEffectiveConfig` was a
  second, independent implementation of the same rule — it seeded `{ ...block.defaultOverrides }`
  and returned `{ ...config, ...applied }`, so the view defaults spread _last_ and won by a
  different mechanism, with no `??` to grep for — and it is the one the card itself calls.
  Patching both gave **25 across 7 files**, adding the rendered-DOM suite the single-site figure
  had missed entirely. So the first number was not merely 12× low; it was the wrong _kind_ of
  answer, describing a resolver nicety where the change alters what users see. **Before quoting
  a cost, ask whether the behavior you edited is implemented once** — a rule expressed both
  per-key and in bulk is two sites, and the bulk one is usually the one production takes. That
  pair is one site now (`resolveViewOption` reads `resolveEffectiveConfig`); the question is not
  about that pair.

- **"Already fixed at the tip" does not establish that a report was stale.** A triage run
  against a tip that has already absorbed the report cannot detect the report: it reports
  _already fixed, no action needed_ whether the finding was genuine prior art or was live
  and provoked the very commit being cited back at it. Those two cases are indistinguishable
  from the triage side, and under parallel passes the second is the common one — so the
  author of a live finding is told their pass produced nothing. Date the evidence before
  trusting it:

  ```bash
  git log -1 --format=%ad --date=iso <cited-fix-sha>
  ```

  A commit offered as proof that a report predates it, yet timestamped _after_ that report,
  was caused by it. Corroborate with `git show --stat <sha>`, which should land on the files
  the report named — timing alone can coincide, timing plus overlapping files does not. Read
  its message too: a fix written from a report tends to paraphrase the finding, and that is
  the one corroborator a bundled commit cannot fake by touching a file for another reason.

  Dates only order two commits. Whether the fix was in the tree the reporter actually read
  is a question about ancestry, so ask it directly:

  ```bash
  git merge-base --is-ancestor <cited-fix-sha> <reviewed-base-sha>
  ```

  A negative answer invalidates the reasoning, not automatically the conclusion, and the two
  need separating before anything is withdrawn. Where the verdict also carries a measurement
  of its own taken at the tip — a bare linter run, a probe, a grep of the shipped text — the
  citation was decoration and the technical call still stands on the measurement. Where the
  citation _was_ the verdict, nothing was ever measured and the finding has to be retested
  from scratch. Sweeping the back-catalog and retracting every hit alike would trade a set
  of unfounded dismissals for a set of equally unfounded reversals.

  Aim the check at what the verdict asserted, rather than at the bare fact that it names a
  commit. A note phrased as _"the sibling's finding and its fix"_ has already placed that
  fix after the report, so a positive trigger corroborates the reading instead of upsetting
  it — I flagged one of my own rows as unsound on the trigger alone and had to reverse that
  within the hour. Only a claim of staleness is falsified here; nothing wider.

  A silent commit message is likewise not evidence of prior art. Some fixes arrive from
  neither direction: work aimed at something else can sweep up the reported line as
  collateral, leaving a finding that was live when filed, resolved before triage, and never
  once addressed on purpose. Reach for that reading when ancestry puts the fix later but
  nothing in it acknowledges the report.

- **Equal sizes are not identity, and a bundle figure needs its compression level _and_ its
  build variant.** Hash instead.
