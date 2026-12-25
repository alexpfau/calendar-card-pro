/**
 * Runs a built card and its `dialogs.js` once, in happy-dom: the card draws an event, fetches the
 * dialogs as a page does, and a press on the event opens its details.
 *
 * Two files that shorten member names apart can give two members of one element the same name:
 * the dialogs extend Lit's element, which is in the card, and a dialog's `_x` that became a name of
 * Lit's own breaks it. Nothing but the built files shows that. So every dialog is made once and its
 * members are held against Lit's as well.
 *
 * Usage: `node scripts/run-built-card.mjs <dist> <card file>`, by `check-bundle.mjs`. Prints what is
 * wrong, one problem to a line, and nothing where all is well.
 */

import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { Window } from 'happy-dom';

const [dist, cardFile] = process.argv.slice(2);
const tag = cardFile.replace(/\.js$/, '');
const TAGS = ['event-popover', 'day', 'search', 'date-picker', 'overlay'].map((e) => `${tag}-${e}`);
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
  const end = new Date(start.getTime() + 30 * 60_000);
  const hass = {
    states: {},
    language: 'en',
    locale: { language: 'en', time_format: '24' },
    config: { time_zone: 'UTC' },
    themes: { darkMode: false },
    user: { id: 'u' },
    callApi: async () => [
      {
        summary: EVENT,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
      },
    ],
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
  const card = document.createElement(tag);
  card.setConfig({ type: `custom:${tag}`, entities: ['calendar.anna'], days_to_show: 2 });
  card.hass = hass;
  document.body.append(card);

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

  row?.click();
  const open = await until(() =>
    document.body
      .querySelector(TAGS[0])
      ?.shadowRoot?.querySelector('dialog')
      ?.textContent.includes(EVENT),
  );
  if (!open) problems.push(`a press on an event opens no details in ${cardFile}`);
}

await run().catch((error) => problems.push(`breaks: ${error?.stack ?? error}`));
for (const line of problems)
  process.stdout.write(
    `${line}${said.length ? `. It said: ${said.slice(0, 3).join(' | ').slice(0, 600)}` : ''}\n`,
  );
process.exit(0);
