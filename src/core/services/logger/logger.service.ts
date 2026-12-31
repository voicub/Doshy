import { injectable } from 'inversify';
import type { ILoggerService } from './logger.service.interface';
import { repeatGate } from './repeat-gate.utils';

const MAX_DETAIL_CHARS = 300;

/** What identifies a repeat: the message and the text of what was passed with it (an Error's message, a string, a value, an object as JSON cut short): two different details are never one incident. */
function textOf(d: unknown): string {
  if (d instanceof Error) return d.message;
  if (typeof d === 'string') return d;
  if (d === null || typeof d !== 'object') return String(d);
  try {
    return JSON.stringify(d)?.slice(0, MAX_DETAIL_CHARS) ?? '';
  } catch {
    return ''; // a circular or BigInt-holding object: only the message tells it apart
  }
}

/**
 * Writes to the console with a fixed prefix; the only module allowed to (see eslint.config.mjs). A warning or an error that repeats (the same message and details) is written
 * once, then counted, with one summary line per 10 minutes: a failing request loop must not write a line per request (Next's dev log file in particular has no size limit).
 */
@injectable()
export class LoggerService implements ILoggerService {
  private readonly gate = repeatGate();

  debug(message: string, ...details: unknown[]): void {
    if (process.env.NODE_ENV !== 'production') console.debug(`doshy: ${message}`, ...details);
  }

  info(message: string, ...details: unknown[]): void {
    console.info(`doshy: ${message}`, ...details);
  }

  warn(message: string, ...details: unknown[]): void {
    const note = this.gate(`warn\0${message}\0${details.map(textOf).join('\0')}`);
    if (note !== null) console.warn(`doshy: ${message}${note}`, ...details);
  }

  error(message: string, ...details: unknown[]): void {
    const note = this.gate(`error\0${message}\0${details.map(textOf).join('\0')}`);
    if (note !== null) console.error(`doshy: ${message}${note}`, ...details);
  }
}
