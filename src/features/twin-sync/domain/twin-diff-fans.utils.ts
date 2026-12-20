// A room whose areas hold a fan in Home Assistant (a `fan.*`, or a switch named Fan or Extractor) but that has no fan of its own: the room cannot show it or switch it with one
// tap until the owner sets it. A note, never scored. One finding per host room; alcoves and rooms without an area are skipped. Pure.
import {
  areaFanSuggestions,
  MAX_ROOM_FANS,
  roomFans,
} from '@/features/plans/domain/room-fans.utils';
import type { Finding } from './twin-finding.model';
import { isIndoorRoom, nameOfEntity, type TwinContext } from './twin-index.utils';

export function fanFindings(ctx: TwinContext): Finding[] {
  const out: Finding[] = [];
  for (const room of ctx.hostRooms) {
    const areaIds = ctx.roomAreas.get(room.id) ?? [];
    if (!isIndoorRoom(room) || !areaIds.length) continue;
    if (roomFans(ctx.plan, room, ctx.states).length) continue;
    const found = areaFanSuggestions(ctx.states, (e) => ctx.entityArea.get(e), areaIds, []).slice(
      0,
      MAX_ROOM_FANS,
    );
    if (!found.length) continue;
    const many = found.length > 1;
    const names = found.map((e) => nameOfEntity(ctx.states, e)).join(', ');
    out.push({
      id: `room-fan-unset:${room.id}`,
      kind: 'room-fan-unset',
      severity: 'note',
      category: 'coverage',
      title: `The ${room.name} has ${many ? `${found.length} fans` : 'a fan'} in Home Assistant that ${many ? 'are' : 'is'} not set on the room`,
      detail: `${names} ${many ? 'switch the extractors' : 'switches the extractor'}, but the room does not know ${many ? 'them' : 'it'}. Set ${many ? 'them' : 'it'} and the room shows the fan and can switch it.`,
      entity: found[0],
      roomId: room.id,
      roomName: room.name,
      fixes: [
        {
          id: 'set-fan',
          label: many ? 'Set as the room fans' : 'Set as the room fan',
          action: { type: 'set-room-fans', roomId: room.id, entities: found },
        },
      ],
    });
  }
  return out;
}
