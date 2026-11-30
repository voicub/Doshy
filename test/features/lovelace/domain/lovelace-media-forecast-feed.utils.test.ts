import { expect, test } from 'vitest';
import {
  ForecastFeed,
  type ForecastConnection,
} from '@/features/lovelace/domain/lovelace-media-forecast-feed.utils';

type Sub = {
  msg: Record<string, unknown>;
  push(m: unknown): void;
  resolve(): void;
  reject(): void;
  unsubbed: number;
};

/** A connection whose subscriptions answer only when the test says so. */
function fake() {
  const subs: Sub[] = [];
  const connection: ForecastConnection = {
    subscribeMessage<T>(cb: (msg: T) => void, msg: Record<string, unknown>): Promise<() => void> {
      const { promise, resolve, reject } = Promise.withResolvers<() => void>();
      const sub: Sub = {
        msg,
        push: (m) => cb(m as T),
        resolve: () => resolve(() => sub.unsubbed++),
        reject: () => reject(new Error('no forecast')),
        unsubbed: 0,
      };
      subs.push(sub);
      return promise;
    },
  };
  return { connection, subs };
}
/** Let the promise callbacks of the feed run (they are all microtasks). */
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const answer = (n: number) => ({
  forecast: [
    {
      datetime: new Date(Date.UTC(2026, 2, 2 + n)).toISOString(),
      temperature: 10 + n,
      condition: 'sunny',
    },
  ],
});

test('a subscription starts for each wanted type with the right message', () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily', 'hourly']);
  expect(subs.map((s) => s.msg)).toEqual([
    { type: 'weather/subscribe_forecast', forecast_type: 'daily', entity_id: 'weather.home' },
    { type: 'weather/subscribe_forecast', forecast_type: 'hourly', entity_id: 'weather.home' },
  ]);
  expect(feed.active).toBe(2);
});

test('syncing again with the same types does not subscribe twice', () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily']);
  feed.sync(connection, 'weather.home', ['daily']);
  feed.sync(connection, 'weather.home', ['daily']);
  expect(subs).toHaveLength(1);
});

test('answers fill the entries and tell the card to paint', () => {
  const { connection, subs } = fake();
  let paints = 0;
  const feed = new ForecastFeed(() => paints++);
  feed.sync(connection, 'weather.home', ['daily']);
  expect(feed.entries('daily')).toBeNull();
  subs[0].push(answer(0));
  expect(feed.entries('daily')?.[0].high).toBe(10);
  subs[0].push(answer(1));
  expect(feed.entries('daily')?.[0].high).toBe(11);
  expect(paints).toBe(2);
});

test('stopping ends every subscription that has started', async () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily', 'hourly']);
  subs.forEach((s) => s.resolve());
  await flush();
  feed.stop();
  expect(subs.map((s) => s.unsubbed)).toEqual([1, 1]);
  expect(feed.active).toBe(0);
  expect(feed.entries('daily')).toBeNull();
});

test('a card that leaves before Home Assistant answers ends the subscription when it does', async () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily']);
  feed.stop();
  expect(subs[0].unsubbed).toBe(0);
  subs[0].resolve();
  await flush();
  expect(subs[0].unsubbed).toBe(1);
});

test('messages that arrive after stopping are ignored', () => {
  const { connection, subs } = fake();
  let paints = 0;
  const feed = new ForecastFeed(() => paints++);
  feed.sync(connection, 'weather.home', ['daily']);
  feed.stop();
  subs[0].push(answer(0));
  expect(feed.entries('daily')).toBeNull();
  expect(paints).toBe(0);
});

test('a type that is no longer wanted is unsubscribed, the others keep running', async () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily', 'hourly']);
  subs.forEach((s) => s.resolve());
  await flush();
  subs[1].push(answer(0));
  feed.sync(connection, 'weather.home', ['daily']);
  expect(subs.map((s) => s.unsubbed)).toEqual([0, 1]);
  expect(feed.entries('hourly')).toBeNull();
  expect(feed.active).toBe(1);
});

test('a new entity restarts the subscriptions', async () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily']);
  subs[0].resolve();
  await flush();
  feed.sync(connection, 'weather.work', ['daily']);
  expect(subs[0].unsubbed).toBe(1);
  expect(subs).toHaveLength(2);
  expect(subs[1].msg.entity_id).toBe('weather.work');
});

test('no connection or no entity stops everything', async () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily']);
  subs[0].resolve();
  await flush();
  feed.sync(undefined, 'weather.home', ['daily']);
  expect(subs[0].unsubbed).toBe(1);
  expect(feed.active).toBe(0);
  feed.sync(connection, undefined, ['daily']);
  expect(subs).toHaveLength(1);
});

test('a failed subscription is remembered and not retried on every paint', async () => {
  const { connection, subs } = fake();
  let paints = 0;
  const feed = new ForecastFeed(() => paints++);
  feed.sync(connection, 'weather.home', ['daily']);
  subs[0].reject();
  await flush();
  expect(feed.hasFailed('daily')).toBe(true);
  expect(paints).toBe(1);
  feed.sync(connection, 'weather.home', ['daily']);
  expect(subs).toHaveLength(1);
});

test('a failure after stopping does not mark the type failed', async () => {
  const { connection, subs } = fake();
  const feed = new ForecastFeed(() => undefined);
  feed.sync(connection, 'weather.home', ['daily']);
  feed.stop();
  subs[0].reject();
  await flush();
  expect(feed.hasFailed('daily')).toBe(false);
});
