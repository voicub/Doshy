import type { HaRegistry } from './twin-registry.model';

/** Our own /api/ha/registry route, as the browser reads it. */
export interface ITwinRegistryClient {
  /** Throws an Error with the server's own text, `HTTP <status>`, or a sentence when the answer cannot be read. */
  fetch(): Promise<HaRegistry>;
}
