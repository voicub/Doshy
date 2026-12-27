// Minimal Chrome DevTools Protocol client for the runtime benchmark (scripts/perf/runtime-bench.mjs). No dependencies: Node's global WebSocket and fetch.
//   launchChrome({ chrome, port })   start a private headless Chrome (own profile folder) and wait for its debugging port
//   openTab(cdpUrl)                  a new tab on a running Chrome (yours or the one launchChrome started), as a session you can `send` to
// Only the tab and the Chrome this module started are ever closed.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One CDP connection: `send(method, params)` resolves with the result, `on(method, fn)` listens to events. */
export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error(`cannot open ${wsUrl}`)), { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id !== undefined) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (!p) return;
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
      else p.resolve(msg.result);
      return;
    }
    for (const fn of listeners.get(msg.method) ?? []) fn(msg.params, msg.sessionId);
  });
  return {
    // `sessionId`: a flat session of the browser connection (Target.attachToTarget with flatten), e.g. a cross-origin iframe
    send: (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++nextId;
        pending.set(id, { resolve, reject, method });
        ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      }),
    on(method, fn) {
      listeners.set(method, [...(listeners.get(method) ?? []), fn]);
    },
    close: () => ws.close(),
  };
}

async function waitForPort(cdpUrl, ms = 20_000) {
  const until = Date.now() + ms;
  for (;;) {
    try {
      const res = await fetch(`${cdpUrl}/json/version`);
      if (res.ok) return;
    } catch {
      /* not listening yet */
    }
    if (Date.now() > until) throw new Error(`Chrome did not open ${cdpUrl}`);
    await sleep(200);
  }
}

/** Start a private headless Chrome on `port` (you verify the port is free) with a throwaway profile. Returns the CDP url and a `stop()` that kills only this process. */
export async function launchChrome({ chrome, port, width = 800, height = 500, flags = [] }) {
  const profile = mkdtempSync(join(tmpdir(), 'doshy-bench-'));
  const child = spawn(
    chrome,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--enable-unsafe-swiftshader', // software WebGL: the only GL a headless machine has
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      `--window-size=${width},${height}`,
      ...flags,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const cdpUrl = `http://127.0.0.1:${port}`;
  await waitForPort(cdpUrl);
  return {
    cdpUrl,
    stop() {
      child.kill('SIGTERM');
      // Chrome is still writing for a moment after SIGTERM: retry, and never let a leftover profile crash the run
      setTimeout(() => {
        try {
          rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
        } catch {
          /* /tmp is cleaned by the system */
        }
      }, 3000);
    },
  };
}

/** A new tab on the Chrome at `cdpUrl`. `close()` closes this tab only. */
export async function openTab(cdpUrl, url = 'about:blank') {
  const res = await fetch(`${cdpUrl}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`cannot open a tab: HTTP ${res.status}`);
  const target = await res.json();
  const session = await connect(target.webSocketDebuggerUrl);
  return {
    ...session,
    targetId: target.id,
    async close() {
      session.close();
      await fetch(`${cdpUrl}/json/close/${target.id}`).catch(() => undefined);
    },
  };
}

export { sleep };
