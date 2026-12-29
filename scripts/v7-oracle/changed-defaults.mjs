/**
 * The changes v8.0 makes on purpose, by number: what an answer may differ in from v7.3's, and to
 * what exactly. A comparison takes none of them unless it is given their numbers.
 *
 * Each rule sees every point the comparison compares. It returns the one value v8.0 is to give
 * there, `null` for none, or `undefined` where the rule has nothing to say. A difference is explained only by that value:
 * another one is a fault like any other. v7.3's own answer in its place is counted as not applied,
 * and is a fault too where the comparison is strict. Add a rule when the change it names is built, never to silence a difference.
 *
 * A point is `{ where, what, layout, option, was, now }`; see `comparison.mjs`. The context is
 * `{ raw, profiles, was, oracle }`: the card as written and in v7.3's profile shape, everything v7.3
 * answers for it, and the frozen reader.
 */

const isBlock = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const has = (block, key) => isBlock(block) && Object.prototype.hasOwnProperty.call(block, key);

/** The block a layout's own options stand in, in v7's words. */
const BLOCK = { list: 'list', column: 'column', grid: 'time_grid', month: 'month' };

/** The configuration a surface's own lines stand in. */
const own = (where, { profiles }) =>
  where === 'card' ? profiles : isBlock(profiles.overlay) ? profiles.overlay : {};

const ORDER = ['list', 'column', 'grid', 'month', 'year', 'todos'];
const withView = (views, view) => ORDER.filter((each) => each === view || views.includes(each));

/** A view only v8 has, in v7's words: Agenda opens in List, Time Grid is Grid. */
const NEW_VIEWS = { agenda: 'list', time_grid: 'grid', year: 'year' };

const DAY_TAP = 'day_tap_action';

/** A surface's own line for a day's tap, or undefined; `overlay` there is no line at all (S7). */
const dayTapLine = (block) =>
  has(block, DAY_TAP) && block[DAY_TAP]?.action !== 'overlay' ? block[DAY_TAP] : undefined;

/** Whether v7.3 runs a card's own day tap at full size too, rather than what it assumes there. */
const runsAtFullSize = (line, { oracle }) =>
  line?.action === 'add-event' ||
  (line !== undefined &&
    oracle.read({ [DAY_TAP]: line }).full.card[DAY_TAP]?.action !== 'add-event');

/** Whether a width is none, as the card judges it (`src/config/view.ts`); `tests/v7-oracle.test.ts` compares the two. */
export function isZeroLength(value) {
  const match = /^([-+]?(?:\d*\.)?\d+)[a-z%]*$/i.exec(String(value).trim());
  return match !== null && Number.parseFloat(match[1]) === 0;
}

export const CHANGED_DEFAULTS = {
  2: {
    title: 'Year is offered where the author wrote no list of layouts',
    expects({ where, what, was }, context) {
      if (what !== 'offers' && what !== 'switcher') return undefined;
      const { toolbar } = own(where, context);
      if (isBlock(toolbar) && Array.isArray(toolbar.view_switcher_layouts)) return undefined;
      // A switcher that is not drawn draws no Year either.
      return was.length > 0 ? withView(was, 'year') : undefined;
    },
  },
  9: {
    title: 'A pressed day opens where the author wrote nothing for it',
    expects({ where, what, option }, context) {
      if (where !== 'card' || what !== 'card' || option !== DAY_TAP) return undefined;
      return dayTapLine(context.raw) === undefined ? { action: 'open-day' } : undefined;
    },
  },
  10: {
    title: 'Grid’s lanes are at least 56 px wide where v7.3 draws none',
    expects({ where, what, layout, option }, context) {
      if (what !== 'option' || layout !== 'grid' || option !== 'min_lane_width') return undefined;
      // A Grid that draws lanes keeps v7's 40 px, and so does a line for the width the card can use,
      // or the 40 px written over one where a nearer line is none.
      if (context.was[where].options.grid.lanes === true) return undefined;
      const usable = (line) => context.oracle.validNumber(line, Number.MIN_VALUE) !== undefined;
      const inGrid = (block) => block?.[BLOCK.grid]?.[option];
      const forAll = (block) => block?.[option];
      const { overlay, ...card } = context.profiles;
      // A width in quotes is none to v7 and one to v8, so 40 px are written for the card's Grid.
      const isKept = typeof forAll(card) === 'string' && usable(forAll(card));
      const written = [inGrid, forAll].some((read) => {
        const own = where === 'full' ? read(overlay) : undefined;
        // `null` in `overlay` takes the card's line in the same place away.
        return own !== null && (usable(own) || usable(read(card)) || (read === inGrid && isKept));
      });
      return written ? undefined : 56;
    },
  },
  14: {
    title: 'A pressed day opens at full size too, where it added an event unasked',
    expects({ where, what, option }, context) {
      if (where !== 'full' || what !== 'card' || option !== DAY_TAP) return undefined;
      if (dayTapLine(context.raw.overlay) !== undefined) return undefined;
      if (runsAtFullSize(dayTapLine(context.raw), context)) return undefined;
      return { action: 'open-day' };
    },
  },
  35: {
    title: 'Full Size set to one day opens in Day, and only there is it one day',
    expects({ where, what, layout, option }, context) {
      const isOne = (value) => context.oracle.validNumber(value, 1) === 1;
      if (where !== 'full' || what !== 'option' || option !== 'days_to_show') return undefined;
      const { overlay } = context.profiles;
      if (!BLOCK[layout] || layout === 'month') return undefined;
      if (!has(overlay, option) || !isOne(overlay[option])) return undefined;
      // A view's own count in `overlay` stays; the one written for all is the opening view's.
      if (has(overlay[BLOCK[layout]], option)) return undefined;
      // The layout under To-dos, on a card of lists alone.
      return layout === context.was.full.back ? 1 : context.was.card.options[layout][option];
    },
  },
  1036: {
    title:
      'A month’s name stands over its first day in Agenda where nobody wrote anything for it, in gray with a hairline',
    expects({ where, what, layout, option }, context) {
      const LABEL = 'month_separator_label';
      const WIDTH = 'month_separator_width';
      const COLOR = 'month_separator_color';
      const NAME = 'month_separator_label_color';
      if (what !== 'option') return undefined;
      const { overlay, ...card } = context.profiles;
      const surfaces = where === 'full' ? [overlay, card] : [card];
      const says = (key) =>
        surfaces.some((block) => [block?.list, block].some((lines) => has(lines, key)));
      // Whoever said anything about the rule between two months, or the name on it, keeps what he has.
      if (option === LABEL) return says(LABEL) || says(WIDTH) ? undefined : true;
      if (layout !== 'list' || ![WIDTH, COLOR, NAME].includes(option)) return undefined;
      const was = context.was[where].options.list;
      // `null` is no line of anybody's, whatever stands behind it.
      const nearest = (key) =>
        [...surfaces.map((block) => block?.list), ...surfaces].find((lines) => has(lines, key))?.[
          key
        ];
      const wrote = (key) => nearest(key) != null && was[key] != null;
      if (option === WIDTH) {
        const isNamed = says(LABEL) ? was[LABEL] === true : !says(WIDTH);
        return isNamed && !wrote(WIDTH) ? '1px' : undefined;
      }
      // A line somebody wrote keeps v7's colors, its own the name's too, at full size as well where
      // that takes the line or the name away. An empty color drew the text's.
      const isRuled = (options) =>
        says(WIDTH) && options[WIDTH] != null && !isZeroLength(options[WIDTH]);
      const ruled = [was, context.was.card.options.list].filter(isRuled);
      const inkOf = (options) => options[COLOR] ?? 'var(--primary-text-color)';
      if (option === NAME) {
        const named = ruled.find((options) => options[LABEL] === true);
        if (named && !nearest(NAME)) return inkOf(named);
        return wrote(NAME) ? undefined : 'var(--secondary-text-color)';
      }
      if (wrote(COLOR)) return undefined;
      if (isRuled(was)) return was[COLOR] == null ? inkOf(was) : undefined;
      // Without a line at full size the card's color stands there, unless full size empties it.
      if (ruled.length > 0 && nearest(COLOR) !== null) return undefined;
      const isEmpty = ruled.length > 0 && ruled[0][COLOR] == null && !has(overlay?.list, COLOR);
      return isEmpty ? inkOf(ruled[0]) : 'var(--divider-color)';
    },
  },
  E2: {
    title: 'A view only v8 has counts in any card',
    expects({ where, what, was }, context) {
      const view = NEW_VIEWS[own(where, context).view];
      if (view === undefined) return undefined;
      if (what === 'start' || what === 'back') return view;
      if (what === 'offers') return withView(was, view);
      return undefined;
    },
  },
  S7: {
    title: 'day_tap_action: overlay, which runs nothing since v7.2.0, is dropped',
    expects({ where, what, option }, context) {
      const key = 'day_tap_action';
      if (what !== 'card' || option !== key || own(where, context)[key]?.action !== 'overlay') {
        return undefined;
      }
      // What v7.3 answers without the line: nothing on the card, and full size takes the card's
      // own, or what it assumes on any card.
      const without = (block) => {
        const kept = { ...block };
        if (kept[key]?.action === 'overlay') delete kept[key];
        return kept;
      };
      const raw = without(context.raw);
      if (isBlock(raw.overlay)) raw.overlay = without(raw.overlay);
      return context.oracle.read(raw)[where].card[key] ?? null;
    },
  },
  E4: {
    // Full size then answers as it would without the line, which the comparison holds it to.
    title: 'overlay.config_version is ignored',
    expects: ({ where, what }) => (where === 'full' && what === 'newer' ? false : undefined),
  },
};
