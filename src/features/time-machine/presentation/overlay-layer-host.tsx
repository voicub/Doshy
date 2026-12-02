'use client';
import { Component, type ReactNode } from 'react';
import {
  useActiveOverlays,
  type ActiveOverlay,
} from '@/features/time-machine/application/use-overlay-layer';

/** A layer that throws must not take the whole scene down: it draws nothing and the rest carries on. */
class LayerBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Slot({ layer, levelId }: { layer: ActiveOverlay; levelId: string }) {
  const { def, opacity, mode } = layer;
  const available = def.useAvailable?.() ?? true; // a layer's own hook: a circuit layer with no fuse box has nothing to draw
  return available ? <def.Scene levelId={levelId} opacity={opacity} mode={mode} /> : null;
}

/**
 * Draws every active overlay layer inside one level (mounted by the 3D levels next to the heat map, so y = 0 is that floor).
 * Registered layers: src/features/time-machine/application/overlay-layer.registry.ts.
 */
export default function OverlayLayerHost({ levelId }: { levelId: string }) {
  const active = useActiveOverlays();
  if (!active.length) return null;
  return (
    <>
      {active.map((layer) => (
        <LayerBoundary key={layer.def.id}>
          <Slot layer={layer} levelId={levelId} />
        </LayerBoundary>
      ))}
    </>
  );
}
