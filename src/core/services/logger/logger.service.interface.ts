/** The one place the app writes to the console: servers log through it, tests inject a fake that records. */
export interface ILoggerService {
  debug(message: string, ...details: unknown[]): void;
  info(message: string, ...details: unknown[]): void;
  warn(message: string, ...details: unknown[]): void;
  /** Details may carry an Error: it is logged for the operator, never sent to a client. */
  error(message: string, ...details: unknown[]): void;
}
