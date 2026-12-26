import { useCallback, useEffect, useState } from 'react';
import { isAbort } from '@/features/models/domain/model-finder.errors';
import type { IModelFinderClient } from '@/features/models/domain/model-finder.model';
import type { StatusList } from '@/features/models/domain/model-finder-source.utils';

/** Which libraries this server can use: asked once when the finder opens, and again on "Check again". `null` until the server has answered (or when it could not). */
export function useSourceStatus(client: IModelFinderClient): {
  status: StatusList;
  refresh: () => Promise<void>;
} {
  const [status, setStatus] = useState<StatusList>(null);
  const refresh = useCallback(async () => {
    try {
      setStatus(await client.status());
    } catch (e) {
      if (!isAbort(e)) setStatus(null); // unknown: nothing is blocked, a real refusal still comes with its own steps
    }
  }, [client]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { status, refresh };
}
