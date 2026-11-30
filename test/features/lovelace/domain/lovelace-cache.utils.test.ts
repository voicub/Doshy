import { expect, test } from 'vitest';
import { createAsyncCache, createThrottle } from '@/features/lovelace/domain/lovelace-cache.utils';

test('the same request inside the time to live shares one answer', async () => {
  let t = 0;
  let calls = 0;
  const c = createAsyncCache<number>(1000, 10, () => t);
  const load = () => Promise.resolve(++calls);
  expect(await c.get('k', load)).toBe(1);
  expect(await c.get('k', load)).toBe(1);
  t = 999;
  expect(await c.get('k', load)).toBe(1);
  t = 1000;
  expect(await c.get('k', load)).toBe(2);
  expect(calls).toBe(2);
});

test('a request in flight is shared too', async () => {
  const c = createAsyncCache<number>(1000);
  let calls = 0;
  const load = () => new Promise<number>((r) => setTimeout(() => r(++calls), 5));
  const [a, b] = await Promise.all([c.get('k', load), c.get('k', load)]);
  expect([a, b, calls]).toEqual([1, 1, 1]);
});

test('a failure is not kept', async () => {
  const c = createAsyncCache<number>(1000);
  await expect(c.get('k', () => Promise.reject(new Error('x')))).rejects.toThrow('x');
  await new Promise((r) => setTimeout(r, 0));
  expect(c.size).toBe(0);
  expect(await c.get('k', () => Promise.resolve(7))).toBe(7);
});

test('the cache is bounded and clears', async () => {
  const c = createAsyncCache<number>(1000, 3);
  for (let i = 0; i < 6; i++) await c.get(`k${i}`, () => Promise.resolve(i));
  expect(c.size).toBe(3);
  c.clear();
  expect(c.size).toBe(0);
});

test('the throttle spaces calls and books slots', () => {
  let t = 0;
  const wait = createThrottle(150, () => t);
  expect(wait()).toBe(0);
  expect(wait()).toBe(150);
  expect(wait()).toBe(300);
  t = 1000;
  expect(wait()).toBe(0);
});
