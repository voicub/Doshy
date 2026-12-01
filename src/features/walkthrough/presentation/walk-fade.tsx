'use client';
import { useWalkFade } from '@/features/walkthrough/application/walk-fade.store';

/** The veil of the lift ride (walk-hud.css `.walk-fade`): nothing on screen until a ride darkens it. */
export default function WalkFade() {
  const { dark, ms } = useWalkFade();
  return (
    <div
      className="walk-fade"
      aria-hidden
      style={{ opacity: dark, transition: `opacity ${ms}ms ease-in-out` }}
    />
  );
}
