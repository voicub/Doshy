import type { MdiIcon } from './mdi.utils';

export type MdiBatch = { icons: Record<string, MdiIcon>; off: boolean };

/**
 * The browser's way to the icon routes (docs/mdi-icons.md): batches of drawings and the icon search. Guests never contact even our proxy.
 * All returned SVG is checked again before it enters browser memory.
 */
export interface IMdiClient {
  /** The drawings of `names` (a name the service does not have is absent). `off`: the server has icon downloads switched off. Throws when the icons cannot be downloaded right now. */
  fetchBatch(names: readonly string[], guest: boolean): Promise<MdiBatch>;
  /** The names matching `term`, best first. Throws a plain sentence when the search fails. */
  search(term: string, guest: boolean, signal?: AbortSignal): Promise<string[]>;
}
