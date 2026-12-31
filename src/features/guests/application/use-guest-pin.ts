import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/guests/domain/guests.module';
import type { IGuestApiClient } from '@/features/guests/domain/guest-api.http.repository.interface';
import { PIN_RE } from '@/features/guests/domain/guest-links.constants';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

const api = getInjection<IGuestApiClient>(GUESTS_TYPES.ApiClient);

/**
 * The PIN prompt of a guest link. Wrong PINs are counted by the server (5 tries, then a 15 minute wait): this says how many are left (`message`) and `waiting` holds the
 * form still during the wait. `submit` resolves `unlocked` when the server took the PIN (the page then loads the plan, `onUnlocked`), `refused` when the server did not (the form clears and focuses the field) and `ignored` when nothing was sent (busy, waiting or not a PIN).
 */
export function useGuestPin(token: string, onUnlocked: () => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const waiting = waitUntil > now;

  useEffect(() => {
    if (!waiting) return undefined; // the second counter stops with the wait
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waiting]);

  const submit = async (pin: string): Promise<'unlocked' | 'refused' | 'ignored'> => {
    if (busy || waiting) return 'ignored';
    if (!PIN_RE.test(pin)) {
      setMessage('A PIN is 4 to 8 digits.');
      return 'ignored';
    }
    setBusy(true);
    setMessage('');
    const r = await api.sendPin(token, pin);
    setBusy(false);
    if (r.ok) {
      onUnlocked();
      return 'unlocked';
    }
    setMessage(r.message);
    if (r.retryAfter) {
      setNow(Date.now());
      setWaitUntil(Date.now() + r.retryAfter * 1000);
    }
    return 'refused';
  };

  return { busy, message, waiting, submit };
}
