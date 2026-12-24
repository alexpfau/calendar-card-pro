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
| `tests/v7-oracle.test.ts`                               | That the fixture is untouched, and that the comparison finds planted faults |

## Freeze Again

```bash
node scripts/v7-oracle/freeze.mjs v7.3.0
```

Any commit, branch or tag; it needs git and `node_modules`, no registry. It takes about five seconds, and:

1. bundles the reader from that commit's `src/`, never from the working tree;
2. holds it to that commit's own card: for every card of the corpus, the configuration, the to-do setup, the switcher, the choices a device may keep, and the full-size card, each as the card's own `setConfig` and `_openOverlay` make them. Where they part it writes nothing and exits 2, and `reader-entry.mjs` has to follow what `setConfig` does there;
3. writes the fixture, and says for which cards the answers changed against the one it replaces, the key a device's choices are kept under included. It exits 1 where any did. `--list` names every card.

`--check` builds the fixture again from the commit it names and compares the two. The test does not, since CI has no history to build from; it holds the fixture to the hashes in its header instead.

## Compare

```bash
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts --allow 2,35
node scripts/v7-oracle/compare.mjs src/config/my-candidate.ts --cards ~/private/dashboard.json
```

It exits 1 on any difference that no allowed changed default explains. Differences are grouped by cause, which for an option is where v7.3 took its value from, with one example each; `--list` names every card and option. `--no-memory` leaves out what a device remembers, which takes most of the half minute. In a test, call `compare` and `report` from `comparison.mjs`.

`--cards` takes a JSON or YAML file instead of the corpus: a dashboard, whose cards are found inside stacks, containers and pop-ups, or a list of `{ card, from }`. **Private dashboards stay outside the repository.** Nothing of them is written anywhere but to the terminal.

## What a Candidate Is

A module that exports these; `comparison.d.mts` has the types.

| Function                                    | What it does                                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrate(raw)`                              | Any card up to version 7 in the new shape. It changes nothing it is given, writes no key as `undefined`, and a second run changes nothing                       |
| `read(config, { search })`                  | What the new reader makes of what `migrate` returned. `search` is the page URL's query, for `start_date: url`                                                   |
| `remember(raw, storage, { path, preview })` | Loads a card on a device: carries older records over, then returns what it remembers. Optional at first; without it, the report says that this was not compared |
| `forget(raw, storage, { path })`            | The toolbar's Reset. Optional                                                                                                                                   |

**Everything is answered in v7's words**, whatever the new reader calls its own: `list`, `column`, `grid` and `month`, options by their v7 names. Agenda's List answers as `list`, its Day Cards as `column`, Time Grid as `grid`, in the mode it opens in, so a Time Grid that opens in Day answers `days_to_show: 1`. What v7 has no word for, such as Summary, is left out, but for `year`, which `offers` and `switcher` may name.

`read` returns the card and the card opened full size. Each has:

| Member                       | What                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `kind`, `start`, `back`      | Calendars, lists or both; what it opens in; the layout under To-dos                                          |
| `offers`, `switcher`         | The views the author's list allows, and those the switcher draws. To-dos' reach is whether `offers` names it |
| `month`                      | `start`, and `weeks` while it starts at a week                                                               |
| `options`                    | Every option of every layout, those Month keeps fixed and those only one layout has included                 |
| `weather`                    | The forecast each layout draws                                                                               |
| `card`, `toolbar`, `sources` | The other options, the toolbar's controls, and the profiles, calendars and lists                             |

The frozen reader's own `surface(configure(config, frame))` builds one from a configuration in v7's shape, which is the quickest way to a first candidate. It is also the least independent one: a mistake in v7.3's resolver would not show.

**A device** is a storage filled by v7.3's own writers: one that ran v7.3, one that has not loaded the card since v7.1, one with a record under each key, one with Only alone, one that shows every calendar, and an empty one. Each loads the card twice, on a second page and after the save, then resets it. The preview must move nothing, a full storage must lose nothing, and another card's choices must stay.

## Changed Defaults

None may differ unless `allow` names it, and the resolver on its own needs none. A rule in `changed-defaults.mjs` returns the one value v8.0 is to give at a point, so a number explains that value and no other. The report counts the answers that still are v7.3's as well. `E2` and `E4` are the two decisions of the migration that have no number. Add a rule with the change it names, never to silence a difference.

## The Corpus

Every whole card and option example in the docs and README at `1192c1f0` and as published for v7.0, v7.1 and v7.2 (`b20ad5587`), v7.2's third beta included for the shapes only it documented, and every configuration the unit tests hand the card, the editor or the reader. An option example stands on a card of one calendar. `node scripts/v7-oracle/corpus.mjs` says what it holds, and with `--print` prints it. To build it anew:

```bash
HARVEST=/tmp/harvest npx vitest run --config scripts/v7-oracle/harvest.config.mjs
node scripts/v7-oracle/corpus.mjs --docs v7.0.0 --docs v7.1.0 --docs v7.2.0-beta.3 \
  --docs b20ad5587 --docs 1192c1f0 --tests /tmp/harvest
```

## What This Does Not Compare

- **A card with old and new lines together.** v7.3 cannot say what the new ones mean. Compare such a card's old lines alone, and test the rest on its own.
- **What only `hass` decides:** a viewer's visibility conditions, and the filter's people who hold nothing.
- **The editor**, its line about hidden details included.
- **Pixels.** An option that resolves alike is taken to draw alike.
