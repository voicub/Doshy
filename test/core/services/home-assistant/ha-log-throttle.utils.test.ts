import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  haProblem,
  haRecovered,
  logThrottle,
} from '@/core/services/home-assistant/ha-log-throttle.utils';

const MIN = 60_000;
const MSG = 'notifications: Home Assistant did not answer in time';

function setup() {
  let t = 0;
  const lines: string[] = [];
  const throttle = logThrottle({ now: () => t, sink: (l) => lines.push(l) });
  return { throttle, lines, tick: (ms: number) => (t += ms) };
}

describe('logThrottle', () => {
  it('logs the first failure at once and only counts the next ones', () => {
    const { throttle, lines, tick } = setup();
    throttle.failed('notifications', MSG);
    for (let i = 0; i < 5; i++) throttle.failed('notifications', MSG);
    tick(9 * MIN);
    throttle.failed('notifications', MSG);
    expect(lines).toEqual([MSG]);
  });

  it('logs one summary with the count once the window has passed, then counts again', () => {
    const { throttle, lines, tick } = setup();
    throttle.failed('notifications', MSG);
    for (let i = 0; i < 36; i++) throttle.failed('notifications', MSG);
    tick(10 * MIN);
    throttle.failed('notifications', MSG);
    expect(lines).toEqual([MSG, `${MSG} (x37 in the last 10 minutes)`]);
    throttle.failed('notifications', MSG);
    tick(10 * MIN);
    throttle.failed('notifications', MSG);
    expect(lines[2]).toBe(`${MSG} (x2 in the last 10 minutes)`);
  });

  it('keeps each key apart and logs a different message at once', () => {
    const { throttle, lines } = setup();
    throttle.failed('a', 'a: one');
    throttle.failed('b', 'b: one');
    throttle.failed('a', 'a: two');
    expect(lines).toEqual(['a: one', 'b: one', 'a: two']);
  });

  it('logs the recovery once, and only after a failure line', () => {
    const { throttle, lines } = setup();
    throttle.recovered('notifications', 'notifications: Home Assistant answers again');
    expect(lines).toEqual([]);
    throttle.failed('notifications', MSG);
    throttle.recovered('notifications', 'notifications: Home Assistant answers again');
    throttle.recovered('notifications', 'notifications: Home Assistant answers again');
    expect(lines).toEqual([MSG, 'notifications: Home Assistant answers again']);
    throttle.failed('notifications', MSG);
    expect(lines).toHaveLength(3);
  });

  it('never prints an address or a token-like string', () => {
    const { throttle, lines } = setup();
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJhYmMifQ.c2lnbmF0dXJlc2lnbmF0dXJl';
    throttle.failed(
      'states',
      `states: fetch failed http://192.168.1.5:8123/api/states with ${jwt}`,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain(jwt);
    expect(lines[0]).not.toContain('192.168');
    expect(lines[0]).toBe('states: fetch failed <address> with <redacted>');
  });
});

describe('haProblem / haRecovered', () => {
  afterEach(() => {
    haRecovered('probe');
    vi.restoreAllMocks();
  });

  it('writes one console line for the same error however many callers report it, and one when it answers again', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const err = new Error('Home Assistant did not answer in time');
    for (let i = 0; i < 5; i++) haProblem('probe', err);
    expect(spy.mock.calls).toEqual([['probe: Home Assistant did not answer in time']]);
    haRecovered('probe');
    expect(spy.mock.calls[1]).toEqual(['probe: Home Assistant answers again']);
  });

  it('says "did not answer in time" for an aborted fetch', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    haProblem(
      'probe',
      new DOMException('The operation was aborted due to timeout', 'TimeoutError'),
    );
    expect(spy.mock.calls[0]).toEqual(['probe: Home Assistant did not answer in time']);
  });

  it('tells incidents of the same scope apart by `who`, and keeps who out of the line', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    haProblem('probe', new Error('x'), 'one');
    haProblem('probe', new Error('x'), 'two');
    haRecovered('probe', 'three'); // never failed: silent
    haRecovered('probe', 'one');
    haRecovered('probe', 'two');
    expect(spy.mock.calls).toEqual([
      ['probe: x'],
      ['probe: x'],
      ['probe: Home Assistant answers again'],
      ['probe: Home Assistant answers again'],
    ]);
  });
});
