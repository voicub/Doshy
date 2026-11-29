import { useCallback, useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/guests/domain/guests.module';
import { ApiError } from '@/core/services/db/db-http.utils';
import type { GuestLinkInfo, NewLinkInput } from '@/features/guests/domain/guest-link.model';
import type { IGuestLinksClient } from '@/features/guests/domain/guest-links.http.repository.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

const client = getInjection<IGuestLinksClient>(GUESTS_TYPES.LinksClient);

const problem = (e: unknown): string =>
  e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong. Try again.';

/** The owner's links of one plan: the list, a failure in words, and making and turning off a link. `id` null = the plan is still opening. */
export function useGuestLinks(id: number | null) {
  const [links, setLinks] = useState<GuestLinkInfo[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (id === null) return;
    try {
      setLinks(await client.list(id));
    } catch (e) {
      setError(problem(e));
    }
  }, [id]);
  useEffect(() => void reload(), [reload]);

  /** Makes a link; the new one (with its token, shown once) or null after the failure was put in `error`. */
  const make = async (input: Omit<NewLinkInput, 'dashboardId'>) => {
    if (id === null) return null;
    setBusy(true);
    setError('');
    try {
      const made = await client.create({ ...input, dashboardId: id });
      await reload();
      return made;
    } catch (err) {
      setError(problem(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async (linkId: string): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await client.revoke(linkId);
      await reload();
      return true;
    } catch (err) {
      setError(problem(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { links, error, setError, busy, make, turnOff };
}
