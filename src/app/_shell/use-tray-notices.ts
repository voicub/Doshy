'use client';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useGraphicsTrayNotice } from '@/core/components/ui/use-graphics-notice';
import { openSettings } from '@/core/lib/settings-ui.utils';
import { useAdvisorNotice } from '@/features/advisor/presentation/use-advisor-notice';
import { useAlertNotices } from '@/features/alerts/presentation/use-alert-notices';
import { useInboxNotice } from '@/features/alerts/presentation/use-inbox-notice';
import { useHealthNotice } from '@/features/anomaly/presentation/use-health-notice';
import { anyState } from '@/features/devices/domain/states-merge.utils';
import { useToggleNotice } from '@/features/devices/presentation/use-toggle-notice';
import { useConnectionNotice } from '@/features/offline/presentation/use-connection-notice';
import { useUpdateNotice } from '@/features/offline/presentation/use-update-notice';
import { useStore } from '@/features/plans/application/plans.store';
import { usePlanNotices } from '@/features/plans/presentation/use-plan-notices';
import { useSyncNotices } from '@/features/plans/presentation/use-sync-notices';
import { useRackDoorNotice } from '@/features/racks/presentation/use-rack-door-notice';
import { useSceneNotice } from '@/features/scenes/presentation/use-scene-notice';
import { useTwinNotice } from '@/features/twin-sync/presentation/use-twin-notice';
import { useFirstRunNotice } from './use-first-run-notice';

/**
 * Every source of the Notices tray in one list, unranked (src/core/utils/notice-queue.utils.ts does the ranking). One hook per source: a source owns its own state and words,
 * the tray only sees `TrayNotice`s. `openTool` opens a tool of the Tools registry by id; `openGraphics` the Graphics section of Settings.
 */
export function useTrayNotices(
  openTool: (id: string) => void,
  openGraphics: () => void,
): TrayNotice[] {
  const alerts = useAlertNotices();
  const connection = useConnectionNotice();
  const toggle = useToggleNotice();
  const scene = useSceneNotice();
  const plan = usePlanNotices();
  const sync = useSyncNotices();
  const inbox = useInboxNotice();
  const graphics = useGraphicsTrayNotice(openGraphics);
  const update = useUpdateNotice();
  const health = useHealthNotice();
  const twin = useTwinNotice();
  const advisor = useAdvisorNotice();
  const rackDoor = useRackDoorNotice();
  const firstRun = useFirstRunNotice(openTool, () => openSettings('appearance'));
  const reached = useStore(anyState);
  return useMemo(() => {
    // before Home Assistant was ever reached the first step of the checklist says why: the connection notice would only repeat it
    const link = firstRun !== null && !reached ? null : connection;
    const single = [
      link,
      toggle,
      scene,
      inbox,
      graphics,
      update,
      health,
      twin,
      advisor,
      rackDoor,
      firstRun,
    ];
    return [...alerts, ...plan, ...sync, ...single.filter((n): n is TrayNotice => n !== null)];
  }, [
    alerts,
    connection,
    toggle,
    scene,
    plan,
    sync,
    inbox,
    graphics,
    update,
    health,
    twin,
    advisor,
    firstRun,
    rackDoor,
    reached,
  ]);
}
