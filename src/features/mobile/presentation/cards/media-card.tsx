'use client';
import {
  PauseIcon,
  PlayIcon,
  PowerIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '@phosphor-icons/react';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import { mediaImageUrl } from '@/features/devices/domain/media-image-url.utils';
import { featuresOf } from '@/features/devices/domain/media.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  cardEntities,
  isGone,
  mediaLine,
  nameOf,
} from '@/features/mobile/domain/mobile-view.utils';
import { mediaDo, setVolume } from '@/features/mobile/application/mobile-actions.store';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty, Slider } from '@/features/mobile/presentation/tile';
import MediaNow from '@/features/mobile/presentation/cards/media-now';

/** Players: what is playing, previous / play-pause / next, an on button for a player that is off, and a volume slider. The name opens the full player. */
export default function MediaCard({ card }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  const variant = cardOption(card, 'variant');
  const compact = variant === 'compact';
  const now = variant === 'now';
  const volume = !compact && cardOption(card, 'volume') === true;
  if (!ids.length) return <Empty>No players found.</Empty>;
  return (
    <div className="mv-tiles" data-n="1">
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const gone = isGone(st);
        const playing = st?.state === 'playing';
        const off = st?.state === 'off' || st?.state === 'standby';
        const f = featuresOf(st?.attributes.supported_features);
        const art =
          !preview && st?.attributes.entity_picture && playing
            ? mediaImageUrl(id, st.attributes.entity_picture)
            : null;
        const live = playing || st?.state === 'paused';
        const rich =
          st &&
          !gone &&
          (now || (variant !== 'compact' && !preview && live && st.attributes.entity_picture));
        if (rich)
          return (
            <MediaNow
              key={id}
              id={id}
              st={st}
              states={home.states}
              big={now}
              volume={cardOption(card, 'volume') === true}
            />
          );
        return (
          <div
            key={id}
            className="mv-tile mv-media"
            data-on={playing ? '1' : undefined}
            data-gone={gone ? '1' : undefined}
            data-compact={compact ? '1' : undefined}
          >
            <button
              type="button"
              className="mv-main"
              disabled={preview || gone}
              aria-label={`${name}: ${mediaLine(st)}. Open the player`}
              onClick={() => openDevice(id)}
            >
              <span className="mv-ico" aria-hidden>
                {art ? (
                  <img src={art} alt="" className="mv-art" draggable={false} />
                ) : (
                  <DeviceGlyph entity={id} size={22} />
                )}
              </span>
              <span className="mv-txt">
                <b>{name}</b>
                <small>{mediaLine(st)}</small>
              </span>
              {playing && (
                <span className="mv-eq" aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </button>
            {!gone && (
              <div className="mv-btns" role="group" aria-label={`Controls of ${name}`}>
                {off ? (
                  <button
                    type="button"
                    className="mv-btn"
                    aria-label={`Turn ${name} on`}
                    disabled={preview}
                    onClick={() => mediaDo(id, 'turn_on')}
                  >
                    <PowerIcon size={18} weight="bold" />
                  </button>
                ) : (
                  <>
                    {f.previous && !compact && (
                      <button
                        type="button"
                        className="mv-btn"
                        aria-label="Previous"
                        disabled={preview}
                        onClick={() => mediaDo(id, 'media_previous_track')}
                      >
                        <SkipBackIcon size={18} weight="fill" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="mv-btn"
                      aria-label={playing ? `Pause ${name}` : `Play ${name}`}
                      disabled={preview}
                      onClick={() => mediaDo(id, playing ? 'media_pause' : 'media_play')}
                    >
                      {playing ? (
                        <PauseIcon size={18} weight="fill" />
                      ) : (
                        <PlayIcon size={18} weight="fill" />
                      )}
                    </button>
                    {f.next && !compact && (
                      <button
                        type="button"
                        className="mv-btn"
                        aria-label="Next"
                        disabled={preview}
                        onClick={() => mediaDo(id, 'media_next_track')}
                      >
                        <SkipForwardIcon size={18} weight="fill" />
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            {volume && !gone && !off && f.volumeSet && (
              <Slider
                min={0}
                value={Math.round((st?.attributes.volume_level ?? 0) * 100)}
                label={`Volume of ${name}`}
                onCommit={(v) => setVolume(id, v)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
