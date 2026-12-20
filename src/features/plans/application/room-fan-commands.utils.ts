'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { fanTargets, roomFans, roomFanState } from '@/features/plans/domain/room-fans.utils';

/** One row per room that has fans: "Switch the bathroom fan on" (off when any is on, as one tap on the room's fan button does). */
export function roomFanCommands(plan: Plan, states: Record<string, HAState>): Cmd[] {
  return plan.rooms.flatMap((room): Cmd[] => {
    if (room.parent) return [];
    const ids = roomFans(plan, room, states);
    if (!ids.length) return [];
    const on = roomFanState(states, ids).on > 0;
    const noun = ids.length === 1 ? 'fan' : 'fans';
    return [
      {
        id: `roomfan:${room.id}`,
        group: 'Appliances',
        label: `Switch the ${room.name} ${noun} ${on ? 'off' : 'on'}`,
        hay: `${room.name} fan fans ventilation extractor`,
        meta: on ? 'On' : 'Off',
        on,
        color: '#5ad7ff',
        run: () => {
          const { plan: p, states: s } = useStore.getState();
          const r = p.rooms.find((x) => x.id === room.id);
          if (r) void useStore.getState().toggleMany(fanTargets(roomFans(p, r, s), s));
        },
      },
    ];
  });
}

/** The room fans in the palette, next to the devices. */
export const roomFanCommandProvider: ICommandProvider = {
  modes: ['all'],
  blocks: (ctx) => [{ slot: COMMAND_SLOT.roomFans, rows: roomFanCommands(ctx.plan, ctx.states) }],
};
