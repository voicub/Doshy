'use client';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { createGovernor } from '@/core/lib/quality-governor.utils';
import { knobsFor, useQuality } from '@/core/lib/quality.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useGraphicsNotice } from '@/core/lib/graphics-notice.store';

/** Watches frame times and steps the graphics tier down one notch when the machine cannot keep up (decision logic: src/core/lib/quality-governor.utils.ts). Renders nothing. */
export default function QualityGovernor() {
  const governor = useMemo(() => createGovernor(), []);
  const environment = useStore((s) => s.environment);
  const view = useStore((s) => s.view);

  // a new environment or mode rebuilds shaders and geometry: measure again from scratch
  useEffect(() => governor.reset(), [governor, environment, view]);
  useEffect(() => {
    const onVisible = () => governor.reset();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [governor]);

  useFrame((_, dt) => {
    if (document.hidden) return;
    const state = useQuality.getState();
    const knobs = knobsFor(state);
    const next = governor.frame(
      dt * 1000,
      state.tier,
      state.manual,
      knobs.godrays !== 'off',
      knobs.volumetric !== 'off',
    );
    if (!next) return;
    if (next === 'godrays') state.setGodrays('off');
    else if (next === 'volumetric') state.setVolumetric('off');
    else state.setTier(next, false);
    useGraphicsNotice.getState().show(next);
  });
  return null;
}
