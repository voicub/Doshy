import { useLayoutEffect } from 'react';
import type { BufferAttribute, BufferGeometry } from 'three';
import { metricUv } from '@/features/plans/domain/shell-detail.utils';

/** World-metre uvs for a geometry that is already in world coordinates (a floor or slab with holes cut in it): one tile spans `tile` metres. No-op without a geometry or tile. */
export function useMetricUv(geo: BufferGeometry | null, tile: number | undefined) {
  useLayoutEffect(() => {
    if (!geo || !tile) return;
    const uv = geo.getAttribute('uv') as BufferAttribute;
    metricUv(
      geo.getAttribute('position').array,
      geo.getAttribute('normal').array,
      uv.array as Float32Array,
      [0, 0, 0],
      () => ({ tile }),
    );
    uv.needsUpdate = true;
  }, [geo, tile]);
}
