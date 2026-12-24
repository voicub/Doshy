// What the Rotate section, the R keys and the tilt rings do to the selected piece or pieces. Each call is one plan change, so one undo step. The maths is rotateItems and setTilt.
import {
  rotateItems,
  setTilt,
  type RotateAxis,
} from '@/features/plan-editor/domain/rotate-items.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { selectedIds } from './multi-select.store';

/** Degrees a key press or a stepper tap turns: the snap of the rings and the Alt/Shift-fine step. */
export const TILT_STEP = 15;
export const TILT_STEP_FINE = 1;

/** Turn the selected pieces `deg` degrees on one axis, each about its own pivot. */
export function rotateSelection(axis: RotateAxis, deg: number) {
  const ids = selectedIds();
  useStore.getState().editPlan((p) => rotateItems(p, ids, axis, deg));
}

/** Set the pitch and roll of the selected pieces (0 = upright). */
export function setSelectionTilt(to: { rx?: number; rz?: number }) {
  const ids = selectedIds();
  useStore.getState().editPlan((p) => setTilt(p, ids, to));
}
