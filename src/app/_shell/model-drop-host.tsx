'use client';
import { useEffect, useState } from 'react';
import { dragHasFiles, filesOfDrop } from '@/core/utils/picked-files.utils';
import { useModelDrop } from '@/features/catalog/application/model-drop.store';
import { useStore } from '@/features/plans/application/plans.store';
import './model-drop-host.css';

/** A drag stays "over" while dragover keeps firing (every few tens of milliseconds); this long without one means it left or ended. */
const DRAG_IDLE_MS = 160;
/** Another window or panel is open: a file dropped now belongs to it, not to a second import. */
const dialogOpen = () => !!document.querySelector('.pd-box');

/**
 * Drop a .glb, .gltf (with its files, or a folder) or .zip anywhere on the app (the 3D scene, the catalog drawer, the My pieces list) to add it to My pieces:
 * an overlay says so while it is dragged over, and the drop opens the furniture drawer (My pieces live there) on "From my computer" of the model finder with
 * the files already chosen. NOTHING is imported on the drop: the finder asks for the credit and the owner presses Import, then the import form shows the model
 * before it is saved. A part of the screen that takes files itself (a picture drop, a backup file box, the finder's own box) cancels the event first and this
 * host sees it as handled. A finger has no drag and drop: the "From my computer" chip of the finder is the way. Replacing a placed piece by a dropped file is
 * not offered: it would need the piece under the drop point, which the scene does not give cheaply; use "Use a real model for this piece" in its inspector and
 * the same chip.
 */
export default function ModelDropHost() {
  const [over, setOver] = useState(false);

  useEffect(() => {
    let idle: number | undefined;
    const free = (e: DragEvent) => dragHasFiles(e.dataTransfer) && !e.defaultPrevented;
    const dragOver = (e: DragEvent) => {
      if (!free(e)) return;
      e.preventDefault(); // a dropped file must never make the browser leave the app for it
      if (dialogOpen()) {
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
        return;
      }
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setOver(true);
      clearTimeout(idle);
      idle = window.setTimeout(() => setOver(false), DRAG_IDLE_MS);
    };
    const drop = (e: DragEvent) => {
      if (!free(e) || !e.dataTransfer) return;
      e.preventDefault();
      clearTimeout(idle);
      setOver(false);
      if (dialogOpen()) return;
      void filesOfDrop(e.dataTransfer).then((list) => {
        if (!list.length) return;
        useModelDrop.getState().offer(list);
        if (useStore.getState().view !== 'furniture') useStore.getState().setView('furniture');
      });
    };
    window.addEventListener('dragover', dragOver);
    window.addEventListener('drop', drop);
    return () => {
      clearTimeout(idle);
      window.removeEventListener('dragover', dragOver);
      window.removeEventListener('drop', drop);
    };
  }, []);

  return over ? (
    <div className="mdh-over" aria-hidden>
      <p className="mdh-title">Drop a 3D model to add it to My pieces</p>
      <p className="mdh-sub">
        A .glb, a .gltf with its files, or a .zip. You confirm before anything is added.
      </p>
    </div>
  ) : null;
}
