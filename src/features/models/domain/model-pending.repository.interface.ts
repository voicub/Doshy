/** Which models still have to reach the server: saved (`put`) or deleted (`del`) while it was out of reach. */
export type PendingModels = { put: string[]; del: string[] };

export interface IModelPendingQueue {
  read(): PendingModels;
  /** Remembers that `id` must be sent (`put`) or deleted (`del`) once the server is back; it replaces an earlier entry for the same id. */
  queue(which: keyof PendingModels, id: string): void;
  /** Forgets `id`: the server has it as it should be. */
  settle(id: string): void;
}
