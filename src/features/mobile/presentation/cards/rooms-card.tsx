'use client';
import { LightbulbIcon } from '@phosphor-icons/react';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { roomTiles } from '@/features/mobile/domain/mobile-view.utils';
import { toggleAll } from '@/features/mobile/application/mobile-actions.store';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Tiles } from '@/features/mobile/presentation/tile';
import { RoomOrbs } from './light-orbs';

/** One tile per room: its temperature and humidity, how many lights are on, and one button for that room's lights. */
export default function RoomsCard({ card }: CardProps) {
  const { home, preview, planId, go } = useMobile();
  const tiles = roomTiles(card, home);
  const everyLight = tiles.flatMap((t) => t.lights);
  const anyOn = tiles.some((t) => t.lightsOn > 0);
  const strip = cardOption(card, 'variant') === 'strip';
  if (!tiles.length)
    return <Empty>No rooms found. Link a plan, or add areas in Home Assistant.</Empty>;
  return (
    <>
      {cardOption(card, 'allLights') === true && everyLight.length > 0 && (
        <button
          type="button"
          className="mv-all"
          disabled={preview}
          aria-label={anyOn ? 'Turn all lights off' : 'Turn all lights on'}
          onClick={() => toggleAll(everyLight, !anyOn)}
        >
          <LightbulbIcon size={18} weight={anyOn ? 'fill' : 'regular'} aria-hidden />
          {anyOn ? 'All lights off' : 'All lights on'}
        </button>
      )}
      {cardOption(card, 'variant') === 'orbs' ? (
        <RoomOrbs card={card} />
      ) : (
        <Tiles list={strip}>
          {tiles.map((t) => (
            <div
              key={t.id}
              className="mv-tile mv-room"
              data-on={t.lightsOn ? '1' : undefined}
              data-strip={strip ? '1' : undefined}
            >
              {planId !== null && home.plan?.rooms.some((r) => r.id === t.id) ? (
                <button
                  type="button"
                  className="mv-main"
                  disabled={preview}
                  aria-label={`${t.name}. Open this room in 3D`}
                  onClick={() => go(`room:${t.id}`)}
                >
                  <span className="mv-txt">
                    <b>{t.name}</b>
                    <small>
                      {[t.temp, t.humidity].filter(Boolean).join(' · ') || 'No readings'}
                    </small>
                  </span>
                </button>
              ) : (
                <div className="mv-main" role="group" aria-label={t.name}>
                  <span className="mv-txt">
                    <b>{t.name}</b>
                    <small>
                      {[t.temp, t.humidity].filter(Boolean).join(' · ') || 'No readings'}
                    </small>
                  </span>
                </div>
              )}
              {t.lights.length > 0 && (
                <button
                  type="button"
                  className="mv-pill"
                  disabled={preview}
                  aria-label={`${t.name}: ${t.lightsOn} of ${t.lights.length} lights on. Turn them ${t.lightsOn ? 'off' : 'on'}`}
                  onClick={() => toggleAll(t.lights, t.lightsOn === 0)}
                >
                  <LightbulbIcon size={16} weight={t.lightsOn ? 'fill' : 'regular'} aria-hidden />
                  {t.lightsOn} / {t.lights.length}
                </button>
              )}
            </div>
          ))}
        </Tiles>
      )}
    </>
  );
}
