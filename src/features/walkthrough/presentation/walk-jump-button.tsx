'use client';
import { WAKE_EVENT } from '@/core/lib/frame-pacer.utils';
import { walkInput } from '@/features/walkthrough/domain/walk-input.utils';

/** The touch screen's jump: a round button at the bottom right (walk-hud.css shows it only on touch screens), opposite the stick. A press, taken on touch-down so it does not wait for the finger to lift. */
export default function WalkJumpButton() {
  return (
    <button
      type="button"
      className="walk-jump"
      aria-label="Jump"
      onPointerDown={(e) => {
        e.preventDefault(); // no focus, no text selection, no look-around drag started under the finger
        walkInput.jump = true;
        window.dispatchEvent(new Event(WAKE_EVENT)); // touches on the HUD do not wake the scene by themselves
      }}
    >
      Jump
    </button>
  );
}
