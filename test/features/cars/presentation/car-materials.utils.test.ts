import { BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { retainGeometries } from '@/features/cars/presentation/car-materials.utils';

describe('retainGeometries', () => {
  it('frees the GPU buffers when the last car that holds a geometry lets go', () => {
    const shared = new BufferGeometry();
    const own = new BufferGeometry();
    const freeShared = vi.spyOn(shared, 'dispose');
    const freeOwn = vi.spyOn(own, 'dispose');
    const first = retainGeometries([shared, own]);
    const second = retainGeometries([shared]);
    first();
    expect(freeOwn).toHaveBeenCalledTimes(1);
    expect(freeShared).not.toHaveBeenCalled();
    second();
    expect(freeShared).toHaveBeenCalledTimes(1);
  });
});
