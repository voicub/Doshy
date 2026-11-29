'use client';
import { useEffect } from 'react';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { useFinishKeys } from '@/features/plan-editor/application/use-layer-pointer';
import { useFitUi } from '@/features/measure/application/fit-ui.store';
import { closeArea, useMeasureUi } from '@/features/measure/application/measure-ui.store';
import MeasureAreaDraw from './measure-area-draw';
import MeasureDistance from './measure-distance';
import MeasureFit from './measure-fit';
import MeasureKept from './measure-kept';
import MeasureRoomPick from './measure-room-pick';

/** The Measure tool's layer: the kept distances and areas, and the layer of the chosen mode. Leaving the tool or the level forgets what was half done. */
export default function MeasureLayer(p: LayerProps) {
  const mode = useMeasureUi((s) => s.mode);
  useEffect(() => {
    const clear = () => {
      useMeasureUi.getState().clear();
      useFitUi.getState().clear();
    };
    clear();
    return clear;
  }, [p.activeLevel, mode]);
  useFinishKeys({
    pending: () => {
      const m = useMeasureUi.getState();
      return !!m.first || m.draft.length > 0 || useFitUi.getState().held;
    },
    cancel: () => {
      useMeasureUi.getState().clear();
      useFitUi.getState().clear();
    },
    finish: () => {
      const m = useMeasureUi.getState();
      if (m.mode !== 'area' || m.draft.length < 3) return false;
      closeArea(p.activeLevel);
      return true;
    },
  });
  return (
    <>
      <MeasureKept {...p} />
      {mode === 'distance' && <MeasureDistance {...p} />}
      {mode === 'room' && <MeasureRoomPick {...p} />}
      {mode === 'area' && <MeasureAreaDraw {...p} />}
      {mode === 'fit' && <MeasureFit {...p} />}
    </>
  );
}
