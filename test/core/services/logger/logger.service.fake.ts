import type { ILoggerService } from '@/core/services/logger/logger.service.interface';

export type LogEntry = {
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  details: unknown[];
};

/** Records what was logged instead of writing to the console. */
export class FakeLoggerService implements ILoggerService {
  readonly entries: LogEntry[] = [];

  debug(message: string, ...details: unknown[]): void {
    this.entries.push({ level: 'debug', message, details });
  }

  info(message: string, ...details: unknown[]): void {
    this.entries.push({ level: 'info', message, details });
  }

  warn(message: string, ...details: unknown[]): void {
    this.entries.push({ level: 'warn', message, details });
  }

  error(message: string, ...details: unknown[]): void {
    this.entries.push({ level: 'error', message, details });
  }

  of(level: LogEntry['level']): LogEntry[] {
    return this.entries.filter((entry) => entry.level === level);
  }
}
