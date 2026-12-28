/**
 * What the calendars answer to one save or delete, and what is said of it once its popover was left
 * behind with its page (`EventPopover._abandon`). An open popover says it itself.
 *
 * Nothing is said of a save that worked. A refusal is said as it comes, whatever another calendar
 * still takes, and a calendar that has not answered in the time its popover gives one is said to be
 * unconfirmed: it may hold the event, so nothing is ever written again by itself.
 *
 * A save has one notice, which says all that is known by then and is corrected by a later answer
 * under the same id. Where the last answer leaves nothing to warn of, the warning gives way to where
 * the event went, or is taken away.
 */

import { writeErrorMessage } from './calendar-writes';
import { TIMING } from '../config/constants';
import type { getTranslations } from '../translations/localize';
import { formatNameList } from '../utils/format';
import { noticeTime } from '../utils/notice-time';
import { connectionLost } from '../utils/websocket-errors';

/** How long a calendar has to answer, in milliseconds. */
export const ANSWER_WAIT = 15000;

/** The card's own words, in one language. */
type Words = ReturnType<typeof getTranslations>;

const UNKNOWN_ERROR = 'Unknown error';

/** One calendar's part in it. */
interface Answer {
  readonly name: string;
  /** What it is asked to do: add the event alone or among several, or change or delete it. */
  readonly does: 'add' | 'addAmong' | 'change';
  is: 'waiting' | 'written' | 'unconfirmed' | { readonly refused: string };
}

/** What a refused write says, as Home Assistant words it. */
export const refusal = (error: unknown): string => writeErrorMessage(error) ?? UNKNOWN_ERROR;

/** What Home Assistant's notification takes (`hass-notification`); no time at all takes one away. */
export interface SaveNotice {
  readonly id: string;
  readonly message?: string;
  readonly duration?: number;
}

/** How many saves have had a notice of their own on the page. */
let saves = 0;

/** Whose notice was the last on the page, heard from the first warning on. */
let latest: string | undefined;
let isHearing = false;
const hear = (ev: Event): void => {
  latest = (ev as CustomEvent<Partial<SaveNotice> | null>).detail?.id;
};

/**
 * Whether Home Assistant shows several notices at once, each replaced by its own id alone. One with
 * room for one loses whatever stands there to the next, and to one taken away by any id. Which release
 * was the first isn't known, only that 2026.5 has room for one and 2026.12 for several.
 */
const showsSeveral = (version = ''): boolean => {
  const [year, month] = version.split('.').map(Number);
  return year > 2026 || (year === 2026 && month >= 12);
};

export class SaveAnswers {
  private readonly _id = `calendar-card-pro-dev-save-${(saves += 1)}`;
  private readonly _answers = new Map<string, Answer>();
  /** The language it is said in, once its popover was left. */
  private _language?: string;
  private _until = 0;
  private _overdue?: ReturnType<typeof setTimeout>;
  private _telling?: ReturnType<typeof setTimeout>;
  private _told = '';
  /** Whether something went wrong since that was said. */
  private _isWorse = false;

  /**
   * @param _words - The card's words in a language
   * @param _notify - Hands Home Assistant a notice, where nothing of the popover is left
   * @param _version - Home Assistant's version
   */
  constructor(
    private readonly _words: (language: string) => Words,
    private readonly _notify: (notice: SaveNotice) => void,
    private readonly _version: () => string | undefined,
  ) {}

  /** Its popover was left behind: from here on what goes wrong is said here. */
  left(language: string): void {
    this._language = language;
    this._heard();
  }

  /** Says why nothing was written, where its popover was left behind. */
  notWritten(why: (words: Words) => string): void {
    if (this._language !== undefined) this._tell(why(this._words(this._language)));
  }

  /** A calendar an earlier try left unconfirmed, which this one doesn't ask again. */
  doubt(name: string): void {
    this._answers.set(`before ${name}`, { name, does: 'addAmong', is: 'unconfirmed' });
    this._isWorse = true;
  }

  /**
   * Writes to a calendar, and keeps what it answers.
   *
   * @param name - The calendar's name
   * @param does - What it is asked to do
   * @param write - Sends it, once
   * @returns As the write does
   */
  async write(name: string, does: Answer['does'], write: () => Promise<void>): Promise<void> {
    const answer: Answer = { name, does, is: 'waiting' };
    this._answers.set(`${this._answers.size} ${name}`, answer);
    this._until = Date.now() + ANSWER_WAIT;
    this._heard();
    try {
      await write();
      answer.is = 'written';
    } catch (error) {
      answer.is = connectionLost(error) ? 'unconfirmed' : { refused: refusal(error) };
      this._isWorse = true;
      throw error;
    } finally {
      this._heard();
    }
  }

  /** Says what is new once left, and waits on for the rest. */
  private _heard(): void {
    clearTimeout(this._overdue);
    if (this._language === undefined) return;
    // Answers that come together are said together.
    this._telling ??= setTimeout(() => {
      this._telling = undefined;
      this._say(this._language!);
    });
    const waiting = [...this._answers.values()].filter(({ is }) => is === 'waiting');
    if (!waiting.length) return;
    this._overdue = setTimeout(
      () => {
        for (const answer of waiting) if (answer.is === 'waiting') answer.is = 'unconfirmed';
        this._isWorse = true;
        this._heard();
      },
      Math.max(0, this._until - Date.now()),
    );
  }

  /** Says how it stands now, in place of what was said before. */
  private _say(language: string): void {
    const isWorse = this._isWorse;
    this._isWorse = false;
    const warning = this._message(language);
    if (warning === this._told) return;
    // Better news never takes a newer notice's place, and its own is gone there already.
    if (!isWorse && latest !== this._id && !showsSeveral(this._version())) return;
    const message = warning || this._added(language);
    if (message) this._tell(message);
    else this._notify({ id: this._id, duration: 0 });
    this._told = warning;
  }

  private _tell(message: string): void {
    if (!isHearing) window.addEventListener('hass-notification', hear, true);
    isHearing = true;
    const time = noticeTime({ text: message });
    // Home Assistant's own time is the shortest it takes.
    const duration = time > TIMING.NOTICE_SHORTEST ? { duration: time } : {};
    this._notify({ id: this._id, message, ...duration });
  }

  /** Where a new event went, once every calendar has it. A change has no such word. */
  private _added(language: string): string {
    const all = [...this._answers.values()];
    if (!all.every(({ is, does }) => is === 'written' && does !== 'change')) return '';
    const names = formatNameList([...new Set(all.map(({ name }) => name))], language);
    return this._words(language).addedTo.replace('{calendars}', () => names);
  }

  /** All that is known where something went wrong, and nothing where nothing did. */
  private _message(language: string): string {
    const all = [...this._answers.values()];
    const words = this._words(language);
    const names = (of: Answer[]) =>
      formatNameList([...new Set(of.map(({ name }) => name))], language);
    const refused = new Map<string, Answer[]>();
    for (const answer of all) {
      if (typeof answer.is === 'string') continue;
      // One calendar asked alone needs no name beside Home Assistant's words.
      const reason = answer.is.refused;
      const says = answer.does === 'addAmong' ? words.notAddedTo : '{reason}';
      const text = says.replace('{reason}', () => reason);
      refused.set(text, [...(refused.get(text) ?? []), answer]);
    }
    const unconfirmed = all.filter(({ is }) => is === 'unconfirmed');
    if (!refused.size && !unconfirmed.length) return '';
    const added = all.filter(({ is, does }) => is === 'written' && does !== 'change');
    const named: Array<[string, Answer[]]> = [
      ...refused,
      [words.notConfirmedIn, unconfirmed],
      [words.addedTo, added],
    ];
    return named
      .filter(([, of]) => of.length)
      .map(([text, of]) => text.replace('{calendars}', () => names(of)))
      .join(' · ');
  }
}
