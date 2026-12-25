/**
 * The one look of an on and off switch: the event popover's, which the mode menu's Lanes takes too.
 * The track and its knob, and what each turns into when on; where the knob stands is the user's.
 */

import { css } from 'lit';

/** The track's box. */
export const SWITCH_TRACK = css`
  width: 34px;
  height: 20px;
  border-radius: 10px;
`;

/** The knob, on a `::after`. */
export const SWITCH_KNOB = css`
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  transition: left 0.15s;
`;

/** The track's color while on. */
export const SWITCH_ON = css`#34c759`;
