/**
 * The card host's `updated()` lifecycle hook and the two helpers it drives.
 *
 * A mutation sweep over this region broke 19 of 22 behaviors with the entire
 * suite green. The three that were caught were caught for a reason worth
 * recording: `hide_when_empty`'s only existing test calls `_applyVisibility()`
 * **directly** (`tests/off-value-guards.test.ts:196`), so the gate's own logic
 * was pinned while the fact that anything ever calls it was not. Deleting the
 * call site left every test passing. That is the same leaf-covered/wiring-bare
 * shape the ResizeObserver work found, and it is why these tests drive the real
 * lifecycle — `setConfig`, `hass`, `appendChild` — rather than invoking the
 * private helpers.
 *
 * What that left free: a card that re-fetched the whole calendar on every state
 * change in the house, a language that never followed a config edit, weather
 * setup that never re-ran when the entity changed, a title template that stayed
 * subscribed after being removed, a stale rendered title left on screen, a
 * transport error blanking a good title, and the `card-visibility-changed`
 * event — which Home Assistant's own conditional/section machinery listens for
 * — free to stop bubbling, stop crossing the shadow boundary, report the
 * inverse of what happened, or not fire at all.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { templateConnection } from './helpers/template-connection';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: unknown;
  preview: boolean;
  editMode: boolean;
  isInitialLoad: boolean;
  renderedTitle?: string;
  render(): unknown;
  updateEvents(mode?: string | boolean): Promise<void>;
  updateComplete: Promise<boolean>;
  _language: string;
  _failedEntities: string[];
  _syncTemplateValues(): void;
  _scheduleWeatherSetup(): void;
  _applyVisibility(): void;
}

const HASS = { states: {}, locale: { language: 'en' }, connection: {} };

function make(config: Record<string, unknown> = {}): CardUnderTest {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ entities: ['calendar.personal'], ...config });
  return card;
}

/** Mount and let the first `updated()` pass settle. */
async function mount(card: CardUnderTest, hass: unknown = HASS): Promise<void> {
  card.isInitialLoad = false;
  document.body.appendChild(card);
  card.hass = hass;
  await card.updateComplete;
}

beforeEach(() => {
  // A fresh cache per test; see `memory-storage.ts`.
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('updated(): fetch, language and weather re-wiring', () => {
  it('loads once when hass arrives after attach, not on every later hass', async () => {
    const card = make();
    card.isInitialLoad = false;
    const updateEvents = vi.spyOn(card, 'updateEvents').mockResolvedValue(undefined);
    document.body.appendChild(card);
    // The attach itself runs the appear load, which finds no `hass` and stays pending.
    updateEvents.mockClear();

    card.hass = HASS;
    await card.updateComplete;
    const afterFirst = updateEvents.mock.calls.filter((c) => c[0] === 'navigate').length;

    // Changes to the card's own calendar, so each one reaches `updated()`: a change elsewhere
    // in the house is skipped before it (`shouldUpdate`) and would pin nothing here.
    card.hass = { ...HASS, states: { 'calendar.personal': { state: 'on' } } };
    await card.updateComplete;
    card.hass = { ...HASS, states: { 'calendar.personal': { state: 'off' } } };
    await card.updateComplete;

    // Positive control: the first hass really does run the pending appear load.
    expect(afterFirst).toBe(1);
    // Home Assistant replaces `hass` on every state change in the house. Without
    // the `!changedProps.get('hass')` guard each one re-fetches every calendar.
    expect(updateEvents.mock.calls).toHaveLength(1);
  });

  it('re-derives the language when only the config language changes', async () => {
    const card = make({ language: 'de' });
    await mount(card);
    expect(card._language).toBe('de');

    card.setConfig({ entities: ['calendar.personal'], language: 'fr' });
    await card.updateComplete;

    expect(card._language).toBe('fr');
  });

  it('re-runs weather setup when the weather config changes without hass changing', async () => {
    const card = make({ weather: { entity: 'weather.home', position: 'date' } });
    await mount(card);

    const schedule = vi.spyOn(card, '_scheduleWeatherSetup');
    card.setConfig({
      entities: ['calendar.personal'],
      weather: { entity: 'weather.home', position: 'event' },
    });
    await card.updateComplete;

    expect(schedule).toHaveBeenCalled();
  });

  it('drives the visibility gate from the lifecycle, not only when called directly', async () => {
    const card = make({ hide_when_empty: true });
    await mount(card);

    // Never calls `_applyVisibility()` — that the lifecycle calls it is the point.
    expect(card.hidden).toBe(true);

    // Positive control: the same lifecycle leaves a card visible at the default.
    const visible = make({ hide_when_empty: false });
    await mount(visible);
    expect(visible.hidden).toBe(false);
  });
});

describe('updated(): title template subscription lifecycle', () => {
  const title = '{{ states("sensor.anna") }}';

  async function mountedTitle() {
    const net = templateConnection();
    const hass = { ...HASS, connection: net.connection };
    const card = make({ title });
    await mount(card, hass);
    expect(net.requests.map((request) => request.template)).toEqual([title]);
    return { card, hass, net };
  }

  it('debounces a title edit and keeps the previous text until the new template answers', async () => {
    vi.useFakeTimers();
    const { card, net } = await mountedTitle();
    net.requests[0].push({ result: 'Rendered' });
    await card.updateComplete;
    const next = '{{ states("sensor.ben") }}';
    card.setConfig({ entities: ['calendar.personal'], title: next });
    await card.updateComplete;
    await vi.advanceTimersByTimeAsync(299);
    expect(net.requests).toHaveLength(1);
    expect(net.requests[0].close).toHaveBeenCalledOnce();
    expect(card.renderedTitle).toBe('Rendered');
    await vi.advanceTimersByTimeAsync(1);
    expect(net.requests.map((request) => request.template)).toEqual([title, next]);
    net.requests[1].push({ result: 'Changed' });
    await card.updateComplete;
    expect(card.renderedTitle).toBe('Changed');
  });

  it('keeps the subscription in step when the connection changes', async () => {
    vi.useFakeTimers();
    const { card, net } = await mountedTitle();
    const next = templateConnection();
    card.hass = { ...HASS, connection: next.connection };
    await card.updateComplete;
    await vi.advanceTimersByTimeAsync(300);
    expect(net.requests[0].close).toHaveBeenCalledOnce();
    expect(next.requests.map((request) => request.template)).toEqual([title]);
  });

  it('leaves the subscription alone when only another entity changed', async () => {
    const { card, hass, net } = await mountedTitle();
    const rendered = vi.spyOn(card, 'render');
    card.hass = { ...hass, states: { 'light.anna': { state: 'on' } } };
    await card.updateComplete;
    expect(net.requests).toHaveLength(1);
    expect(net.requests[0].close).not.toHaveBeenCalled();
    expect(rendered).not.toHaveBeenCalled();
  });

  it('destroys the subscription and clears the rendered title when the template goes away', async () => {
    const { card, net } = await mountedTitle();
    net.requests[0].push({ result: 'Rendered' });
    await card.updateComplete;
    // Control: the rendered title really was in place before the config edit.
    expect(card.renderedTitle).toBe('Rendered');

    card.setConfig({ entities: ['calendar.personal'], title: 'Plain title' });
    await card.updateComplete;

    await vi.waitFor(() => expect(net.requests[0].close).toHaveBeenCalledOnce());
    // A stale rendered title would keep drawing the old template's output under
    // a title the user has since replaced with literal text.
    expect(card.renderedTitle).toBeUndefined();
  });

  it('starts fresh after adopting a literal title while detached', async () => {
    const { card, net } = await mountedTitle();
    net.requests[0].push({ result: 'Previous' });
    await card.updateComplete;
    card.remove();
    card.setConfig({ entities: ['calendar.personal'], title: 'Plain title' });
    document.body.append(card);
    await card.updateComplete;
    expect(card.renderedTitle).toBeUndefined();

    const next = '{{ "Next" }}';
    card.setConfig({ entities: ['calendar.personal'], title: next });
    await card.updateComplete;
    expect(net.requests.map((request) => request.template)).toEqual([title, next]);
    expect(card.renderedTitle).toBeUndefined();
  });

  it('keeps an already rendered title when the subscription reports an error', async () => {
    const { card, net } = await mountedTitle();
    net.requests[0].push({ result: 'Rendered' });
    await card.updateComplete;

    net.requests[0].push({ error: 'Could not render', level: 'ERROR' });
    await card.updateComplete;

    expect(card.renderedTitle).toBe('Rendered');
  });

  it('uses the held result when the title adopts an already subscribed color template', async () => {
    const { card, net } = await mountedTitle();
    const color = '{{ "purple" }}';
    const entities = [
      { entity: 'calendar.personal', accent_color: title, label_icon_color: color },
    ];
    card.setConfig({ entities, title });
    await card.updateComplete;
    await vi.waitFor(() => expect(net.requests).toHaveLength(2));
    net.requests[0].push({ result: 'Previous' });
    net.requests[1].push({ result: 'purple' });
    await card.updateComplete;
    expect(card.renderedTitle).toBe('Previous');

    card.setConfig({ entities, title: color });
    await card.updateComplete;
    expect(card.renderedTitle).toBe('purple');
    expect(net.requests).toHaveLength(2);
  });

  it('falls back to an empty title when the first render itself errors', async () => {
    const { card, net } = await mountedTitle();
    net.requests[0].push({ error: 'Could not render', level: 'ERROR' });
    await card.updateComplete;

    expect(card.renderedTitle).toBe('');
  });

  it('does not recreate the subscription when sync runs after disconnect', async () => {
    const { card, net } = await mountedTitle();
    card.remove();
    // Same shape as the now-line timer leak: disconnect tears the resource down,
    // then a late updated() path would otherwise re-arm it on a detached card.
    card._syncTemplateValues();
    await vi.waitFor(() => expect(net.requests[0].close).toHaveBeenCalledOnce());
    expect(net.requests).toHaveLength(1);
  });
});

describe('_applyVisibility(): gate conditions', () => {
  function visibilityCard(config: Record<string, unknown> = {}): CardUnderTest {
    const card = make({ hide_when_empty: true, ...config });
    card.isInitialLoad = false;
    card.hass = HASS;
    return card;
  }

  it('hides an empty card, and only when the option is on', () => {
    const on = visibilityCard();
    on._applyVisibility();
    expect(on.hidden).toBe(true);

    const off = visibilityCard({ hide_when_empty: false });
    off._applyVisibility();
    expect(off.hidden).toBe(false);
  });

  it('stays visible in the card picker preview', () => {
    const card = visibilityCard();
    card.preview = true;
    card._applyVisibility();
    expect(card.hidden).toBe(false);
  });

  it('stays visible while the dashboard is in edit mode', () => {
    const card = visibilityCard();
    card.editMode = true;
    card._applyVisibility();
    expect(card.hidden).toBe(false);
  });

  it('stays visible when the card is in an error state', () => {
    const card = visibilityCard();
    // `setConfig` replaces the whole config, so the option under test has to be
    // restated here — dropping it makes this case pass for the wrong reason.
    card.setConfig({ entities: [], hide_when_empty: true });
    card._applyVisibility();
    expect(card.hidden).toBe(false);
  });

  it('stays visible when the last fetch failed', () => {
    const card = visibilityCard();
    card._failedEntities = ['calendar.test'];
    card._applyVisibility();
    expect(card.hidden).toBe(false);
  });

  it('sets and clears the inline display style with the hidden flag', () => {
    const card = visibilityCard();
    card._applyVisibility();
    expect(card.style.display).toBe('none');

    card.preview = true;
    card._applyVisibility();
    expect(card.style.display).toBe('');
  });
});

describe('_applyVisibility(): card-visibility-changed event', () => {
  function listen(card: CardUnderTest): CustomEvent<{ value: boolean }>[] {
    const seen: CustomEvent<{ value: boolean }>[] = [];
    card.addEventListener('card-visibility-changed', (e) =>
      seen.push(e as CustomEvent<{ value: boolean }>),
    );
    return seen;
  }

  it('announces the new visibility, and reports it the right way round', () => {
    const card = make({ hide_when_empty: true });
    card.isInitialLoad = false;
    card.hass = HASS;
    const seen = listen(card);

    card._applyVisibility();
    expect(seen).toHaveLength(1);
    // `value` is whether the card is *visible*, not whether it is hidden.
    expect(seen[0].detail.value).toBe(false);

    card.preview = true;
    card._applyVisibility();
    expect(seen).toHaveLength(2);
    expect(seen[1].detail.value).toBe(true);
  });

  it('only announces an actual change', () => {
    const card = make({ hide_when_empty: true });
    card.isInitialLoad = false;
    card.hass = HASS;
    const seen = listen(card);

    card._applyVisibility();
    card._applyVisibility();
    card._applyVisibility();

    // Home Assistant re-lays out the surrounding section on each of these.
    expect(seen).toHaveLength(1);
  });

  it('escapes the card so a host layout can act on it', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const card = make({ hide_when_empty: true });
    card.isInitialLoad = false;
    card.hass = HASS;
    host.appendChild(card);
    // Connecting starts a fetch that fails against the empty `states` map, and a
    // fetch error legitimately suppresses hiding. Pin both inputs so this test
    // measures event propagation rather than fetch timing.
    card._failedEntities = [];
    card.hidden = false;

    const seen: CustomEvent<{ value: boolean }>[] = [];
    document.body.addEventListener('card-visibility-changed', (e) =>
      seen.push(e as CustomEvent<{ value: boolean }>),
    );

    card._applyVisibility();

    // Reaching an ancestor at all requires bubbles; HA's own cards sit inside
    // shadow roots, which additionally requires composed.
    expect(seen).toHaveLength(1);
    expect(seen[0].bubbles).toBe(true);
    expect(seen[0].composed).toBe(true);
  });
});
