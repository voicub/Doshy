/** Which notification ids the owner had on screen the last time the inbox was open (kept on this device). */
export interface INotificationsSeenRepository {
  /** null when the inbox was never opened. */
  read(): string[] | null;
  write(ids: readonly string[]): void;
}
