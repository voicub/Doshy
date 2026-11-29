import { useLayoutEffect } from 'react';
import type { BufferAttribute, BufferGeometry } from 'three';
import { turnUv } from '@/features/floor-photo/domain/floor-photo-uv.utils';
import { metricUv } from '@/features/plans/domain/shell-detail.utils';

/** World-metre uvs (one repeat of the photo spans `tile` metres) turned by `deg`, for a floor geometry already in world coordinates (one with holes cut in it). No-op without a geometry or tile. */
export function usePhotoUv(geo: BufferGeometry | null, tile: number | undefined, deg: number) {
  useLayoutEffect(() => {
    if (!geo || !tile) return;
    const uv = geo.getAttribute('uv') as BufferAttribute;
    metricUv(
      geo.getAttribute('position').array,
      geo.getAttribute('normal').array,
      uv.array as Float32Array,
      [0, 0, 0],
      () => ({ tile }),
    ); // from scratch each time: turning twice would compound
    turnUv(geo, deg);
    uv.needsUpdate = true;
  }, [geo, tile, deg]);
}
