import { describe, expect, it } from 'vitest';
import { problemLog } from '@/core/services/logger/server-problem.utils';

const MIN = 60_000;

function setup() {
  let t = 0;
  const lines: [string, unknown][] = [];
  const log = problemLog({ now: () => t, sink: (line, error) => lines.push([line, error]) });
  return { log, lines, tick: (ms: number) => (t += ms) };
}

describe('problemLog', () => {
  it('writes the first failure with its error and only counts a thousand identical ones', () => {
    const { log, lines } = setup();
    const first = new Error('disk full');
    log('housey db', first);
    for (let i = 0; i < 1000; i++) log('housey db', new Error('disk full'));
    expect(lines).toEqual([['housey db: disk full', first]]);
  });

  it('writes one summary line once the window has passed', () => {
    const { log, lines, tick } = setup();
    log('housey db', new Error('disk full'));
    for (let i = 0; i < 4; i++) log('housey db', new Error('disk full'));
    tick(10 * MIN);
    log('housey db', new Error('disk full'));
    expect(lines.map(([l]) => l)).toEqual([
      'housey db: disk full',
      'housey db: disk full (x5 in the last 10 minutes)',
    ]);
  });

  it('keeps two alternating failures and two scopes apart, each logged once', () => {
    const { log, lines } = setup();
    for (let i = 0; i < 10; i++) {
      log('a', new Error('first'));
      log('a', new Error('second'));
    }
    log('b', new Error('first'));
    expect(lines.map(([l]) => l)).toEqual(['a: first', 'a: second', 'b: first']);
  });
});
