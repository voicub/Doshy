import { plainError } from './map.errors';

/** A `zone/list` / `person/list` that answered is the storage part of its reply; a failure becomes `editError` and the rows still come from the states. */
export async function readStorage(
  list: () => Promise<unknown>,
  pick: (reply: unknown) => unknown[],
  notEditable: string,
): Promise<{ storage: unknown[] | null; editError?: string }> {
  try {
    return { storage: pick(await list()) };
  } catch (e) {
    return { storage: null, editError: plainError(e, notEditable).message };
  }
}
