'use client';
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect, useRef, useState } from 'react';
import type { CameraSnapshot } from '@/features/devices/domain/camera-snapshot.model';
import type { ICameraRepository } from '@/features/devices/domain/camera.repository.interface';

/**
 * Live snapshot of a camera: refreshed every few seconds through /api/ha/camera while the card is open and the page visible, and only then.
 * Read-only (a picture, nothing else): closing the card or hiding the tab stops every request.
 */
export function useCameraSnapshot(
  repository: ICameraRepository,
  entity: string,
  every: number,
  attempt = 0,
): CameraSnapshot {
  const [src, setSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<CameraSnapshot['status']>('loading');
  const [at, setAt] = useState<number | null>(null);
  const url = useRef<string | null>(null);
  useEffect(() => {
    let etag: string | null = null;
    let ctl: AbortController | undefined;
    const tick = async () => {
      ctl?.abort(); // a slow answer of the last tick must not land after this one
      const mine = new AbortController();
      ctl = mine;
      try {
        const still = await repository.still(entity, etag, mine.signal);
        if (mine.signal.aborted) return; // closed or replaced while the answer was on its way: no object URL for nobody
        if (still.kind === 'image') {
          const next = URL.createObjectURL(still.blob);
          etag = still.etag;
          const old = url.current;
          url.current = next;
          setSrc(next);
          if (old) URL.revokeObjectURL(old);
          setStatus('live');
          setAt(Date.now());
        } else if (still.kind === 'unchanged') {
          setStatus('live');
          setAt(Date.now());
        } else if (still.kind === 'failed') setStatus('error');
      } catch {
        if (!mine.signal.aborted) setStatus('error');
      }
    };
    const end = startPolling(tick, every);
    return () => {
      end();
      ctl?.abort();
    };
  }, [repository, entity, every, attempt]);
  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  return { src, status, at };
}
