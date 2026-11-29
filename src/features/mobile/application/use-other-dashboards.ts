'use client';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/mobile/domain/mobile.module';
import type { MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import type { IMobileDashboardsClient } from '@/features/mobile/domain/mobile-dashboards.http.repository.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

/** The other dashboards, read once each so the embed picker can tell which choices would loop or go too deep (`canEmbed`). null while loading, undefined = could not be read. */
export function useOtherDashboards(
  ids: readonly number[],
): ReadonlyMap<number, MobileDashboard | undefined> | null {
  const [map, setMap] = useState<ReadonlyMap<number, MobileDashboard | undefined> | null>(null);
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    const client = getInjection<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient);
    const want = key ? key.split(',').map(Number) : [];
    void Promise.all(
      want.map((id) =>
        client.get(id).then(
          (d): [number, MobileDashboard | undefined] => [id, d],
          (): [number, undefined] => [id, undefined],
        ),
      ),
    ).then((rows) => live && setMap(new Map(rows)));
    return () => {
      live = false;
    };
  }, [key]);
  return map;
}
