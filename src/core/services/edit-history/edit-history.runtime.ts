import type { IEditHistory } from './edit-history.service.interface';

/**
 * The undo grouping of the document on screen. Core controls (the number field) call `editHistory`; the document owner (the plan store) hands over its
 * implementation with `bindEditHistory` when its module loads. A runtime, not a container binding: the store module cannot be imported while the
 * container composes (the store resolves the container), the same reason as `bindHomeScope`. Until something is bound a step is never opened.
 */
let bound: IEditHistory | null = null;

export const bindEditHistory = (history: IEditHistory): void => {
  bound = history;
};

export const editHistory: IEditHistory = {
  begin: () => bound?.begin() ?? false,
  end: () => bound?.end(),
};
