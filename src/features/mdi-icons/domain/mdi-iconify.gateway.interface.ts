import type { MdiIcon } from './mdi.utils';

/** What the Iconify client needs from the outside; every field but `dir` has a default. */
export type MdiIconifySettings = {
  fetch?: typeof fetch;
  /** where found icons are kept on disk (bounded, disposable) */
  dir: string;
  log?: (message: string) => void;
  now?: () => number;
  /** asked before every request that would leave the machine (a rate limit for the whole server); false answers 429 without calling Iconify */
  allow?: () => boolean;
};

/** The Doshy server's polite client for the Iconify API, which serves Material Design Icons. Failures are `MdiError`s. */
export interface IMdiIconifyGateway {
  /** The drawings of these icons (valid names); a name Iconify does not have is simply absent from the answer. */
  get(names: readonly string[]): Promise<Record<string, MdiIcon>>;
  /** Names matching a search word, best first, at most `max`. */
  search(term: string, max: number): Promise<string[]>;
}
