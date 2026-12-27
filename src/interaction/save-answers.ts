/**
 * What the calendars answer to one save or delete, and what is said of it once its popover was left
 * behind with its page (`EventPopover._abandon`). An open popover says it itself.
 *
 * Nothing is said of a save that worked. A refusal is said as it comes, whatever another calendar
 * still takes, and a calendar that has not answered in the time its popover gives one is said to be
 * unconfirmed: it may hold the event, so nothing is ever written again by itself. Each notice says
 * all that is known by then, as Home Assistant shows one at a time.
 */

import { writeErrorMessage } from './calendar-writes';
import type { getTranslations } from '../translations/localize';
import { formatNameList } from '../utils/format';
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

export class SaveAnswers {
  private readonly _answers = new Map<string, Answer>();
  /** The language it is said in, once its popover was left. */
  private _language?: string;
  private _until = 0;
  private _overdue?: ReturnType<typeof setTimeout>;
  private _telling?: ReturnType<typeof setTimeout>;
  private _told = '';

  /**
   * @param _words - The card's words in a language
   * @param _tell - Says a sentence where nothing of the popover is left
   */
  constructor(
    private readonly _words: (language: string) => Words,
    private readonly _tell: (message: string) => void,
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
      const message = this._message(this._language!);
      if (message && message !== this._told) this._tell(message);
      this._told = message;
    });
    const waiting = [...this._answers.values()].filter(({ is }) => is === 'waiting');
    if (!waiting.length) return;
    this._overdue = setTimeout(
      () => {
        for (const answer of waiting) if (answer.is === 'waiting') answer.is = 'unconfirmed';
        this._heard();
      },
      Math.max(0, this._until - Date.now()),
    );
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
