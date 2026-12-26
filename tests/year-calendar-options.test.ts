/**
 * The options of a calendar that Year reads, told by what it draws: the editor offers one on a
 * calendar's page where `ENTITY_VIEW_SCOPE` names Year, and says "Only in ..." by the same table.
 */
import { expect, it, vi } from 'vitest';

import { mountYear, withYearCards } from './helpers/year-card';
import { ENTITY_VIEW_SCOPE, VIEW_SCOPE, entityScopeFor } from '../src/config/view';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

withYearCards();

/** Every option of a calendar that some layout ignores, at a value that changes what reads it. */
const OPTIONS: Readonly<Record<string, unknown>> = {
  lane: 'ben',
  day_tint: true,
  show_description: true,
  show_countdown: false,
  show_countdown_allday: false,
  countdown_max_days: 3,
  countdown_exact_days: true,
  show_time_left: true,
  split_multiday_events: true,
  multiday_banners: false,
  compact_events_to_show: 1,
};

async function drawn(calendar: Readonly<Record<string, unknown>>): Promise<string[]> {
  const all: string[] = [];
  for (const mode of ['planner', 'month_columns', 'dates']) {
    const card = await mountYear(mode, { calendar });
    const year = card.shadowRoot!.querySelector('.year-planner, .year-columns, .year-list')!;
    // happy-dom writes a style with a space after its colons or without, by what it drew before.
    all.push(year.outerHTML.replace(/<!--.*?-->|lit\$\d+\$?/g, '').replace(/: /g, ':'));
    card.remove();
  }
  return all;
}

let plain: string[] | undefined;
it.each(Object.entries(OPTIONS))('%s is in the table if it changes a year', async (key, value) => {
  plain ??= await drawn({});
  const now = await drawn({ [key]: value });
  expect(now.some((each, at) => each !== plain![at])).toBe(entityScopeFor(key)!.has('year'));
});

it('tries every option some layout ignores', async () => {
  const source = await import('node:fs').then((fs) =>
    fs.readFileSync('src/config/types.ts', 'utf8'),
  );
  const from = source.indexOf('export interface EntityConfig');
  const body = source.slice(from, source.indexOf('\n}', from));
  const keys = [...body.matchAll(/^ {2}(\w+)\??:/gm)].map(([, key]) => key);
  const scoped = keys.filter((key) => key in VIEW_SCOPE || key in ENTITY_VIEW_SCOPE);
  expect(Object.keys(OPTIONS).sort()).toEqual(scoped.sort());
});
