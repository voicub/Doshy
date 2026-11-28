import { describe, expect, it } from 'vitest';
import { readStorage } from '@/features/map/domain/map-storage.utils';

const list = (r: unknown) => (Array.isArray(r) ? r : []);

describe('readStorage', () => {
  it('is the storage part of an answer', async () => {
    expect(await readStorage(async () => [{ id: 'gym' }], list, 'x')).toEqual({
      storage: [{ id: 'gym' }],
    });
  });

  it('an answer of the wrong shape is empty storage', async () => {
    expect(await readStorage(async () => 'nope', list, 'x')).toEqual({ storage: [] });
  });

  it('a failure becomes the reason editing is off, with the rows still coming from the states', async () => {
    const denied = Object.assign(new Error('raw'), { haCode: 'unauthorized' });
    const r = await readStorage(() => Promise.reject(denied), list, 'x');
    expect(r.storage).toBeNull();
    expect(r.editError).toMatch(/administrator/);
  });
});
