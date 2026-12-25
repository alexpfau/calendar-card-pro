/**
 * What a device keeps of its viewers' choices when somebody edits the card.
 *
 * Every situation is lived through by one device with one storage: a dashboard is opened, someone
 * chooses, the dashboard changes, it is opened again. What is asserted is what a person would find.
 * Which card is which, and how surely, is `card-pairing.test.ts`; how a card finds its dashboard,
 * `dashboard-around.test.ts`.
 */

import { describe, expect, it } from 'vitest';

import {
  type Author,
  CARD_MEMORY_STORAGE_KEY,
  type Choice,
  type Choices,
  DAY,
  MAX_CARDS,
  MAX_PLACES,
  choicesInText,
  choose,
  forgetChoices,
  knowsDashboard,
  readChoices,
  recall,
  settleDashboard,
} from '../src/utils/card-memory';
import { outlineOf } from '../src/utils/card-pairing';
import { type ChoiceStorage, configFingerprint } from '../src/utils/view-choice';

type Config = Record<string, unknown>;
type Entity = { entity: string; hidden_by_default?: boolean };

const entitiesOf = (config: Config) => config.entities as Entity[];

const without = (object: Config, key: string): Config =>
  Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));

/** The card's own table in small: a setting per choice, and which choices the card still has. */
const authorOf =
  (config: Config, defaults: Config = { view: 'agenda', days_to_show: 7 }): Author =>
  (name, choice) => {
    const from = (setting: string, value = config[setting]) => ({
      setting,
      value: value ?? defaults[setting],
      written: value !== undefined,
    });
    if (name === 'view') {
      const views = (config.views as string[] | undefined) ?? ['agenda', 'month', 'year'];
      return views.includes(String(choice.value)) ? from('view') : undefined;
    }
    if (name === 'days') return from('days_to_show');
    const calendar = entitiesOf(config).find(
      ({ entity }) => entity === name || entity === choice.value,
    );
    if (!calendar) return undefined;
    if (name === 'only') return true;
    return {
      setting: `${name}.hidden_by_default`,
      value: calendar.hidden_by_default ?? false,
      written: calendar.hidden_by_default !== undefined,
    };
  };

/** One device: its storage, its clock, and what a viewer can do on it. */
function device() {
  const items = new Map<string, string>();
  const storage: ChoiceStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
  let now = Date.UTC(2026, 11, 24);
  const read: Config[] = [];
  const values = (choices: Choices) =>
    Object.fromEntries(Object.entries(choices).map(([name, { value }]) => [name, value]));
  return {
    storage,
    /** The configurations read since the last look. */
    read: () => read.splice(0),
    wait: (ms: number) => void (now += ms),
    /** What a card shows, as any tab would find it. */
    shows: (config: Config) => values(readChoices(configFingerprint(config), storage)),
    /**
     * Opens a dashboard and says what each card of it shows, in order. `since` is when the page got
     * it as it is, for one that was open all along.
     */
    open(path: string, configs: Config[], defaults?: Config, since = now) {
      settleDashboard(
        { path, since },
        configs.map((config) => ({
          written: configFingerprint({ written: config }),
          read: () => {
            read.push(config);
            return {
              key: configFingerprint(config),
              outline: outlineOf(config),
              author: authorOf(config, defaults),
            };
          },
        })),
        storage,
        now,
      );
      return configs.map((config) => values(readChoices(configFingerprint(config), storage)));
    },
    choose(config: Config, picks: Config) {
      const patch = Object.entries(picks).map(([name, value]): [string, Choice] => {
        const against = authorOf(config)(name, { value });
        return [name, against === true ? { value } : { value, against }];
      });
      return choose(configFingerprint(config), Object.fromEntries(patch), storage, now);
    },
    reset: (config: Config) => forgetChoices(configFingerprint(config), undefined, storage, now),
    /** The store as it is written. */
    text: () => JSON.parse(items.get(CARD_MEMORY_STORAGE_KEY) ?? '{}') as Record<string, never>,
    records: () => {
      const text = items.get(CARD_MEMORY_STORAGE_KEY);
      return text ? Object.keys((JSON.parse(text) as { cards: object }).cards).length : 0;
    },
  };
}

const CARD: Config = {
  type: 'custom:calendar-card-pro',
  title: 'Home',
  view: 'agenda',
  days_to_show: 5,
  entities: [{ entity: 'calendar.anna' }, { entity: 'calendar.ben' }],
};
const MONTH: Config = { ...CARD, title: 'Month', view: 'month' };
const PICKS = { view: 'year', days: 3, 'calendar.anna': 'hidden', only: 'calendar.ben' };

/** A device that chose everything on {@link CARD}, which stands on `home` beside any others. */
function chosen(beside: Config[] = []) {
  const one = device();
  one.open('home', [CARD, ...beside]);
  one.choose(CARD, PICKS);
  return one;
}

describe('an edit', () => {
  it('of a color or a title takes nothing', () => {
    expect(chosen().open('home', [{ ...CARD, title: 'Hall', color: 'red' }])).toEqual([PICKS]);
  });

  it('of the days takes the number of days, and nothing else', () => {
    const rest = without(PICKS, 'days');
    expect(chosen().open('home', [{ ...CARD, days_to_show: 7 }])).toEqual([rest]);
  });

  it('of who starts hidden takes the choice about that calendar alone', () => {
    const one = chosen();
    one.choose(CARD, { 'calendar.ben': 'hidden' });
    const [anna, ben] = entitiesOf(CARD);
    const edited = { ...CARD, entities: [anna, { ...ben, hidden_by_default: true }] };
    expect(one.open('home', [edited])).toEqual([PICKS]);
  });

  it('that takes a view or a calendar away takes the choice of it, and only that', () => {
    const rest = without(PICKS, 'view');
    expect(chosen().open('home', [{ ...CARD, views: ['agenda', 'month'] }])).toEqual([rest]);
    const others = without(PICKS, 'only');
    expect(chosen().open('home', [{ ...CARD, entities: [entitiesOf(CARD)[0]] }])).toEqual([others]);
  });

  it('that writes out what applied anyway takes nothing', () => {
    const one = device();
    const unwritten = without(CARD, 'days_to_show');
    one.open('home', [unwritten]);
    one.choose(unwritten, { days: 3 });
    expect(one.open('home', [{ ...unwritten, days_to_show: 7 }])).toEqual([{ days: 3 }]);
  });

  it('that removes a line so that another value applies takes the choice', () => {
    const unwritten = without(CARD, 'days_to_show');
    const rest = without(PICKS, 'days');
    expect(chosen().open('home', [unwritten])).toEqual([rest]);
  });

  it('of a value takes the choice only where it says something else, however it is written', () => {
    const settings =
      (value: unknown, setting = 'span') =>
      () => ({ setting, value, written: true });
    const keeps = (now: Author) => {
      const { storage } = device();
      const card = (title: string, author: Author) => ({
        written: title,
        read: () => ({ key: title, outline: outlineOf({ ...CARD, title }), author }),
      });
      const home = { path: 'home', since: 1 };
      settleDashboard(home, [card('a', now)], storage, 1);
      choose('a', { span: { value: 1, against: settings({ from: 1, to: 2 })() } }, storage, 1);
      settleDashboard(home, [card('b', now)], storage, 1);
      return 'span' in readChoices('b', storage);
    };
    expect(keeps(settings({ to: 2, from: 1 }))).toBe(true);
    expect(keeps(settings({ to: 3, from: 1 }))).toBe(false);
    // The same value of another setting is another setting: a card that opens in its narrow view.
    expect(keeps(settings({ from: 1, to: 2 }, 'narrow.span'))).toBe(false);
  });

  it('that writes out a default takes nothing, whichever version it came with', () => {
    const plain = without(CARD, 'days_to_show');
    const [seven, ten] = [
      { view: 'agenda', days_to_show: 7 },
      { view: 'agenda', days_to_show: 10 },
    ];
    for (const updated of [
      // An edit after the update.
      (one: ReturnType<typeof device>) => {
        one.open('home', [{ ...plain, title: 'Hall' }], ten);
        return { ...plain, title: 'Hall' };
      },
      // The update alone, by which every card is read once more.
      (one: ReturnType<typeof device>) => {
        const memory = one.text() as unknown as { dashboards: Record<string, { by: string }> };
        memory.dashboards.home.by = 'an older version';
        one.storage.setItem(CARD_MEMORY_STORAGE_KEY, JSON.stringify(memory));
        one.open('home', [plain], ten);
        return plain;
      },
    ]) {
      const one = device();
      one.open('home', [plain], seven);
      one.choose(plain, { days: 3 });
      const now = updated(one);
      expect(one.open('home', [{ ...now, days_to_show: 10 }], ten)).toEqual([{ days: 3 }]);
      expect(one.open('home', [{ ...now, days_to_show: 7 }], ten)).toEqual([{}]);
    }
  });

  it('beside a new default of the card, which is not the author’s, takes nothing', () => {
    const one = device();
    const unwritten = without(CARD, 'days_to_show');
    one.open('home', [unwritten]);
    one.choose(unwritten, { days: 3 });
    const updated = { view: 'agenda', days_to_show: 14 };
    expect(one.open('home', [{ ...unwritten, title: 'x' }], updated)).toEqual([{ days: 3 }]);
  });

  it('is one edit after a week away, however many there were', () => {
    const one = chosen();
    one.wait(7 * DAY);
    const edited = { ...CARD, title: 'z', height: '300px', color: 'red', days_to_show: 14, a: 1 };
    const rest = without(PICKS, 'days');
    expect(one.open('home', [edited])).toEqual([rest]);
  });

  it('made and taken back unseen takes nothing', () => {
    const one = chosen();
    one.wait(7 * DAY);
    expect(one.open('home', [CARD])).toEqual([PICKS]);
  });
});

describe('Undo', () => {
  it('of an edit keeps the newest choices', () => {
    const one = chosen();
    const edited = { ...CARD, title: 'Hall' };
    one.open('home', [edited]);
    one.choose(edited, { view: 'month' });
    expect(one.open('home', [CARD])).toEqual([{ ...PICKS, view: 'month' }]);
  });

  it('brings a dropped choice back within a day, and no later', () => {
    const edited = { ...CARD, days_to_show: 7 };
    const rest = without(PICKS, 'days');
    const soon = chosen();
    soon.open('home', [edited]);
    soon.wait(DAY - 1);
    expect(soon.open('home', [CARD])).toEqual([PICKS]);
    const late = chosen();
    late.open('home', [edited]);
    late.wait(DAY);
    expect(late.open('home', [CARD])).toEqual([rest]);
  });

  it('counts the day from the edit that dropped it, not from the last one', () => {
    const one = chosen();
    const rest = without(PICKS, 'days');
    one.open('home', [{ ...CARD, days_to_show: 7 }]);
    one.wait(DAY / 2);
    one.open('home', [{ ...CARD, days_to_show: 7, title: 'x' }]);
    one.wait(DAY / 2);
    expect(one.open('home', [CARD])).toEqual([rest]);
  });

  it('does not bring back a choice somebody has made anew', () => {
    const one = chosen();
    const edited = { ...CARD, days_to_show: 7 };
    one.open('home', [edited]);
    one.choose(edited, { days: 2 });
    const rest = without(PICKS, 'days');
    expect(one.open('home', [CARD])).toEqual([rest]);
  });

  it('of a deletion brings the choices back', () => {
    const one = chosen();
    one.open('home', []);
    expect(one.open('home', [CARD])).toEqual([PICKS]);
  });
});

describe('the same card twice', () => {
  const edited = { ...CARD, title: 'Hall' };

  it('shares one memory until one is edited, then each keeps what was chosen', () => {
    for (const now of [
      [CARD, edited],
      [edited, CARD],
    ]) {
      const one = chosen([CARD]);
      expect(one.open('home', [CARD, CARD])).toEqual([PICKS, PICKS]);
      expect(one.open('home', now)).toEqual([PICKS, PICKS]);
      one.choose(edited, { view: 'month' });
      expect(one.open('home', now)[now.indexOf(CARD)]).toEqual(PICKS);
    }
  });

  it('keeps them where both are edited in one save', () => {
    const one = chosen([CARD]);
    expect(one.open('home', [edited, { ...CARD, title: 'Bath' }])).toEqual([PICKS, PICKS]);
  });

  it('starts a copy afresh that was changed before this device saw it', () => {
    expect(chosen().open('home', [CARD, edited])).toEqual([PICKS, {}]);
    expect(chosen().open('home', [edited, CARD])).toEqual([{}, PICKS]);
  });
});

describe('similar cards on one page', () => {
  it('keep their own when one is edited, and one nobody chose on takes nothing', () => {
    const one = chosen([MONTH]);
    expect(one.open('home', [CARD, { ...MONTH, title: 'x' }])).toEqual([PICKS, {}]);
  });

  it('keep their own when all are edited in one save', () => {
    const one = chosen([MONTH]);
    one.choose(MONTH, { days: 2 });
    const now = [
      { ...CARD, color: 'red' },
      { ...MONTH, color: 'red' },
    ];
    expect(one.open('home', now)).toEqual([PICKS, { days: 2 }]);
  });
});

describe('cards nearly the same, all edited in one absence', () => {
  const near = { ...CARD, title: 'Near' };
  const renamed = (config: Config, title: string) => ({ ...config, title });

  it('take nobody’s choices where nothing says which is which', () => {
    // Staying and changing places look the same here, so neither is taken for granted.
    const now = [renamed(CARD, 'x'), renamed(near, 'y')];
    expect(chosen([near]).open('home', now)).toEqual([{}, {}]);
    expect(chosen([near]).open('home', [...now].reverse())).toEqual([{}, {}]);
  });

  it('keep their own at the place they last had, where one more value tells them apart', () => {
    const other = { ...CARD, days_to_show: 9 };
    const one = chosen([other]);
    one.open('home', [other, CARD]);
    const now = [renamed(other, 'x'), renamed(CARD, 'y')];
    expect(one.open('home', now)).toEqual([{}, PICKS]);
    const swapped = chosen([other]);
    expect(swapped.open('home', now)).toEqual([{}, {}]);
  });
});

describe('another dashboard', () => {
  const edited = { ...CARD, title: 'Tablet' };

  it('shares the memory of a card copied there, until one of them is edited', () => {
    const one = chosen();
    expect(one.open('tablet', [CARD])).toEqual([PICKS]);
    expect(one.open('tablet', [edited])).toEqual([PICKS]);
    one.choose(edited, { view: 'month' });
    expect(one.open('home', [CARD])).toEqual([PICKS]);
  });

  it('starts a card afresh that was changed there before this device saw it', () => {
    expect(chosen().open('tablet', [edited])).toEqual([{}]);
  });

  it('keeps the choices of a card moved there', () => {
    const one = chosen();
    expect(one.open('tablet', [CARD])).toEqual([PICKS]);
    one.open('home', []);
    expect(one.open('tablet', [edited])).toEqual([PICKS]);
  });

  it('gets nothing from a card that has left the first one', () => {
    const one = chosen();
    one.open('tablet', [CARD]);
    one.open('home', []);
    expect(one.open('home', [edited])).toEqual([{}]);
  });
});

describe('a card edited into one the device knew already', () => {
  const other = { ...CARD, title: 'Tablet' };

  it('leaves that one its own choices, and its own Undo to itself', () => {
    const one = chosen();
    one.open('tablet', [other]);
    one.choose(other, { view: 'month' });
    expect(one.open('home', [other])).toEqual([{ view: 'month' }]);
    expect(one.open('home', [CARD])).toEqual([PICKS]);
    expect(one.open('tablet', [other])).toEqual([{ view: 'month' }]);
  });

  it('on the same dashboard too', () => {
    const one = chosen([other]);
    one.choose(other, { view: 'month' });
    expect(one.open('home', [other, other])).toEqual([{ view: 'month' }, { view: 'month' }]);
    expect(one.open('home', [CARD, other])).toEqual([PICKS, { view: 'month' }]);
  });
});

describe('a tab that still shows the dashboard as it was', () => {
  const edited = { ...CARD, title: 'Hall' };

  /** An hour ago this page got the dashboard; since then another tab settled an edit of it. */
  const behind = () => {
    const one = chosen();
    const old = Date.UTC(2026, 11, 24);
    one.wait(60 * 60 * 1000);
    one.open('home', [edited]);
    one.choose(edited, { days: 14 });
    return { one, look: () => one.open('home', [CARD], undefined, old) };
  };

  it('takes nothing back and undoes nothing', () => {
    const { one, look } = behind();
    look();
    expect(one.shows(edited)).toEqual({ ...PICKS, days: 14 });
    expect(one.open('home', [edited])).toEqual([{ ...PICKS, days: 14 }]);
  });

  it('cannot choose for the card as it is now, and says so', () => {
    const { one } = behind();
    expect(one.choose(CARD, { days: 1 })).toBe(false);
    expect(one.shows(edited)).toEqual({ ...PICKS, days: 14 });
  });

  it('resets what the card has become', () => {
    const { one } = behind();
    const again = { ...edited, color: 'red' };
    one.open('home', [again]);
    expect(one.reset(CARD)).toBe(true);
    expect(one.shows(again)).toEqual({});
  });

  it('does not call it done where it is too many edits behind to know the card', () => {
    const { one } = behind();
    for (let i = 0; i < 6; i++) one.open('home', [{ ...edited, title: `${i}` }]);
    expect(one.reset(CARD)).toBe(false);
    expect(one.shows({ ...edited, title: '5' })).toEqual({ ...PICKS, days: 14 });
  });

  it('is told from an Undo, which is newer', () => {
    const { one } = behind();
    one.wait(1);
    expect(one.open('home', [CARD])).toEqual([{ ...PICKS, days: 14 }]);
  });

  it('may be the only one left once the clock was set back', () => {
    const { one } = behind();
    one.wait(-2 * DAY);
    expect(one.open('home', [CARD])).toEqual([{ ...PICKS, days: 14 }]);
  });
});

describe('a card moved, deleted or replaced', () => {
  it('keeps its choices in another place, edited or not', () => {
    const work = { ...CARD, title: 'Work', entities: [{ entity: 'calendar.work' }] };
    expect(chosen([work]).open('home', [work, CARD])).toEqual([{}, PICKS]);
    expect(chosen([work]).open('home', [work, { ...CARD, color: 'red' }])).toEqual([{}, PICKS]);
    const pasted = { ...CARD, view_layout: { position: 'sidebar' } };
    expect(chosen([work]).open('home', [work, pasted])).toEqual([{}, PICKS]);
  });

  it('starts over where every calendar is another one', () => {
    const now = { ...CARD, entities: [{ entity: 'calendar.x' }, { entity: 'calendar.y' }] };
    expect(chosen().open('home', [now])).toEqual([{}]);
  });

  it('hands its choices to one built anew just like it, unless a visit came between', () => {
    const work = { ...CARD, title: 'Work', entities: [{ entity: 'calendar.work' }] };
    const anew = { type: CARD.type, entities: CARD.entities, title: 'New', days_to_show: 5 };
    expect(chosen([work]).open('home', [work, anew])).toEqual([{}, PICKS]);
    const one = chosen([work]);
    one.open('home', [work]);
    expect(one.open('home', [work, anew])).toEqual([{}, {}]);
  });

  it('takes nothing from the one in its place where little but the calendars is the same', () => {
    const anew = { type: CARD.type, entities: CARD.entities, color: 'red', height: '300px', a: 1 };
    const rich = { ...CARD, b: 2, c: 3, d: 4, e: 5 };
    const one = device();
    one.open('home', [rich]);
    one.choose(rich, PICKS);
    expect(one.open('home', [{ ...anew, f: 6, g: 7, h: 8 }])).toEqual([{}]);
  });
});

describe('Reset', () => {
  it('forgets everything, and no edit or Undo brings it back', () => {
    const one = chosen();
    one.open('home', [{ ...CARD, days_to_show: 7 }]);
    one.reset({ ...CARD, days_to_show: 7 });
    expect(one.open('home', [{ ...CARD, days_to_show: 7 }])).toEqual([{}]);
    expect(one.open('home', [CARD])).toEqual([{}]);
  });

  it('keeps the card known, so an edit of it takes nothing from a neighbor that is gone', () => {
    const one = chosen([MONTH]);
    one.choose(MONTH, { days: 2 });
    one.reset(CARD);
    expect(one.open('home', [{ ...CARD, color: 'red' }])).toEqual([{}]);
  });

  it('can leave some, such as the widths on other pages', () => {
    const one = chosen();
    forgetChoices(configFingerprint(CARD), (name) => name !== 'days', one.storage);
    expect(one.open('home', [CARD])).toEqual([{ days: 3 }]);
  });

  it('made in another tab is heard, before and after', () => {
    const one = chosen();
    const before = one.storage.getItem(CARD_MEMORY_STORAGE_KEY);
    one.reset(CARD);
    const after = one.storage.getItem(CARD_MEMORY_STORAGE_KEY);
    const key = configFingerprint(CARD);
    expect(choicesInText(before, key)).toMatchObject({ days: { value: 3 } });
    expect([choicesInText(after, key), choicesInText(null, key)]).toEqual([{}, {}]);
  });
});

describe('two tabs at once', () => {
  it('keep a Reset made while the other was reading the configurations', () => {
    const one = chosen();
    const edited = { ...CARD, title: 'x' };
    const read = () => {
      one.reset(CARD);
      return { key: 'edited', outline: outlineOf(edited), author: authorOf(edited) };
    };
    settleDashboard(
      { path: 'home', since: Date.UTC(2027, 0) },
      [{ written: 'x', read }],
      one.storage,
      Date.UTC(2027, 0),
    );
    expect(recall('edited', one.storage)?.known).toBe(true);
    expect(readChoices('edited', one.storage)).toEqual({});
  });
});

describe('the clock', () => {
  it('set back brings no dropped choice back once anything was written since', () => {
    const edited = { ...CARD, days_to_show: 7 };
    const rest = without(PICKS, 'days');
    const one = chosen();
    one.open('home', [edited]);
    one.wait(DAY / 2);
    one.choose(edited, { view: 'month' });
    one.wait(-DAY / 4);
    expect(one.open('home', [CARD])).toEqual([{ ...rest, view: 'month' }]);
  });

  it('corrected by a few seconds changes nothing', () => {
    const one = chosen();
    one.open('home', [{ ...CARD, days_to_show: 7 }]);
    one.wait(-10 * 1000);
    expect(one.open('home', [CARD], undefined, Date.UTC(2026, 11, 24))).toEqual([PICKS]);
  });
});

describe('the store', () => {
  const work = (i: number): Config => ({
    ...CARD,
    title: `${i}`,
    entities: [{ entity: `calendar.n${i}` }],
  });

  it('is written only when there is something to write', () => {
    const one = chosen();
    let writes = 0;
    const { setItem } = one.storage;
    one.storage.setItem = (...args) => (writes++, setItem(...args));
    one.open('home', [CARD]);
    one.wait(DAY - 1);
    one.open('home', [CARD]);
    expect(writes).toBe(0);
    one.wait(1);
    one.open('home', [CARD]);
    expect(writes).toBe(1);
  });

  it('reads only the configurations that changed', () => {
    const edited = { ...MONTH, title: 'x' };
    const one = device();
    one.open('home', [CARD, MONTH]);
    expect(one.read()).toEqual([CARD, MONTH]);
    one.open('home', [CARD, MONTH]);
    one.wait(DAY);
    one.open('home', [CARD, MONTH]);
    expect(one.read()).toEqual([]);
    one.open('home', [CARD, edited]);
    one.open('home', [edited, CARD]);
    expect(one.read()).toEqual([edited]);
  });

  it('reads a dashboard’s cards again after an update of the card, each dashboard for itself', () => {
    const one = chosen();
    const tablet = { ...CARD, title: 'Tablet' };
    one.open('tablet', [tablet]);
    one.choose(tablet, { view: 'month' });
    const text = one.storage.getItem(CARD_MEMORY_STORAGE_KEY)!;
    one.storage.setItem(CARD_MEMORY_STORAGE_KEY, text.replace(/"by":"[^"]*"/g, '"by":"v7.9.0"'));
    one.read();
    expect(one.open('home', [CARD])).toEqual([PICKS]);
    expect(one.open('tablet', [tablet])).toEqual([{ view: 'month' }]);
    expect(one.read()).toEqual([CARD, tablet]);
    one.open('home', [CARD]);
    expect(one.read()).toEqual([]);
  });

  it('says whether it has seen a dashboard', () => {
    const one = chosen();
    const seen = ['home', 'tablet'].map((dashboard) => knowsDashboard(dashboard, one.storage));
    expect(seen).toEqual([true, false]);
  });

  it('does not grow with the edits', () => {
    const one = chosen();
    for (let i = 0; i < 200; i++) one.open('home', [{ ...CARD, title: `at ${i}` }]);
    expect(one.records()).toBe(1);
    expect(one.open('home', [{ ...CARD, title: 'at 199' }])).toEqual([PICKS]);
  });

  it('does not keep a card that stands nowhere and that nobody chose anything on', () => {
    const one = chosen([MONTH]);
    expect(one.records()).toBe(2);
    one.open('home', []);
    expect(one.records()).toBe(1);
  });

  const knows = (one: ReturnType<typeof device>, i: number) =>
    recall(configFingerprint(work(i)), one.storage)?.known;

  it('lets cards nobody chose on go first, then those not seen for longest', () => {
    const one = device();
    for (let i = 0; i < MAX_CARDS + 5; i++) {
      one.open(`d${i}`, [work(i)]);
      if (i < 10) one.choose(work(i), { days: 1 });
      one.wait(DAY);
    }
    expect(one.records()).toBe(MAX_CARDS);
    expect([0, 9, 10, 14, 15, 104].map((i) => knows(one, i))).toEqual(
      [true, true, false, false, true, true], // 15 is the first that fits beside the ten.
    );
  });

  it('keeps the choices of a dashboard with many cards when another one is opened', () => {
    const one = device();
    const many = Array.from({ length: 60 }, (_, i) => work(i));
    one.open('home', many);
    for (const card of many) one.choose(card, { days: 1 });
    for (let i = 100; i < 200; i++) one.open(`d${i}`, [work(i)]);
    expect(one.open('home', many)).toEqual(many.map(() => ({ days: 1 })));
  });

  it('does not read a card again whose record went for want of room', () => {
    const one = device();
    const [a, b] = [0, 100].map((from) => Array.from({ length: 60 }, (_, i) => work(from + i)));
    one.open('home', a);
    one.wait(1);
    one.open('tablet', b);
    expect(a.some((_, i) => !knows(one, i))).toBe(true);
    one.read();
    one.open('home', a);
    expect(one.read()).toEqual([]);
  });

  it('recognizes nobody on a dashboard where a card is gone that it has no record of', () => {
    const kitchen = { ...CARD, title: 'Kitchen' };
    const hall = { ...CARD, title: 'Hall', days_to_show: 9, height: '300px' };
    const edited = { ...kitchen, title: 'New' };
    const evicted = (gone: Config[]) => {
      const one = device();
      one.open('home', [kitchen, hall]);
      one.choose(hall, { view: 'year' });
      const text = one.text() as unknown as { cards: Record<string, unknown> };
      for (const card of gone) delete text.cards[configFingerprint(card)];
      one.storage.setItem(CARD_MEMORY_STORAGE_KEY, JSON.stringify(text));
      return one;
    };
    // Hall was moved elsewhere in the same absence, so it is the only past left to take.
    expect(evicted([kitchen]).open('home', [edited])).toEqual([{}]);
    expect(evicted([]).open('home', [{ ...hall, title: 'New' }])).toEqual([{ view: 'year' }]);
    // One that is still there says nothing about the others.
    expect(evicted([kitchen]).open('home', [kitchen, { ...hall, title: 'x' }])).toEqual([
      {},
      { view: 'year' },
    ]);
  });

  it('never lets the card go that is being chosen on', () => {
    const one = device();
    for (let i = 0; i < MAX_CARDS; i++) one.choose(work(i), { days: 1 });
    expect(one.choose(work(MAX_CARDS), { days: 2 })).toBe(true);
    expect(one.shows(work(MAX_CARDS))).toEqual({ days: 2 });
    expect(one.records()).toBe(MAX_CARDS);
  });

  it('remembers no more places than it may, those of the dashboard seen last above all', () => {
    const one = device();
    for (let i = 0; i < 30; i++) {
      one.open(`d${i}`, Array<Config>(10).fill(CARD));
      one.wait(1);
    }
    const { dashboards } = one.text() as unknown as {
      dashboards: Record<string, { cards: unknown[] }>;
    };
    expect(Object.values(dashboards).flatMap(({ cards }) => cards)).toHaveLength(MAX_PLACES);
    expect([knowsDashboard('d29', one.storage), knowsDashboard('d9', one.storage)]).toEqual([
      true,
      false,
    ]);
  });

  it('does not settle a dashboard with more cards than it could remember', () => {
    const one = device();
    one.open('home', Array<Config>(MAX_CARDS + 1).fill(CARD));
    expect(one.storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBeNull();
    expect(one.read()).toEqual([]);
  });

  it('keeps what a newer version added to what this one can read', () => {
    const one = chosen();
    const text = one.text() as unknown as {
      cards: Record<string, { choices: Record<string, object> }>;
      dashboards: Record<string, object>;
    };
    const [[key, record]] = Object.entries(text.cards);
    const newer = {
      ...text,
      more: 1,
      cards: {
        [key]: {
          ...record,
          more: 2,
          choices: { ...record.choices, view: { ...record.choices.view, more: 3 } },
        },
      },
      dashboards: { home: { ...text.dashboards.home, more: 4 } },
    };
    one.storage.setItem(CARD_MEMORY_STORAGE_KEY, JSON.stringify(newer));
    one.open('home', [{ ...CARD, title: 'x' }]);
    const after = one.text() as unknown as typeof newer;
    const [now] = Object.values(after.cards);
    expect([after.more, now.more, now.choices.view.more, after.dashboards.home.more]).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it('keeps a choice on a card its dashboard does not hold, and never pairs that card', () => {
    const one = device();
    one.choose(CARD, PICKS);
    expect(readChoices(configFingerprint(CARD), one.storage)).not.toEqual({});
    expect(one.open('home', [{ ...CARD, title: 'x' }])).toEqual([{}]);
  });

  it('leaves alone what a version with another way to write it wrote', () => {
    const one = device();
    const newer = JSON.stringify({ version: 2, cards: 'of another kind' });
    one.storage.setItem(CARD_MEMORY_STORAGE_KEY, newer);
    expect(one.open('home', [CARD])).toEqual([{}]);
    one.choose(CARD, PICKS);
    expect(one.reset(CARD)).toBe(false);
    expect(one.storage.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(newer);
  });

  it.each([
    ['no JSON', '{'],
    ['no object', '[]'],
    [
      'cards of the wrong kind',
      '{"version":1,"cards":[1],"dashboards":{"home":{"since":1,"seen":1,"cards":[["x","y"]]}}}',
    ],
    [
      'a record without choices',
      '{"version":1,"cards":{"x":{"seen":1}},"dashboards":{"home":{"since":1,"seen":1,"cards":[["x","y"]]}}}',
    ],
    [
      'choices of the wrong kind',
      '{"version":1,"cards":{"x":{"seen":1,"choices":{"view":1,"days":{"value":1,"against":2}}}},"dashboards":{"home":{"since":1,"seen":1,"cards":[["x","y"],3]}}}',
    ],
  ])('starts over from %s without an error', (_what, text) => {
    const one = device();
    one.storage.setItem(CARD_MEMORY_STORAGE_KEY, text);
    expect(readChoices('x', one.storage)).toEqual({});
    one.open('home', [CARD]);
    one.choose(CARD, PICKS);
    expect(one.open('home', [{ ...CARD, title: 'x' }])).toEqual([PICKS]);
  });

  it('remembers nothing, and says so, where the browser refuses', () => {
    const refuse = (): never => {
      throw new Error('SecurityError');
    };
    const full: ChoiceStorage = { getItem: () => null, setItem: refuse, removeItem: refuse };
    const blocked: ChoiceStorage = { getItem: refuse, setItem: refuse, removeItem: refuse };
    const read = () => ({ key: 'x', outline: outlineOf(CARD), author: authorOf(CARD) });
    const card = { written: 'x', read };
    for (const storage of [full, blocked, null]) {
      expect(settleDashboard({ path: 'home', since: 1 }, [card], storage)).toBe(false);
      expect(choose('x', { view: { value: 'year' } }, storage)).toBe(false);
      expect(readChoices('x', storage)).toEqual({});
    }
  });
});
