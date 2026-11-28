import { beforeEach, describe, expect, it, vi } from 'vitest';

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  return data;
}

async function load() {
  vi.resetModules();
  return import('@/features/sky/application/nightsky-settings.store');
}

describe('useNightSkySettings', () => {
  beforeEach(() => stubStorage());

  it('starts with the lines and the space station on', async () => {
    const { useNightSkySettings } = await load();
    expect(useNightSkySettings.getState()).toMatchObject({ lines: true, iss: true });
  });

  it('changes one choice without touching the other and keeps it on this device', async () => {
    const data = stubStorage();
    const { useNightSkySettings } = await load();
    useNightSkySettings.getState().set({ iss: false });
    expect(useNightSkySettings.getState()).toMatchObject({ lines: true, iss: false });
    expect(JSON.parse(data.get('housey-nightsky') ?? '{}').state).toEqual({
      lines: true,
      iss: false,
    });
  });

  it('restores what was saved and falls back per field when a saved value is damaged', async () => {
    stubStorage({
      'housey-nightsky': JSON.stringify({ state: { lines: false, iss: 'yes' }, version: 1 }),
    });
    const { useNightSkySettings } = await load();
    expect(useNightSkySettings.getState()).toMatchObject({ lines: false, iss: true });
  });
});
