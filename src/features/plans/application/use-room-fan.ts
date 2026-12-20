'use client';
import { useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import { useReplay } from '@/features/replay/application/replay.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { Room } from '@/features/plans/domain/plan.model';
import {
  fanTargets,
  roomFanLabel,
  roomFanState,
  roomFans,
  type RoomFanState,
} from '@/features/plans/domain/room-fans.utils';

export type RoomFanControl = {
  /** The room's fans, in order. */
  ids: string[];
  state: RoomFanState;
  /** "Bathroom fan, on. Switch off." */
  label: string;
  /** A replay or a guest page is on screen: the control shows the fan and does nothing. */
  readOnly: boolean;
  /** One tap: switch off the fans that are on, else switch every fan that answers on. */
  toggleAll: () => void;
  toggleOne: (id: string) => void;
};

const nothing: string[] = [];

/** The ids of a room's fans. Only changes when the list does, so a poll that moves other entities does not render the room again. */
export function useRoomFanIds(room: Room): string[] {
  const plan = useStore((s) => s.plan);
  return useStore(useShallow((s) => roomFans(plan, room, s.states)));
}

/**
 * What the room's fan control shows and does, or null when the room has no fan. A tap goes through `toggleMany` of the plan store (the optimistic, guarded path: nothing is
 * sent while a history replay is on screen, and a failed call rolls back with the tray message the lights have).
 */
export function useRoomFan(room: Room): RoomFanControl | null {
  const ids = useRoomFanIds(room);
  const state = useStore(useShallow((s) => roomFanState(s.states, ids.length ? ids : nothing)));
  const replaying = useReplay((s) => s.replaying);
  const toggleAll = useCallback(() => {
    const { states, toggleMany } = useStore.getState();
    void toggleMany(fanTargets(ids, states));
  }, [ids]);
  const toggleOne = useCallback((id: string) => {
    const { states, toggleMany } = useStore.getState();
    void toggleMany(fanTargets([id], states));
  }, []);
  if (!ids.length) return null;
  return {
    ids,
    state,
    label: roomFanLabel(room.name, state),
    readOnly: replaying || onGuestPage(),
    toggleAll,
    toggleOne,
  };
}
