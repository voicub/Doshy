import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { EverythingHttpRepository } from '@/features/devices/data/everything.http.repository';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { DEVICE_KEYS, MAGIC } from '@/features/devices/domain/everything-file.utils';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

/** The two methods of the plan sync contract the repository uses. */
class FakePlanSync {
  flushes = 0;
  reloads = 0;
  failFlush = false;
  async flushNow(): Promise<void> {
    this.flushes++;
    if (this.failFlush) throw new Error('offline');
  }
  discardLocalAndReload(): void {
    this.reloads++;
  }
}

const DB = new Uint8Array([1, 2, 3, 4, 5]);
const realFetch = globalThis.fetch;
let storage: Map<string, string>;
let sync: FakePlanSync;
let requests: { url: string; init?: RequestInit }[];

function stubFetch(res: () => Response | Promise<Response>) {
  requests = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init });
    return res();
  }) as typeof fetch;
}

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
  });
  sync = bindFake(PLANS_TYPES.PlanSync, new FakePlanSync());
  stubFetch(() => new Response(DB));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.unstubAllGlobals();
  resetFakes();
});

describe('EverythingHttpRepository.buildEverything', () => {
  it('flushes pending saves first, then downloads the backup into one named file', async () => {
    const { blob, name } = await new EverythingHttpRepository().buildEverything();
    expect(sync.flushes).toBe(1);
    expect(requests[0].url).toBe('/api/db/backup');
    expect(name).toMatch(/^doshy-everything-\d{4}-\d{2}-\d{2}\.housey$/);
    expect(await blob.slice(0, MAGIC.length).text()).toBe(MAGIC);
    expect(blob.size).toBeGreaterThan(DB.length + MAGIC.length);
  });

  it('still builds the file when the flush fails', async () => {
    sync.failFlush = true;
    await expect(new EverythingHttpRepository().buildEverything()).resolves.toBeDefined();
  });

  it('raises NetError when the server cannot be reached', async () => {
    stubFetch(() => {
      throw new TypeError('fetch failed');
    });
    await expect(new EverythingHttpRepository().buildEverything()).rejects.toBeInstanceOf(NetError);
  });

  it('raises ApiError 502 when the backup is refused', async () => {
    stubFetch(() => new Response('', { status: 500 }));
    const err = await new EverythingHttpRepository().buildEverything().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 502 });
  });

  it("puts this device's settings in the header and nothing else", async () => {
    storage.set(DEVICE_KEYS[0], 'layout-v');
    storage.set('housey-secret-other', 'x');
    const repo = new EverythingHttpRepository();
    const { blob } = await repo.buildEverything();
    const opened = await repo.openEverything(new File([blob], 'x.housey'));
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.header.device).toEqual({ [DEVICE_KEYS[0]]: 'layout-v' });
  });
});

describe('EverythingHttpRepository.openEverything', () => {
  it('rejects a file that is not an export, with a sentence', async () => {
    const opened = await new EverythingHttpRepository().openEverything(
      new File(['just some text, not an export'], 'x.housey'),
    );
    expect(opened).toMatchObject({ ok: false });
    if (!opened.ok) expect(opened.error).toMatch(/not a Doshy export/);
  });

  it('rejects a file cut short', async () => {
    const repo = new EverythingHttpRepository();
    const { blob } = await repo.buildEverything();
    const opened = await repo.openEverything(new File([blob.slice(0, blob.size - 1)], 'x.housey'));
    expect(opened).toMatchObject({ ok: false });
  });

  it('accepts what buildEverything made and hands back the database bytes', async () => {
    const repo = new EverythingHttpRepository();
    const { blob } = await repo.buildEverything();
    const opened = await repo.openEverything(new File([blob], 'x.housey'));
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(new Uint8Array(await opened.db.arrayBuffer())).toEqual(DB);
  });
});

describe('EverythingHttpRepository.importEverything', () => {
  it('uploads the database, writes the settings back, then reloads from the server', async () => {
    storage.set(DEVICE_KEYS[1], 'display-v');
    const repo = new EverythingHttpRepository();
    const { blob } = await repo.buildEverything();
    const opened = await repo.openEverything(new File([blob], 'x.housey'));
    if (!opened.ok) throw new Error('should open');
    storage.clear();
    stubFetch(() => Response.json({}));
    await repo.importEverything(opened);
    expect(requests[0].url).toBe('/api/db/backup');
    expect(requests[0].init?.method).toBe('POST');
    expect(storage.get(DEVICE_KEYS[1])).toBe('display-v');
    expect(sync.reloads).toBe(1);
  });

  it('does not reload when the server refuses the backup', async () => {
    const repo = new EverythingHttpRepository();
    const { blob } = await repo.buildEverything();
    const opened = await repo.openEverything(new File([blob], 'x.housey'));
    if (!opened.ok) throw new Error('should open');
    stubFetch(() => Response.json({ error: 'bad' }, { status: 400 }));
    await expect(repo.importEverything(opened)).rejects.toBeDefined();
    expect(sync.reloads).toBe(0);
  });
});
