'use client';
import { WAKE_EVENT } from '@/core/lib/frame-pacer.utils';
import { useWalk } from '@/features/walkthrough/application/walk.store';
import { walkInput } from '@/features/walkthrough/domain/walk-input.utils';

/** The touch screen's crouch: a button beside Jump (walk-hud.css shows it only on touch screens). A tap toggles, like the C key; it shows pressed while the walker is crouched, forced or not. */
export default function WalkCrouchButton() {
  const crouched = useWalk((s) => s.crouched);
  return (
    <button
      type="button"
      className="walk-crouch"
      aria-label="Crouch"
      aria-pressed={crouched}
      onPointerDown={(e) => {
        e.preventDefault(); // no focus, no text selection, no look-around drag started under the finger
        walkInput.crouch = !crouched;
        window.dispatchEvent(new Event(WAKE_EVENT)); // touches on the HUD do not wake the scene by themselves
      }}
    >
      Crouch
    </button>
  );
}
