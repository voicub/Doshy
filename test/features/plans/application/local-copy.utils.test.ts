import { beforeEach, describe, expect, it, vi } from 'vitest';

type Mem = Storage & { data: Map<string, string> };
const memory = (): Mem => {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
};

/** The module decides at load time whether this page is embedded, so each case loads a fresh copy on its own address. */
async function load(
  address: { search: string; pathname: string },
  local = memory(),
  session = memory(),
) {
  vi.resetModules();
  vi.stubGlobal('location', address);
  vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
  return { local, session, ...(await import('@/features/plans/application/local-copy.utils')) };
}

describe('local copy storage', () => {
  beforeEach(() => vi.resetModules());

  it('uses localStorage on a normal page', async () => {
    const { local, session, embedded, write, read, forget } = await load({
      search: '',
      pathname: '/',
    });
    expect(embedded).toBe(false);
    write('k', 'v');
    expect(local.getItem('k')).toBe('v');
    expect(session.getItem('k')).toBeNull();
    expect(read('k')).toBe('v');
    forget('k');
    expect(read('k')).toBeNull();
  });

  it('keeps an embedded page and a mobile dashboard page in sessionStorage, away from the owner copy', async () => {
    for (const address of [
      { search: '?embed=1', pathname: '/' },
      { search: '', pathname: '/m/7' },
      { search: '', pathname: '/m' },
    ]) {
      const { local, session, embedded, write } = await load(address);
      expect(embedded).toBe(true);
      write('k', 'v');
      expect(session.getItem('k')).toBe('v');
      expect(local.getItem('k')).toBeNull();
    }
  });

  it('does not take a page that only starts like /m for a dashboard page', async () => {
    const { embedded } = await load({ search: '', pathname: '/map' });
    expect(embedded).toBe(false);
  });

  it('reads as nothing there and drops writes when storage is blocked or full', async () => {
    const blocked = memory();
    blocked.getItem = () => {
      throw new Error('blocked');
    };
    blocked.setItem = () => {
      throw new Error('full');
    };
    const { read, write } = await load({ search: '', pathname: '/' }, blocked);
    expect(read('k')).toBeNull();
    expect(() => write('k', 'v')).not.toThrow();
  });
});
