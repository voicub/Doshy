/** `notModified`: the caller's `If-None-Match` names this still, so only the validator goes back. */
export type CameraAnswer =
  | { kind: 'image'; bytes: Uint8Array; type: string; etag: string }
  | { kind: 'notModified'; type: string; etag: string }
  | { kind: 'invalid' }
  | { kind: 'limited'; retryAfter: number }
  | { kind: 'missing' }
  | { kind: 'tooLarge' };

/** One still of a camera, fetched with the server's token (the token never reaches the browser). Read only, rate limited. */
export interface ICameraUseCase {
  /** `?entity=camera.x` of the request. An unknown home throws HttpError; Home Assistant not answering throws too. */
  still(req: Request): Promise<CameraAnswer>;
}
