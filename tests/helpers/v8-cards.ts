/** Generated cards for the tests of v8's configuration, the same ones on every run. */

/** A card whose parts a test reaches into. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Raw = Record<string, any>;

/** A block without some of its keys. */
export const omit = (from: Raw, ...keys: string[]): Raw =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)));

/** A repeatable source of random choices. */
export function chooser(seed: number) {
  let state = seed;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  return {
    random,
    pick: <T>(from: ReadonlyArray<T>): T => from[Math.floor(random() * from.length)],
  };
}

/** One calendar, in v7.2's profile shape. */
export const ANNA = { profiles: [{ id: 'anna', calendars: ['calendar.anna'] }] };

/** Options that between them take every path of the rule, each with values good and bad. */
const VALUES: Readonly<Record<string, ReadonlyArray<unknown>>> = {
  days_to_show: [2, 5, '7', null],
  event_gap: ['4px', '8px', 11, null],
  event_font_size: ['12px', '18px', '21px'],
  day_spacing: ['1px', '9px'],
  past_event_opacity: [30, 60, 'x', null],
  min_lane_width: [40, 90, 'x'],
  countdown_max_days: [3, 9, null],
  show_time: [true, false],
  show_location: [true, false],
  show_empty_days: [true, false],
  show_past_events: [true, false],
  event_background_opacity: [0, 20, 35],
};

/** A few random options. */
export function someOptions({ random, pick }: ReturnType<typeof chooser>, share: number): Raw {
  const out: Raw = {};
  for (const [key, values] of Object.entries(VALUES)) if (random() < share) out[key] = pick(values);
  return out;
}

/** v8's blocks, each a few options, at the layout's level and in its modes. */
export function newBlocks(choose: ReturnType<typeof chooser>, exact = false): Raw {
  const { random } = choose;
  const out: Raw = {};
  if (random() < 0.7) {
    out.agenda = someOptions(choose, 0.25);
    if (random() < 0.5) out.agenda.list = someOptions(choose, 0.25);
    if (random() < 0.5) out.agenda.day_cards = someOptions(choose, 0.25);
  }
  if (random() < 0.4) out.time_grid = { days: someOptions(choose, 0.3) };
  if (random() < 0.4) out.month = { full_month: someOptions(choose, 0.3) };
  if (exact) {
    for (const layout of ['time_grid', 'month']) {
      if (random() < 0.5) out[layout] = { ...someOptions(choose, 0.3), ...out[layout] };
    }
  }
  return out;
}

/** v7's blocks and lines for the whole card. */
export function oldLines(choose: ReturnType<typeof chooser>): Raw {
  const out = someOptions(choose, 0.25);
  for (const block of ['list', 'column', 'time_grid', 'month']) {
    if (choose.random() < 0.45) out[block] = someOptions(choose, 0.3);
  }
  return out;
}

/** A card with old and new lines side by side, on the dashboard and in `overlay`. */
export function mixedCard(choose: ReturnType<typeof chooser>): Raw {
  const half = (): Raw => {
    const [old, added] = [oldLines(choose), newBlocks(choose)];
    for (const layout of ['time_grid', 'month']) {
      if (added[layout]) old[layout] = { ...old[layout], ...added[layout] };
      delete added[layout];
    }
    return { ...old, ...added };
  };
  const card = { ...ANNA, config_version: choose.pick([7, 7, 6, 8]), ...half() };
  return choose.random() < 0.5 ? { ...card, overlay: half() } : card;
}
