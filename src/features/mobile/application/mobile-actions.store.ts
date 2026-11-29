'use client';
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import { runSteps } from '@/features/scenes/application/scenes-run.store';
import type { ServiceCall } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import { domainOf } from '@/features/mobile/domain/mobile-view.utils';

const actions = () => getInjection<IDeviceActionsService>(DEVICES_TYPES.ActionsService);

// Every write of a mobile card goes through here, so each one starts with assertLive (callService / toggleEntity) and only uses the services src/core/services/home-assistant/ha-service-call.utils.ts allows.

/** The last thing that did not work, in plain words: the shell shows it for a few seconds. */
export const useMobileNote = create<{ error: string | null }>(() => ({ error: null }));
const NOTE_MS = 5000;
let noteTimer: number | undefined;
function fail(what: string, reason: string) {
  useMobileNote.setState({ error: `${what}: ${reason}` });
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => useMobileNote.setState({ error: null }), NOTE_MS);
}

/** Send one service call; an error is shown. Resolves to whether it worked. */
async function send(what: string, call: ServiceCall): Promise<boolean> {
  const err = await actions().runService(call);
  if (err) fail(what, err);
  return err === null;
}

const nameOf = (id: string) => useStore.getState().states[id]?.attributes.friendly_name ?? id;
const FLIPS = ['light', 'switch', 'input_boolean', 'fan', 'automation', 'humidifier'];

/** Switch a device on or off, shown at once; the next poll confirms it. */
export function toggle(id: string) {
  const st = useStore.getState().states[id];
  if (st && FLIPS.includes(domainOf(id)) && (st.state === 'on' || st.state === 'off'))
    actions().patchState(id, {}, st.state === 'on' ? 'off' : 'on');
  void useStore.getState().toggle(id);
}

/** Every light of a list on, or all off when any is on. */
export function toggleAll(ids: string[], on: boolean) {
  const states = useStore.getState().states;
  const todo = ids.filter((id) => (states[id]?.state === 'on') !== on);
  for (const id of todo) actions().patchState(id, {}, on ? 'on' : 'off');
  if (todo.length) void useStore.getState().toggleMany(todo);
}

export async function setBrightness(id: string, pct: number) {
  const before = useStore.getState().states[id];
  actions().patchState(id, { brightness: Math.round((pct / 100) * 255) }, 'on');
  if (
    !(await send(nameOf(id), {
      domain: 'light',
      service: 'turn_on',
      entity_id: id,
      data: { brightness_pct: pct },
    })) &&
    before
  )
    useStore.setState((s) => ({ states: { ...s.states, [id]: before } }));
}

export function coverDo(id: string, service: 'open_cover' | 'close_cover' | 'stop_cover') {
  void send(nameOf(id), { domain: 'cover', service, entity_id: id });
}

/** Move a blind or curtain to a position (0 closed .. 100 open), shown at once; the next poll confirms it. */
export function setCoverPosition(id: string, pct: number) {
  actions().patchState(id, { current_position: pct });
  void send(nameOf(id), {
    domain: 'cover',
    service: 'set_cover_position',
    entity_id: id,
    data: { position: pct },
  });
}

/** Send a thermostat's target (already inside its limits). Resolves to whether Home Assistant took it. */
export async function sendTarget(id: string, next: number): Promise<boolean> {
  actions().patchState(id, { temperature: next });
  return send(nameOf(id), {
    domain: 'climate',
    service: 'set_temperature',
    entity_id: id,
    data: { temperature: next },
  });
}

export function mediaDo(
  id: string,
  service:
    | 'media_play'
    | 'media_pause'
    | 'media_next_track'
    | 'media_previous_track'
    | 'turn_on'
    | 'turn_off',
) {
  void send(nameOf(id), { domain: 'media_player', service, entity_id: id });
}

export function setVolume(id: string, pct: number) {
  actions().patchState(id, { volume_level: pct / 100 });
  void send(nameOf(id), {
    domain: 'media_player',
    service: 'volume_set',
    entity_id: id,
    data: { volume_level: pct / 100 },
  });
}

/** Run a Home Assistant scene or script (the scene runner of the 3D home: it also says how it went). */
export const runHaScene = (id: string) => runSteps(nameOf(id), [{ entity: id }]);
