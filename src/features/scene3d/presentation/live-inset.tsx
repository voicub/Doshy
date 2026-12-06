'use client';
import { useThree } from '@react-three/fiber';
import { useEffect, useSyncExternalStore } from 'react';
import { useFreeArea } from '@/core/hooks/use-free-area';
import { contentShift } from '@/core/lib/view-inset.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useWalkActive } from '@/features/walkthrough/application/walk.store';
import { isOrtho } from '@/features/scene3d/domain/camera.utils';

const subscribeWall = (notify: () => void) => {
  const mo = new MutationObserver(notify);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-wall'] });
  return () => mo.disconnect();
};
const wallShown = () => document.documentElement.hasAttribute('data-wall');

/**
 * Live on a compact screen (phone, Pi): the top strip, the mode bar and the open sheet or side panel cover part of the canvas, so the picture is moved (a view offset of the
 * isometric camera) until the middle of what stays visible shows the middle of the scene. It is a frame change only: applied in an effect when the covered part changes,
 * never per frame, and instantly (the panels slide in by themselves; an ease would be a render loop). With nothing open the offset is just the bars'. Cleared on unmount.
 * No shift on a regular layout, in cinema mode, while walking, on the wall display, or in Room mode: the Rig already centres and fits the room in what `hudInset` measures there.
 */
export default function LiveInset() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const { free } = useFreeArea(size.width, size.height); // empty insets on a regular layout, so the shift below is zero there
  const off = useStore((s) => s.cinema || s.isolatedRoom !== null);
  const walking = useWalkActive();
  const wall = useSyncExternalStore(subscribeWall, wallShown, () => false);
  const skip = off || walking || wall;

  useEffect(() => {
    if (skip || !isOrtho(camera)) return;
    const s = contentShift(size.width, size.height, free);
    if (s.x || s.y)
      camera.setViewOffset(size.width, size.height, -s.x, -s.y, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    invalidate(); // the canvas draws on demand
    return () => {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      invalidate();
    };
  }, [camera, skip, size.width, size.height, free, invalidate]);
  return null;
}
