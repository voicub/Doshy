import { useEffect, useState } from 'react';
import { startPolling } from '@/core/utils/poll.utils';
import { getInjection } from '@/core/di/container';
import '@/features/appliances/domain/appliances.module';
import { APPLIANCES_TYPES } from '@/features/appliances/domain/appliances.types';
import { STATUS_POLL_MS } from '@/features/appliances/domain/curtain-automation.constants';
import type { ICurtainAutomationClient } from '@/features/appliances/domain/curtain-automation.http.repository.interface';
import type { CurtainAutomationStatus } from '@/features/appliances/domain/curtain-automation.model';

/**
 * What the dashboard server's dawn rule is doing (GET /api/automation/curtains), refreshed every 30 seconds while `on`. Undefined until the server has said,
 * or when it cannot be reached: the curtain card and the inspector work without it.
 */
export function useCurtainAutomationStatus(on = true): CurtainAutomationStatus | undefined {
  const [status, setStatus] = useState<CurtainAutomationStatus>();
  useEffect(() => {
    if (!on) return;
    const client = getInjection<ICurtainAutomationClient>(APPLIANCES_TYPES.CurtainAutomationClient);
    let live = true;
    const stop = startPolling(
      () =>
        client.status().then((s) => {
          if (live && s) setStatus(s);
        }),
      STATUS_POLL_MS,
    );
    return () => {
      live = false;
      stop();
    };
  }, [on]);
  return status;
}
