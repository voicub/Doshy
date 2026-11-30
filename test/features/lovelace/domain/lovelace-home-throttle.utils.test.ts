import { expect, test } from 'vitest';
import {
  createThrottle,
  ThrottleBank,
  type ThrottleTimers,
} from '@/features/lovelace/domain/lovelace-home-throttle.utils';

function clock(): { timers: ThrottleTimers; advance(ms: number): void } {
  let t = 1000;
  let next = 1;
  const pending = new Map<number, { at: number; fn: () => void }>();
  return {
    timers: {
      now: () => t,
      set: (fn, ms) => {
        const id = next++;
        pending.set(id, { at: t + ms, fn });
        return id;
      },
      clear: (h) => void pending.delete(h as number),
    },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...pending.entries()]
          .filter(([, p]) => p.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        t = due[1].at;
        due[1].fn();
      }
      t = end;
    },
  };
}

test('the first value goes out at once and later ones wait for the interval, newest wins', () => {
  const c = clock();
  const sent: number[] = [];
  const th = createThrottle<number>((v) => sent.push(v), 200, c.timers);
  th.push(1);
  th.push(2);
  th.push(3);
  expect(sent).toEqual([1]);
  c.advance(199);
  expect(sent).toEqual([1]);
  c.advance(2);
  expect(sent).toEqual([1, 3]);
});

test('a steady drag sends at most one call per interval', () => {
  const c = clock();
  const sent: number[] = [];
  const th = createThrottle<number>((v) => sent.push(v), 200, c.timers);
  for (let i = 0; i < 100; i++) {
    th.push(i);
    c.advance(10);
  }
  expect(sent.length).toBeLessThanOrEqual(6);
  expect(sent[0]).toBe(0);
});

test('flush sends the newest value once and skips one that was already sent', () => {
  const c = clock();
  const sent: number[] = [];
  const th = createThrottle<number>((v) => sent.push(v), 200, c.timers);
  th.push(10);
  th.push(20);
  th.flush();
  expect(sent).toEqual([10, 20]);
  th.flush();
  th.push(20);
  th.flush();
  expect(sent).toEqual([10, 20]);
  c.advance(1000);
  expect(sent).toEqual([10, 20]);
});

test('cancel drops the waiting value', () => {
  const c = clock();
  const sent: number[] = [];
  const th = createThrottle<number>((v) => sent.push(v), 200, c.timers);
  th.push(1);
  th.push(2);
  th.cancel();
  c.advance(1000);
  expect(sent).toEqual([1]);
});

test('an object value uses the comparison it is given', () => {
  const c = clock();
  const sent: number[][] = [];
  const th = createThrottle<number[]>(
    (v) => sent.push(v),
    100,
    c.timers,
    (a, b) => a.join() === b.join(),
  );
  th.push([1, 2]);
  c.advance(500);
  th.push([1, 2]);
  th.flush();
  expect(sent).toEqual([[1, 2]]);
});

test('a bank throttles each key on its own', () => {
  const c = clock();
  const sent: string[] = [];
  const bank = new ThrottleBank<number>((k, v) => sent.push(`${k}=${v}`), 200, Object.is, c.timers);
  bank.push('a', 1);
  bank.push('b', 1);
  bank.push('a', 2);
  bank.push('b', 2);
  expect(sent).toEqual(['a=1', 'b=1']);
  bank.flush('a');
  expect(sent).toEqual(['a=1', 'b=1', 'a=2']);
  bank.flushAll();
  expect(sent).toEqual(['a=1', 'b=1', 'a=2', 'b=2']);
  bank.flush('missing');
});
