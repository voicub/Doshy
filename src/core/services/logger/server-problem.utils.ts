// One log line per incident for the server's own failures that have no logger to hand (a 500 from a route, a database that will not open, a daily backup that fails again every
// minute): the first is written with its error object, an identical one only counted, and once the window has passed one summary line follows (repeat-gate.utils.ts). A loop of
// identical failures (a client polling a broken route, a dev hot reload that keeps failing the same way) therefore writes a few lines, not one per request into the terminal
// and into Next's dev log file, which has no size limit.
import { errorMessage } from '@/core/utils/guards.utils';
import { repeatGate } from './repeat-gate.utils';

export type ProblemLog = (scope: string, error: unknown) => void;

type Options = {
  windowMs?: number;
  now?: () => number;
  /** Where a line goes, with the error object that caused it (default `console.error`). */
  sink?: (line: string, error: unknown) => void;
};

export function problemLog(opts: Options = {}): ProblemLog {
  const { windowMs, now, sink = (line, error) => console.error(line, error) } = opts;
  const gate = repeatGate(windowMs, now);
  return (scope, error) => {
    const text = errorMessage(error);
    const note = gate(`${scope}\0${text}`); // the same failure is one incident; a different message is a new one
    if (note !== null) sink(`${scope}: ${text}${note}`, error);
  };
}

/** The server's own failures, one incident per line: `serverProblem('housey db', error)`. */
export const serverProblem: ProblemLog = problemLog();
