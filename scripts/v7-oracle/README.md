# The v7.3 Oracle

v8.0 gives the configuration a new shape, and every existing card has to go on drawing what it draws today. What it draws today is defined by v7.3's own reader, so that reader is frozen here as code, before anything changes. A comparison then holds any other reader to it, option by option, over some 4,000 cards.

| File                                                    | What                                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| `tests/fixtures/v7-oracle/reader.mjs`                   | The frozen reader, generated. One file that imports nothing                 |
| `tests/fixtures/v7-oracle/cards.json.gz`                | The corpus: each card once, with where it came from                         |
| `reader-entry.mjs`                                      | What the frozen reader runs, in `setConfig`'s order                         |
| `freeze.mjs`                                            | Freezes it again from any commit                                            |
| `compare.mjs`, `comparison.mjs`, `comparison.d.mts`     | The comparison: command, code, and the interface in types                   |
| `changed-defaults.mjs`                                  | The changes v8.0 makes on purpose, by number                                |
| `corpus.mjs`, `harvest.config.mjs`, `harvest-setup.mjs` | Where the corpus comes from                                                 |
| `generated.mjs`                                         | Generated cards, which the gate run adds: what nobody has written yet       |
| `tests/v7-oracle.test.ts`                               | That the fixture is untouched, and that the comparison finds planted faults |
| `tests/helpers/v7-oracle-candidate.ts`                  | v7.3 as a candidate of its own: a small, complete example                   |

## Freeze Again

```bash
node scripts/v7-oracle/freeze.mjs v7.3.0
```

Any commit since v7.2.0-beta.2, the first to have every module the reader needs; an older one is refused with what is missing. It needs git and `node_modules`, no registry. It takes about five seconds, and:

1. bundles the reader from that commit's `src/`, never from the working tree;
2. holds it to that commit's own card: for every card of the corpus, the configuration, the to-do setup, the switcher, the choices a device may keep, and the full-size card, each as the card's own `setConfig` and `_openOverlay` make them. Where they part it writes nothing and exits 2, and `reader-entry.mjs` has to follow what `setConfig` does there;
3. writes the fixture, and says for which cards the answers changed against the one it replaces, the key a device's choices are kept under included. It exits 1 where any did. `--list` names every card.

Then change `FROZEN` in `tests/v7-oracle.test.ts` to the new commit. It stands apart from the fixture on purpose, so that neither changes alone.

`--check` builds the fixture again from the commit it names and compares the two. The test does not, since CI has no history to build from; it holds the fixture to the hashes in its header and to `FROZEN` instead.

## Compare

```bash
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts --allow 2,35
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts --cards ~/private/dashboard.json
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts --allow 2,9,10,14,35,1036,E2,E4,S7 --gate
```

The first line says which cards were compared, and whether that was the gate run. It exits 1 on any difference that no allowed changed default explains, and 2 where it has no card to compare. Differences are grouped by cause, which for an option is where v7.3 took its value from, with one example each; `--list` names every card and option. `--no-memory` leaves out what a device remembers, most of an ordinary run. In a test, call `compare` and `report` from `comparison.mjs`.

**An ordinary run is for work in progress.** It lists what the candidate doesn't answer yet under NOT COMPARED, and counts an allowed change that hasn't happened, without failing on either.

**`--gate` is the run a finished reader has to pass.** It adds the 154,173 generated cards and fails on anything left unanswered, `remember` and `forget` included, and on every allowed change that did not happen. It takes about six minutes; what a device remembers is played through for one generated card in fifty. In a test, `compare(…, { strict: true })` is the same, with `generatedCards({ every })` for a share of the cards.

A card whose start date reads the page's address is read four times: with no date in it, with one, with a month no year has, and with February 30.

A card of a version later than 8 has to be asked a newer version for still: `read` returns `{ newer: true }`. One of version 8 is left out, as v7.3 can't read it. The report counts both.

`--cards` takes a JSON or YAML file instead of the corpus: a dashboard, whose cards are found inside stacks, containers and pop-ups, or a list of `{ card, from }`. With `--gate`, they are held to everything as well, but they are a sample and not the gate run. **Private dashboards stay outside the repository.** Nothing of them is written anywhere but to the terminal.

## What a Candidate Is

A module that exports these. `comparison.d.mts` has the types: `Candidate` while it is being written, `FinishedCandidate` for what the gate run takes. An export that is no function, `null` included, is refused, and so is an answer of the wrong shape, before anything is compared.

| Function                                    | What it does                                                                                                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrate(raw)`                              | Any card up to version 7 in the new shape. It changes nothing it is given, writes no key as `undefined`, and a second run changes nothing                                  |
| `read(config, { search })`                  | What the new reader makes of what `migrate` returned. `search` is the page URL's query, for `start_date: url`                                                              |
| `remember(raw, storage, { path, preview })` | Loads a card on a device: carries older records over, then returns what it remembers. For the editor's preview it does neither, and returns nothing. The gate run needs it |
| `forget(raw, storage, { path })`            | The toolbar's Reset: every choice, and the sidebar's width on that page alone. The gate run needs it                                                                       |

**Everything is answered in v7's words**, whatever the new reader calls its own: `list`, `column`, `grid` and `month`, options by their v7 names. Agenda's List answers as `list`, its Day Cards as `column`, Time Grid as `grid`, in the mode it opens in, so a Time Grid that opens in Day answers `days_to_show: 1`. What v7 has no word for, such as Summary, is left out, but for `year`, which `offers` and `switcher` may name.

`read` returns the card and the card opened full size. Each has:

| Member                       | What                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`, `start`, `back`      | Calendars, lists or both; what it opens in; the layout under To-dos                                                                                                                                                                                                                                                                           |
| `offers`, `switcher`         | The views the author's list allows, and those the switcher draws. To-dos' reach is whether `offers` names it                                                                                                                                                                                                                                  |
| `month`                      | `start`; `weeks` while it starts at a week; `count`, the same where it only waits for that, 6 where nothing valid is written                                                                                                                                                                                                                  |
| `options`                    | Every option of every layout, those Month keeps fixed and those only one layout has included; `day line drawn` and `today indicator anchored` in List and Columns; and `dayList`, a day under Month's narrow weeks: Month's options without those only its weeks have, each part of a row on one line, as v7.3's `monthRowsConfig` draws them |
| `weather`                    | The forecast each layout draws, and `dayList`'s                                                                                                                                                                                                                                                                                               |
| `card`, `toolbar`, `sources` | The other options, the toolbar's controls, and the profiles, calendars and lists                                                                                                                                                                                                                                                              |
| `sidebar`                    | How the sidebar starts, resolved: `opens`, `mode`, `width`, and `listsOnDays`                                                                                                                                                                                                                                                                 |
| `todoText`                   | `event_font_size` and `time_font_size` as the sidebar and the To-dos view take them: from the lines for the whole card, whatever a layout says. Empty on a card without lists                                                                                                                                                                 |

The frozen reader's own `surface(configure(config, frame))` builds one from a configuration in v7's shape, which is the quickest way to a first candidate. It is also the least independent one: a mistake in v7.3's resolver would not show. A reader whose Day List resolves options by itself has to answer `dayList` from there. The same goes for any mode a layout opens in by default: what the other modes read is the candidate's own to test.

**A written default is not always no line at all.** While the day line is drawn, List anchors Today's mark to the date only where nobody wrote a position, so an upgrade that writes the shipped one out moves the mark. `today indicator anchored` is that answer. Nothing else v7.3 draws depends on it: every option of every layout was drawn both ways, wide and narrow, with lists and without.

**What v7.3 draws alike counts as one**, on both sides: a forecast at any position but `date`, `event` or `both` is `none`, and a `min_days_to_show` that is no number is no line.

**A device** is a storage filled by v7.3's own writers: one that ran v7.3, one that has not loaded the card since v7.1, one with a record under each key, in different stores and in the same ones, one with Only alone, one that shows every calendar, and an empty one. On each:

- the card loads twice, on a second page and after the save, and remembers what v7.3 does;
- the first load moves its records to stores of the new reader's own, the sidebar's width on every page included, and leaves nothing for v7.3 to find;
- what those stores hold already stands, whatever v7.3 wrote since;
- a load cut short after any write, or on a full storage, loses nothing: the new record is written before the old one is deleted;
- the preview moves nothing and shows nothing stored;
- a Reset forgets all of it, but for the width on the other page;
- another card's records stay exactly as they were.

## Changed Defaults

None may differ unless `allow` names it, and the resolver on its own needs none. A rule in `changed-defaults.mjs` returns the one value v8.0 is to give at a point, so a number explains that value and no other. Where two of them meet, each is judged by v7.3's answers without the version that keeps full size from being read. `E2`, `E4` and `S7` are the decisions of the migration that have no number. Under `E4`, a full size v7.3 asks a newer version for is held to what v7.3 answers without the version line. Add a rule with the change it names, never to silence a difference.

## The Corpus

Every whole card and option example in the docs and README at `1192c1f0` and as published for v7.0, v7.1 and v7.2 (`b20ad5587`), v7.2's third beta included for the shapes only it documented, and every configuration the unit tests hand the card, the editor or the reader. An option example stands on a card of one calendar. `node scripts/v7-oracle/corpus.mjs` says what it holds of each, which the test pins, and with `--print` prints it. To build it anew:

```bash
HARVEST=/tmp/harvest npx vitest run --config scripts/v7-oracle/harvest.config.mjs
node scripts/v7-oracle/corpus.mjs --docs v7.0.0 --docs v7.1.0 --docs v7.2.0-beta.3 \
  --docs b20ad5587 --docs 1192c1f0 --tests /tmp/harvest
```

## What This Does Not Compare

Each of these needs a test of its own.

- **The new format itself:** that the output says `config_version: 8` and has v8's shape, and what the new stores on a device are called. Only what the new reader makes of them is compared.
- **What the card makes of an option both read alike.** `allday_expires_at` is one: where past events are shown, v7.3 leaves such an all-day event as it is until midnight, and v8.0 dims it from its time on and folds two or more on a day in Grid's all-day band into "+N more" (backlog item 1035). A picture of a card with both differs there from that time on, and only on a calendar that sets it. `tests/allday-over.test.ts` has it.
- **The mode button** (`toolbar.mode_button`), which v7.3 has not: when it is there is tested in `tests/mode-menu.test.ts`.
- **Day against Several Days.** A Time Grid that shows one day answers the same in either mode.
- **A card with old and new lines together.** v7.3 cannot say what the new ones mean, so a mode, a forecast or a fit written in v8's words beside older lines is never judged here. Compare such a card's old lines alone, and test the rest on its own.
- **What the viewer sees rather than what the card says.** Full Size opens on To-dos where the card it opens from shows them, whatever is configured; here it answers the layout alone. The filter and Only it takes over from that card are not compared either.
- **The day pressed.** Which day a press opens full size on, and whether it is still on the page after a switch to another view there, is no answer here. Only the number of days each view shows is.
- **What only `hass` decides:** a viewer's visibility conditions, and the filter's people who hold nothing.
- **The editor**, its line about hidden details included.
- **Pixels.** An option that resolves alike is taken to draw alike.
