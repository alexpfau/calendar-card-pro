/**
 * Runs a built card and its `dialogs.js` once, in happy-dom: the card draws an event, fetches the
 * dialogs as a page does, and a press on the event opens its details. Then every other dialog is
 * opened from the control that opens it, and has to show what it is there for.
 *
 * Two files that shorten member names apart can give two members of one element the same name:
 * the dialogs extend Lit's element, which is in the card, and a dialog's `_x` that became a name of
 * Lit's own breaks it. Nothing but the built files shows that. So every dialog is made once and its
 * members are held against Lit's as well.
 *
 * And a countdown is read in several languages, whose words come partly from their own files.
 *
 * Usage: `node scripts/run-built-card.mjs <dist> <card file>`, by `check-bundle.mjs`. Prints what is
 * wrong, one problem to a line, and nothing where all is well.
 */

import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { Window } from 'happy-dom';

const [dist, cardFile] = process.argv.slice(2);
const tag = cardFile.replace(/\.js$/, '');
const TAGS = ['event-popover', 'day', 'search', 'date-picker', 'overlay', 'notice'].map(
  (e) => `${tag}-${e}`,
);
const EVENT = 'Piano lesson';

const problems = [];
const window = new Window({ url: 'http://localhost/' });
for (const key of Object.getOwnPropertyNames(window)) {
  if (!(key in globalThis) && /^[A-Za-z]/.test(key)) globalThis[key] = window[key];
}
Object.assign(globalThis, {
  window,
  document: window.document,
  customElements: window.customElements,
  localStorage: window.localStorage,
  Event: window.Event,
  CustomEvent: window.CustomEvent,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
});
// Nothing is laid out here, and a month is drawn as wide as it is said to be.
globalThis.ResizeObserver = window.ResizeObserver = class {
  constructor(tell) {
    this._tell = tell;
  }
  observe(target) {
    const size = [{ inlineSize: 900, blockSize: 700 }];
    const contentRect = { width: 900, height: 700, top: 0, left: 0 };
    const entry = { target, contentRect, borderBoxSize: size, contentBoxSize: size };
    setTimeout(() => this._tell([entry], this));
  }
  unobserve() {}
  disconnect() {}
};
// happy-dom throws where the focused element has been removed.
const focused = Object.getOwnPropertyDescriptor(window.ShadowRoot.prototype, 'activeElement').get;
Object.defineProperty(window.ShadowRoot.prototype, 'activeElement', {
  get() {
    try {
      return focused.call(this);
    } catch {
      return null;
    }
  },
});
const said = [];
for (const name of ['error', 'warn']) console[name] = (...all) => said.push(all.join(' '));
for (const name of ['log', 'info', 'groupCollapsed', 'group']) console[name] = () => {};
process.on('uncaughtException', (error) => said.push(error.stack));
process.on('unhandledRejection', (error) => said.push(error?.stack ?? String(error)));

/** Waits until something is so, or for five seconds. */
async function until(so) {
  for (let i = 0; i < 100; i += 1) {
    const found = await so();
    if (found) return found;
    await new Promise((go) => setTimeout(go, 50));
  }
  return undefined;
}

async function run() {
  await import(pathToFileURL(resolve(join(dist, cardFile))).href);
  const start = new Date();
  start.setHours(23, 0, 0, 0);
  // To the day's end, or the last half hour of it would find the event over and the card without it.
  const end = new Date(start.getTime() + 60 * 60_000);
  const hass = {
    // A calendar that takes new events, so the card has an Add button.
    states: { 'calendar.anna': { attributes: { supported_features: 1 } } },
    language: 'en',
    locale: { language: 'en', time_format: '24' },
    config: { time_zone: 'UTC' },
    themes: { darkMode: false },
    user: { id: 'u' },
    // More than a day of a month has room for.
    callApi: async () =>
      Array.from({ length: 9 }, (_, at) => ({
        summary: at === 0 ? EVENT : `Lesson ${at + 1}`,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
      })),
    callWS: () => Promise.reject({ code: 'unknown_command' }),
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      addEventListener() {},
      removeEventListener() {},
    },
  };
  document.addEventListener('show-dialog', async ({ detail }) => {
    await detail.dialogImport();
    const dialog = document.createElement(detail.dialogTag);
    dialog.hass = hass;
    document.body.append(dialog);
    await dialog.showDialog(detail.dialogParams);
  });
  const mount = (config) => {
    const card = document.createElement(tag);
    card.setConfig({ type: `custom:${tag}`, entities: ['calendar.anna'], ...config });
    card.hass = hass;
    document.body.append(card);
    return card;
  };
  const card = mount({ days_to_show: 2 });

  const row = await until(() =>
    [...card.shadowRoot.querySelectorAll('[role="button"]')].find((el) =>
      el.textContent.includes(EVENT),
    ),
  );
  if (!row) problems.push(`${cardFile} draws no event`);
  const defined = await until(() => TAGS.every((name) => customElements.get(name)));
  if (!defined) {
    problems.push(
      `${cardFile} did not fetch its dialogs once it had drawn: no ${TAGS.filter((name) => !customElements.get(name)).join(', ')}`,
    );
  }

  // Lit's own members, by the chain every element shares: from LitElement to HTMLElement.
  const chain = (object) => {
    const all = [];
    for (let at = Object.getPrototypeOf(object); at; at = Object.getPrototypeOf(at)) all.push(at);
    return all;
  };
  const cardChain = chain(card);
  const lit = cardChain.slice(1, cardChain.indexOf(window.HTMLElement.prototype));
  const litMethod = (name) =>
    lit.map((one) => Object.getOwnPropertyDescriptor(one, name)?.value).find((f) => f);
  const own = (element) => [element, ...chain(element).slice(0, chain(element).indexOf(lit[0]))];
  for (const name of TAGS.filter((each) => customElements.get(each))) {
    const dialog = document.createElement(name);
    if (!chain(dialog).includes(lit[0])) {
      problems.push(`${name} extends another Lit than the card's`);
      continue;
    }
    // Lit's published hooks have longer names than any it shortens.
    const taken = own(dialog)
      .flatMap((one) => Object.getOwnPropertyNames(one))
      .filter((member) => member.length < 4 && litMethod(member));
    if (taken.length > 0) problems.push(`${name} gives a member of its own Lit's name: ${taken}`);
  }

  const toolbar = { show: true, search: true, overlay: true };
  const month = mount({ view: 'month', toolbar, overlay: { view: 'month' } });
  const inMonth = (selector) => () => month.shadowRoot.querySelector(selector);
  const says = (root, ...words) => words.every((word) => root?.textContent.includes(word));
  /** Each dialog: what is pressed, what it has to show, and what is done in it first. */
  const openings = [
    ['event-popover', () => row, (dialog) => says(dialog, EVENT)],
    // The same dialog in its other form, with a field for the title and none of the event's words.
    [
      'event-popover',
      inMonth('.add-event-button'),
      (dialog) => dialog.querySelector('textarea.title') && !says(dialog, EVENT),
    ],
    ['day', inMonth('.month-more'), (dialog) => says(dialog, EVENT, 'Lesson 9')],
    ['date-picker', inMonth('.toolbar-month-button'), (dialog) => says(dialog, '1', '15', '28')],
    [
      'search',
      inMonth('.search-button'),
      (dialog) => says(dialog, 'Lesson 7') && !says(dialog, EVENT),
      (dialog) => {
        const field = dialog.querySelector('input');
        field.value = 'Lesson 7';
        field.dispatchEvent(new window.Event('input', { bubbles: true, composed: true }));
      },
    ],
    [
      'overlay',
      inMonth('.overlay-button'),
      (dialog) => says(dialog.querySelector(tag)?.shadowRoot, EVENT),
    ],
  ];
  for (const [name, opener, shows, first] of openings) {
    const control = await until(opener);
    if (!control) {
      problems.push(`${cardFile} draws nothing that opens ${tag}-${name}`);
      continue;
    }
    control.click();
    const find = () => {
      const host = document.body.querySelector(`${tag}-${name}`);
      return host?.shadowRoot?.querySelector('dialog[open]');
    };
    const dialog = await until(find);
    if (!dialog) problems.push(`a press on ${control.className} opens no ${tag}-${name}`);
    else {
      first?.(dialog);
      if (!(await until(() => shows(find()))))
        problems.push(`${tag}-${name} opens from ${control.className} without its content`);
    }
    document.body.querySelector(`${tag}-${name}`)?.remove();
  }
}

/**
 * A countdown in several languages, whose words Day.js brings: English from the card itself, also for
 * a language the card doesn't speak, and every other from the language's own file.
 */
async function countDown() {
  const start = new Date();
  start.setDate(start.getDate() + 3);
  start.setHours(0, 0, 0, 0);
  const day = (at) =>
    `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  for (const [language, words] of [
    ['en', 'in 3 days'],
    ['en-GB', 'in 3 days'],
    ['cy', 'in 3 days'],
    ['de', 'in 3 Tagen'],
    ['pl', 'za 3 dni'],
    ['sr', 'за 3 дана'],
    ['sr-Latn', 'za 3 dana'],
  ]) {
    const card = document.createElement(tag);
    card.setConfig({
      type: `custom:${tag}`,
      entities: ['calendar.anna'],
      days_to_show: 7,
      show_countdown: true,
      show_countdown_allday: true,
    });
    card.hass = {
      states: { 'calendar.anna': { attributes: {} } },
      language,
      locale: { language, time_format: '24' },
      config: { time_zone: 'UTC' },
      callApi: async () => [
        { summary: EVENT, start: { date: day(start) }, end: { date: day(end) } },
      ],
      callWS: () => Promise.reject({ code: 'unknown_command' }),
      connection: {
        subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
        addEventListener() {},
        removeEventListener() {},
      },
    };
    document.body.append(card);
    const drawn = () => card.shadowRoot?.textContent.replace(/[\u2066-\u2069]/g, '') ?? '';
    await until(() => drawn().includes(EVENT));
    if (!drawn().includes(words)) {
      const got = drawn().replace(/\s+/g, ' ').trim().slice(-120);
      problems.push(`${cardFile} in ${language} does not count down as "${words}": ${got}`);
    }
    card.remove();
  }
}

/** A card that somebody asked for warnings has the editor's file say what its configuration gets wrong. */
async function reports() {
  const card = document.createElement(tag);
  globalThis.calendarCardProLogLevel = 1;
  card.setConfig({ type: `custom:${tag}`, entities: ['calendar.anna'], view: 'nowhere' });
  card.hass = {
    states: { 'calendar.anna': { attributes: {} } },
    language: 'en',
    locale: { language: 'en', time_format: '24' },
    config: { time_zone: 'UTC' },
    callApi: async () => [],
    callWS: () => Promise.reject({ code: 'unknown_command' }),
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      addEventListener() {},
      removeEventListener() {},
    },
  };
  document.body.append(card);
  const says = () => said.some((line) => line.includes('Ignoring "view: "nowhere""'));
  if (!(await until(says)))
    problems.push(`${cardFile} does not have the editor's file report a wrong view when asked to`);
  delete globalThis.calendarCardProLogLevel;
}

await run()
  .then(countDown)
  .then(reports)
  .catch((error) => problems.push(`breaks: ${error?.stack ?? error}`));
for (const line of problems)
  process.stdout.write(
    `${line}${said.length ? `. It said: ${said.slice(0, 3).join(' | ').slice(0, 600)}` : ''}\n`,
  );
process.exit(0);
