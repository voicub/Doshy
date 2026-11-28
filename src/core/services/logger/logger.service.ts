import { injectable } from 'inversify';
import type { ILoggerService } from './logger.service.interface';

/** Writes to the console with a fixed prefix; the only module allowed to (see eslint.config.mjs). */
@injectable()
export class LoggerService implements ILoggerService {
  debug(message: string, ...details: unknown[]): void {
    if (process.env.NODE_ENV !== 'production') console.debug(`doshy: ${message}`, ...details);
  }

  info(message: string, ...details: unknown[]): void {
    console.info(`doshy: ${message}`, ...details);
  }

  warn(message: string, ...details: unknown[]): void {
    console.warn(`doshy: ${message}`, ...details);
  }

  error(message: string, ...details: unknown[]): void {
    console.error(`doshy: ${message}`, ...details);
  }
}
