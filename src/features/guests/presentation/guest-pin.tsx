'use client';
import { useEffect, useRef, useState } from 'react';
import { useGuestPin } from '@/features/guests/application/use-guest-pin';
import GuestHead from './guest-head';

/** The PIN prompt of a guest link. Wrong PINs are counted by the server (5 tries, then a 15 minute wait): the form says how many are left and holds still during the wait. */
export default function GuestPin({ token, onUnlocked }: { token: string; onUnlocked: () => void }) {
  const [pin, setPin] = useState('');
  const { busy, message, waiting, submit } = useGuestPin(token, onUnlocked);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => field.current?.focus(), []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || waiting) return;
    if ((await submit(pin)) !== 'refused') return;
    setPin('');
    field.current?.focus();
  };

  return (
    <form className="plate has-ticks guest-card" onSubmit={send} autoComplete="off">
      <GuestHead title="This view needs a PIN" />
      <p className="guest-note">Enter the PIN you were given with the link.</p>
      <label className="field">
        <span className="label">PIN</span>
        <input
          ref={field}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={pin}
          aria-invalid={message !== ''}
          aria-describedby="guest-pin-msg"
          disabled={busy || waiting}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
      </label>
      <p id="guest-pin-msg" className="field-note guest-msg" role="alert">
        {message}
      </p>
      <button type="submit" className="btn primary" disabled={busy || waiting || pin.length < 4}>
        {busy ? 'Checking...' : 'Open'}
      </button>
    </form>
  );
}
