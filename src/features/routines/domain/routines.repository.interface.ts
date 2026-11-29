import type { RoutinesWire } from './routines-wire.utils';

/** The browser's way to GET /api/ha/routines (the server reads Home Assistant; the browser never does). */
export interface IRoutinesClient {
  /**
   * The weeks of state changes of `entities`, the home's place and what its automations already do, checked and cleaned. `fresh` asks the server to skip its 10 minute copy.
   * Throws an Error with a plain sentence when the history cannot be read (no answer, a refusal, or the server's own explanation).
   */
  load(
    entities: readonly string[],
    days: number,
    opts: { fresh: boolean; signal?: AbortSignal },
  ): Promise<RoutinesWire>;
}
