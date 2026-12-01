/**
 * How far the corridor's lift doors stand open right now (0 shut, 1 open), written every frame by the doors themselves (src/features/scene3d/application/use-hall-door.ts) and read by the
 * walker's lift ride (src/features/walkthrough/presentation/walk-hall-ride.tsx): a walker steps in only once the doors are open. Plain mutable state, never rendered from.
 */
export const hallDoorLive = { lift: 0, street: 0 };
