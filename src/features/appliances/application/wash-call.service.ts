'use client';
import type { ServiceCall } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';

const actions = () => getInjection<IDeviceActionsService>(DEVICES_TYPES.ActionsService);

/**
 * Send one WashData command (a `button.press`, or a `select.select_option`). `optimistic` maps entity ids to the state to show right away; when Home Assistant
 * refuses, every one of them goes back to what it was and the result is a plain sentence ("Could not pause it: ..."). Null when it went through.
 * Nothing is sent unless a tap in WashCard calls this.
 */
export async function washCall(
  call: ServiceCall,
  what: string,
  optimistic: Record<string, string> = {},
): Promise<string | null> {
  const before = useStore.getState().states;
  const saved = Object.fromEntries(
    Object.keys(optimistic).flatMap((id) => (before[id] ? [[id, before[id]]] : [])),
  );
  for (const [id, state] of Object.entries(optimistic)) actions().patchState(id, {}, state);
  const err = await actions().runService(call);
  if (!err) return null;
  useStore.setState((s) => ({ states: { ...s.states, ...saved } }));
  return `Could not ${what}: ${err}`;
}
