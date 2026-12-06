'use client';
import { XIcon } from '@phosphor-icons/react';
import {
  dismissSceneRun,
  restorePrevious,
  useSceneRun,
} from '@/features/scenes/application/scenes-run.store';
import { sceneRunProblems, sceneRunTitle } from './scene-run-text.utils';
import './scene-toast.css';

/** The toast of the mobile dashboard: what the last scene did, with "Restore previous" to put things back as they were. The main dashboard says the same in the Notices tray (use-scene-notice.ts). */
export default function SceneToast() {
  const run = useSceneRun((s) => s.run);
  if (!run) return null;
  const bad = run.phase === 'failed' || run.phase === 'partial';
  return (
    <div
      className={`scn-toast hud ${bad ? 'warn' : ''}`}
      role={bad ? 'alert' : 'status'}
      data-phase={run.phase}
      aria-live="polite"
    >
      <i className="scn-dot" aria-hidden />
      <div className="scn-toast-text">
        <b>{sceneRunTitle(run)}</b>
        {sceneRunProblems(run).map((p) => (
          <small key={p}>{p}</small>
        ))}
      </div>
      {run.phase !== 'running' && !run.restored && Object.keys(run.before).length > 0 && (
        <button type="button" className="btn primary" onClick={() => void restorePrevious()}>
          Restore previous
        </button>
      )}
      <button
        type="button"
        className="icon-btn scn-x"
        aria-label="Dismiss"
        onClick={dismissSceneRun}
      >
        <XIcon size={14} />
      </button>
    </div>
  );
}
