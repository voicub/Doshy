'use client';
import {
  canDim,
  isGone,
  nameOf,
  roomTiles,
  stateWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { orbOf, roomOrb } from '@/features/mobile/domain/mobile-orb.utils';
import {
  setBrightness,
  toggle,
  toggleAll,
} from '@/features/mobile/application/mobile-actions.store';
import { useMobile } from '@/features/mobile/presentation/mobile-card.context';
import type { MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import OrbButton from './orb-button';

/** The `orbs` style of the Lights card: a glowing orb per light in the colour and brightness the light really has. */
export function LightOrbs({ ids }: { ids: string[] }) {
  const { home, openDevice } = useMobile();
  return (
    <div className="mvl-grid">
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const on = st?.state === 'on';
        return (
          <OrbButton
            key={id}
            name={name}
            sub={stateWords(st)}
            orb={orbOf(st)}
            gone={isGone(st)}
            label={`${name}, ${stateWords(st)}. Switch ${on ? 'off' : 'on'}. Drag up or down to dim, press and hold for more`}
            onToggle={() => toggle(id)}
            onDim={canDim(st) ? (pct) => void setBrightness(id, pct) : undefined}
            onLong={() => openDevice(id)}
          />
        );
      })}
    </div>
  );
}

/** The `orbs` style of the Rooms card: one orb per room, glowing in the mix of its lit lights. Tap switches the room's lights, a drag dims them together. */
export function RoomOrbs({ card }: { card: MobileCard }) {
  const { home, planId, go } = useMobile();
  return (
    <div className="mvl-grid">
      {roomTiles(card, home).map((t) => {
        const dimmable = t.lights.filter((id) => canDim(home.states[id]));
        const sub =
          [t.temp, t.humidity].filter(Boolean).join(' · ') ||
          (t.lights.length ? 'Off' : 'No lights');
        return (
          <OrbButton
            key={t.id}
            name={t.name}
            sub={sub}
            orb={roomOrb(t.lights.map((id) => home.states[id]))}
            gone={!t.lights.length}
            label={`${t.name}: ${t.lightsOn} of ${t.lights.length} lights on. Turn them ${t.lightsOn ? 'off' : 'on'}. Drag up or down to dim, press and hold to open the room in 3D`}
            onToggle={() => toggleAll(t.lights, t.lightsOn === 0)}
            onDim={
              dimmable.length
                ? (pct) => dimmable.forEach((id) => void setBrightness(id, pct))
                : undefined
            }
            onLong={
              planId !== null && home.plan?.rooms.some((r) => r.id === t.id)
                ? () => go(`room:${t.id}`)
                : undefined
            }
          />
        );
      })}
    </div>
  );
}
