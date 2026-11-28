/** What the Sketchfab gateway takes from its surroundings: the network and the owner's own API token (read on every use, so a token added later is picked up). */
export interface ISketchfabEnv {
  readonly fetch: typeof fetch;
  readonly token: string | undefined;
}
