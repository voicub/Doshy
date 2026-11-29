'use client';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  brightnessPct,
  canDim,
  cardEntities,
  isGone,
  nameOf,
  stateWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { setBrightness, toggle } from '@/features/mobile/application/mobile-actions.store';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Slider, Tile, Tiles } from '@/features/mobile/presentation/tile';
import { LightOrbs } from './light-orbs';

/** Lights: tap to switch, a slider to dim. A light that is off or cannot dim shows no slider. */
export default function LightsCard({ card }: CardProps) {
  const { home, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  const slider = cardOption(card, 'slider') === true;
  if (!ids.length) return <Empty>No lights found.</Empty>;
  if (cardOption(card, 'variant') === 'orbs') return <LightOrbs ids={ids} />;
  return (
    <Tiles list={cardOption(card, 'layout') === 'list'}>
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const on = st?.state === 'on';
        return (
          <Tile
            key={id}
            icon={<DeviceGlyph entity={id} size={22} />}
            name={name}
            sub={stateWords(st)}
            on={on}
            gone={isGone(st)}
            label={`${name}, ${stateWords(st)}. Switch ${on ? 'off' : 'on'}`}
            onTap={() => toggle(id)}
            onDetails={() => openDevice(id)}
          >
            {slider && on && canDim(st) && (
              <Slider
                value={brightnessPct(st)}
                label={`Brightness of ${name}`}
                onCommit={(v) => void setBrightness(id, v)}
              />
            )}
          </Tile>
        );
      })}
    </Tiles>
  );
}
