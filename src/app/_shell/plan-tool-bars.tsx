'use client';
import OpeningToolbar from '@/features/plan-editor/presentation/opening-toolbar';
import PillarToolbar from '@/features/plan-editor/presentation/pillar-toolbar';
import WallToolbar from '@/features/plan-editor/presentation/wall-toolbar';
import AnnotateBar from '@/features/plan-editor/presentation/annotate-bar';
import MeasureBar from '@/features/measure/presentation/measure-bar';
import UtilityBar from '@/features/utilities/presentation/utility-bar';
import CircuitBar from '@/features/utilities-layers/presentation/circuit-bar';
import WifiSurveyBar from '@/features/utilities-layers/presentation/wifi-survey-bar';
import type { Tool } from '@/features/plans/domain/plan-view-state.model';

/** The bar of the plan tool in use (doors and windows, walls, ruler, pipes...). One module, so the dashboard loads all of them as ONE lazy chunk the first time a plan tool is picked (docs/performance-load.md). */
export default function PlanToolBars({ tool }: { tool: Tool }) {
  if (tool === 'door' || tool === 'window') return <OpeningToolbar />;
  if (tool === 'pillar') return <PillarToolbar />;
  if (tool === 'wall') return <WallToolbar />;
  if (tool === 'ruler') return <MeasureBar />;
  if (tool === 'annotate') return <AnnotateBar />;
  if (tool === 'pipes') return <UtilityBar />;
  if (tool === 'circuits') return <CircuitBar />;
  if (tool === 'wifi') return <WifiSurveyBar />;
  return null;
}
