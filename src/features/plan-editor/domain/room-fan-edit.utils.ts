// The Link inspector's edits of `Room.fans`: add one id (once, up to the cap) or remove one. Undefined when none is left, so a room without fans never keeps an empty list. Pure.
import { MAX_ROOM_FANS } from '@/features/plans/domain/room-fans.utils';

export const addRoomFan = (
  fans: readonly string[] | undefined,
  id: string,
): string[] | undefined => {
  const have = fans ?? [];
  const next = have.includes(id) || have.length >= MAX_ROOM_FANS ? have : [...have, id];
  return next.length ? [...next] : undefined;
};

export const removeRoomFan = (
  fans: readonly string[] | undefined,
  id: string,
): string[] | undefined => {
  const next = (fans ?? []).filter((f) => f !== id);
  return next.length ? next : undefined;
};
