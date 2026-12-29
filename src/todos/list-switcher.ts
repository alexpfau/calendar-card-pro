/**
 * The sidebar's List Switcher (`todos.sidebar_list_switcher`, backlog item 904): over Lists mode's
 * blocks, All, then an avatar for each block, a list's or a profile's. A press on one shows that
 * block alone, every to-do in it, and a second press, or All, every block again. Drawn only where
 * there are two blocks or more to choose between.
 *
 * Each avatar follows the block's header: its profile's avatar, unless the header draws none or
 * other blocks of the same profile would repeat it, when the list's own label or its initials stand
 * in. Its number counts the open to-dos as the header does and stands beside its name, as Today's
 * does in its tab; the overdue dot stands on the avatar, as on ◧, where any is overdue (backlog item
 * 1039). Both gray out with it. The row scrolls as the calendar filter's chips do (`TodoKit.strip`).
 */

import type { TemplateResult } from 'lit';

import { type AvatarData, graphemes, renderAvatar } from './avatar';
import { ICON_ALL } from './icons';
import { listAvatarData } from './list-avatar';
import type { ListModel } from './model';
import { groupsOf, profileInk } from './profile-groups';
import type { Session } from './session';
import { type SidebarBlock, profileTotals } from './sidebar-model';
import { countText } from './text';
import type { ChipStrip } from '../rendering/chip-strip';

/** The class of each choice in the row, which its strip scrolls by. */
export const SWITCHER_ITEM = 'todo-sb-choice';

/** How far a choice brought into view stays from the row's edge: past its fade. */
const REVEAL_MARGIN = 20;

/** One block the switcher can show alone. */
export interface SwitcherItem {
  /** The block's key. */
  readonly key: string;
  readonly name: string;
  readonly color?: string;
  readonly avatar?: AvatarData;
  /** Its open to-dos, and the overdue ones among them. */
  readonly count: number;
  readonly overdue: number;
  /** Whether the count leaves out a list still loading or failed: "12+". */
  readonly partial: boolean;
  /** The lists it shows. */
  readonly lists: readonly ListModel[];
}

/**
 * A list's own avatar, where its profile's does not lead it or would not tell it apart: its label
 * where that is a picture, an icon, an emoji or a letter or two, else its initials.
 *
 * @param session - The session
 * @param list - The list
 * @returns The avatar
 */
function ownAvatar(session: Session, list: ListModel): AvatarData | undefined {
  const written = list.label?.label;
  const first = Array.isArray(written) ? written.find((part) => typeof part === 'string') : written;
  const resolve = (avatar?: string) =>
    session.kit.avatarShape(
      {
        name: list.name,
        color: list.color,
        iconSource: list.labelFrom ?? list.id,
        ...(avatar !== undefined && { avatar }),
      },
      session.host.hass(),
      session.host.language(),
    );
  return resolve(typeof first === 'string' ? first : undefined) ?? resolve();
}

/**
 * What the switcher offers, a choice per block Lists mode draws under All.
 *
 * @param session - The session
 * @param blocks - The blocks, in order
 * @returns The choices
 */
export function switcherItems(session: Session, blocks: readonly SidebarBlock[]): SwitcherItem[] {
  const { ownerOf } = groupsOf(session);
  const blocksOf = new Map<string, number>();
  for (const { list } of blocks) {
    const owner = list && ownerOf.get(list.id)?.id;
    if (owner !== undefined) blocksOf.set(owner, (blocksOf.get(owner) ?? 0) + 1);
  }
  return blocks.map(({ key, list, profile, lists }) => {
    const members = lists ?? [list!];
    const totals = { ...profileTotals(members), lists: members, key };
    if (profile) {
      const color = profileInk(profile);
      return {
        ...totals,
        name: profile.name,
        color,
        avatar:
          profile.avatar ??
          session.kit.avatarShape(
            { name: profile.name, ...(color !== undefined && { color }) },
            session.host.hass(),
            session.host.language(),
          ),
      };
    }
    const owner = ownerOf.get(list!.id)?.id;
    const alone = owner === undefined || blocksOf.get(owner) === 1;
    return {
      ...totals,
      name: list!.name,
      color: list!.color,
      avatar:
        (alone && listAvatarData(session, list!.id, undefined, true)?.data) ||
        ownAvatar(session, list!),
    };
  });
}

/**
 * The number beside a choice's name, "12+" while its count is open.
 *
 * @param item - The choice
 * @returns The number, or nothing where none is drawn
 */
function numberOf({ count, partial }: SwitcherItem): string {
  return partial ? `${count}+` : count ? `${count}` : '';
}

/**
 * What the row's widths follow from: which choices it offers, their names and their numbers.
 *
 * @param items - The choices
 * @returns The words, to compare with another draw's
 */
export function switcherWords(items: readonly SwitcherItem[]): string {
  return items.map((item) => `${item.key} ${item.name} ${numberOf(item)}`).join('\n');
}

/**
 * The row: All, then each choice, the one shown pressed and the others grayed out; under All every
 * one in its color.
 *
 * @param session - The session
 * @param items - The choices
 * @param shown - The one shown alone, or undefined under All
 * @param strip - The row's listeners as it scrolls
 * @param hold - Its listeners that tell whether a viewer moves it
 * @param choose - What a press does: a choice's key, or undefined for All
 * @returns The row
 */
export function renderSwitcher(
  session: Session,
  items: readonly SwitcherItem[],
  shown: SwitcherItem | undefined,
  strip: ChipStrip,
  hold: RowHold,
  choose: (key: string | undefined, button: HTMLElement) => void,
): TemplateResult {
  const { html, nothing, repeat } = session.kit.lit;
  const s = session.strings();
  const language = session.host.language();
  const choice = (item?: SwitcherItem) => {
    const pressed = item === shown;
    const number = item && numberOf(item);
    const label = item
      ? session.inDirection(
          [
            item.name,
            `${countText(s.todoCount, language, item.count)}${item.partial ? '+' : ''}`,
            item.overdue ? countText(s.overdueCount, language, item.overdue) : '',
          ]
            .filter(Boolean)
            .join(', '),
        )
      : s.all;
    return html`<button
      type="button"
      class=${`${SWITCHER_ITEM}${shown && !pressed ? ' todo-sb-choice-off' : ''}`}
      data-choice=${item?.key ?? 'all'}
      style=${item?.color ? `--calendar-card-todo-ring:${item.color}` : nothing}
      aria-pressed=${pressed ? 'true' : 'false'}
      aria-label=${label}
      title=${item?.name ?? nothing}
      @click=${(ev: MouseEvent) =>
        choose(item && !pressed ? item.key : undefined, ev.currentTarget as HTMLElement)}
    >
      <span class=${`todo-sb-choice-face${item?.overdue ? ' todo-sb-choice-late' : ''}`}
        >${
          item
            ? item.avatar &&
              renderAvatar(
                { html, picture: session.kit.picture, hold: session.kit.holdPicture },
                item.avatar,
              )
            : html`<svg class="todo-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d=${ICON_ALL}></path>
              </svg>`
        }${item?.overdue ? html`<span class="todo-sb-choice-overdue"></span>` : nothing}</span
      ><span class="todo-sb-choice-label"
        ><span class="todo-sb-choice-name" dir="auto">${item?.name ?? s.all}</span>${
          number
            ? html`<span class="todo-sb-choice-count" aria-hidden="true"
                ><bdi dir="ltr">${number}</bdi></span
              >`
            : nothing
        }</span
      >
    </button>`;
  };
  // `scrolls` is what `syncStripEdges` marks the sides of, as on the filter's chips.
  return html`<div
    class="todo-sb-switcher scrolls"
    role="group"
    aria-label=${s.lists}
    @scroll=${(ev: Event) => {
      strip.scroll.handleEvent(ev);
      hold.scroll(ev);
    }}
    @touchstart=${hold.touchstart}
    @wheel=${strip.wheel}
    @pointerdown=${strip.pointerdown}
    @pointermove=${strip.pointermove}
    @pointerup=${strip.pointerend}
    @pointercancel=${strip.pointerend}
    @lostpointercapture=${strip.pointerend}
    @click=${strip.click}
    @focusin=${strip.focusin}
  >
    ${choice()}${repeat(items, (item) => item.key, choice)}
  </div>`;
}

/** A canvas to measure names on, made once; null where the browser has none. */
let canvas: CanvasRenderingContext2D | null | undefined;

/**
 * What a name cut short leaves empty after its "…": the letter that did not fit is up to 10px wide,
 * and its number stood that much further from it than from the next choice. Measured from the text
 * rather than its layout, which WebKit reports only as far as the letters it still draws.
 *
 * @param name - The name, as drawn
 * @returns The room, in px; none where it is whole or nothing can measure it
 */
function roomAfterCut(name: HTMLElement): number {
  const text = name.textContent ?? '';
  if (name.scrollWidth <= name.clientWidth || !text) return 0;
  if (canvas === undefined) {
    try {
      canvas = document.createElement('canvas').getContext('2d');
    } catch {
      canvas = null;
    }
  }
  const style = getComputedStyle(name);
  // A name that runs the other way is cut at its far side, and starts right beside its number.
  if (!canvas || style.direction !== getComputedStyle(name.parentElement!).direction) return 0;
  canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const { width } = name.getBoundingClientRect();
  const spacing = Number.parseFloat(style.letterSpacing) || 0;
  const letters = graphemes(text);
  for (let count = letters.length - 1; count > 0; count--) {
    const drawn = `${letters.slice(0, count).join('')}…`;
    const room = width - canvas.measureText(drawn).width - spacing * (count + 1);
    if (room >= 0) return room;
  }
  return 0;
}

/**
 * Draws each number beside the end of its name, over what a name cut short leaves empty, and the
 * two centered under their avatar. Nothing is laid out anew, so no choice changes its width.
 *
 * @param row - The row
 */
export function closeCuts(row: HTMLElement): void {
  const labels = [...row.querySelectorAll<HTMLElement>('.todo-sb-choice-label')];
  const rooms = labels.map((label) => roomAfterCut(label.firstElementChild as HTMLElement));
  labels.forEach((label, at) => {
    const room = rooms[at] ? `${rooms[at].toFixed(2)}px` : '';
    if (label.style.getPropertyValue('--todo-choice-spare') === room) return;
    label.style.setProperty('--todo-choice-spare', room);
  });
}

/** How long after its last scroll the row counts as still moving, in ms: a fling's frames are closer. */
const MOVING_MS = 150;

/** Whether a viewer is moving the row, which nothing here moves under them. */
export interface RowHold {
  /** Listeners the row binds beside its strip's. */
  readonly scroll: (ev: Event) => void;
  readonly touchstart: { handleEvent: (ev: TouchEvent) => void; passive: boolean };
  /** Tells it of a scroll made here, which is no viewer's. */
  placed(row: HTMLElement): void;
  /** Whether a mouse drags the row, a finger is on it, or it still moves after either or a wheel. */
  held(row: HTMLElement): boolean;
}

/**
 * Follows who moves the row.
 *
 * @returns The row's hold
 */
export function createRowHold(): RowHold {
  let touching = false;
  let movedAt = 0;
  let own: number | undefined;
  return {
    scroll: (ev) => {
      const { scrollLeft } = ev.currentTarget as HTMLElement;
      if (own === undefined || Math.abs(scrollLeft - own) > 1) movedAt = Date.now();
      own = undefined;
    },
    touchstart: {
      // Its end is heard on what was touched, which an avatar that leaves takes with it.
      handleEvent: ({ target }) => {
        touching = true;
        const end = (ev: Event) => {
          if ((ev as TouchEvent).touches?.length) return;
          touching = false;
          target?.removeEventListener('touchend', end);
          target?.removeEventListener('touchcancel', end);
        };
        target?.addEventListener('touchend', end);
        target?.addEventListener('touchcancel', end);
      },
      passive: true,
    },
    placed: (row) => {
      own = row.scrollLeft;
    },
    held: (row) =>
      touching || row.hasAttribute('data-dragging') || Date.now() - movedAt < MOVING_MS,
  };
}

/**
 * Whether the pressed choice stands whole within the row.
 *
 * @param row - The row
 * @returns Whether it does
 */
export function pressedInView(row: HTMLElement): boolean {
  const pressed = row.querySelector(`.${SWITCHER_ITEM}[aria-pressed="true"]`);
  if (!pressed) return false;
  const box = row.getBoundingClientRect();
  const at = pressed.getBoundingClientRect();
  return at.left >= box.left - 1 && at.right <= box.right + 1;
}

/**
 * Scrolls the row alone, never the page, until the pressed choice stands clear of its fades.
 *
 * @param row - The row
 */
export function revealPressed(row: HTMLElement): void {
  const pressed = row.querySelector(`.${SWITCHER_ITEM}[aria-pressed="true"]`);
  if (!pressed) return;
  const box = row.getBoundingClientRect();
  const at = pressed.getBoundingClientRect();
  const before = at.left - box.left - REVEAL_MARGIN;
  const after = at.right - box.right + REVEAL_MARGIN;
  if (before < 0) row.scrollLeft += before;
  else if (after > 0) row.scrollLeft += after;
}
