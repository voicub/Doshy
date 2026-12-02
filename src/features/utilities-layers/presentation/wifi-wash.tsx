'use client';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { useKnobs } from '@/core/lib/quality.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import { CELLS, wifiView } from '@/features/utilities-layers/application/wifi-view.utils';
import { dbmColor, type Grid } from '@/features/utilities-layers/domain/wifi-grid.utils';

const Y = 0.095; // above the floor plate and the light pools, like the other washes

function textureOf(g: Grid): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = g.nx;
  c.height = g.ny;
  const ctx = c.getContext('2d');
  const img = ctx?.createImageData(g.nx, g.ny);
  if (!ctx || !img) return new CanvasTexture(c);
  for (let i = 0; i < g.dbm.length; i++) {
    const v = g.dbm[i];
    if (Number.isNaN(v)) continue;
    const [r, gr, b] = dbmColor(v);
    img.data.set([r, gr, b, 215], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

/** The Wi-Fi coverage wash on the floors of one level: the model sampled on a grid (cells by graphics detail) drawn as one textured plane. Static at every tier: it changes only when the plan or the survey does. */
export default function WifiWash({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const band = useInfraUi((s) => s.band);
  const { detail } = useKnobs();
  const grid = wifiView(plan, band, CELLS[detail]).grids.get(levelId);
  const tex = useMemo(() => (grid ? textureOf(grid) : null), [grid]);
  useEffect(() => () => tex?.dispose(), [tex]);
  if (!grid || !tex) return null;
  const w = grid.nx * grid.cell,
    h = grid.ny * grid.cell;
  return (
    <mesh
      position={[grid.x0 + w / 2, Y, grid.y0 + h / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={5}
    >
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={opacity * 0.85}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
