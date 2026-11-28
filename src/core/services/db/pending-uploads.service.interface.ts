/** Files this browser still has to send to the server; the plan sync engine asks for them to be sent when it is back online. Bound by the feature that owns the files (3D models). */
export interface IPendingUploads {
  /** Sends what was saved while the server was unreachable. */
  retryPending(): Promise<void>;
  /** Sends the models (by id) that only exist in this browser's storage. */
  syncModels(ids: string[]): Promise<void>;
}
