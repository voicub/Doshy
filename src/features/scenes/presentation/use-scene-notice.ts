'use client';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import {
  dismissSceneRun,
  restorePrevious,
  useSceneRun,
} from '@/features/scenes/application/scenes-run.store';
import { sceneRunProblems, sceneRunTitle } from './scene-run-text.utils';

/**
 * What the last scene did: running, done, or which devices did not answer, with "Restore previous". The answer to a tap, so it ranks above warnings; a scene that had
 * trouble is a warning and stays until closed, a good one is a calm notice the scene store takes down after 12 s.
 */
export function useSceneNotice(): TrayNotice | null {
  const run = useSceneRun((s) => s.run);
  return useMemo<TrayNotice | null>(() => {
    if (!run) return null;
    const bad = run.phase === 'failed' || run.phase === 'partial';
    const canRestore =
      run.phase !== 'running' && !run.restored && Object.keys(run.before).length > 0;
    return {
      id: `scene:${run.id}:${run.phase}:${run.restored ? 'restored' : ''}`,
      key: 'scene',
      severity: bad ? 'warning' : run.phase === 'done' ? 'success' : 'info',
      title: sceneRunTitle(run),
      text: sceneRunProblems(run).join(' '),
      reply: true,
      actions: canRestore
        ? [
            {
              label: 'Restore previous',
              icon: ArrowCounterClockwiseIcon,
              onClick: () => void restorePrevious(),
            },
          ]
        : undefined,
      onDismiss: dismissSceneRun,
    };
  }, [run]);
}
