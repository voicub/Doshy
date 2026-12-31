'use client';
import HdriEnv from '@/features/polyhaven/presentation/hdri-env';
import SkyEnv from '@/features/sky/presentation/sky-env';
import { Studio } from '@/features/scene3d/presentation/studio-env';

/**
 * The scene's image based lighting, in its own chunk: drei's Environment, the HDR and EXR loaders and the zip code behind them (~120 KB raw) are only needed by the tiers that light with an
 * environment (`knobs().ibl` or `studioEnv`); Eco draws without one and never downloads them (docs/performance-load.md). `scene-3d.tsx` loads this lazily.
 */
export default function SceneEnv({ garden, ibl }: { garden: boolean; ibl: boolean }) {
  return ibl ? <HdriEnv garden={garden} fallback={<SkyEnv garden={garden} />} /> : <Studio />;
}
