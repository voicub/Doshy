'use client';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import CircuitTool from './circuit-tool';
import WifiSurveyTool from './wifi-survey-tool';

/** The plan layer of the Circuits and Wi-Fi survey tools (the plan editor mounts it for every tool and it draws only for its own). */
export default function InfraPlanLayer(p: LayerProps & { tool: string }) {
  if (p.tool === 'circuits') return <CircuitTool {...p} />;
  if (p.tool === 'wifi') return <WifiSurveyTool {...p} />;
  return null;
}
