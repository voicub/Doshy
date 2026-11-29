import type { SceneAction } from './scenes.utils';

/** How one service call of a scene went. */
export type ActionResult = { ok: boolean; error?: string };

/** The browser side of POST /api/ha/scene (the Home Assistant token never leaves the server). */
export interface IScenesClient {
  /**
   * Runs a list of service calls as a scene (batches of 40, one after the other): one result per call, in order.
   * Throws with a plain sentence when a batch is refused; refuses at once during a history replay (nothing may reach Home Assistant).
   */
  postScene(actions: readonly SceneAction[]): Promise<ActionResult[]>;
}
