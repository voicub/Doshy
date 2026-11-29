/** What POST /api/ha/scene answers: every reply is a JSON body and a status. */
export type ScenesRunAnswer = { status: number; body: unknown };

/** POST /api/ha/scene: run a scene (a list of service calls). */
export interface IScenesRunUseCase {
  /**
   * Same-origin check, 30 runs a minute, JSON of at most 64 KiB, then every action is checked and the calls go out together, each reporting for itself.
   * A refusal (403, 429, 415, 413, 400) is an answer; Home Assistant not being known (unknown home) throws (HttpError keeps its status). Forgets the cached states after a run.
   */
  run(req: Request): Promise<Response>;
}
