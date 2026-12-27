// The fault injection of the fake Home Assistant (scripts/perf/fake-ha.mjs, fake-ha-faults.mjs): held WebSocket commands, failure rate, state pushes, restart, stats.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { startFakeHa } from './perf/fake-ha.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fakes = [];
const start = async (options = {}) => {
  const fake = await startFakeHa({ port: 0, entities: 40, ...options });
  fakes.push(fake);
  return fake;
};
after(() => Promise.all(fakes.map((f) => f.close())));

/** An authenticated WebSocket to the fake: `ask(msg)` resolves with the matching reply, pushed events go to `events`. */
async function connect(fake, { authenticate = true } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${fake.port}/api/websocket`);
  const events = [];
  const waiting = new Map();
  let nextId = 1;
  let onAuth;
  const authed = new Promise((resolve) => (onAuth = resolve));
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'auth_required' && authenticate)
      ws.send(JSON.stringify({ type: 'auth', access_token: 'fake-token' }));
    else if (m.type === 'auth_ok') onAuth();
    else if (m.type === 'event') events.push(m);
    else waiting.get(m.id)?.(m);
  });
  const closed = new Promise((resolve) => ws.addEventListener('close', resolve, { once: true }));
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('ws error')), { once: true });
  });
  if (authenticate) await authed;
  return {
    ws,
    events,
    closed,
    ask: (msg) =>
      new Promise((resolve) => {
        const id = nextId++;
        waiting.set(id, resolve);
        ws.send(JSON.stringify({ ...msg, id }));
      }),
  };
}
const post = (fake, path, body) =>
  fetch(`${fake.url}${path}`, {
    method: 'POST',
    headers: { authorization: 'Bearer fake-token' },
    body: JSON.stringify(body),
  }).then((r) => r.json());
const rest = (fake, path) =>
  fetch(`${fake.url}${path}`, { headers: { authorization: 'Bearer fake-token' } });

test('ws stall holds commands but not ping, and is settable at run time', async () => {
  const fake = await start({ wsStallMs: 200 });
  const c = await connect(fake);
  const t0 = Date.now();
  assert.equal((await c.ask({ type: 'ping' })).type, 'pong');
  assert.ok(Date.now() - t0 < 150, 'ping is not held');
  const t1 = Date.now();
  assert.equal((await c.ask({ type: 'get_config' })).success, true);
  assert.ok(Date.now() - t1 >= 190, 'a command waits for the stall');
  await post(fake, '/__mode', { wsStallMs: 0 });
  const t2 = Date.now();
  await c.ask({ type: 'get_config' });
  assert.ok(Date.now() - t2 < 150, 'no stall after the mode change');
  c.ws.close();
});

test('a huge ws stall never answers', async () => {
  const fake = await start({ wsStallMs: 1e12 });
  const c = await connect(fake);
  const answer = await Promise.race([c.ask({ type: 'get_config' }), sleep(300).then(() => 'none')]);
  assert.equal(answer, 'none');
  assert.equal(fake.stats().wsCommands.get_config, 1, 'the command still counts');
  c.ws.close();
});

test('fail rate 1 fails REST and WebSocket commands, 0 does not', async () => {
  const fake = await start({ errorRate: 1 });
  assert.equal((await rest(fake, '/api/config')).status, 500);
  const c = await connect(fake);
  const reply = await c.ask({ type: 'get_config' });
  assert.equal(reply.success, false);
  await post(fake, '/__mode', { errorRate: 0 });
  assert.equal((await rest(fake, '/api/config')).status, 200);
  c.ws.close();
});

test('subscribe_events pushes state_changed for /__state and service calls, nothing before subscribing', async () => {
  const fake = await start();
  const c = await connect(fake);
  await post(fake, '/__state', { entity_id: 'sensor.before', state: '1' });
  const result = await c.ask({ type: 'subscribe_events', event_type: 'state_changed' });
  assert.equal(result.success, true);
  assert.equal(result.result, null);
  await post(fake, '/__state', { entity_id: 'sensor.before', state: '2' });
  await sleep(50);
  assert.equal(c.events.length, 1);
  const { id, event } = c.events[0];
  assert.equal(id, 1);
  assert.equal(event.event_type, 'state_changed');
  assert.equal(event.data.entity_id, 'sensor.before');
  assert.equal(event.data.old_state.state, '1');
  assert.equal(event.data.new_state.state, '2');
  assert.equal(event.origin, 'LOCAL');
  assert.ok(event.time_fired);
  const lightId = [...(await (await rest(fake, '/api/states')).json())].find((s) =>
    s.entity_id.startsWith('light.'),
  ).entity_id;
  await post(fake, '/api/services/light/toggle', { entity_id: lightId });
  await sleep(30);
  assert.equal(c.events.length, 2, 'a service call pushes too');
  assert.equal(fake.stats().ws.subscribers, 1);
  c.ws.close();
});

test('subscribe_entities sends a full first message, then compressed changes', async () => {
  const fake = await start();
  const c = await connect(fake);
  await c.ask({ type: 'subscribe_entities' });
  await sleep(30);
  assert.ok(Object.keys(c.events[0].event.a).length >= 40);
  await post(fake, '/__state', { entity_id: 'sensor.x', state: '7' });
  await sleep(30);
  assert.equal(c.events.at(-1).event.c['sensor.x']['+'].s, '7');
  c.ws.close();
});

test('unsubscribe_events stops the pushes', async () => {
  const fake = await start();
  const c = await connect(fake);
  await c.ask({ type: 'subscribe_events', event_type: 'state_changed' });
  await c.ask({ type: 'unsubscribe_events', subscription: 1 });
  await post(fake, '/__state', { entity_id: 'sensor.y', state: '1' });
  await sleep(30);
  assert.equal(c.events.length, 0);
  c.ws.close();
});

test('restart destroys sockets, refuses connections for downMs, then serves again and counts it', async () => {
  const fake = await start();
  const c = await connect(fake);
  assert.equal((await post(fake, '/__restart', { downMs: 250 })).ok, true);
  await c.closed;
  await assert.rejects(rest(fake, '/api/config'), 'connection refused while down');
  assert.equal(fake.stats().restarts, 1);
  const until = Date.now() + 3000;
  let status = 0;
  while (status !== 200 && Date.now() < until) {
    status = await rest(fake, '/api/config').then(
      (r) => r.status,
      () => 0,
    );
    await sleep(50);
  }
  assert.equal(status, 200);
  assert.ok(fake.stats().totals.rest >= 1, 'stats survive the restart');
  const again = await connect(fake);
  assert.equal(fake.stats().ws.opened, 2);
  again.ws.close();
});

test('stats count connections, authenticated sockets, subscribers, events and commands', async () => {
  const fake = await start();
  const a = await connect(fake);
  const b = await connect(fake, { authenticate: false });
  await a.ask({ type: 'subscribe_events', event_type: 'state_changed' });
  await a.ask({ type: 'get_config' });
  await post(fake, '/__state', { entity_id: 'sensor.z', state: '1' });
  await rest(fake, '/api/config');
  await sleep(30);
  let s = fake.stats();
  assert.equal(s.ws.opened, 2);
  assert.equal(s.ws.open, 2);
  assert.equal(s.ws.authenticated, 1);
  assert.equal(s.ws.subscribers, 1);
  assert.equal(s.ws.eventsPushed, 1);
  assert.equal(s.wsCommands.subscribe_events, 1);
  assert.equal(s.wsCommands.get_config, 1);
  assert.equal(s.perPath['GET /api/config'].count, 1);
  a.ws.close();
  b.ws.close();
  await Promise.all([a.closed, b.closed]);
  await sleep(30);
  s = fake.stats();
  assert.equal(s.ws.closed, 2);
  assert.equal(s.ws.open, 0);
  assert.equal(s.ws.subscribers, 0);
});

test('churn changes sensors on its own and pushes them to subscribers', async () => {
  const fake = await start({ churnPerSecond: 5 });
  const c = await connect(fake);
  await c.ask({ type: 'subscribe_events', event_type: 'state_changed' });
  await sleep(1300);
  assert.ok(c.events.length >= 5, `got ${c.events.length} events`);
  await post(fake, '/__mode', { churnPerSecond: 0 });
  c.ws.close();
});
