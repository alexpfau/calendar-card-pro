/**
 * The changes v8.0 makes on purpose, by number: what an answer may differ in from v7.3's, and to
 * what exactly. A comparison takes none of them unless it is given their numbers.
 *
 * Each rule sees every point the comparison compares. It returns the one value v8.0 is to give
 * there, or `undefined` where it has nothing to say. A difference is explained only by that value:
 * another one is a fault like any other, and v7.3's own answer in its place is counted as not
 * applied. Add a rule when the change it names is built, never to silence a difference.
 *
 * A point is `{ where, what, layout, option, was, now }`; see `comparison.mjs`. The context is
 * `{ raw, profiles, was, oracle }`: the card as written and in v7.3's profile shape, everything v7.3
 * answers for it, and the frozen reader.
 */

const isBlock = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isOne = (value) => Number(value) === 1;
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
  35: {
    title: 'Full Size set to one day opens in Day, and only there is it one day',
    expects({ where, what, layout, option }, context) {
      if (where !== 'full' || what !== 'option' || option !== 'days_to_show') return undefined;
      const { overlay } = context.profiles;
      if (!BLOCK[layout] || layout === 'month') return undefined;
      if (!has(overlay, option) || !isOne(overlay[option])) return undefined;
      // A view's own count in `overlay` stays; the one written for all is the opening view's.
      if (has(overlay[BLOCK[layout]], option)) return undefined;
      const { start } = context.was.full;
      return layout === start ? 1 : context.was.card.options[layout][option];
    },
  },
  E2: {
    title: 'A view only v8 has counts in any card (migration-matrix §2)',
    expects({ where, what, was }, context) {
      const view = NEW_VIEWS[own(where, context).view];
      if (view === undefined) return undefined;
      if (what === 'start' || what === 'back') return view;
      if (what === 'offers') return withView(was, view);
      return undefined;
    },
  },
  E4: {
    title: 'overlay.config_version is ignored',
    expects: ({ where, what }) => (where === 'full' && what === 'newer' ? false : undefined),
  },
};
