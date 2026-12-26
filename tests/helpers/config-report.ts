import { vi } from 'vitest';

import * as Constants from '../../src/config/constants';
import { reportConfig } from '../../src/config/v8/report';

/**
 * Has cards check their configuration with the editor's own code, which a dashboard loads as a file
 * of its own. Undone by `vi.restoreAllMocks()`.
 *
 * @returns Waits until a card asked for its report has given it
 */
export function withEditorReport(): () => Promise<void> {
  const Card = customElements.get('calendar-card-pro-dev') as unknown as {
    loadEditorFile(): Promise<object>;
  };
  const load = vi
    .spyOn(Card, 'loadEditorFile')
    .mockResolvedValue({ EDITOR_VERSION: Constants.VERSION.CURRENT, reportConfig });
  return async () => {
    await load.mock.results[0].value;
    await Promise.resolve();
  };
}
