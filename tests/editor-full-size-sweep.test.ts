/**
 * Every start and list of modes full size and its card can write, each changed once on Full-Size
 * Settings, against what the card itself then opens and offers (`config/v8/overlay.ts`): checking a mode
 * adds it and moves no start, unchecking takes it out alone, and a start picked is the one that opens.
 * A mode that has to be named, as Year's Dates, is offered while it opens: with no list, picking another
 * start leaves it out, and the page then shows it unchecked.
 */
import { expect, it } from 'vitest';

import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { modesOf } from '../src/config/v8/layouts';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes, unwrittenModes } from '../src/config/v8/resolve';
import type { Layout, Mode } from '../src/config/v8/types';
import * as LayoutLines from '../src/rendering/editor/layout-lines';
import * as Profiles from '../src/rendering/editor/profiles';
import * as Value from '../src/rendering/editor/value';

type Raw = Record<string, unknown>;

/** The YAML a change of `overlay` on the page leaves, as the editor saves it. */
function saved(card: Raw, change: Raw): Raw {
  const raw = Profiles.open(card).working;
  const overlay = { ...(raw.overlay as Raw), ...change };
  const config = { ...Config.DEFAULT_CONFIG, ...raw, overlay } as unknown as Types.Config;
  const keys = new Set([...Object.keys(raw), 'overlay']);
  return Profiles.toNested(Value.toStoredConfig(config, keys, raw)) as Raw;
}
const subsets = (all: ReadonlyArray<Mode>): Array<Mode[] | undefined> => [
  undefined,
  ...all.map((mode) => [mode]),
  ...(all.length > 2 ? all.map((mode) => all.filter((each) => each !== mode)) : []),
];
const block = (mode?: Mode, modes?: Mode[], more: Raw = {}) => ({
  ...(mode && { mode }),
  ...(modes && { modes }),
  ...more,
});
const COUNTS: Array<[Raw, Raw]> = [
  [{}, {}],
  [{ days_to_show: 1 }, {}],
  [{}, { days_to_show: 1 }],
  [{}, { days: { days_to_show: 1 } }],
];

const LAYOUTS: ReadonlyArray<Layout> = ['agenda', 'time_grid', 'month', 'year'];

it.each(
  LAYOUTS.flatMap((layout) =>
    [undefined, ...modesOf(layout)].map((cardMode) => ({ layout, cardMode })),
  ),
)(
  'opens and offers what the page says, for $layout on a card with $cardMode',
  ({ layout, cardMode }) => {
    const all = modesOf(layout);
    const wrong: string[] = [];
    let changes = 0;
    for (const cardModes of subsets(all)) {
      for (const modes of subsets(all)) {
        for (const mode of [undefined, ...all]) {
          for (const [beside, inside] of layout === 'time_grid' ? COUNTS : COUNTS.slice(0, 1)) {
            const card: Raw = {
              config_version: 8,
              profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
              [layout]: block(cardMode, cardModes),
              overlay: { view: layout, ...beside, [layout]: block(mode, modes, inside) },
            };
            const full = composeFullSize(card);
            const { opens, offered } = layoutModes(full, layout);
            const isListed = Array.isArray((full[layout] as Raw | undefined)?.modes);
            const page = LayoutLines.fullStart(Profiles.open(card).working);
            const check = (what: string, yaml: Raw, start: Mode, list: ReadonlyArray<Mode>) => {
              changes += 1;
              const after = layoutModes(composeFullSize(yaml), layout);
              const same = [...after.offered].sort().join() === [...list].sort().join();
              const { modes: checked } = LayoutLines.fullStart(Profiles.open(yaml).working);
              const says = checked.join() === after.offered.map(LayoutLines.wordOf).join();
              if (after.opens === start && same && says) return;
              wrong.push(
                `${JSON.stringify([card[layout], card.overlay])} ${what}: ${JSON.stringify([yaml[layout], yaml.overlay])}`,
              );
            };
            if (page.mode !== LayoutLines.wordOf(opens))
              wrong.push(`${JSON.stringify(card)} start`);
            if (page.modes.join() !== offered.map(LayoutLines.wordOf).join())
              wrong.push(`${JSON.stringify(card)} list`);
            for (const each of page.every) {
              const has = offered.includes(each);
              if (each !== opens) {
                const next = has ? offered.filter((one) => one !== each) : [...offered, each];
                const words = next.map(LayoutLines.wordOf);
                check(
                  `${has ? 'un' : ''}checks ${each}`,
                  saved(card, { modes: words }),
                  opens,
                  next,
                );
              }
              check(
                `picks ${each}`,
                saved(card, { mode: LayoutLines.wordOf(each) }),
                each,
                !isListed && page.every.length > 1
                  ? unwrittenModes(layout, each)
                  : has
                    ? offered
                    : [...offered, each],
              );
            }
          }
        }
      }
    }
    expect(wrong.slice(0, 8), `${wrong.length} of ${changes}`).toEqual([]);
    expect(changes).toBeGreaterThan(150);
  },
);

it.each<[Layout, string]>([
  ['agenda', 'list'],
  ['time_grid', 'time_grid'],
  ['month', 'month'],
  ['year', 'year'],
])('does so on the card’s own page, for %s', (layout, key) => {
  const all = modesOf(layout);
  const wrong: string[] = [];
  let changes = 0;
  for (const modes of subsets(all)) {
    for (const mode of [undefined, ...all]) {
      const card: Raw = {
        config_version: 8,
        profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
        [layout]: block(mode, modes),
      };
      const raw = Profiles.open(card).working;
      const { opens, offered } = layoutModes(card, layout);
      for (const each of all.filter((one) => one !== opens)) {
        const has = offered.includes(each);
        const next = has ? offered.filter((one) => one !== each) : [...offered, each];
        const page = { ...(raw[key] as Raw | undefined), modes: next.map(LayoutLines.wordOf) };
        const config = { ...Config.DEFAULT_CONFIG, ...raw, [key]: page } as unknown as Types.Config;
        const stored = Value.toStoredConfig(config, new Set([...Object.keys(raw), key]), raw);
        const after = layoutModes(Profiles.toNested(stored), layout);
        changes += 1;
        if (after.opens === opens && [...after.offered].sort().join() === [...next].sort().join()) {
          continue;
        }
        wrong.push(`${JSON.stringify(card[layout])} ${has ? 'un' : ''}checks ${each}`);
      }
    }
  }
  expect(wrong, `${wrong.length} of ${changes}`).toEqual([]);
  expect(changes).toBeGreaterThan(all.length > 2 ? 40 : 8);
});
