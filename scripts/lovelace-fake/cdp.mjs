// A minimal Chrome DevTools Protocol client (Node's own WebSocket and fetch, no dependency) for the browser test of the fake Lovelace page: launch a private headless Chrome,
// open a page, evaluate in it, collect console errors and exceptions.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/** CHROME_BIN, else a Chrome for Testing the harness installed, else a usual install; null when there is none. */
export function findChrome() {
  if (process.env.CHROME_BIN && existsSync(process.env.CHROME_BIN)) return process.env.CHROME_BIN;
  const base = join(homedir(), '.omp/puppeteer/chrome');
  if (existsSync(base)) {
    for (const v of readdirSync(base)
      .filter((d) => !d.endsWith('.lock'))
      .sort()
      .reverse()) {
      for (const p of [
        `${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
        `${v}/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
        `${v}/chrome-linux64/chrome`,
      ])
        if (existsSync(join(base, p))) return join(base, p);
    }
  }
  return (
    [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
    ].find((p) => existsSync(p)) ?? null
  );
}

export async function launchChrome(bin, port) {
  const dir = mkdtempSync(join(tmpdir(), 'doshy-chrome-'));
  const proc = spawn(
    bin,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${dir}`,
      '--no-first-run',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-features=CalculateNativeWinOcclusion',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  return {
    port,
    close() {
      proc.kill('SIGKILL');
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

/** One page: `eval(expression)` (awaits promises, returns the value), `goto(url)`, `emulate({width, height, reducedMotion, scale, touch})`, and the console errors seen so far in `problems`. */
export async function openPage(port) {
  const target = await (
    await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })
  ).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => {
    ws.onopen = ok;
    ws.onerror = bad;
  });
  let id = 0;
  const waiting = new Map();
  const problems = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, bad } = waiting.get(msg.id);
      waiting.delete(msg.id);
      return msg.error ? bad(new Error(msg.error.message)) : ok(msg.result);
    }
    if (msg.method === 'Runtime.exceptionThrown')
      problems.push(
        `exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`,
      );
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')
      problems.push(
        `console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`,
      );
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error')
      problems.push(`log: ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
  };
  const send = (method, params = {}) =>
    new Promise((ok, bad) => {
      const n = ++id;
      waiting.set(n, { ok, bad });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  return {
    problems,
    send,
    async eval(expression) {
      const r = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails)
        throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async goto(url) {
      await send('Page.bringToFront'); // only a foreground page paints
      await send('Emulation.setFocusEmulationEnabled', { enabled: true });
      await send('Page.navigate', { url });
    },
    async emulate({ width, height = 900, reducedMotion = false, scale = 1, touch }) {
      const mobile = touch ?? width < 600;
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: scale,
        mobile,
      });
      await send('Emulation.setTouchEmulationEnabled', {
        enabled: mobile,
        maxTouchPoints: mobile ? 5 : 1,
      });
      await send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
        ],
      });
    },
    async close() {
      ws.close();
      await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => undefined);
    },
  };
}
